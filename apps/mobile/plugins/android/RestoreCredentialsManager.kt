package com.zeustechnologies.parkly

import android.content.Context
import android.util.Log
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CreateRestoreCredentialRequest
import androidx.credentials.CreateRestoreCredentialResponse
import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetRestoreCredentialOption
import androidx.credentials.RestoreCredential
import androidx.credentials.exceptions.ClearCredentialException
import androidx.credentials.exceptions.CreateCredentialException
import androidx.credentials.exceptions.CreateCredentialProviderConfigurationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.GetCredentialProviderConfigurationException
import androidx.credentials.exceptions.NoCredentialException
import androidx.credentials.exceptions.restorecredential.CreateRestoreCredentialDomException
import androidx.credentials.exceptions.restorecredential.E2eeUnavailableException
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/**
 * Client-side manager for Android Credential Manager Restore Credentials.
 *
 * Sync state is persisted strictly inside [Context.getNoBackupFilesDir] so Auto Backup
 * and device-to-device transfer never copy an old device's `has_synced_restore_credential`
 * flag onto a restored device.
 */
class RestoreCredentialsManager(private val context: Context) {

  private val credentialManager: CredentialManager by lazy {
    CredentialManager.create(context)
  }

  private val syncFlagFile: File
    get() = File(context.noBackupFilesDir, SYNC_FLAG_FILENAME)

  private val pendingAssertionFile: File
    get() = File(context.noBackupFilesDir, PENDING_ASSERTION_FILENAME)

  private val configPrefs by lazy {
    context.getSharedPreferences(CONFIG_PREFS_NAME, Context.MODE_PRIVATE)
  }

  fun hasSyncedRestoreCredential(): Boolean = syncFlagFile.exists()

  fun markRestoreCredentialSynced() {
    runCatching {
      syncFlagFile.parentFile?.mkdirs()
      syncFlagFile.writeText(System.currentTimeMillis().toString())
    }
  }

  fun clearLocalSyncMarker() {
    runCatching {
      if (syncFlagFile.exists()) syncFlagFile.delete()
      if (pendingAssertionFile.exists()) pendingAssertionFile.delete()
    }
  }

  private fun isAllowedChallengeUrl(rawUrl: String): Boolean {
    return try {
      val parsed = URL(rawUrl)
      val protocol = parsed.protocol?.lowercase()
      val host = parsed.host
      if (host.isNullOrBlank()) return false
      when (protocol) {
        "https" -> true
        "http" -> BuildConfig.DEBUG
        else -> false
      }
    } catch (_: Exception) {
      false
    }
  }

  fun saveRestoreAssertionEndpoint(url: String?) {
    val trimmed = url?.trim()
    configPrefs.edit().apply {
      if (trimmed.isNullOrEmpty() || !isAllowedChallengeUrl(trimmed)) {
        remove(KEY_RESTORE_CHALLENGE_URL)
      } else {
        putString(KEY_RESTORE_CHALLENGE_URL, trimmed)
      }
    }.apply()
  }

  fun getRestoreAssertionEndpoint(): String? =
    configPrefs.getString(KEY_RESTORE_CHALLENGE_URL, null)?.takeIf { isAllowedChallengeUrl(it) }

  fun savePendingRestoreAssertion(assertionJson: String) {
    runCatching {
      pendingAssertionFile.parentFile?.mkdirs()
      pendingAssertionFile.writeText(assertionJson)
    }
  }

  fun consumePendingRestoreAssertion(): String? {
    return runCatching {
      if (!pendingAssertionFile.exists()) return null
      val content = pendingAssertionFile.readText()
      pendingAssertionFile.delete()
      content.takeIf { it.isNotBlank() }
    }.getOrNull()
  }

  fun peekPendingRestoreAssertion(): String? {
    return runCatching {
      if (!pendingAssertionFile.exists()) return null
      pendingAssertionFile.readText().takeIf { it.isNotBlank() }
    }.getOrNull()
  }

