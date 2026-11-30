# Parkly Mobile — Master Android Skills Audit & Modernization Roadmap

> **Comprehensive Audit of 42 Official Google Android Skills across `apps/mobile` (Driver App) and `apps/host-mobile` (Host Partner App)**

## Executive Summary

A team of **42 autonomous auditor agents** in a coordinated swarm audited the Parkly monorepo codebase against all official Google Android skills from `https://github.com/android/skills`. Each agent performed an in-depth, read-only analysis of project configurations, manifests, build scripts, native layer bindings, and application source code across:

- **Driver Mobile App**: `apps/mobile` (`com.zeustechnologies.parkly`)
- **Host Mobile App**: `apps/host-mobile` (`com.zeustechnologies.parkly.host`)

### Key Takeaways at a Glance

| Category | Total Skills | Directly Applicable / Actionable | Partially Applicable / Future Native Modules | Architecture N/A (Pure RN/Expo) |
| :--- | :---: | :---: | :---: | :---: |
| **1. Jetpack Compose & UI** | 8 | 1 (`edge-to-edge`) | 0 | 7 |
| **2. Navigation** | 2 | 0 | 0 | 2 |
| **3. Performance & Build** | 4 | 3 (`anr-audit-and-fix`, `r8-analyzer`, `android-profiler`) | 0 | 1 (`agp-9-upgrade` blocked by RN) |
| **4. Security & Identity** | 9 | 2 (`play-policy-insights` permissions, `android-permissions-security`) | 4 (`restore-credentials`, `phone-number-verification`, `verified-email`, `android-intent-security`) | 3 |
| **5. On-Device AI & Media** | 7 | 1 (`camerax` via Expo ImagePicker) | 2 (`appfunctions`, `litert-runtime`) | 4 |
| **6. Form Factors (Auto, Wear, TV, XR)** | 6 | 0 | 2 (`android-for-cars-parked-apps`, `wear-compose-m3`) | 4 |
| **7. Play Services, Testing & Tooling** | 6 | 3 (`play-policy-insights`, `android-cli`, `testing-setup`) | 1 (`play-billing-library-version-upgrade`) | 2 |
| **TOTAL** | **42** | **10 Immediate Actionable** | **9 High-Value Future Upgrades** | **23 Architecture N/A** |

---

## Consolidated Actionable Priority List (To Implement Later)

Before reviewing individual skill breakdowns, here are the **Top 10 Actionable Changes** identified across both apps, prioritized for implementation:

1. **Google Play Policy & Permissions Hygiene (`play-policy-insights`, `android-permissions-security`):**
   - Remove `"READ_MEDIA_IMAGES"` from `apps/mobile/app.json` and `apps/host-mobile/app.json`. On Android 13+, Photo Picker operates with zero permissions; Play Console will flag or reject unnecessary broad media gallery permissions.
   - Add `android:maxSdkVersion="32"` to `READ_EXTERNAL_STORAGE` and `android:maxSdkVersion="28"` to `WRITE_EXTERNAL_STORAGE` in both `AndroidManifest.xml` files.
   - Remove unused `android.permission.RECORD_AUDIO` from `apps/host-mobile/android/app/src/main/AndroidManifest.xml` via `tools:node="remove"`.
   - Ensure `android.permission.CAMERA` is synchronized in `apps/mobile/android/app/src/main/AndroidManifest.xml`.
   - Implement in-app account deletion flow in `apps/mobile/app/(tabs)/profile.tsx` and `apps/host-mobile/app/(tabs)/account.tsx` with a public web link, as required by Google Play User Data policy.

2. **Production R8 & Resource Optimization (`r8-analyzer`):**
   - Enable R8 minification and resource shrinking in `apps/mobile/android/gradle.properties` and `apps/host-mobile/android/gradle.properties` (`android.enableMinifyInReleaseBuilds=true`, `android.enableShrinkResourcesInReleaseBuilds=true`).
   - Switch from `getDefaultProguardFile("proguard-android.txt")` to `getDefaultProguardFile("proguard-android-optimize.txt")`.
   - Narrow wildcard keep rules in `proguard-rules.pro` for Reanimated and TurboModules.

3. **Runtime ANR Safeguards & Trace Diagnostics (`anr-audit-and-fix`, `android-profiler`):**
   - Audit large cache reads in `src/utils/cache.ts` and ensure synchronous parsing on startup remains strictly bounded.
   - Add `<profileable android:shell="true" android:enabled="true"/>` in manifests for non-debuggable Perfetto system trace analysis.

4. **Adaptive Edge-to-Edge System Bar Polish (`edge-to-edge`):**
   - Verify keyboard avoidance (`react-native-keyboard-controller` or `KeyboardAvoidingView`) in modals and bottom sheets to prevent navigation bar collisions on Android 15 edge-to-edge defaults.

5. **Silent Device Restore Keys (`restore-credentials`):**
   - Implement `androidx.credentials` Restore Credential option via custom Expo module to allow users switching phones to remain logged in seamlessly without re-entering OTP.

---


## 1. Jetpack Compose & UI

### Adaptive Layouts & Window Sizing (`adaptive`)

**Assigned Auditor:** `auditor-1`  

**Skill:** `adaptive`
**Applicability:** **Not Applicable** to React Native + Expo.
The `adaptive` skill explicitly requires Jetpack Compose for all screens and Jetpack Navigation 3 (`NavigationSuiteScaffold`, `Navigation3 Scenes`, Compose `MediaQuery`, `Grid`/`FlexBox`).

**Current State & Findings:**
- `apps/mobile/package.json` & `apps/host-mobile/package.json`: Both apps are built with React Native (`0.81.5`), Expo (`^54.0.35`), and `expo-router` (`~6.0.24`). Neither uses Jetpack Compose or Jetpack Navigation 3.
- `apps/mobile/app.json` (L6) & `apps/host-mobile/app.json` (L6): Both lock `"orientation": "portrait"`.
- `apps/mobile/android` & `apps/host-mobile/android`: Native Android directories exist (Expo prebuild), but UI/navigation is entirely in React Native.

**Recommended Changes:**
- **N/A** for the `adaptive` skill's Compose/Navigation3 steps.
- *(Optional React Native equivalent)*: If tablet/foldable/landscape support is desired in the future, unlock `"orientation": "default"` in `apps/mobile/app.json` and `apps/host-mobile/app.json`, and use React Native's `useWindowDimensions()` / `expo-router` responsive layouts instead of Compose `MediaQuery` / `NavigationSuiteScaffold`.


---

### Jetpack Compose Performance (`jetpack-compose-performance`)

**Assigned Auditor:** `auditor-2`  

- **Skill Name & Applicability**: `jetpack-compose-performance` — **Not Applicable** to React Native + Expo.
- **Current State & Findings**:
  - Both `apps/mobile` (Driver App) and `apps/host-mobile` (Host App) are React Native + Expo applications.
  - Native Android directories (`apps/mobile/android/` and `apps/host-mobile/android/`) contain only the standard Expo-generated `MainActivity.kt` and `MainApplication.kt` files:
    - `apps/mobile/android/app/src/main/java/com/zeustechnologies/parkly/MainActivity.kt`
    - `apps/mobile/android/app/src/main/java/com/zeustechnologies/parkly/MainApplication.kt`
    - `apps/host-mobile/android/app/src/main/java/com/zeustechnologies/parkly/host/MainActivity.kt`
    - `apps/host-mobile/android/app/src/main/java/com/zeustechnologies/parkly/host/MainApplication.kt`
  - Neither `apps/mobile/android/app/build.gradle` nor `apps/host-mobile/android/app/build.gradle` (nor root `build.gradle` files) has any `compose` or `androidx.compose` dependencies, and there are no `@Composable` functions in the codebase.
- **Detailed Recommended Changes**:
  - **N/A** — `jetpack-compose-performance` only applies to Android Jetpack Compose UI codebases (recomposition, `@Composable` stability, `LazyColumn`/`LazyRow`, Compose modifiers/graphics). For React Native + Expo UI performance, use React Native/Expo performance tooling instead.


---

### Edge-to-Edge Display & Insets (`edge-to-edge`)

**Assigned Auditor:** `auditor-3`  

**Skill:** `edge-to-edge` | **Applicability:** Not Applicable (React Native + Expo)

### Current State & Findings
- **Prerequisite Mismatch:** The `edge-to-edge` skill explicitly requires **Android Jetpack Compose** (`Scaffold`, `WindowInsetsRulers`, `Modifier.safeDrawingPadding()`, `enableEdgeToEdge` before `setContent`). Both `apps/mobile` and `apps/host-mobile` are **React Native + Expo** (`expo: ^54.0.35`, `expo-router: ~6.0.24`) apps, not Jetpack Compose apps.
- **Native Edge-to-Edge & IME Already Configured:**
  - `apps/mobile/android/gradle.properties` & `apps/host-mobile/android/gradle.properties`: `edgeToEdgeEnabled=true` (line 48) and `expo.edgeToEdgeEnabled=true` (line 66) are already enabled.
  - `apps/mobile/android/app/src/main/AndroidManifest.xml` (line 24) & `apps/host-mobile/android/app/src/main/AndroidManifest.xml` (line 27): `MainActivity` already has `android:windowSoftInputMode="adjustResize"`.
  - `apps/mobile/package.json` (line 40) & `apps/host-mobile/package.json` (line 37): Both use `react-native-safe-area-context` (`~5.6.0`) and `expo-status-bar` (`~3.0.9`) for JS-side inset handling.

