# Fir & Flash system architecture

Fir & Flash deploys with **GitHub Pages** for static frontends and **Supabase** for the internet backend. The Mac owns the photo gallery and controls printing. The iPad connects as a guest kiosk over any Wi-Fi or 5G network through GitHub Pages and Supabase. Tailscale is not used.

[Open the offline diagram](architecture.html) or view the snapshot below.

![Fir & Flash deploys with GitHub Pages and Supabase. The iPad runs over any Wi-Fi or 5G network. The Mac stores photos locally, prints via CUPS, and syncs with Supabase.](architecture.png)

## Processes and network boundaries

| Component | Where it runs | Role and access |
| --- | --- | --- |
| `booth/` | GitHub Pages (public HTTPS) | Static Angular photo booth app plus `booth-cloud.json`. Serves standalone sessions and paired iPad kiosks (`#kiosk=<token>`, `#camera=<token>`). Hosted on GitHub Pages because Supabase Edge Functions rewrite `GET` HTML responses to `text/plain` without custom domains. |
| `portal/` | GitHub Pages (public HTTPS) | Guest download view (`#download=<token>`) and four-digit PIN committee upload view. `portal/config.js` holds only the Supabase origin and an `sb_publishable_` key. |
| `supabase/functions/booth/` | Supabase Edge Function | Single HTTPS API endpoint (`/functions/v1/booth`). Enforces separate credentials per action (`BOOTH_SYNC_SECRET`, pairing token, guest token, committee session token, or `BOOTH_CLEANUP_SECRET`). |
| Supabase Postgres, Vault, and Storage | Supabase project | Private `booth-media` JPEG bucket, five RLS-locked tables (`booth_media`, `booth_access`, `booth_sessions`, `booth_pair`, `booth_signal`), Vault secrets (`public.booth_runtime_config()`), and hourly `pg_cron` cleanup. Zero direct browser access. |
| `server/main.mjs` (`npm run serve`) | Mac loopback (`127.0.0.1:4200`) | Operator gallery, pairing desk, print queue, and CUPS printer pool. Makes outbound HTTPS calls to Supabase only. Never exposed to the public internet. |
| Optional offline LAN listener (`BOOTH_LAN_IP`) | Mac LAN IP (`:8443`, self-signed cert) | Offline fallback when venue internet is unavailable. Not required for normal GitHub Pages plus Supabase deployment. |

`server/main.mjs` starts the Mac server and validates optional `BOOTH_ICE_SERVERS`. `server/http.mjs` checks loopback host, origin, permitted routes, and `X-Operator: gallery` headers, normalizes trailing slashes and explicit `:443` hosts, blocks `/booth-cloud.json` on local kiosk proxies, and serializes cloud pairing mutations.

## How GitHub Pages, Supabase, and the Mac connect

Neither the Mac nor the iPad opens an inbound internet port. Both make outbound HTTPS requests to the Supabase Edge Function:

1. **Pair.** On `http://127.0.0.1:4200/gallery`, choose **Cloud · Internet (Supabase)** and click **Pair iPad**. The Mac saves the pairing token atomically to `.booth-state/pair.json` and POSTs `pair_sync` (with `BOOTH_SYNC_SECRET`) to Supabase. Supabase stores only the SHA-256 token hash, settings snapshot, optional ICE servers, and guest sharing policy in `public.booth_pair`.
2. **Connect.** The iPad scans the pairing QR, opens `https://<owner>.github.io/<repo>/booth/#kiosk=<token>` from GitHub Pages, cleans the URL to `#kiosk`, and POSTs `kiosk_config` with the token to Supabase. Supabase returns the saved settings. Reloading the iPad tab stays in kiosk mode using the cached token (`ff.pair`) until the Mac clicks **Disconnect Kiosk** (`pair_clear`, returning `401`).
3. **Capture and sync.** The guest captures and approves a photo on the iPad. The iPad POSTs `kiosk_intake` with the pairing token and JPEG bytes. Supabase stores the file in private `booth-media` storage and records a pending item in `public.booth_media`. The Mac polls `inbox` every 5 seconds while cloud-paired (and every 30 seconds otherwise), downloads the JPEG via a 120-second signed URL into `.booth-state/gallery/`, and calls `ack`.
4. **Guest download.** When guest sharing is enabled, the guest taps **Get Download QR**. The iPad POSTs `kiosk_publish` and renders a QR to `/portal/#download=<guest-token>`. The guest's phone opens `/portal/` from GitHub Pages, POSTs `download` without signing in, displays inline photo previews for iOS long-press saving, and downloads the JPEG via signed Storage URLs.
5. **Committee upload.** Committee members open `/portal/` with the event's four-digit PIN (`login`), crop and frame a JPEG, PNG, WebP, or HEIC photo, and upload it (`submit`). The Mac collects it through the same `inbox` and `ack` loop.

