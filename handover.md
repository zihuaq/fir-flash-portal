# Fir & Flash handover

24 December 2026. Final deployment uses **GitHub Pages** for static frontends and **Supabase** for the internet backend. Tailscale Funnel and Tailscale Serve are retired from the deployment plan.

The Mac remains the primary photo gallery and print station. The iPad connects over any Wi-Fi or 5G network through GitHub Pages and Supabase without installing a VPN app or a custom certificate.

## Current branches and live deployment

- **Active code branch:** `develop` on `zihuaq/photobooth-web` (includes `origin/feat/booth-integrations` merged with `fix/ipad-remote-supabase`).
- **Live GitHub Pages repo:** `EricsG95/fir-flash-portal` (`main`), serving:
  - Landing page: `https://ericsg95.github.io/fir-flash-portal/`
  - Remote Photo Booth and Cloud iPad Kiosk: `https://ericsg95.github.io/fir-flash-portal/booth/`
  - Guest Download and Committee Portal: `https://ericsg95.github.io/fir-flash-portal/portal/`
- **Live Supabase project:** `txoepibuojueyjvenudx` (`https://txoepibuojueyjvenudx.supabase.co`).
  - Applied migrations: `booth_initial`, `committee_pin`, `remote_booth`, `harden_remote_booth` (consolidated in `supabase/migrations/20261224000200_remote_booth.sql` for fresh installs).
  - Active Edge Function: `booth` v2 (`verify_jwt: false`, per-action credential checks).
  - Vault secrets seeded (`booth_project_url`, `booth_event`, `booth_origins`, `booth_sync_secret`, `booth_cleanup_secret`).
  - Hourly `pg_cron` cleanup job scheduled; Security Advisor and Performance Advisor both report 0 warnings and 0 errors.
- **Original `zihuaq` live stack untouched:** `zihuaq/fir-flash-portal` `main` and Supabase project `qzddkztyttpdzjqyjbfd` were not modified. Portal fixes for `zihuaq/fir-flash-portal` live on branch `fix/portal-supabase-hosting`.

## Start the booth on the Mac

Local `.env.cloud` (mode `600`, gitignored) is configured in the project root for `txoepibuojueyjvenudx` and `https://ericsg95.github.io/fir-flash-portal/`.

1. Install dependencies once with `npm ci`.
2. Start the Mac server with `npm run serve`.
3. Open `http://127.0.0.1:4200/gallery` in Chrome on the Mac. Confirm **Committee inbox connected**.
4. In **QR Connection**, select **Cloud · Internet (Supabase)** and click **Pair iPad**.
5. Scan the iPad QR code on any Wi-Fi or 5G network. Captured photos arrive in the Mac gallery automatically within 5 seconds.
6. To enable committee photo uploads at `/portal/`, open `http://127.0.0.1:4200/`, open **Operator Settings**, go to **Cloud & Sharing**, enable uploads, and set a four-digit PIN. Disable uploads after the event. Guests scanning a Download QR never need a PIN.

Note on Node versions. System Node on this Mac is `v24.4.1`. `npm run serve` runs the existing `dist/booth/browser/` bundle on `v24.4.1`, but `npm run build` requires Node `24.15.0` or newer. Run `brew upgrade node` before rebuilding locally.

## Key fixes completed

- **iPad Safari compatibility.** Added polyfills in `src/compat.ts` for `AbortSignal.timeout`, `AbortSignal.any`, and `randomId()`, guarded `sessionStorage` and `localStorage` access, switched `compose()` in `src/photos.ts` to standard `<canvas>` with 5 MiB caps and memory release, and fixed `#kiosk` reloads and `401` token eviction.
- **Persistent Mac pairing.** Active pairing persists atomically in `.booth-state/pair.json` across Mac server restarts and mirrors to `public.booth_pair` in Cloud mode. Cloud pair, unpair, and guest-sharing mutations serialize and await Supabase confirmation.
- **Camera and WebRTC resilience.** Added decoded-frame waiting (`waitForVideo()`), Safari gesture-first camera open, 750ms bounded `captureStill()`, 4-second `disconnected` and 2-second `mute` debounces, Wake Lock, and Supabase WebRTC signaling (`public.booth_signal`).
- **Portal reliability on iOS.** Added inline photo previews for long-press saving, bfcache-safe guest view (`pageshow`), HEIC and HEIF picker and validator support, `application/octet-stream` JPEG marker checks, 30-second timeouts, 5 MiB caps, and `sb_publishable_` key validation.
- **CUPS and operator polish.** Refined SELPHY queue matching in `server/cups.mjs`, unified gallery toolbar controls, and added automated tests in `tests/ipad-resilience.test.mjs`, `tests/browser/ipad-kiosk.spec.mjs`, and `tests/portal.browser.mjs`.

## Known tradeoffs and hardware checks still required

1. **Physical iPad Safari and iPhone check.** Automated browser tests ran in Google Chrome. Spot-check real iPadOS Safari camera autoplay, Wake Lock, and iPhone Photos long-press saving on event hardware before opening.
2. **Physical SELPHY printing check.** Rehearse a two-up 4 by 6 sheet and a single-photo sheet on the physical Canon SELPHY printers. Confirm margins, crop, and queue reconciliation.
3. **Cloud mode camera and original limits.** In Cloud mode, **Use Mac camera** is disabled and the iPad uploads finished framed prints only (not uncropped originals). If you need a remote iPhone camera over cellular networks behind symmetric carrier NAT, configure a TURN server in `BOOTH_ICE_SERVERS` inside `.env.cloud`.
4. **Updating GitHub Pages after UI changes.** After rebuilding `dist/booth/browser/` on `develop`, copy updated static files into `EricsG95/fir-flash-portal/booth/` (keeping `booth-cloud.json` and `<meta name="booth-cloud">` intact) and `portal/` (keeping `portal/config.js` intact), then push to `main`.

## Verification record

Verified on `develop` (`369609a`) and live `txoepibuojueyjvenudx` plus `https://ericsg95.github.io/fir-flash-portal/`:

- `npm run build`: passed (`main-SI3SJ6ER.js`).
- `npm test`: 79 passed, 0 failed.
- `node --test tests/portal.browser.mjs`: 8 passed, 0 failed.
- `npm run test:browser`: 67 passed, 0 failed (pre-merge full suite) and 13 passed, 0 failed (post-merge focused suite covering `ipad-kiosk`, `operator-toolbar`, `carnival`, `remote-phone`, `tailscale`, and `cloud`).
- Live internet E2E: Mac Gallery cloud pairing, live GitHub Pages iPad kiosk pairing and `#kiosk` reload, photo capture and Supabase intake, iPad `Get Download QR`, Mac Gallery auto-pull, live iPhone portal preview (2400 by 1800) and valid JPEG download, same-tab disconnect token eviction (1,404 ms), live committee PIN upload and Mac pull, and full synthetic test data purge (`media_left = 0`, `storage_left = 0`).

Read [AGENTS.md](AGENTS.md), [system architecture](docs/architecture.md), [cloud setup](CLOUD.md), and [iPad and remote Supabase guide](docs/REMOTE-AND-IPAD-FIXES.md) before changing the deployment setup.