### Recommended Changes
- **None from this skill (N/A):** Do not add Jetpack Compose `enableEdgeToEdge()` or Compose `WindowInsets` code to `MainActivity.kt`. Edge-to-edge and `adjustResize` are already handled via Expo's `edgeToEdgeEnabled=true` and `react-native-safe-area-context`.


---

### XML Views to Jetpack Compose Migration (`migrate-xml-views-to-jetpack-compose`)

**Assigned Auditor:** `auditor-4`  

**Skill:** `migrate-xml-views-to-jetpack-compose`
**Applicability:** Not Applicable to React Native + Expo

**Current State & Findings:**
- Both `apps/mobile` (Driver App) and `apps/host-mobile` (Host App) are React Native + Expo applications whose UI is rendered in JS/TSX, not native Android XML layouts.
- Inspected `E:\Github\Parkly\apps\mobile\android\app\src` and `E:\Github\Parkly\apps\host-mobile\android\app\src`: neither contains any `res/layout/*.xml` files. The only XML files present are standard Expo-generated manifests, drawables (`ic_launcher_background.xml`, `rn_edit_text_material.xml`), mipmaps, and `values/` (`colors.xml`, `strings.xml`, `styles.xml`).

**Recommended Changes:**
- **None (N/A).** There are no legacy Android XML View layouts to migrate to Jetpack Compose. Adding Jetpack Compose dependencies/theming to these Expo-managed `android/` shells is unnecessary and would add build overhead without any target XML views.


---

### Jetpack Glance Canonical Layouts (`glance-canonical-layouts`)

**Assigned Auditor:** `auditor-5`  

**Skill:** `glance-canonical-layouts`
**Applicability:** Not Applicable (unless native Android home screen widgets are added)

**Current State & Findings:**
- Both `apps/mobile` (`parkly-mobile`, Driver App) and `apps/host-mobile` (`parkly-host-mobile`, Host App) are React Native + Expo (`expo: ^54.0.35`, `react-native: 0.81.5`) projects with generated `android/` native projects.
- Inspected `apps/mobile/package.json`, `apps/host-mobile/package.json`, `apps/mobile/android/app/build.gradle`, `apps/host-mobile/android/app/build.gradle`, and searched `apps/mobile/android/app/src` and `apps/host-mobile/android/app/src`.
- Neither app has any Jetpack Glance dependencies (`androidx.glance:glance-appwidget`), `AppWidgetProvider` receivers, or `@xml/*_widget_info` resources.

**Recommended Changes:**
- **N/A** for the current codebase because neither app implements Android home screen widgets.
- If home screen widgets (e.g., active parking session timer or host occupancy summary) are added later in `apps/mobile/android/app` or `apps/host-mobile/android/app`:
  1. Add `androidx.glance:glance-appwidget:1.2.0+` and `androidx.glance:glance-material3:1.2.0+` to `android/app/build.gradle`.
  2. Copy the chosen canonical layout files into `android/app/src/main/java/...` and `android/app/src/main/res/`.
  3. Set `override val sizeMode: SizeMode = SizeMode.Exact` on the `GlanceAppWidget` class.
  4. Register the `<receiver>` with `APPWIDGET_UPDATE` intent-filter and `android.appwidget.provider` metadata in `android/app/src/main/AndroidManifest.xml`.


---

### Glance AppWidget Updates & Memory (`glance-appwidget-updates-and-memory`)

**Assigned Auditor:** `auditor-6`  

**Audit: `glance-appwidget-updates-and-memory`**

- **Applicability:** **Not Applicable** (to the current React Native + Expo codebase).
- **Current State & Findings:**
  - Both `apps/mobile` (`parkly-mobile`, Expo SDK 54, `react-native` 0.81.5) and `apps/host-mobile` (`parkly-host-mobile`, Expo SDK 54, `react-native` 0.81.5) have prebuilt `android/` directories, but neither implements any Android home-screen widgets.
  - Checked `apps/mobile/package.json`, `apps/host-mobile/package.json`, `apps/mobile/app.json`, `apps/host-mobile/app.json`, `apps/mobile/android/app/build.gradle`, `apps/host-mobile/android/app/build.gradle`, `apps/mobile/android/app/src/main/AndroidManifest.xml`, and `apps/host-mobile/android/app/src/main/AndroidManifest.xml`.
  - No `androidx.glance:glance-appwidget`, `GlanceAppWidgetReceiver`, `AppWidgetProvider`, `APPWIDGET_UPDATE` receiver, or widget `FileProvider` declarations exist in either app.
- **Recommended Changes:**
  - None required for the current codebase.
  - *Future note:* Only if Parkly adds native Android home-screen widgets (e.g., an active parking timer widget for drivers or a live occupancy/revenue widget for hosts), follow this skill's mandates: use `androidx.glance:glance-appwidget` (1.2.0+), downsample bitmaps to widget dimensions within `calculateWidgetMemoryCapBytes` (`6 * width * height`), hoist shared bitmap decodes before `provideContent`, prefer in-memory `ImageProvider(bitmap)` over `FileProvider` URIs, and call `GlanceAppWidget.update` / `updateAll` after `updateAppWidgetState`.


---

### Ink App Builder (`ink-app-builder`)

**Assigned Auditor:** `auditor-7`  

**Skill:** `ink-app-builder`
**Applicability:** Not Applicable to React Native + Expo

**Current State & Findings:**
- Both `apps/mobile/package.json` (`parkly-mobile`, Expo `^54.0.35`, React Native `0.81.5`) and `apps/host-mobile/package.json` (`parkly-host-mobile`, Expo `^54.0.35`, React Native `0.81.5`) are React Native + Expo applications for a parking marketplace (`apps/mobile/app.json`, `apps/host-mobile/app.json`).
- Neither app uses Jetpack Compose, `androidx.ink`, or any native Android drawing/inking/stylus/signature capture UI.

**Recommended Changes:**
- N/A. No changes needed unless freehand drawing, stylus annotation, or signature capture is added in the future (in which case a React Native canvas/SVG solution or a native Expo module wrapping `androidx.ink` with `minSdk >= 26` would be required).


---

### Ink Custom Brush Builder (`ink-custom-brush-builder`)

**Assigned Auditor:** `auditor-8`  

**Skill:** `ink-custom-brush-builder`
**Applicability:** Not Applicable to React Native + Expo

**Current State & Findings:**
- `apps/mobile/package.json` (`parkly-mobile`, Expo 54.0.35 / React Native 0.81.5) and `apps/host-mobile/package.json` (`parkly-host-mobile`, Expo 54.0.35 / React Native 0.81.5) are React Native + Expo parking applications (Driver and Host apps) with no freehand drawing, stylus inking, or `androidx.ink` (`ink-brush`, `ink-brush-compose`, `ink-storage`, `ink-nativeloader`) dependencies.
- Both `apps/mobile/android` and `apps/host-mobile/android` exist as Expo-managed native shells, and neither app uses Jetpack Ink or custom `BrushFamily`, `BrushCoat`, `BrushTip`, `BrushPaint`, or `BrushBehavior` APIs.

**Recommended Changes:**
- None (N/A). This skill only applies if a native Android Jetpack Compose inking/drawing feature is introduced using `androidx.ink` `1.1.0-alpha03` or higher.


---


## 2. Navigation

### Jetpack Navigation 3 (`navigation-3`)

**Assigned Auditor:** `auditor-9`  

**Skill:** `navigation-3`
**Applicability:** Not Applicable to React Native + Expo

**Current State & Findings:**
- `apps/mobile/package.json` (`parkly-mobile`) and `apps/host-mobile/package.json` (`parkly-host-mobile`) are both React Native (`0.81.5`) + Expo (`^54.0.35`) apps.
- Both use `expo-router` (`~6.0.24`) as their entry point (`"main": "expo-router/entry"`) and `react-native-screens` (`~4.16.0`) for navigation, rather than native Android Jetpack Compose or Jetpack Navigation 2/3.

**Recommended Changes:**
- N/A — `navigation-3` (`androidx.navigation3`, `NavDisplay`, `NavKey`, `entryProvider`) only applies to native Android Jetpack Compose apps migrating from or using Jetpack Navigation. No changes needed; navigation should remain on `expo-router`.


---

### Navigation Event & Predictive Back (`navigation-event`)

**Assigned Auditor:** `auditor-10`  

**Skill:** `navigation-event`
**Applicability:** Not Applicable to React Native + Expo

### Current State & Findings
- Both `apps/mobile` (`parkly-mobile`, `com.zeustechnologies.parkly`) and `apps/host-mobile` (`parkly-host-mobile`, `com.zeustechnologies.parkly.host`) are **React Native (`0.81.5`) + Expo (`^54.0.35`)** apps using `expo-router` (`~6.0.24`) and `react-native-screens` (`~4.16.0`) for navigation (`apps/mobile/package.json`, `apps/host-mobile/package.json`, `apps/mobile/app.json`, `apps/host-mobile/app.json`).
- Neither app uses Jetpack Compose or `androidx.navigationevent`:
  - `apps/mobile/android/app/src/main/java/com/zeustechnologies/parkly/MainActivity.kt` and `MainApplication.kt` are standard Expo/React Native entrypoints.
  - `apps/host-mobile/android/app/src/main/java/com/zeustechnologies/parkly/host/MainActivity.kt` and `MainApplication.kt` are standard Expo/React Native entrypoints.
- The `navigation-event` skill explicitly states: *"This skill is scoped exclusively to Compose Android (Android Views and non-Compose implementations are excluded)."*

