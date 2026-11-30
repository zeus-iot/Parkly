const fs = require('fs');
const path = require('path');
const {
  createRunOncePlugin,
  withAndroidManifest,
  withAppBuildGradle,
  withDangerousMod,
  withFinalizedMod,
  withGradleProperties,
  withMainActivity,
  withMainApplication,
} = require('expo/config-plugins');

const PACKAGE_DIR = path.join('app', 'src', 'main', 'java', 'com', 'zeustechnologies', 'parkly', 'host');
const KOTLIN_FILES = [
  'ParklyHostBackupAgent.kt',
  'RestoreCredentialsManager.kt',
  'RestoreCredentialsModule.kt',
  'RestoreCredentialsPackage.kt',
];

function upsertGradleProperty(props, key, value) {
  const existing = props.find((item) => item.type === 'property' && item.key === key);
  if (existing) {
    existing.value = value;
  } else {
    props.push({ type: 'property', key, value });
  }
}

function upsertUsesPermission(usesPermissions, name, attrs) {
  const filtered = usesPermissions.filter((perm) => perm?.$?.['android:name'] !== name);
  filtered.push({
    $: {
      'android:name': name,
      ...attrs,
    },
  });
  return filtered;
}

function ensureImports(src, imports) {
  let result = src;
  for (const imp of imports) {
    const line = `import ${imp}`;
    if (!result.includes(line)) {
      result = result.replace(/(package\s+[^\r\n]+[\r\n]+)/, `$1${line}\n`);
    }
  }
  return result;
}

