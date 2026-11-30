package com.zeustechnologies.parkly

import android.app.backup.BackupAgent
import android.app.backup.BackupDataInput
import android.app.backup.BackupDataOutput
import android.os.ParcelFileDescriptor
import android.util.Log
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking

/**
 * Tier 1 (Background) Restore Credentials agent.
 *
 * Paired with `android:allowBackup="true"` and `android:fullBackupOnly="true"` in
 * AndroidManifest.xml so Auto Backup remains intact while `onRestoreFinished()` executes
 * synchronous restore-credential retrieval and push-token refresh on device restore.
 */
class ParklyBackupAgent : BackupAgent() {

  override fun onBackup(
    oldState: ParcelFileDescriptor?,
    data: BackupDataOutput?,
    newState: ParcelFileDescriptor?,
  ) {
    // Auto Backup (android:fullBackupOnly="true") handles app data backup.
  }

  override fun onRestore(
    data: BackupDataInput?,
    appVersionCode: Int,
    newState: ParcelFileDescriptor?,
  ) {
    // Auto Backup (android:fullBackupOnly="true") handles app data restore.
  }

  override fun onRestoreFinished() {
    super.onRestoreFinished()
    val restoreManager = RestoreCredentialsManager(this)
    runBlocking(Dispatchers.IO) {
      try {
        restoreManager.attemptSilentRestoreFromConfiguredEndpoint()
        refreshPushTokenIfAvailable()
      } catch (e: Exception) {
        Log.w("ParklyBackupAgent", "Background restore hook failed gracefully", e)
      }
    }
  }

  private fun refreshPushTokenIfAvailable() {
    try {
      val messagingClass = Class.forName("com.google.firebase.messaging.FirebaseMessaging")
      val getInstanceMethod = messagingClass.getMethod("getInstance")
      val instance = getInstanceMethod.invoke(null) ?: return
      val tokenTask = messagingClass.getMethod("getToken").invoke(instance) ?: return
      val taskClass = Class.forName("com.google.android.gms.tasks.Task")
      val tasksClass = Class.forName("com.google.android.gms.tasks.Tasks")
      val awaitMethod = tasksClass.getMethod(
        "await",
        taskClass,
        java.lang.Long.TYPE,
        java.util.concurrent.TimeUnit::class.java,
      )
      val token = awaitMethod.invoke(null, tokenTask, 5L, java.util.concurrent.TimeUnit.SECONDS) as? String
      if (!token.isNullOrBlank()) {
        Log.d("ParklyBackupAgent", "Refreshed FCM token synchronously during restore (len=${token.length})")
      }
    } catch (_: Throwable) {
      // FirebaseMessaging or GMS Tasks unavailable / timed out gracefully
    }
  }
}