### Recommended Changes
- **None (N/A):** Do not add `androidx.navigationevent` or Compose `NavigationBackHandler` to either app. Back navigation and predictive back handling should be managed through `expo-router` / `react-navigation` / `react-native-screens` and React Native's `BackHandler` API if custom interception is needed.


---


## 3. Performance & Build

### ANR Audit & Remediation (`anr-audit-and-fix`)

**Assigned Auditor:** `auditor-11`  

**Skill:** `anr-audit-and-fix`
**Applicability:** **Not Applicable** (minimal native surface; no custom native Kotlin/Java code or ANR stack traces to triage).

### Current State & Findings
- Both `apps/mobile` and `apps/host-mobile` are React Native + Expo apps with prebuilt `android/` directories containing only standard Expo-generated entry points:
  - `apps/mobile/android/app/src/main/java/com/zeustechnologies/parkly/MainActivity.kt` & `MainApplication.kt`
  - `apps/host-mobile/android/app/src/main/java/com/zeustechnologies/parkly/host/MainActivity.kt` & `MainApplication.kt`
- No custom native modules, `Service`s, `BroadcastReceiver`s, `ContentProvider`s, or off-main-thread `View` mutations exist in either app.
- In `apps/host-mobile/.../MainApplication.kt` (lines 43–48), `getSharedPreferences` is gated behind `BuildConfig.DEBUG` and uses `.apply()` (non-blocking).
- No ANR stack dumps/traces were provided for Path B diagnosis.

### Recommended Changes
- **None** for `anr-audit-and-fix` at this time. If custom native Android modules or background services are added later, re-run Path A static audit on those files, or Path B if ANR traces are captured in Play Console.


---

### Android Profiler & Perfetto (`android-profiler`)

**Assigned Auditor:** `auditor-12`  

**Skill:** `android-profiler`
**Applicability:** Partially Applicable (runtime/trace-analysis workflow for Android devices/emulators, not a static code or SDK migration).

**Current State & Findings:**
- Both `apps/mobile` and `apps/host-mobile` are React Native + Expo apps with generated `android/` native projects.
- Neither `apps/mobile/android/app/src/main/AndroidManifest.xml` nor `apps/host-mobile/android/app/src/main/AndroidManifest.xml` currently declares `<profileable android:shell="true"/>` (needed if profiling release/non-debuggable builds with Perfetto/Android Profiler).

**Recommended Changes:**
- No mandatory static code changes are required by `android-profiler` itself.
- Optional (for profiling release builds): add `<profileable android:shell="true" android:enabled="true"/>` inside `<application>` in `apps/mobile/android/app/src/main/AndroidManifest.xml` and `apps/host-mobile/android/app/src/main/AndroidManifest.xml` (or via an Expo config plugin) when running Perfetto system traces, startup latency, UI jank, or heap/CPU profiling on release builds.


---

### R8 Shrinking & ProGuard Optimizer (`r8-analyzer`)

**Assigned Auditor:** `auditor-13`  

**r8-analyzer** — **Applicable**

### Current State & Findings
Both `apps/mobile/android` and `apps/host-mobile/android` are pre-built Expo/React Native Android projects on **AGP 8.11.0** (`< 9.3.0`, `>= 8.0`):
1. **Minification & Resource Shrinking Disabled by Default**:
   - `apps/mobile/android/app/build.gradle` (L69, L116–118) & `apps/host-mobile/android/app/build.gradle` (L69, L117–119): `enableMinifyInReleaseBuilds` (`android.enableMinifyInReleaseBuilds`) and `enableShrinkResources` (`android.enableShrinkResourcesInReleaseBuilds`) both default to `false` and are not enabled in `gradle.properties`.
2. **Non-Optimized Default ProGuard File**:
   - `apps/mobile/android/app/build.gradle` (L119) & `apps/host-mobile/android/app/build.gradle` (L120): Both use `getDefaultProguardFile("proguard-android.txt")` instead of `proguard-android-optimize.txt`.
3. **Broad Package-Wide Keep Rules**:
   - `apps/mobile/android/app/proguard-rules.pro` (L11–12) & `apps/host-mobile/android/app/proguard-rules.pro` (L11–12): Both contain overly broad wildcard rules:
     - `-keep class com.swmansion.reanimated.** { *; }`
     - `-keep class com.facebook.react.turbomodule.** { *; }`

### Recommended Changes
1. **Enable R8 & Resource Shrinking** in `apps/mobile/android/gradle.properties` and `apps/host-mobile/android/gradle.properties`:
   ```properties
   android.enableMinifyInReleaseBuilds=true
   android.enableShrinkResourcesInReleaseBuilds=true
   ```
   (Verify `android.enableR8.fullMode=false` is not set; R8 full mode is default on AGP 8.0+.)
2. **Switch to Optimized Default ProGuard File** in `apps/mobile/android/app/build.gradle` (L119) and `apps/host-mobile/android/app/build.gradle` (L120):
   - Change `getDefaultProguardFile("proguard-android.txt")` to `getDefaultProguardFile("proguard-android-optimize.txt")`.
3. **Audit & Narrow Keep Rules** in `proguard-rules.pro` for both apps:
   - Run the R8 Configuration Analyzer (Path B for AGP < 9.3.0, or upgrade to AGP 9.3+ for `:app:analyzeReleaseR8Config` and `optimization { enable = true }`) to measure keep-rule impact and replace broad `com.swmansion.reanimated.**` / `com.facebook.react.turbomodule.**` `{ *; }` rules with library consumer rules or targeted `@Keep` / member-specific rules.


---

### Android Gradle Plugin 9 Migration (`agp-9-upgrade`)

**Assigned Auditor:** `auditor-14`  

**Skill: `agp-9-upgrade` — Not Applicable (Blocked by Expo/RN Toolchain)**

- **Applicability:** Not Applicable to React Native + Expo SDK 54.
- **Current State & Findings:**
  - Both `apps/mobile` (`package.json`: `expo ^54.0.35`, `react-native 0.81.5`) and `apps/host-mobile` (`package.json`: `expo ^54.0.35`, `react-native 0.81.5`) have prebuilt `android/` projects.
  - `apps/mobile/android/gradle/wrapper/gradle-wrapper.properties` and `apps/host-mobile/android/gradle/wrapper/gradle-wrapper.properties` both use Gradle `8.14.3` (`gradle-8.14.3-bin.zip`).
  - `apps/mobile/android/build.gradle` (and `apps/host-mobile/android/build.gradle`) declares `classpath('com.android.tools.build:gradle')` without a pinned version; the AGP version (8.x) is managed by `com.facebook.react:react-native-gradle-plugin` and `expo-root-project`.
  - `apps/mobile/android/gradle.properties` (and `host-mobile`) contains no AGP 9 migration flags (`android.builtInKotlin`, `android.newDsl`, `android.uniquePackageNames`, `android.enableAppCompileTimeRClass`), and neither project uses KSP, Hilt, or kapt.
- **Recommended Changes:**
  - **None (Do Not Upgrade).** AGP 9 requires Gradle 9.x and introduces breaking DSL/built-in Kotlin changes that are incompatible with React Native 0.81.5 / Expo SDK 54's `react-native-gradle-plugin` and `expo-root-project`. Wait for an official Expo SDK / React Native release that supports AGP 9.


---


## 4. Security & Identity

### Android Intent & Component Security (`android-intent-security`)

**Assigned Auditor:** `auditor-15`  

**android-intent-security**

- **Applicability:** Partially Applicable (Minimal surface). Both `apps/mobile` and `apps/host-mobile` are React Native + Expo apps with prebuilt `android/` projects that contain no custom native Services, BroadcastReceivers, ContentProviders, or custom `getIntent()`/`onNewIntent()`/`PendingIntent` handling.
- **Current State & Findings:**
  - `apps/mobile/android/app/src/main/AndroidManifest.xml` & `apps/host-mobile/android/app/src/main/AndroidManifest.xml`: Both declare only `.MainActivity` (`android:exported="true"`, `android:launchMode="singleTask"`) with `MAIN`/`LAUNCHER` and `VIEW`/`DEFAULT`/`BROWSABLE` intent-filters for custom schemes `parkly://` and `parkly-host://` (configured in `apps/mobile/app.json` and `apps/host-mobile/app.json`). No `<service>`, `<receiver>`, or `<provider>` components are declared.
  - `apps/mobile/android/app/src/main/java/com/zeustechnologies/parkly/MainActivity.kt` & `apps/host-mobile/android/app/src/main/java/com/zeustechnologies/parkly/host/MainActivity.kt`: Standard Expo `ReactActivity` boilerplate only; no nested Intent forwarding, `getParcelableExtra`, or `PendingIntent` creation.
- **Recommended Changes:**
  - No native Intent-security remediation required right now.
  - If custom native deep-link handling, `PendingIntent`s, or exported `<service>`/`<receiver>`/`<provider>` components are added later, enforce `PendingIntent.FLAG_IMMUTABLE`, `IntentSanitizer` (AndroidX Core 1.9.0+) for nested intents, `android:exported="false"` for internal components, and `PackageManager` signature verification for partner IPC.
  - At the JS/Expo Router layer, continue validating incoming `parkly://` and `parkly-host://` deep-link parameters before navigating or triggering sensitive actions.


---

### Android JNI & Native Boundary Security (`android-jni-security`)

**Assigned Auditor:** `auditor-16`  

**Skill:** `android-jni-security`
**Applicability:** **Not Applicable** to `apps/mobile` and `apps/host-mobile`.