## Camera modes and cloud tradeoffs

1. **iPad built-in camera (recommended for Cloud mode).** The iPad captures directly in Safari with no WebRTC link required. `src/media.ts` waits for decoded video dimensions (`waitForVideo()`) before marking the stream ready and bounds native `ImageCapture` stills to 750 ms.
2. **Remote iPhone camera over the internet.** Scan the separate `#camera=<token>` QR in iPhone Safari. WebRTC SDP offers and answers relay through `public.booth_signal` (`signal_offer`, `signal_poll_offer`, `signal_answer`). Cloud mode defaults to public Google STUN servers; set `BOOTH_ICE_SERVERS` in `.env.cloud` with a TURN server if two cellular devices sit behind symmetric carrier NAT.
3. **Cloud mode limits.** **Use Mac camera** is disabled in Cloud mode (use the optional local Wi-Fi `:8443` fallback if you need a Mac webcam or Continuity Camera). Cloud kiosk uploads send finished framed JPEGs only and omit uncropped originals to stay within mobile upload limits.

## Photo quality

The two Snowy Carnival PNG overlays are resampled to 2400 by 1800 (landscape) and 1800 by 2400 (portrait). Print sheets target 300 pixels per inch (1200 by 1800 pixels for a 4 by 6 sheet, two 3 by 4 prints per sheet). Individual digital downloads scale up to 2400 by 1800 when the camera source supports it.

## Where state lives

| State | Owner and lifetime | Recovery implication |
| --- | --- | --- |
| Theme, custom frames, settings, named layouts | Mac browser local storage, scoped to profile and origin | Keep using the same Mac Chrome profile and port (`4200`). |
| Queue quantities and printed badges | Mac browser local storage | Copying the gallery directory does not restore queue counts. |
| Active pairing and settings snapshot | `.booth-state/pair.json` on Mac, mirrored to `public.booth_pair` in Supabase, cached in iPad `ff.pair` | Survives Mac server restarts and iPad `#kiosk` reloads until **Disconnect Kiosk** or **Replace Pairing**. |
| Approved photos | `.booth-state/gallery/` on Mac | Back up privately and keep `.jpg.sheet` markers with JPEGs. |
| Cloud media, sessions, pairing, and signaling | Private `booth-media` bucket and five RLS-locked Postgres tables | Local deletion does not revoke a published cloud link. Cloud cleanup never deletes Mac files. |
| Cloud secrets and runtime config | Supabase Vault (`public.booth_runtime_config()`) or Edge Function secrets | Secrets never enter Git, GitHub Pages, or browser storage. |

Do not publish or copy `.booth-state/` as a whole. It contains local pairing tokens and private keys.

## Printing