  /**
   * Creates a Restore Credential with cloud backup enabled first, falling back to
   * local device-to-device (D2D) restore if [E2eeUnavailableException] is thrown.
   */
  suspend fun createRestoreKey(requestJson: String, force: Boolean = false): String? {
    if (requestJson.isBlank()) {
      Log.w(TAG, "createRestoreKey skipped: empty requestJson")
      return null
    }
    if (!force && hasSyncedRestoreCredential()) {
      Log.d(TAG, "Restore credential already synced on this device")
      return null
    }

    return try {
      val response = try {
        credentialManager.createCredential(
          context,
          CreateRestoreCredentialRequest(requestJson),
        )
      } catch (e: E2eeUnavailableException) {
        Log.i(TAG, "Cloud E2EE unavailable; falling back to local D2D restore credential", e)
        credentialManager.createCredential(
          context,
          CreateRestoreCredentialRequest(requestJson, isCloudBackupEnabled = false),
        )
      }

      val regJson = (response as? CreateRestoreCredentialResponse)?.responseJson
      if (!regJson.isNullOrBlank()) {
        markRestoreCredentialSynced()
      }
      regJson
    } catch (e: CreateCredentialProviderConfigurationException) {
      Log.i(TAG, "Credential Manager provider unavailable on this device", e)
      null
    } catch (e: CreateRestoreCredentialDomException) {
      Log.w(TAG, "Invalid WebAuthn creation options for restore credential", e)
      null
    } catch (e: IllegalArgumentException) {
      Log.w(TAG, "Malformed restore credential creation JSON", e)
      null
    } catch (e: CreateCredentialException) {
      Log.w(TAG, "Failed to create restore credential", e)
      null
    }
  }

  /**
   * Retrieves a transferred [RestoreCredential] using an un-chained [GetRestoreCredentialOption].
   */
  suspend fun getRestoreKey(authenticationJson: String): String? {
    if (authenticationJson.isBlank()) return null

    val option = GetRestoreCredentialOption(authenticationJson)
    val getRequest = GetCredentialRequest(listOf(option))

    return try {
      val response = credentialManager.getCredential(context, getRequest)
      val credential = response.credential
      if (credential is RestoreCredential) {
        val assertionJson = credential.authenticationResponseJson
        savePendingRestoreAssertion(assertionJson)
        assertionJson
      } else {
        null
      }
    } catch (e: NoCredentialException) {
      Log.d(TAG, "No restore credential present on this device", e)
      null
    } catch (e: GetCredentialProviderConfigurationException) {
      Log.i(TAG, "Restore credential provider unavailable on this device", e)
      null
    } catch (e: IllegalArgumentException) {
      Log.w(TAG, "Malformed restore credential request JSON", e)
      null
    } catch (e: GetCredentialException) {
      Log.w(TAG, "Failed to retrieve restore credential", e)
      null
    }
  }

  /**
   * Attempts silent restore retrieval using a configured server challenge endpoint
   * (used by Tier 1 BackupAgent.onRestoreFinished and Tier 2 MainActivity.onCreate).
   */
  suspend fun attemptSilentRestoreFromConfiguredEndpoint(): String? {
    val challengeUrl = getRestoreAssertionEndpoint() ?: return null
    val challengeJson = fetchChallengeJson(challengeUrl) ?: return null
    return getRestoreKey(challengeJson)
  }

  /**
   * Dual-clears both active credential provider state and the stored RestoreCredential,
   * and deletes the local non-backed-up sync marker.
   */
  suspend fun clearRestoreKey(): Boolean {
    var cleared = true
    try {
      credentialManager.clearCredentialState(ClearCredentialStateRequest())
    } catch (e: ClearCredentialException) {
      Log.w(TAG, "Failed clearing default credential state", e)
      cleared = false
    } catch (e: Exception) {
      Log.w(TAG, "Unexpected error clearing default credential state", e)
      cleared = false
    }

    try {
      credentialManager.clearCredentialState(
        ClearCredentialStateRequest(ClearCredentialStateRequest.TYPE_CLEAR_RESTORE_CREDENTIAL),
      )
    } catch (e: ClearCredentialException) {
      Log.w(TAG, "Failed clearing restore credential state", e)
      cleared = false
    } catch (e: Exception) {
      Log.w(TAG, "Unexpected error clearing restore credential state", e)
      cleared = false
    }

    clearLocalSyncMarker()
    return cleared
  }

  private fun fetchChallengeJson(endpointUrl: String): String? {
    if (!isAllowedChallengeUrl(endpointUrl)) return null
    return try {
      val connection = (URL(endpointUrl).openConnection() as HttpURLConnection).apply {
        requestMethod = "GET"
        instanceFollowRedirects = false
        connectTimeout = 4000
        readTimeout = 4000
        setRequestProperty("Accept", "application/json")
      }
      try {
        if (connection.responseCode in 200..299) {
          connection.inputStream.bufferedReader().use { it.readText() }
        } else {
          null
        }
      } finally {
        connection.disconnect()
      }
    } catch (e: Exception) {
      Log.d(TAG, "Unable to fetch restore challenge from $endpointUrl", e)
      null
    }
  }

  companion object {
    private const val TAG = "ParklyRestoreCreds"
    private const val SYNC_FLAG_FILENAME = "has_synced_restore_credential"
    private const val PENDING_ASSERTION_FILENAME = "pending_restore_assertion.json"
    private const val CONFIG_PREFS_NAME = "parkly_restore_config"
    private const val KEY_RESTORE_CHALLENGE_URL = "restore_challenge_url"
  }
}
