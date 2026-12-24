# AGENTS.md

Operational reference for coding agents and engineers working on Fir & Flash.

## Final deployment architecture

Deploy Fir & Flash using **GitHub Pages** for static frontends and **Supabase** for the internet backend. Do not use Tailscale Funnel or Tailscale Serve for deployment. Legacy Tailscale scripts (`scripts/tailscale.mjs`, `server/tailscale.mjs`, `TAILSCALE.md`) remain in the repository only for historical test compatibility and are not part of the active deployment path.

- **Static frontends (GitHub Pages).** Serve `/booth/` (built Angular app plus `booth-cloud.json`) and `/portal/` (guest download and committee upload app plus `config.js`). GitHub Pages hosts HTML, CSS, and JavaScript because Supabase Edge Functions rewrite `GET` HTML responses to `text/plain` without custom domains.
- **Internet backend (Supabase).** Host private Storage (`booth-media`), five RLS-locked Postgres tables (`booth_media`, `booth_access`, `booth_sessions`, `booth_pair`, `booth_signal`), Vault secrets (`public.booth_runtime_config()`), hourly `pg_cron` cleanup, and the Edge Function (`supabase/functions/booth/`).
- **Mac operator station.** Run `server/main.mjs` on loopback (`127.0.0.1:4200`) to own the local gallery (`.booth-state/gallery/`), persist pairing (`.booth-state/pair.json`), pull cloud uploads every 5 seconds while cloud-paired, and dispatch print jobs to the Canon SELPHY CUPS pool. Optional local Wi-Fi HTTPS (`BOOTH_LAN_IP` on port `8443`) exists only as an offline LAN fallback.

## Repositories and branches

- `zihuaq/photobooth-web` branch `develop` is the active integration branch (merged `origin/feat/booth-integrations` with `fix/ipad-remote-supabase`).
- `zihuaq/photobooth-web` branch `fix/ipad-remote-supabase` holds the iPad and Supabase hosting fix history.
- `EricsG95/fir-flash-portal` branch `main` is the live GitHub Pages deployment backed by Supabase project `txoepibuojueyjvenudx`.
  - Landing: `https://ericsg95.github.io/fir-flash-portal/`
  - Booth and Cloud iPad Kiosk: `https://ericsg95.github.io/fir-flash-portal/booth/`
  - Guest and Committee Portal: `https://ericsg95.github.io/fir-flash-portal/portal/`
- Do not overwrite `zihuaq/fir-flash-portal` `main` or `zihuaq`'s live Supabase project (`qzddkztyttpdzjqyjbfd`). Portal branch `fix/portal-supabase-hosting` on `zihuaq/fir-flash-portal` stays isolated for review.

## Environment and build requirements

- **Node version.** `package.json` requires Node `^22.22.3 || ^24.15.0 || >=26.0.0` for `npm run build` (`@angular/cli` `22.3.1`). `npm run serve` runs the prebuilt `dist/booth/browser/` bundle on Node 24.4+, but rebuilding requires upgrading Node to `24.15.0+` (for example `brew upgrade node`).
- **Local config.** Private Mac credentials live in `.env.cloud` (mode `600`, gitignored). Required keys for Cloud mode are `BOOTH_SUPABASE_URL`, `BOOTH_PORTAL_URL`, `BOOTH_REMOTE_URL`, and `BOOTH_SYNC_SECRET`. Optional `BOOTH_ICE_SERVERS` sets a JSON array of STUN or TURN servers for cellular remote iPhone cameras.

## Commands

```bash
# Install dependencies
npm ci

# Build Angular bundle (requires Node >=24.15.0)
npm run build

# Run Mac gallery and booth server on http://127.0.0.1:4200
npm run serve

# Run all automated tests
npm test
node --test tests/portal.browser.mjs
npm run test:browser -- --workers=2 --reporter=dot --timeout=50000
```

## Security and data invariants

1. Never commit `.env`, `.env.cloud`, `.env.drive`, `.booth-state/`, private keys, real guest photos, or secret values.
2. Never place a Supabase `service_role` key, `BOOTH_SYNC_SECRET`, or `BOOTH_CLEANUP_SECRET` into `portal/config.js`, `booth-cloud.json`, or any client bundle. Client configs must use only an `sb_publishable_` key.
3. Keep RLS enabled with zero public policies on all five Supabase tables (`booth_media`, `booth_access`, `booth_sessions`, `booth_pair`, `booth_signal`). All client traffic must pass through `supabase/functions/booth/handler.ts`.
4. Keep pairing QR tokens (`#kiosk=<token>`, `#camera=<token>`) separate from guest download tokens (`#download=<token>`). Never expose operator gallery or printer routes outside Mac loopback.
5. Preserve Safari <17.4 compatibility helpers in `src/compat.ts` (`randomId`, `timeoutSignal`, `combineSignals`, guarded `storageGet` and `storageSet`, `routeMode`) and decoded-frame waiting in `src/media.ts` (`waitForVideo`).

## Key files

- Booth UI and kiosk flow: `src/main.ts`, `src/booth.html`, `src/compat.ts`, `src/cloud-kiosk.ts`, `src/photos.ts`
- Remote camera and WebRTC: `src/media.ts`, `src/remote.ts`, `src/remote-host.ts`, `src/remote-peer.ts`
- Mac gallery and printing: `src/gallery.ts`, `src/gallery.html`, `src/sheets.ts`, `src/printer-pool.ts`, `server/main.mjs`, `server/http.mjs`, `server/gallery.mjs`, `server/cloud.mjs`, `server/cups.mjs`
- Portal frontend: `portal/app.js`, `portal/downloads.js`, `portal/index.html`, `portal/style.css`
- Supabase backend: `supabase/migrations/20261224000000_booth_initial.sql`, `supabase/migrations/20261224000100_committee_pin.sql`, `supabase/migrations/20261224000200_remote_booth.sql`, `supabase/functions/booth/handler.ts`, `supabase/functions/booth/index.ts`
- Tests: `tests/ipad-resilience.test.mjs`, `tests/browser/ipad-kiosk.spec.mjs`, `tests/portal.browser.mjs`
