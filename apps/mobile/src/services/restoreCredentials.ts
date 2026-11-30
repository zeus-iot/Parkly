import { NativeModules, Platform } from 'react-native';

interface NativeRestoreCredentialsModule {
  hasSyncedRestoreCredential(): Promise<boolean>;
  setRestoreChallengeEndpoint(url: string | null): Promise<boolean>;
  consumePendingRestoreAssertion(): Promise<string | null>;
  createRestoreCredential(requestJson: string, force: boolean): Promise<string | null>;
  getRestoreCredential(authenticationJson: string): Promise<string | null>;
  clearRestoreCredentialState(): Promise<boolean>;
}

function getNativeModule(): NativeRestoreCredentialsModule | null {
  if (Platform.OS !== 'android') return null;
  return (NativeModules?.['RestoreCredentialsModule'] as NativeRestoreCredentialsModule | undefined) ?? null;
}

export async function hasSyncedRestoreCredential(): Promise<boolean> {
  const mod = getNativeModule();
  if (!mod) return false;
  try {
    return await mod.hasSyncedRestoreCredential();
  } catch {
    return false;
  }
}

export async function setRestoreChallengeEndpoint(url: string | null): Promise<boolean> {
  const mod = getNativeModule();
  if (!mod) return false;
  try {
    return await mod.setRestoreChallengeEndpoint(url);
  } catch {
    return false;
  }
}

export async function consumePendingRestoreAssertion(): Promise<string | null> {
  const mod = getNativeModule();
  if (!mod) return null;
  try {
    return await mod.consumePendingRestoreAssertion();
  } catch {
    return null;
  }
}

export async function createRestoreCredential(
  requestJson: string,
  force = false,
): Promise<string | null> {
  const mod = getNativeModule();
  if (!mod) return null;
  try {
    return await mod.createRestoreCredential(requestJson, force);
  } catch {
    return null;
  }
}

export async function getRestoreCredential(authenticationJson: string): Promise<string | null> {
  const mod = getNativeModule();
  if (!mod) return null;
  try {
    return await mod.getRestoreCredential(authenticationJson);
  } catch {
    return null;
  }
}

/**
 * Dual-clears active credential session state and stored RestoreCredential on sign-out
 * or server-side session invalidation (HTTP 401).
 */
export async function clearRestoreCredentialState(): Promise<boolean> {
  const mod = getNativeModule();
  if (!mod) return false;
  try {
    return await mod.clearRestoreCredentialState();
  } catch {
    return false;
  }
}
