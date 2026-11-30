package com.zeustechnologies.parkly.host

import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

class RestoreCredentialsModule(
  reactContext: ReactApplicationContext,
) : ReactContextBaseJavaModule(reactContext) {

  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
  private val manager by lazy { RestoreCredentialsManager(reactApplicationContext) }

  override fun getName(): String = "RestoreCredentialsModule"

  override fun invalidate() {
    scope.cancel()
    super.invalidate()
  }

  @ReactMethod
  fun hasSyncedRestoreCredential(promise: Promise) {
    scope.launch {
      try {
        promise.resolve(manager.hasSyncedRestoreCredential())
      } catch (e: Exception) {
        promise.reject("RESTORE_CREDENTIAL_STATUS_ERROR", e.message, e)
      }
    }
  }

  @ReactMethod
  fun setRestoreChallengeEndpoint(url: String?, promise: Promise) {
    scope.launch {
      try {
        manager.saveRestoreAssertionEndpoint(url)
        promise.resolve(true)
      } catch (e: Exception) {
        promise.reject("RESTORE_CREDENTIAL_CONFIG_ERROR", e.message, e)
      }
    }
  }

  @ReactMethod
  fun consumePendingRestoreAssertion(promise: Promise) {
    scope.launch {
      try {
        promise.resolve(manager.consumePendingRestoreAssertion())
      } catch (e: Exception) {
        promise.reject("RESTORE_CREDENTIAL_ASSERTION_ERROR", e.message, e)
      }
    }
  }

  @ReactMethod
  fun createRestoreCredential(requestJson: String, force: Boolean, promise: Promise) {
    scope.launch {
      try {
        val activityOrContext = reactApplicationContext.currentActivity ?: reactApplicationContext
        val scopedManager = RestoreCredentialsManager(activityOrContext)
        val result = scopedManager.createRestoreKey(requestJson, force)
        promise.resolve(result)
      } catch (e: Exception) {
        promise.reject("RESTORE_CREDENTIAL_CREATE_ERROR", e.message, e)
      }
    }
  }

  @ReactMethod
  fun getRestoreCredential(authenticationJson: String, promise: Promise) {
    scope.launch {
      try {
        val activityOrContext = reactApplicationContext.currentActivity ?: reactApplicationContext
        val scopedManager = RestoreCredentialsManager(activityOrContext)
        val result = scopedManager.getRestoreKey(authenticationJson)
        promise.resolve(result)
      } catch (e: Exception) {
        promise.reject("RESTORE_CREDENTIAL_GET_ERROR", e.message, e)
      }
    }
  }

  @ReactMethod
  fun clearRestoreCredentialState(promise: Promise) {
    scope.launch {
      try {
        val cleared = manager.clearRestoreKey()
        promise.resolve(cleared)
      } catch (e: Exception) {
        promise.reject("RESTORE_CREDENTIAL_CLEAR_ERROR", e.message, e)
      }
    }
  }
}
