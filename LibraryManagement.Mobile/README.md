# Greenleaf Library – mobile app

React Native (Expo, TypeScript) client for the existing ASP.NET Core Library Management API.
It uses the same API, database and accounts as the React web app; nothing here has its own backend.

- Navigation: Expo Router (`src/app`) – `(auth)` login / register / forgot password, `(tabs)` Home / Explore / My books / Favorites / Profile, `book/[id]`
- Server state: TanStack Query · App state: Zustand · HTTP: Axios · Token storage: Expo SecureStore
- Design system: `src/constants/theme.ts` (cream + forest-green palette, Playfair Display headings, radii, shadows)

## Structure

```
src/
  app/            routes (auth, tabs, book details)
  components/     BookCard, FeaturedBookCard, BookShelf, CategoryChip, SearchBar, SectionHeader,
                  AvailabilityBadge, FavoriteButton, LoanCard, FilterSheet, Button, TextField, state views...
  services/       api.ts (Axios instance) + authService, bookService, borrowingService, userService
  hooks/          use-books (infinite catalog), use-shelf (Home rows), use-loans, use-favorite-books
  store/          authStore (session + SecureStore), favoritesStore (on-device favorites)
  types/ utils/ constants/
```

Home content comes from the real API: "Featured pick" is chosen from the available books and changes daily,
"Available now" is `availableOnly`, "New arrivals" is `sort=newest`. There is no popularity or recommendation data.
Favorites are saved on the device per user (the API has no favorites feature) and do not sync.

## Run it

1. Start the API (`LibraryManagement/LibraryManagement`, `dotnet run` – listens on `http://localhost:5154`).
2. `cd LibraryManagement.Mobile`, then `npm install`.
3. Copy `.env.example` to `.env` and set `EXPO_PUBLIC_API_URL` (see below).
4. `npx expo start`, then press `a` for an Android emulator, or scan the QR code with Expo Go.

### Connecting to the API

`localhost` on a phone or emulator means the phone itself, not your PC.

| Where the app runs | `EXPO_PUBLIC_API_URL` |
|---|---|
| Android emulator | `http://10.0.2.2:5154/api` (also the default when the variable is unset) |
| Physical Android phone, same Wi-Fi | `http://<your PC's LAN IP>:5154/api`, e.g. `http://192.168.1.25:5154/api` |
| Production | `https://<your deployed API>/api` |

For a physical phone:
1. Find the PC's IP with `ipconfig` (IPv4 address of the Wi-Fi adapter).
2. Make the API listen on all interfaces, e.g. `dotnet run --no-launch-profile --urls http://0.0.0.0:5154`.
3. Allow inbound TCP 5154 in Windows Firewall (private network).
4. Put the phone on the same Wi-Fi and use the URL above. Open `http://<ip>:5154/api/categories` in the phone's browser first to check it is reachable.

CORS does not apply to native apps, so no CORS change is needed. Plain `http://` is fine for development
(Expo Go / dev builds allow it). **Release builds block cleartext HTTP on Android, so a production APK must
use an `https://` API URL.**

## Sign-in notes

- Email + password sign-in and registration use the API's existing `/auth/login` and `/auth/register`.
- The API allows two signed-in devices per account. A third sign-in shows a list of devices; picking one signs
  it out and finishes the sign-in on this phone.
- Not included yet: Google sign-in (the API only accepts Google tokens issued for the web client ID) and
  favorites (the API has no favorites feature).

## Checks

```
npx tsc --noEmit      # type-check
npx expo lint
npx expo-doctor
```

## Build an Android APK

With EAS Build (cloud, needs a free Expo account):

```
npm install -g eas-cli
eas login
eas build:configure                        # once; creates eas.json
eas build --platform android --profile preview
```

In `eas.json` set the `preview` profile to `"android": { "buildType": "apk" }` and put the production URL in
its `env` as `EXPO_PUBLIC_API_URL`. EAS prints a download link for the `.apk`.

Locally (needs Android Studio / the Android SDK and a JDK):

```
npx expo prebuild --platform android
cd android && gradlew assembleRelease      # APK in android/app/build/outputs/apk/release/
```

A Play Store build uses `--profile production` (an `.aab`) and a signing key managed by EAS.