See [Operate the SELPHY pool](event-guide.md#printer-pool). Only the Mac loopback server accepts `/api/pool` and `/api/pool-sheet`.

- `src/printer-pool.ts` controls the print queue UI and `server/pool.mjs` stores proofs and job history in `.booth-state/pool/pool.sqlite`.
- `server/cups.mjs` detects installed Canon SELPHY CP1300 and CP1500 queues and media via CUPS, ignoring benign low-ink `-report` flags while honoring offline status.
- `server/printer.mjs` journals each submission before calling `lp` and verifies IPP job status. A missing receipt blocks that printer until operator reconciliation.
- `src/sheets.ts` composes 4 by 6 sheets at 1200 by 1800 pixels.

## Cloud actions and credentials

| Action | Credential required | Effect |
| --- | --- | --- |
| `pair_sync`, `pair_clear` | `BOOTH_SYNC_SECRET` | Writes or revokes active kiosk and camera token hashes, settings, ICE servers, and guest sharing policy in `public.booth_pair`. |
| `kiosk_config` | Paired iPad kiosk token | Validates token against `public.booth_pair` and returns `{config, iceServers, guestSharing}`. Returns `401` when revoked. |
| `kiosk_intake` | Paired iPad kiosk token | Uploads finished JPEG (`id`, `photo`, `fullSheet`) into `booth-media` for Mac inbox pickup. |
| `kiosk_publish` | Paired iPad kiosk token | Publishes a guest download session and returns `{token, days, deleteDays}`. |
| `camera_check`, `signal_offer`, `signal_poll_offer`, `signal_answer` | Paired iPad or iPhone camera token | Validates camera pairing and relays short-lived WebRTC SDP offers and answers via `public.booth_signal`. |
| `publish` | `BOOTH_SYNC_SECRET` | Publishes one or two Mac-saved JPEGs and preserves first-write deadlines on retry. |
| `download` | Guest download token | Returns 120-second signed Storage URLs for one unexpired session without login. |
| `login`, `logout`, `submit` | Four-digit committee PIN, then session bearer | Issues temporary upload token and stores submitted JPEGs for Mac inbox pickup. |
| `inbox`, `ack` | `BOOTH_SYNC_SECRET` | Lists unacknowledged cloud uploads (`{id, url, fullSheet}`) and marks each collected after durable Mac save. |
| `cleanup` | `BOOTH_CLEANUP_SECRET` (Vault) | Hourly `pg_cron` job removes expired `booth-media` Storage objects (with bounded per-item fallback) and marks rows purged. |

## Code map

| Area | Files |
| --- | --- |
| Booth UI, guest steps, and operator settings | `src/main.ts`, `src/booth.html`, `src/styles.css`, `src/settings.ts` |
| Safari compatibility and cloud kiosk runtime | `src/compat.ts`, `src/cloud-kiosk.ts` |
| Frame selection and JPEG composition | `src/guest-design.ts`, `src/frame-library.ts`, `src/photos.ts`, `src/photo-import.ts` |
| Layout editor and saved designs | `src/template-editor.ts`, `src/editor-design.ts`, `src/template-layout.ts` |
| Camera and WebRTC lifecycle | `src/media.ts`, `src/remote.ts`, `src/remote-host.ts`, `src/remote-peer.ts` |
| Mac server, pairing persistence, and printing | `server/main.mjs`, `server/http.mjs`, `server/gallery.mjs`, `server/cloud.mjs`, `server/cups.mjs`, `server/pool.mjs`, `server/printer.mjs` |
| Static portal, Edge Function, and migrations | `portal/app.js`, `portal/downloads.js`, `supabase/functions/booth/handler.ts`, `supabase/functions/booth/index.ts`, `supabase/migrations/20261224000000_booth_initial.sql`, `supabase/migrations/20261224000100_committee_pin.sql`, `supabase/migrations/20261224000200_remote_booth.sql` |
| Resilience and portal tests | `tests/ipad-resilience.test.mjs`, `tests/browser/ipad-kiosk.spec.mjs`, `tests/portal.browser.mjs` |

For setup commands and live URLs, see [AGENTS.md](../AGENTS.md), [Cloud setup](../CLOUD.md), [Backend setup](../cloud-backend.md), [Portal setup](../portal-guide.md), and [Handover](../handover.md).