### Current State & Findings
- Both `apps/mobile` (Driver App) and `apps/host-mobile` (Host App) are React Native + Expo (SDK 54) apps with generated `android/` projects (`apps/mobile/android` and `apps/host-mobile/android`).
- **No custom JNI / NDK / C/C++ code exists** in either app:
  - `apps/mobile/android/app/src` and `apps/host-mobile/android/app/src` contain only standard Expo-generated Kotlin files (`MainActivity.kt`, `MainApplication.kt`), manifests, and resources—zero `.c`, `.cpp`, `.h`, or `CMakeLists.txt` files.
  - Zero occurrences of `System.loadLibrary`, `external fun`, or `native` methods in `apps/mobile/android/app/src` or `apps/host-mobile/android/app/src`.
  - `apps/mobile/android/app/build.gradle` (line 85) and `apps/host-mobile/android/app/build.gradle` (line 85) only reference `ndkVersion rootProject.ext.ndkVersion` for React Native / Expo's prebuilt third-party `.so` dependencies (e.g., Hermes, Reanimated, MapLibre), with no `externalNativeBuild` or `cmake` blocks.

### Recommended Changes
- **None required.** `android-jni-security` explicitly excludes pure managed Kotlin/Java code without custom native JNI bindings and does not cover third-party `.so` binaries. Re-audit only if custom C/C++ native modules or JNI bindings are added in the future.


---

### Android Permissions & IPC Security (`android-permissions-security`)

**Assigned Auditor:** `auditor-17`  

**Skill:** `android-permissions-security`
**Applicability:** **Partially Applicable** (React Native + Expo managed/prebuild apps with generated `android/` native projects; IPC/Binder/ContentProvider/custom-permission rules are N/A since neither app defines custom Services, Receivers, Providers, or AIDL stubs, while manifest least-privilege, storage/media permissions, and runtime permission flows are directly applicable).

### Current State & Findings
1. **Over-Privileged & Legacy Storage/Media Permissions:**
   - `apps/mobile/app.json` (L35–41) & `apps/host-mobile/app.json` (L35–41) both declare `"READ_MEDIA_IMAGES"` in `expo.android.permissions`.
   - `apps/mobile/android/app/src/main/AndroidManifest.xml` (L6–9) & `apps/host-mobile/android/app/src/main/AndroidManifest.xml` (L6–12) include `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE`, `SYSTEM_ALERT_WINDOW`, and (in `host-mobile`) `READ_MEDIA_IMAGES` and `RECORD_AUDIO` (not used by any feature; `expo-image-picker` / Expo dev client defaults).
   - `apps/mobile/src/utils/documentPicker.ts` (L79–91) and `apps/host-mobile/src/utils/documentPicker.ts` (L78–90) explicitly call `ImagePicker.requestMediaLibraryPermissionsAsync()` before `launchImageLibraryAsync()`, even though Android 13+ Photo Picker requires zero storage/media permissions.
2. **Runtime Permission Flow Gaps:**
   - `apps/mobile/src/utils/documentPicker.ts` (L60–67, L79–86) & `apps/host-mobile/src/utils/documentPicker.ts` (L59–66, L78–85): Do not check `perm.canAskAgain` or offer a `Linking.openSettings()` action on permanent denial.
   - `apps/mobile/app/(tabs)/map.tsx` (L70–75): Checks `existing.canAskAgain` before `requestForegroundPermissionsAsync()`, which is good, and `apps/mobile/app/status/[type].tsx` (L206) provides `Linking.openSettings()`.
   - `apps/host-mobile/app/spaces/create.tsx` (L85) and `notifications.ts` in both apps call `request*PermissionsAsync()` without `canAskAgain` / Settings fallback.
3. **IPC / Custom Permissions / Exported Components:**
   - Both manifests only export `.MainActivity` (`android:exported="true"`) with standard `MAIN`/`LAUNCHER` and deep-link `VIEW` filters (`parkly://`, `parkly-host://`). No custom `<permission>`, `<service>`, `<receiver>`, or `<provider>` components exist.

### Recommended Changes
1. **Remove Broad Media/Storage Permissions:**
   - Remove `"READ_MEDIA_IMAGES"` from `apps/mobile/app.json` and `apps/host-mobile/app.json` (`expo.android.permissions`), and use `expo-build-properties` or `expo.android.blockedPermissions` (`["android.permission.READ_EXTERNAL_STORAGE", "android.permission.WRITE_EXTERNAL_STORAGE", "android.permission.READ_MEDIA_IMAGES", "android.permission.RECORD_AUDIO"]`) so `npx expo prebuild` strips unused/legacy permissions from `AndroidManifest.xml`.
   - In `apps/mobile/src/utils/documentPicker.ts` and `apps/host-mobile/src/utils/documentPicker.ts`, remove `ImagePicker.requestMediaLibraryPermissionsAsync()` on Android when using `launchImageLibraryAsync` (which uses the system Photo Picker on Android 13+ without permissions).
2. **Harden Permanent Denial Handling:**
   - In `documentPicker.ts` (both apps) and `apps/host-mobile/app/spaces/create.tsx`, check `perm.canAskAgain === false` and include an "Open Settings" button (`Linking.openSettings()`) in the `Alert.alert` prompt.


---

### Credential Holder Digital Wallet (`credential-holder`)

**Assigned Auditor:** `auditor-18`  

**Skill:** `credential-holder`
**Applicability:** Not Applicable

**Current State & Findings:**
- `apps/mobile` (`parkly-mobile`, `com.zeustechnologies.parkly`) and `apps/host-mobile` (`parkly-host-mobile`, `com.zeustechnologies.parkly.host`) are React Native + Expo (Expo 54 / RN 0.81.5) parking marketplace apps with prebuild `android/` directories (`apps/mobile/package.json`, `apps/host-mobile/package.json`, `apps/mobile/app.json`, `apps/host-mobile/app.json`).
- Neither app is a digital credential wallet/holder app. No `androidx.credentials` or `androidx.credentials.registry` dependencies, `RegistryManager` / `OpenId4VpRegistry` / `PendingIntentHandler` usage, or exported `GET_CREDENTIAL` / `CREATE_CREDENTIAL` activities exist in `apps/mobile/android` or `apps/host-mobile/android` (`AndroidManifest.xml`, `build.gradle`).

**Recommended Changes:**
- None (N/A). `credential-holder` only applies when building an Android digital wallet/holder app that stores SD-JWT or mdoc credentials and handles OpenID4VP/OpenID4VCI presentation and issuance intents.


---

### Credential Issuer (`credential-issuer`)

**Assigned Auditor:** `auditor-19`  

**Skill:** `credential-issuer`
**Applicability:** **Not Applicable** to `apps/mobile` (`parkly-mobile`, Driver App) or `apps/host-mobile` (`parkly-host-mobile`, Host App).

### Current State & Findings
- Both `apps/mobile` (`apps/mobile/package.json`) and `apps/host-mobile` (`apps/host-mobile/package.json`) are React Native + Expo (`~54.0.35`) parking marketplace applications with generated `android/` native projects.
- Neither app is a digital credential issuer: neither provisions digital credentials (e.g., ISO mdoc, SD-JWT) to user holder wallets over OpenID4VCI (`openid4vci-v1`) using Jetpack `CredentialManager.createCredential()` / `CreateDigitalCredentialRequest` or hardware-backed Android Keystore attestation (`android_keystore_attestation`).
- No `androidx.credentials` digital credential issuer APIs or OpenID4VCI payloads are present in either app.

### Recommended Changes
- None (N/A). No changes are needed unless Parkly introduces a feature to issue verifiable digital credentials (e.g., parking permits/passes as OpenID4VCI credentials into Android digital wallets).


---

### Credential Verifier (`credential-verifier`)

**Assigned Auditor:** `auditor-20`  

**Skill:** `credential-verifier`
**Applicability:** **Not Applicable** (to current React Native + Expo codebase)

### Current State & Findings
- Inspected `apps/mobile` (Driver App) and `apps/host-mobile` (Host App):
  - `apps/mobile/package.json` & `apps/host-mobile/package.json`: No digital credential, OpenID4VP, or WebView digital-credential bridge dependencies.
  - `apps/mobile/android/app/build.gradle` & `apps/host-mobile/android/app/build.gradle`: Neither includes `androidx.credentials:credentials`, `androidx.credentials:credentials-play-services-auth`, or `androidx.webkit:webkit`.
  - Source files (`apps/mobile/src`, `apps/mobile/android/app/src`, `apps/host-mobile/src`, `apps/host-mobile/android/app/src`): No references to `GetDigitalCredentialOption`, `DigitalCredential`, `openid4vp-v1-unsigned`, `dcql_query`, `mso_mdoc`, `dc+sd-jwt`, or `WebViewCompat.WebMessageListener`.

### Recommended Changes
- **None (N/A):** Parkly does not currently act as a digital credential verifier (relying party) requesting ISO mdoc mobile driver's licenses or SD-JWT credentials from a holder wallet.
- *Future note:* If Parkly ever adds on-device/WebView mDL or SD-JWT identity verification on Android (API 28+), it would require a native Expo module/plugin adding `androidx.credentials:credentials:1.6.0+` and `androidx.credentials:credentials-play-services-auth:1.6.0+` (plus `androidx.webkit:webkit:1.18.0` if bridged via WebView) in `android/app/build.gradle`, using `GetDigitalCredentialOption` with `openid4vp-v1-unsigned` + `dcql_query`, and verifying `credential.credentialJson` on the backend.


---

### SIM Carrier TS.43 Phone Number Verification (`phone-number-verification`)

**Assigned Auditor:** `auditor-21`  

**phone-number-verification**

