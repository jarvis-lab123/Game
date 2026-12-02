# Deployment & app packaging (all free)

## 1. Run the server (it holds accounts, scores and parties, so the app needs one reachable address)
| Option | Cost | Persistence | Notes |
|---|---|---|---|
| **Your PC / Raspberry Pi + Cloudflare Tunnel** (`cloudflared tunnel --url http://localhost:8787`) | free | yes (SQLite file in `data/`) | HTTPS address for phones; PC must be on. Recommended. |
| Same Wi-Fi only: `npm run build && npm start`, open `http://<PC-IP>:8787` on the phone | free | yes | no HTTPS ⇒ no "install" prompt in Chrome; the APK works (cleartext allowed). |
| Fly.io / Railway / Render with the `Dockerfile` | free tiers vary | **only with a volume at `/data`** | Render free has no disk: accounts reset on every redeploy. |
Set `ADMIN_TOKEN` (long random string) in production; without it `/admin` stays disabled.

## 2. The app
- **PWA (iPhone + Android + desktop):** open the site over HTTPS → *Install app* button (menu or home) / iOS: Share → Add to Home Screen. Manifest, icons (192/512/maskable), standalone display, offline app shell via `sw.js`. The API is never cached (scores always come from the server); offline shows a banner.
- **Android APK:** `android/build.sh` (same no-Android-Studio toolchain as `android-schach`). `SERVER_URL=https://… ./build.sh` bakes in the default address; the app also asks for it on first start or when the server is unreachable and remembers it. WebView keeps `localStorage`, so the login survives restarts. Sideload the signed `Tiefgang.apk`; CI workflow `tiefgang-android.yml` builds it as an artifact (set repo variable `TIEFGANG_SERVER_URL` or pass it when dispatching). Play-Store release needs your own signing key (the bundled debug key is `android/tiefgang.keystore`).
- **iOS native app:** not built (needs a Mac + Apple developer account, which costs money); use the PWA.
- Verified here: APK compiles, aligns and `apksigner verify` passes. **Not run on a device or emulator** (none available in this environment).
