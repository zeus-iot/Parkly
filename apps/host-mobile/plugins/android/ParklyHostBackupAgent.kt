package com.zeustechnologies.parkly.host

import android.app.backup.BackupAgent
import android.app.backup.BackupDataInput
import android.app.backup.BackupDataOutput
import android.os.ParcelFileDescriptor
import android.util.Log
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking

class ParklyHostBackupAgent : BackupAgent() {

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
        Log.w("ParklyHostBackupAgent", "Background host restore hook failed gracefully", e)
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
        Log.d("ParklyHostBackupAgent", "Refreshed FCM token synchronously during host restore (len=${token.length})")
      }
    } catch (_: Throwable) {
      // Optional dependency or GMS unavailable
    }
  }
}