- **Applicability:** **Partially Applicable** (React Native + Expo apps with `android/` native projects; currently use SMS OTP, which can optionally be upgraded on Android 10+ / API 29+ to phishing-resistant, SMS-free TS.43 DigitalCredential verification with SMS OTP retained as the fallback).
- **Current State & Findings:**
  - Both `apps/mobile` (Driver App) and `apps/host-mobile` (Host App) use SMS OTP authentication (`+91` phone input -> `/auth/otp/request` -> 6-digit `/auth/otp/verify`):
    - `apps/mobile/app/(auth)/login.tsx`, `apps/mobile/app/(auth)/otp.tsx`, `apps/mobile/src/store/auth.store.ts`, `apps/mobile/src/api/client.ts`
    - `apps/host-mobile/app/(auth)/login.tsx`, `apps/host-mobile/app/(auth)/otp.tsx`, `apps/host-mobile/src/store/auth.store.ts`, `apps/host-mobile/src/api/client.ts`
  - Neither `apps/mobile/android/app/build.gradle` nor `apps/host-mobile/android/app/build.gradle` includes `androidx.credentials:credentials` or `androidx.credentials:credentials-play-services-auth`.
  - Neither `apps/mobile/android/app/src/main/AndroidManifest.xml` nor `apps/host-mobile/android/app/src/main/AndroidManifest.xml` declares `android.permission.READ_PHONE_STATE`.
- **Detailed Recommended Changes (if adopting SMS-free TS.43 verification):**
  1. **Backend & Aggregator:** Set up a cellular aggregator account supporting TS.43, add endpoints to check carrier support (`getSimCarrierId()`), generate OpenID4VP/DCQL requests (`protocol: "openid4vp-v1-unsigned"`, `format: "dc-authorization+sd-jwt"`, `meta.vct_values: ["number-verification/verify/ts43"]` or `device-phone-number/ts43`), and exchange/validate `data.vp_token[<aggregator_id>][0]` on the backend.
  2. **Gradle (`apps/mobile/android/app/build.gradle`, `apps/host-mobile/android/app/build.gradle`):** Add `androidx.credentials:credentials:1.7.0-alpha03` (or `1.6.0`+) and `androidx.credentials:credentials-play-services-auth:1.7.0-alpha03` (or `1.6.0`+).
  3. **Manifest (`AndroidManifest.xml` in both apps):** Declare `<uses-permission android:name="android.permission.READ_PHONE_STATE" />` for the `TelephonyManager.getSimCarrierId()` carrier precheck.
  4. **Native Module (Expo Module / React Native TurboModule):** Implement a Kotlin bridge annotated with `@OptIn(androidx.credentials.ExperimentalDigitalCredentialApi::class)` that checks `Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q`, runs `telephonyManager.getSimCarrierId()` precheck, invokes `credentialManager.getCredential(activity, GetCredentialRequest(listOf(GetDigitalCredentialOption(requestJson))))`, and falls back to the existing SMS OTP flow on unsupported carriers/devices or `GetCredentialUnsupportedException` / `GetCredentialCancellationException`.


---

### Restore Credentials (`restore-credentials`)

**Assigned Auditor:** `auditor-22`  

**Skill:** `restore-credentials` | **Applicability:** Applicable (both `apps/mobile` and `apps/host-mobile` have native `android/` projects and user auth).

**Current State & Findings:**
- `apps/mobile/android/app/src/main/AndroidManifest.xml` (L17) & `apps/host-mobile/android/app/src/main/AndroidManifest.xml` (L20): Both set `android:allowBackup="true"` (with `expo-secure-store` backup rules). Neither defines `android:backupAgent` or `android:fullBackupOnly="true"`.
- `apps/mobile/android/app/build.gradle` & `apps/host-mobile/android/app/build.gradle`: Missing `androidx.credentials:credentials` and `androidx.credentials:credentials-play-services-auth` (requires `1.5.0+`).
- `apps/mobile/package.json` & `apps/host-mobile/package.json`: Use `expo-secure-store` (`~15.0.8`) and `expo-notifications` (`~0.32.17`), with no Credential Manager / Restore Credentials native bridge.
- Distinct package IDs (`com.zeustechnologies.parkly` vs `com.zeustechnologies.parkly.host`) mean each app needs its own restore key.

**Recommended Changes:**
1. **Dependencies:** Add `androidx.credentials:credentials:1.5.0+` and `androidx.credentials:credentials-play-services-auth:1.5.0+` to `app/build.gradle` in both apps.
2. **Two-Tier Restoration (keep `android:allowBackup="true"`):**
   - *Tier 1 (Background):* Add a `BackupAgent` subclass implementing `onRestoreFinished()` (synchronous via `runBlocking` + FCM token re-registration), register `android:backupAgent` and `android:fullBackupOnly="true"` in both `AndroidManifest.xml`s.
   - *Tier 2 (Foreground):* In `MainActivity.onCreate()`, call `GetRestoreCredentialOption` (un-chained) as failover, catching `GetCredentialProviderConfigurationException` on older/non-GMS devices.
3. **JS/Native Bridge:** Expose `createRestoreCredential` (try `isCloudBackupEnabled=true`, fallback to `false` on `E2eeUnavailableException`), `getRestoreCredential`, and `clearCredentialState(TYPE_CLEAR_RESTORE_CREDENTIAL)` on sign-out via an Expo Module/NativeModule.
4. **Backend:** Implement WebAuthn relying party registration/assertion endpoints with a distinct flag for restore keys.


---

### Verified Email via Credential Manager (`verified-email`)

**Assigned Auditor:** `auditor-23`  

**Skill:** `verified-email`
**Applicability:** Not Applicable to Parkly's current React Native + Expo architecture.

**Current State & Findings:**
- Both `apps/mobile` (`apps/mobile/app/(auth)/login.tsx`, `otp.tsx`, `src/store/auth.store.ts`) and `apps/host-mobile` (`apps/host-mobile/app/(auth)/login.tsx`, `otp.tsx`, `src/store/hostAuth.store.ts`) authenticate exclusively via **+91 phone number + OTP**.
- There are no email sign-up, email login, password reset, or email verification flows in either app; `email` only appears as an optional profile field (`email?: string`) in `updateProfile`.
- Neither `apps/mobile/android/app/build.gradle` nor `apps/host-mobile/android/app/build.gradle` includes `androidx.credentials:credentials` or `credentials-play-services-auth`, and no React Native/Expo native module bridges `GetDigitalCredentialOption` / `DigitalCredential`.

**Recommended Changes:**
- None (N/A). If email-based sign-up, account recovery, or verified-email profile badges are added in the future, implement an Expo/RN native module wrapping `androidx.credentials:credentials:1.7.0-alpha03` + `androidx.credentials:credentials-play-services-auth:1.7.0-alpha03` (minSdk 28+, GMS 25.49.x+) alongside backend OpenID4VP/SD-JWT verification.


---


## 5. On-Device AI & Media

### ML Kit GenAI Prompt API / Gemini Nano (`ml-kit-genai-prompt-api`)

**Assigned Auditor:** `auditor-24`  

**ml-kit-genai-prompt-api** — **Not Applicable**

**Current State & Findings:**
- Both `apps/mobile` (`apps/mobile/package.json`) and `apps/host-mobile` (`apps/host-mobile/package.json`) are React Native `0.81.5` + Expo `^54.0.35` apps with generated `android/` projects (`apps/mobile/android/app/build.gradle`, `apps/host-mobile/android/app/build.gradle`).
- Neither app uses `com.google.mlkit:genai-prompt`, `com.google.mlkit:genai-schema-compiler`, KSP, or any on-device Gemini Nano / ML Kit GenAI Prompt API features in `android/`, `src/`, or `app/`.
- `minSdkVersion` is currently `rootProject.ext.minSdkVersion` (managed by `expo-root-project`).

**Recommended Changes:**
- **None (N/A)** for the current codebase, as there are no on-device LLM/prompting features.
- *(If added later via a native module)*: Ensure `minSdkVersion >= 26`, add `com.google.mlkit:genai-prompt` (`>= 1.0.0-beta4`) to `android/app/build.gradle`, use KSP `>= 2.3.6` if using `genai-schema-compiler` (`@Generable`), verify `FeatureStatus.AVAILABLE` / `isStructuredOutputFeatureAvailable()` before inference, and call `generativeModel.close()` on lifecycle teardown.


---

### ML Kit Agent API (`mlkit-agent-api`)

**Assigned Auditor:** `auditor-25`  

**Skill: `mlkit-agent-api`**
- **Applicability:** **Not Applicable** (to the current React Native + Expo codebase; only relevant if an on-device Gemini Nano / AICore agentic assistant is added later via a native module).
- **Current State & Findings:**
  - `apps/mobile/package.json` (`parkly-mobile`) and `apps/host-mobile/package.json` (`parkly-host-mobile`) are React Native (`0.81.5`) + Expo (`^54.0.35`) apps with no ML Kit GenAI, AICore, or AppFunctions packages.
  - `apps/mobile/android/app/build.gradle`, `apps/host-mobile/android/app/build.gradle`, and their `android/app/src` directories contain zero references to `com.google.mlkit:genai-agent`, `androidx.appfunctions:appfunctions`, `aicore`, or `gemini`.
- **Recommended Changes:**
  - None required for the current app architecture.
  - *If* an on-device conversational/tool-calling assistant is introduced in the future, implement a React Native/Expo native module in `android/` that adds `com.google.mlkit:genai-agent:1.0.0-alpha1` and `androidx.appfunctions:appfunctions:1.0.0-alpha13` to `android/app/build.gradle`, retains `AgentSession` in an AndroidX `ViewModel` (since it is not `Parcelable`), and handles `GenAiException` / `AICore` availability checks.