function withParklyHostAndroid(config) {
  // 1. Copy Restore Credentials & BackupAgent Kotlin sources
  config = withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const platformRoot = modConfig.modRequest.platformProjectRoot;
      const targetJavaDir = path.join(platformRoot, PACKAGE_DIR);
      fs.mkdirSync(targetJavaDir, { recursive: true });

      const templateDir = path.join(__dirname, 'android');
      for (const file of KOTLIN_FILES) {
        fs.copyFileSync(path.join(templateDir, file), path.join(targetJavaDir, file));
      }

      return modConfig;
    },
  ]);

  // 1b. Finalize release manifest (strip SYSTEM_ALERT_WINDOW) and ProGuard rules after other dangerous mods
  config = withFinalizedMod(config, [
    'android',
    async (modConfig) => {
      const platformRoot = modConfig.modRequest.platformProjectRoot;

      // Ensure SYSTEM_ALERT_WINDOW is explicitly removed in release builds while preserved in debug
      const releaseManifestDir = path.join(platformRoot, 'app', 'src', 'release');
      fs.mkdirSync(releaseManifestDir, { recursive: true });
      fs.writeFileSync(
        path.join(releaseManifestDir, 'AndroidManifest.xml'),
        `<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">
    <uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" tools:node="remove"/>
</manifest>
`,
        'utf8',
      );

      // Clean broad Reanimated / TurboModule wildcard keep rules so library consumer rules take effect,
      // and preserve the specific reflection targets used by ParklyHostBackupAgent.refreshPushTokenIfAvailable().
      const proguardPath = path.join(platformRoot, 'app', 'proguard-rules.pro');
      if (fs.existsSync(proguardPath)) {
        const current = fs.readFileSync(proguardPath, 'utf8');
        const cleanedLines = current
          .split(/\r?\n/)
          .filter(
            (line) =>
              !line.includes('com.swmansion.reanimated.**') &&
              !line.includes('com.facebook.react.turbomodule.**'),
          );
        let next = cleanedLines.join('\n');
        const note =
          '# react-native and react-native-reanimated bundle their own consumer keep rules';
        if (!next.includes(note)) {
          next = `${next.trimEnd()}\n\n${note}\n# inside their Android library modules (ReactAndroid/proguard-rules.pro and\n# react-native-reanimated/android/proguard-rules.pro), so broad package-wide\n# wildcards are intentionally omitted here to allow R8 full optimization.\n`;
        }
        const reflectionRulesMarker =
          '# Keep FirebaseMessaging + GMS Tasks reflection targets used by ParklyHostBackupAgent';
        if (!next.includes(reflectionRulesMarker)) {
          next = `${next.trimEnd()}\n\n${reflectionRulesMarker}
-if class com.google.firebase.messaging.FirebaseMessaging
-keep class com.google.firebase.messaging.FirebaseMessaging {
  public static synchronized com.google.firebase.messaging.FirebaseMessaging getInstance();
  public com.google.android.gms.tasks.Task getToken();
}
-if class com.google.android.gms.tasks.Tasks
-keep class com.google.android.gms.tasks.Task
-if class com.google.android.gms.tasks.Tasks
-keep class com.google.android.gms.tasks.Tasks {
  public static java.lang.Object await(com.google.android.gms.tasks.Task, long, java.util.concurrent.TimeUnit);
}
`;
        }
        fs.writeFileSync(proguardPath, next, 'utf8');
      }

      return modConfig;
    },
  ]);

  // 2. Gradle properties: R8 minification, resource shrinking, JVM memory, parallel & cache
  config = withGradleProperties(config, (modConfig) => {
    upsertGradleProperty(modConfig.modResults, 'org.gradle.jvmargs', '-Xmx3072m -XX:MaxMetaspaceSize=768m');
    upsertGradleProperty(modConfig.modResults, 'org.gradle.parallel', 'true');
    upsertGradleProperty(modConfig.modResults, 'org.gradle.caching', 'true');
    upsertGradleProperty(modConfig.modResults, 'android.enableMinifyInReleaseBuilds', 'true');
    upsertGradleProperty(modConfig.modResults, 'android.enableShrinkResourcesInReleaseBuilds', 'true');
    upsertGradleProperty(modConfig.modResults, 'reactNativeArchitectures', 'arm64-v8a,x86_64');
    return modConfig;
  });

  // 3. app/build.gradle: proguard-android-optimize.txt, Metro port 8082, androidx.credentials & lifecycle
  config = withAppBuildGradle(config, (modConfig) => {
    let contents = modConfig.modResults.contents;
    contents = contents.replace(
      /getDefaultProguardFile\(["']proguard-android\.txt["']\)/g,
      'getDefaultProguardFile("proguard-android-optimize.txt")',
    );

    if (!contents.includes('react_native_dev_server_port')) {
      contents = contents.replace(
        /(buildConfigField\s+"String",\s+"REACT_NATIVE_RELEASE_LEVEL"[^\r\n]*\r?\n)/,
        `$1        resValue "integer", "react_native_dev_server_port", "8082"\n`,
      );
    }

    const depsToAdd = [
      '    implementation("androidx.credentials:credentials:1.5.0")',
      '    implementation("androidx.credentials:credentials-play-services-auth:1.5.0")',
      '    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")',
    ];
    for (const dep of depsToAdd) {
      const pkg = dep.match(/implementation\("([^:]+:[^:]+):/)?.[1];
      if (pkg && !contents.includes(pkg)) {
        contents = contents.replace(
          /dependencies\s*\{\s*\r?\n/,
          (match) => `${match}${dep}\n`,
        );
      }
    }

    modConfig.modResults.contents = contents;
    return modConfig;
  });

  // 4. MainActivity.kt: Tier 2 (Foreground) Restore Credentials failover
  config = withMainActivity(config, (modConfig) => {
    let src = modConfig.modResults.contents;
    src = ensureImports(src, [
      'androidx.lifecycle.lifecycleScope',
      'kotlinx.coroutines.Dispatchers',
      'kotlinx.coroutines.launch',
    ]);

    if (!src.includes('RestoreCredentialsManager(appContext)')) {
      src = src.replace(
        /(super\.onCreate\([^\r\n]*\)[^\r\n]*\r?\n)/,
        `$1
    // Tier 2 (Foreground) Restore Credentials failover off the main UI thread
    val appContext = applicationContext
    lifecycleScope.launch(Dispatchers.IO) {
      val restoreManager = RestoreCredentialsManager(appContext)
      if (!restoreManager.hasSyncedRestoreCredential() && restoreManager.peekPendingRestoreAssertion() == null) {
        restoreManager.attemptSilentRestoreFromConfiguredEndpoint()
      }
    }
`,
      );
    }

    modConfig.modResults.contents = src;
    return modConfig;
  });

  // 5. MainApplication.kt: Register RestoreCredentialsPackage + debug_http_host localhost:8082
  config = withMainApplication(config, (modConfig) => {
    let src = modConfig.modResults.contents;
    if (!src.includes('add(RestoreCredentialsPackage())')) {
      src = src.replace(
        /(PackageList\(this\)\.packages\.apply\s*\{[\s\S]*?)(\r?\n\s*\})/,
        `$1\n              add(RestoreCredentialsPackage())$2`,
      );
    }
    if (!src.includes('debug_http_host')) {
      src = src.replace(
        /(override fun onCreate\(\)\s*\{\s*\r?\n\s*super\.onCreate\(\)\s*\r?\n)/,
        `$1    if (BuildConfig.DEBUG) {
      val prefs = getSharedPreferences("\${packageName}_preferences", MODE_PRIVATE)
      if (!prefs.contains("debug_http_host")) {
        prefs.edit().putString("debug_http_host", "localhost:8082").apply()
      }
    }
`,
      );
    }
    modConfig.modResults.contents = src;
    return modConfig;
  });

  // 6. AndroidManifest.xml: backupAgent, fullBackupOnly, profileable, scoped storage & blocked perms
  config = withAndroidManifest(config, (modConfig) => {
    const manifest = modConfig.modResults.manifest;
    manifest.$ = manifest.$ || {};
    manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';

    let perms = (manifest['uses-permission'] || []).filter(
      (perm) => perm?.$?.['android:name'] !== 'android.permission.SYSTEM_ALERT_WINDOW',
    );
    perms = upsertUsesPermission(perms, 'android.permission.READ_EXTERNAL_STORAGE', {
      'android:maxSdkVersion': '32',
      'tools:node': 'replace',
    });
    perms = upsertUsesPermission(perms, 'android.permission.WRITE_EXTERNAL_STORAGE', {
      'android:maxSdkVersion': '28',
      'tools:node': 'replace',
    });
    perms = upsertUsesPermission(perms, 'android.permission.READ_MEDIA_IMAGES', {
      'tools:node': 'remove',
    });
    perms = upsertUsesPermission(perms, 'android.permission.RECORD_AUDIO', {
      'tools:node': 'remove',
    });
    manifest['uses-permission'] = perms;

    const app = manifest.application?.[0];
    if (app) {
      app.$ = app.$ || {};
      app.$['android:allowBackup'] = 'true';
      app.$['android:backupAgent'] = '.ParklyHostBackupAgent';
      app.$['android:fullBackupOnly'] = 'true';

      const existingProfileable = Array.isArray(app.profileable) ? app.profileable : [];
      if (existingProfileable.length === 0) {
        app.profileable = [
          {
            $: {
              'android:shell': 'true',
              'android:enabled': 'true',
            },
          },
        ];
      } else {
        existingProfileable[0].$ = {
          ...(existingProfileable[0].$ || {}),
          'android:shell': 'true',
          'android:enabled': 'true',
        };
      }
    }

    return modConfig;
  });

  return config;
}

module.exports = createRunOncePlugin(withParklyHostAndroid, 'with-parkly-host-android', '1.0.0');
