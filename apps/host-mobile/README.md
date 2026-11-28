# Parkly Host Mobile App (`apps/host-mobile`)

> **Stack**: Expo SDK 54 · React Native `0.81.5` · React `19.1.0` · Expo Router v6 · Zustand

Dedicated partner mobile app for Parkly hosts (homeowners, apartment societies, and commercial lot operators) to verify arriving drivers via Gate PIN / QR, manage private/commercial parking bays, upload Host KYC & plot photos, and request revenue payouts.

---

## Running Locally & Building Native Android

```bash
# 1. Install dependencies (from repo root or inside apps/host-mobile)
npm --prefix apps/host-mobile ci --no-audit --no-fund

# 2. Typecheck & run Jest unit/integration tests
npx --prefix apps/host-mobile tsc --noEmit
npm --prefix apps/host-mobile test

# 3. Bundle Android JS/assets
cd apps/host-mobile
npx expo export --platform android

# 4. Generate native Android project & build Debug APK (com.zeustechnologies.parkly.host)
npx expo prebuild --platform android --clean
cd android
./gradlew assembleDebug
```

---

## Storage & Auth Isolation

- **Native Package ID**: `com.zeustechnologies.parkly.host` · Deep-link scheme: `parkly-host://` (installs side-by-side with Driver app `com.zeustechnologies.parkly`).
- **Isolated Storage**: Uses `host_access_token` / `host_refresh_token` in SecureStore, `@parkly_host_sec/` on Expo Web, and `@parkly_host_cache/` in AsyncStorage.
- **Role Upgrade Flow**: Drivers signing in for the first time are guided through `/(auth)/onboarding` (`POST /auth/become-host`), which mints fresh `host`-role JWT tokens before entering the Host Command dashboard.