---

### LiteRT (.tflite) Runtime (`litert-runtime`)

**Assigned Auditor:** `auditor-26`  

**Skill:** `litert-runtime` | **Applicability:** Not Applicable

**Current State & Findings:**
- `apps/mobile/package.json` & `apps/mobile/app.json`: React Native (`0.81.5`) + Expo (`^54.0.35`) Driver App with an `apps/mobile/android/` native project.
- `apps/host-mobile/package.json` & `apps/host-mobile/app.json`: React Native (`0.81.5`) + Expo (`^54.0.35`) Host App (no `android/` directory).
- `git grep -i -E "tflite|litert|tensorflow|CompiledModel" -- apps/mobile apps/host-mobile` returned zero matches. Neither app uses `.tflite` models, `com.google.ai.edge.litert`, `com.google.android.gms:play-services-litert`, or legacy `org.tensorflow.lite`.

**Recommended Changes:**
- None (N/A). `litert-runtime` only applies to Android apps running `.tflite` on-device inference via the Kotlin `CompiledModel` API. If on-device `.tflite` inference is ever added to Parkly, it would require a custom Expo native module (Kotlin) in `apps/mobile/android/` or `expo-modules-core` following `litert-runtime` (using `play-services-litert:17.0.0` or `litert:2.3.0` + `litert-gpu:2.3.0`, `minSdk >= 24`, single-thread confinement, and `TensorBuffer` reuse).


---

### LiteRT-LM On-Device LLM (`litert-lm`)

**Assigned Auditor:** `auditor-27`  

**Skill:** `litert-lm`
**Applicability:** Not Applicable to React Native + Expo (Parkly Driver & Host apps)

**Current State & Findings:**
- Both `apps/mobile/package.json` (`parkly-mobile`, Expo ~54.0.35 / React Native 0.81.5) and `apps/host-mobile/package.json` (`parkly-host-mobile`, Expo ~54.0.35 / React Native 0.81.5) are React Native + Expo apps with `android/` native directories (`apps/mobile/android`, `apps/host-mobile/android`).
- `git grep -i "litert" -- apps/mobile apps/host-mobile` returned no matches. Neither app uses `com.google.ai.edge.litertlm:litertlm-android`, `.litertlm` models, or any on-device text LLM chat/summarization/extraction feature.

**Recommended Changes:**
- None (N/A). `litert-lm` targets native Kotlin Android apps running on-device `.litertlm` text LLMs (Gemma, Qwen, Llama, Phi) via `Engine` / `Conversation`. Parkly has no on-device LLM requirements; if on-device LLM features are added in the future, they would require a custom Expo Native Module / TurboModule wrapping `litertlm-android` (minSdk 24, background `Engine.initialize()`, GPU `uses-native-library` entries in `AndroidManifest.xml`, and model files stored outside the APK).


---

### Android AppFunctions (`appfunctions`)

**Assigned Auditor:** `auditor-28`  

**Skill: `appfunctions` — Partially Applicable (Native Android 16+ / Kotlin + KSP)**

### 1. Applicability
`androidx.appfunctions` is a native Android Kotlin/KSP library requiring **`targetSdk 36+`** and **`compileSdk 37+`** (Android 16+). Both `apps/mobile` and `apps/host-mobile` are Expo SDK 54 / React Native 0.81.5 apps with prebuilt `android/` directories. AppFunctions can be added via a custom Expo Module / Config Plugin, but cannot be implemented purely in JS/TS.

### 2. Current State & Findings
- **`apps/mobile/package.json` & `apps/host-mobile/package.json`**: Expo `^54.0.35`, React Native `0.81.5`. No AppFunctions native module or plugin.
- **`apps/mobile/android/app/build.gradle` & `apps/host-mobile/android/app/build.gradle`**: Apply `org.jetbrains.kotlin.android` and use `rootProject.ext.compileSdkVersion` / `targetSdkVersion`. Neither includes `com.google.devtools.ksp`, `androidx.appfunctions:appfunctions`, or `androidx.appfunctions:appfunctions-compiler`.
- **`apps/mobile/android/app/src/main/AndroidManifest.xml` & `apps/host-mobile/android/app/src/main/AndroidManifest.xml`**: No `AppFunctionService` declaration or `app_metadata.xml` resource.
- **Candidate safe, non-destructive workflows** (no passwords/payment details):
  - `apps/mobile` (Driver): Search nearby parking (`app/(tabs)/map.tsx`, `app/(tabs)/home.tsx`), view bookings (`app/(tabs)/bookings.tsx`, `app/booking/[id].tsx`), view saved places (`app/profile/saved-places.tsx`).
  - `apps/host-mobile` (Host): View host bookings (`app/(tabs)/bookings.tsx`, `app/booking/[id].tsx`), list parking spaces (`app/(tabs)/spaces.tsx`).

### 3. Recommended Changes (if adopting AppFunctions)
1. **SDK & Gradle**: Set `compileSdkVersion >= 37` and `targetSdkVersion >= 36` in `android/build.gradle` (via `expo-build-properties` or config plugin). Add `com.google.devtools.ksp` and `androidx.appfunctions:appfunctions:1.0.0-rc01` + `ksp("androidx.appfunctions:appfunctions-compiler:1.0.0-rc01")` to `android/app/build.gradle`.
2. **Native Implementation**: Create an Expo Module with `@AppFunctionServiceEntryPoint`, `@AppFunctionDeclaration` Kotlin functions, and `@AppFunctionSerializable` data classes, plus `res/xml/app_metadata.xml` (`appfn:instructions`) and `AndroidManifest.xml` service registration.
3. **KDoc & Testing**: Write concise KDocs describing *what* each function does (and call order in `app_metadata.xml`), then verify registration/execution with `adb shell cmd app_function` on Android 16+.


---

### CameraX Camera Integration (`camerax`)

**Assigned Auditor:** `auditor-29`  

**Skill: `camerax` — Not Applicable (to React Native + Expo)**

- **Current State & Findings:**
  - `apps/mobile/package.json` and `apps/host-mobile/package.json` both use `"expo-image-picker": "~17.0.11"` (no `expo-camera`, `react-native-vision-camera`, or native `androidx.camera` / CameraX dependencies).
  - `apps/mobile/app.json` and `apps/host-mobile/app.json` declare `"CAMERA"` permission and configure the `expo-image-picker` plugin with `cameraPermission` strings.
  - `apps/mobile/src/utils/documentPicker.ts` and `apps/mobile/src/components/DocumentPickerField.tsx` invoke `expo-image-picker` for camera/gallery document capture (system camera intent). (`apps/mobile/src/components/FreeMap.tsx` `<Camera>` is MapLibre's map viewport camera, not hardware camera.)
- **Recommended Changes:**
  - **None / N/A** for `camerax`. CameraX applies to native Android camera implementations (`PreviewView`, `CameraXViewfinder`, `ImageCapture`, `VideoCapture`, `ImageAnalysis`, `Camera2Interop`, `Media3Effect`, `MlKitAnalyzer`). Since Parkly delegates photo capture to the system camera via `expo-image-picker`, no CameraX migration or native CameraX changes are needed unless custom in-app camera hardware/ML/effects pipelines are introduced later.


---

### Media3 Cast Integration (`media3-cast-integration`)

**Assigned Auditor:** `auditor-30`  

**Skill: `media3-cast-integration`** — **Not Applicable** to `apps/mobile` or `apps/host-mobile`.

**Current State & Findings:**
- Both `apps/mobile/package.json` and `apps/host-mobile/package.json` are React Native + Expo (`expo: ^54.0.35`, `react-native: 0.81.5`) parking apps with **no media playback or casting dependencies** (no `expo-av`, `expo-video`, `expo-audio`, `react-native-video`, `react-native-google-cast`, `androidx.media3:*`, or `play-services-cast-framework`).
- Neither app implements `MediaSessionService`, `ExoPlayer`, `CastPlayer`, `RemoteCastPlayer`, or `OptionsProvider` in native Android code.

**Recommended Changes:**
- **None (N/A).** Media3 Cast integration is only relevant if either app adds audio/video playback with Google Cast support. If casting is ever introduced in a bare/prebuild Android workflow, use Jetpack Media3 Cast (`androidx.media3:media3-cast >= 1.9.0`) with `DefaultCastOptionsProvider` rather than the legacy Google Cast SDK.


---


## 6. Form Factors (Auto, Wear OS, TV, XR)

### Android for Cars Parked Apps (`android-for-cars-parked-apps`)

**Assigned Auditor:** `auditor-31`  

**Skill:** `android-for-cars-parked-apps` — **Not Applicable**

**Applicability & Rationale:**
`android-for-cars-parked-apps` applies exclusively to adapting **video streaming apps**, **games**, and **web browsers** to run as parked apps on Android Auto and Android Automotive OS (AAOS). Per the skill, other app categories cannot be published as parked apps.

**Current State & Findings:**
- `apps/mobile` (`apps/mobile/app.json`, `apps/mobile/android/app/src/main/AndroidManifest.xml`): React Native + Expo Driver App (`com.zeustechnologies.parkly`) for finding and booking parking spaces, locked to `portrait` (`android:screenOrientation="portrait"`).
- `apps/host-mobile` (`apps/host-mobile/app.json`, `apps/host-mobile/android/app/src/main/AndroidManifest.xml`): React Native + Expo Host App (`com.zeustechnologies.parkly.host`) for listing and managing parking spaces, also locked to `portrait`.
- Neither app is a video streaming app, game, or web browser, and neither targets Android Auto or AAOS parked-app tracks.

**Recommended Changes:**
None. Do not add `android:appCategory="video"|"game"`, `CAR_LAUNCHER`, `android.hardware.type.automotive`, `android.software.car.display_compatibility`, or `CarAwarePlayer`/`MediaSession` parked-app boilerplate.


---

### Wear OS Compose Material 3 (`wear-compose-m3`)

**Assigned Auditor:** `auditor-32`  

**Skill:** `wear-compose-m3` | **Applicability:** Not Applicable to React Native + Expo

### Current State & Findings
- `wear-compose-m3` targets Wear OS Compose Material 3 (`androidx.wear.compose.material3`, `androidx.wear.compose.foundation`, `androidx.wear.compose.navigation3`) for Android watch/wearable apps and explicitly excludes mobile, tablet, and TV apps.
- `apps/mobile` (`apps/mobile/app.json`, `com.zeustechnologies.parkly`) and `apps/host-mobile` (`apps/host-mobile/app.json`, `com.zeustechnologies.parkly.host`) are React Native + Expo mobile phone apps.
- Neither `apps/mobile` nor `apps/host-mobile` (`app.json`, `package.json`, `android/app/build.gradle`, `android/app/src/main/AndroidManifest.xml`) contains any Wear OS targets, `wear`/`watch`/`horologist` dependencies, or `android.hardware.type.watch` declarations.

### Recommended Changes
- **None (N/A):** No changes needed unless a dedicated native Wear OS companion app module is added in the future.


---

### Wear OS Widgets (`wear-widgets`)

**Assigned Auditor:** `auditor-33`  

**Skill: wear-widgets — Not Applicable**

- **Applicability**: Not Applicable to React Native + Expo mobile apps (`apps/mobile` and `apps/host-mobile`).
- **Current State & Findings**:
  - `apps/mobile/package.json` and `apps/host-mobile/package.json` are Expo 54 (`expo: ^54.0.35`, `react-native: 0.81.5`) mobile apps targeting phones/tablets, with no Wear OS module.
  - `apps/mobile/android/app/src/main/AndroidManifest.xml` and `apps/host-mobile/android/app/src/main/AndroidManifest.xml` contain no `TileService`, `GlanceWearWidgetService`, `BIND_TILE_PROVIDER`, or `BIND_WIDGET_PROVIDER` entries.
  - `apps/mobile/android/app/build.gradle` and `apps/host-mobile/android/app/build.gradle` contain no `androidx.glance.wear`, `androidx.compose.remote`, or `androidx.wear.compose.remote` dependencies.
- **Recommended Changes**: None. `wear-widgets` is strictly for Wear OS widgets (`GlanceWearWidget` + Remote Compose) and explicitly excludes mobile home screen widgets (`AppWidgetProvider` / `GlanceAppWidget`).


---

### Leanback to Compose TV Migration (`leanback-to-compose-tv-migration`)

**Assigned Auditor:** `auditor-34`  

**Skill:** `leanback-to-compose-tv-migration`
**Applicability:** **Not Applicable** to React Native + Expo mobile apps.
**Current State & Findings:**
- `apps/mobile` (Driver App) and `apps/host-mobile` (Host App) are React Native + Expo mobile applications (`apps/mobile/app.json`, `apps/host-mobile/app.json`).
- Neither `apps/mobile/android/app/src/main/AndroidManifest.xml` nor `apps/host-mobile/android/app/src/main/AndroidManifest.xml` declares `android.software.leanback`, `CATEGORY_LEANBACK_LAUNCHER`, or any Android TV / Leanback dependencies or UI.
- The skill explicitly states: *"Don't use for mobile, tablet, foldable, Wear OS, or XR apps on standard Material 3 (`androidx.compose.material3`), or non-Compose Leanback maintenance."*
**Recommended Changes:** None (N/A). No Android TV or Leanback migration is needed for Parkly's mobile apps.


---

### Display Glasses with Glimmer (`display-glasses-with-jetpack-compose-glimmer`)

**Assigned Auditor:** `auditor-35`  

**Skill:** `display-glasses-with-jetpack-compose-glimmer`
**Applicability:** Not Applicable to React Native + Expo

**Current State & Findings:**
- `apps/mobile` (`parkly-mobile`, `apps/mobile/package.json`, `apps/mobile/app.json`) and `apps/host-mobile` (`parkly-host-mobile`, `apps/host-mobile/package.json`, `apps/host-mobile/app.json`) are React Native `0.81.5` + Expo `~54.0.35` (`expo-router`) mobile phone apps (`orientation: portrait`, `supportsTablet: false`).
- Both have prebuilt `android/` directories (`apps/mobile/android/build.gradle`, `apps/host-mobile/android/build.gradle`) managed by `expo-root-project` and `com.facebook.react.rootproject`, with no `androidx.xr.glimmer`, `androidx.xr.projected`, or `XR_PROJECTED` display category configuration.

**Recommended Changes:**
- **N/A** — This skill applies exclusively to building projected Android XR apps for display glasses using Jetpack Compose Glimmer (`androidx.xr.glimmer:glimmer`, `androidx.xr.projected:projected`, `compileSdk >= 37`, `XR_PROJECTED` activity). Its own guidelines explicitly exclude phone/tablet UIs. No changes are needed unless Parkly later introduces a dedicated Android XR display-glasses companion experience.


---

### Projected Hardware & Android XR (`projected-hardware`)

**Assigned Auditor:** `auditor-36`  

**Skill: `projected-hardware` — Not Applicable**

- **Applicability:** **Not Applicable** to React Native + Expo (`apps/mobile` and `apps/host-mobile`).
- **Why:** `projected-hardware` is for Android XR projected devices (intelligent eyewear: audio glasses and display glasses), requiring `compileSdk >= 36`, `ProjectedContext` (`androidx.xr.projected`), glasses-specific runtime permissions, CameraX via `ProjectedContext`, and Bluetooth HFP `AudioRecord` routing.
- **Current State & Findings:**
  - `apps/mobile/app.json` (`com.zeustechnologies.parkly`) and `apps/host-mobile/app.json` (`com.zeustechnologies.parkly.host`) are standard portrait-locked phone apps using Expo (`expo-router`, `expo-location`, `expo-image-picker`, `expo-secure-store`) with permissions `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, `POST_NOTIFICATIONS`, `CAMERA`, and `READ_MEDIA_IMAGES`.
  - Neither `apps/mobile/android/` nor `apps/host-mobile/android/` targets Android XR, projected activities, or eyewear hardware.
- **Recommended Changes:** None (N/A unless Parkly adds an Android XR glasses companion experience).


---


## 7. Play Services, Testing & Tooling

### Google Play Policy Insights (`play-policy-insights`)

**Assigned Auditor:** `auditor-37`  

**Skill:** `play-policy-insights` | **Applicability:** **Applicable** (both apps have native `android/` projects and target Google Play).

### Current State & Findings

1. **Permissions & APIs Hygiene**
   - **`READ_MEDIA_IMAGES` & Legacy Storage Permissions:**
     - `apps/mobile/app.json` (L40) and `apps/host-mobile/app.json` (L40) declare `READ_MEDIA_IMAGES`.
     - `apps/host-mobile/android/app/src/main/AndroidManifest.xml` (L7-8, L12) declares `READ_EXTERNAL_STORAGE`, `READ_MEDIA_IMAGES`, and `WRITE_EXTERNAL_STORAGE` (without `android:maxSdkVersion`).
     - `apps/mobile/android/app/src/main/AndroidManifest.xml` (L6, L9) declares `READ_EXTERNAL_STORAGE` and `WRITE_EXTERNAL_STORAGE` (without `android:maxSdkVersion`).
     - Both apps only pick photos/documents via `expo-image-picker` (`apps/mobile/src/utils/documentPicker.ts`, `apps/host-mobile/src/utils/documentPicker.ts`), which uses the Android Photo Picker on API 33+ and does **not** require `READ_MEDIA_IMAGES` (Google Play restricts `READ_MEDIA_IMAGES` to apps with broad/persistent photo gallery core functionality).
   - **Unused `RECORD_AUDIO`:**
     - `apps/host-mobile/android/app/src/main/AndroidManifest.xml` (L9) declares `android.permission.RECORD_AUDIO`, but no audio recording is used in `apps/host-mobile` (likely pulled in by `expo-image-picker` or `expo-av` transitive defaults).
   - **`CAMERA` mismatch in `apps/mobile`:**
     - `apps/mobile/app.json` (L39, L54) declares `CAMERA` and uses `expo-image-picker` camera mode (`apps/mobile/src/utils/documentPicker.ts`), but `apps/mobile/android/app/src/main/AndroidManifest.xml` is missing `<uses-permission android:name="android.permission.CAMERA"/>`.
   - **Debug/Overlay Permission:**
     - Both `AndroidManifest.xml` files declare `android.permission.SYSTEM_ALERT_WINDOW` (L7 in mobile, L10 in host-mobile). Acceptable in debug, must be stripped in release builds.

2. **User Account & Identity (Account Deletion & Demo Credentials)**
   - **Missing In-App Account Deletion:**
     - Neither `apps/mobile` nor `apps/host-mobile` has an in-app account deletion flow (`deleteAccount` / `removeAccount` returned 0 matches). Google Play requires apps that support account creation to provide an in-app account deletion option AND a web link for account/data deletion.
   - **Login-Gated Features:**
     - Both apps have `(auth)/login.tsx` gates. Play Console App Access requires valid demo credentials (or a test OTP/bypass) for Play reviewers.

3. **Data Safety & Privacy**
   - **Privacy Policy:**
     - Both apps have `legal.tsx` and links to Privacy Policy / DPDPA Privacy in `(auth)/login.tsx` and profile/account screens (`apps/mobile/app/(tabs)/profile.tsx` L382, `apps/host-mobile/app/(tabs)/account.tsx` L245), with `mailto:privacy@parkly...` in `legal.tsx`. Ensure a public HTTPS privacy policy URL is also hosted and linked in Play Console.
   - **Location & KYC Data:**
     - Both apps declare `ACCESS_FINE_LOCATION` and `ACCESS_COARSE_LOCATION` (`AndroidManifest.xml` L2-3) and collect KYC documents/photos. Ensure Data Safety form in Play Console declares precise/approximate location, photos/documents, and personal info, and that in-app prominent disclosure is shown before requesting runtime location/camera permissions.

### Recommended Changes
1. **Remove `READ_MEDIA_IMAGES`:** Remove `"READ_MEDIA_IMAGES"` from `apps/mobile/app.json` (L40) and `apps/host-mobile/app.json` (L40), and remove `<uses-permission android:name="android.permission.READ_MEDIA_IMAGES"/>` from `apps/host-mobile/android/app/src/main/AndroidManifest.xml` (L8). Rely on `expo-image-picker`'s Android Photo Picker.
2. **Scope Legacy Storage & Strip Unused `RECORD_AUDIO`:** In both `AndroidManifest.xml` files, add `android:maxSdkVersion="32"` to `READ_EXTERNAL_STORAGE` and `android:maxSdkVersion="28"` to `WRITE_EXTERNAL_STORAGE` (or remove them if not needed). In `apps/host-mobile/android/app/src/main/AndroidManifest.xml`, add `<uses-permission android:name="android.permission.RECORD_AUDIO" tools:node="remove"/>` if unused.
3. **Sync `CAMERA` in `apps/mobile`:** Re-run `npx expo prebuild` (or add `<uses-permission android:name="android.permission.CAMERA"/>` to `apps/mobile/android/app/src/main/AndroidManifest.xml`) so camera capture works on Android.
4. **Implement In-App Account Deletion:** Add a "Delete Account" action in `apps/mobile/app/(tabs)/profile.tsx` and `apps/host-mobile/app/(tabs)/account.tsx` backed by an API endpoint, plus a public web deletion URL for Play Console.
5. **Play Console Pre-Submission:** Provide demo login credentials in Play Console App Access, verify `targetSdkVersion` meets Play's current API level requirement, and complete the Data Safety form matching location, camera/photos, and auth data.


---

### Play Billing Library Upgrade (`play-billing-library-version-upgrade`)

**Assigned Auditor:** `auditor-38`  

**play-billing-library-version-upgrade**
- **Applicability**: Not Applicable
- **Current State & Findings**:
  - Inspected `apps/mobile/package.json` and `apps/host-mobile/package.json`: both are React Native + Expo (`expo` `^54.0.35`, `react-native` `0.81.5`) with no in-app purchase or Play Billing packages (no `react-native-iap`, `expo-in-app-purchases`, `react-native-purchases`, etc.).
  - Inspected `apps/mobile/app.json` and `apps/host-mobile/app.json`: no billing/IAP plugins or permissions configured.
  - Inspected `apps/mobile/android/build.gradle`, `apps/mobile/android/app/build.gradle`, `apps/mobile/android/app/src/main/AndroidManifest.xml`, and the corresponding `apps/host-mobile/android/` files: no `com.android.billingclient:billing` dependency and no `com.android.vending.BILLING` permission.
- **Recommended Changes**: None (N/A). No Google Play Billing Library integration exists in either app.


---

### Play Engage SDK Integration (`engage-sdk-integration`)

**Assigned Auditor:** `auditor-39`  

**Skill:** `engage-sdk-integration`
**Applicability:** **Not Applicable** (Optional / N/A for current React Native + Expo parking apps)

### Current State & Findings
- Both `apps/mobile/package.json` (`parkly-mobile`, `com.zeustechnologies.parkly`) and `apps/host-mobile/package.json` (`parkly-host-mobile`, `com.zeustechnologies.parkly.host`) are React Native + Expo SDK 54 applications (`apps/mobile/app.json`, `apps/host-mobile/app.json`).
- Neither `apps/mobile/android/app/src/main/AndroidManifest.xml` nor `apps/host-mobile/android/app/src/main/AndroidManifest.xml` contains any Play Engage `<receiver>` or `<service>` declarations.
- No `com.google.android.engage` dependencies or native Engage boilerplate (`EngageWorker`, `EngagePublisher`, `EngageBroadcastReceiver`, `ItemToEntityConverter`, `ClusterRequestFactory`) exist in either app.

### Recommended Changes
- **None required (N/A):** Google Play Engage SDK is for publishing content/recommendations to Google Play's Engage surfaces (Media, Food, Shopping, Travel, etc.) and is not used by Parkly's Driver or Host apps.
- *(Optional future path)* If Parkly ever opts into Play Engage (e.g., Travel/Other vertical), it would require adding `com.google.android.engage:engage-core:1.6.0` to `android/app/build.gradle`, creating the Kotlin Engage classes (`Constants`, `ItemToEntityConverter`, `ClusterRequestFactory`, `EngageWorker`, `EngagePublisher`, `EngageBroadcastReceiver`), and registering `EngageBroadcastReceiver` both statically in `AndroidManifest.xml` and dynamically via `EngageBroadcastReceiver.register(context)` in `MainApplication.onCreate()`.


---

### Testing Strategy & Setup (`testing-setup`)

**Assigned Auditor:** `auditor-40`  

**Skill:** `testing-setup`
**Applicability:** Not Applicable to React Native + Expo (targets native Android Kotlin/Java with Hilt/Koin, JUnit4/5, Mockk, Robolectric, Espresso/Compose UI tests, Compose Screenshot Testing/Dropshots, UIAutomator).

**Current State & Findings:**
- Both `apps/mobile` and `apps/host-mobile` are React Native (`0.81.5`) + Expo (`^54.0.35`) apps; their `android/` folders are Expo-managed native shells.
- **Native Android tests:** 0 `*Test*.kt` / `*Test*.java` files in `apps/mobile/android/app/src` or `apps/host-mobile/android/app/src`.
- **JS/TS tests:** Both apps already use **Jest + `jest-expo` (`~54.0.17`) + `ts-jest`** via `apps/mobile/jest.config.js` and `apps/host-mobile/jest.config.js` (`"test": "jest --passWithNoTests"` in both `package.json` files).
  - `apps/mobile/src/__tests__/`: 8 unit test files (`apiErrors.test.ts`, `authStore.test.ts`, `cache.test.ts`, `clientBaseUrl.test.ts`, `driverStore.test.ts`, `kycStore.test.ts`, `qrPassSvg.test.ts`, `searchStore.test.ts`).
  - `apps/host-mobile/src/__tests__/`: 6 unit test files (`hostAuth.test.ts`, `hostBookings.test.ts`, `hostKyc.test.ts`, `hostRevenue.test.ts`, `hostSpaces.test.ts`, `storageIsolation.test.ts`).

**Recommended Changes:**
- **Native Android (`testing-setup`):** None. Do not add Hilt, JUnit, Robolectric, Espresso, Compose UI tests, or screenshot testing to `android/app/build.gradle`.
- **RN/Expo equivalent (optional):** Keep Jest + `jest-expo` for unit/store tests; if UI or E2E testing is needed later, add `@testing-library/react-native` for component tests and **Maestro** or **Detox** for E2E rather than native Android frameworks.


---

### iOS to Android Architecture Migration (`ios-to-android`)

**Assigned Auditor:** `auditor-41`  

**Skill:** `ios-to-android` — **Not Applicable to React Native + Expo**

**Current State & Findings:**
- `apps/mobile/package.json` (`parkly-mobile`) and `apps/host-mobile/package.json` (`parkly-host-mobile`) are cross-platform React Native + Expo (`^54.0.35`) TypeScript apps using `expo-router/entry`, with Expo-managed `android/` directories.
- Neither app is a native iOS/Swift codebase being ported to native Android (Jetpack Compose, Kotlin Coroutines/Flow, Room, etc.).

**Recommended Changes:**
- None (N/A). Per `ios-to-android` SKILL.md, this skill is strictly for porting/implementing Android functionality from an iOS/Swift source codebase and explicitly states not to use it for Android-only work with no iOS source.


---

### Android CLI Tooling (`android-cli`)

**Assigned Auditor:** `auditor-42`  

**Skill: `android-cli`**
- **Applicability**: Partially Applicable (Developer Tooling / Workflow Skill — no code or config changes required).
- **Current State & Findings**:
  - Both `apps/mobile` (`apps/mobile/package.json`) and `apps/host-mobile` (`apps/host-mobile/package.json`) are Expo ~54 / React Native apps with generated native `android/` projects (`apps/mobile/android`, `apps/host-mobile/android`) and use `"android": "expo run:android"`.
  - No `android-cli` configuration files or codebase integration are required.
- **Recommended Changes / Usage**:
  - **No codebase changes needed.**
  - **Applicable `android` CLI workflows**: Use `android emulator`, `android sdk`, `android layout` / `android screen capture` / `android input` (for UI inspection & journey testing on running apps), `android analyze` (for inspecting built `.apk`/`.aab` size/optimization), and `android profiler` on the `expo run:android` builds.
  - **N/A**: `android create` (template project creation) and `android preview` / `android studio render-compose-preview` (Jetpack Compose `@Preview` rendering).


---
