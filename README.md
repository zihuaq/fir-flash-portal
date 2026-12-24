# Fir & Flash Portal and Remote Photo Booth

Static HTTPS frontends hosted on **GitHub Pages** and backed by **Supabase**. Tailscale is not used.

## Deployment architecture

- `index.html`: landing page linking to `/booth/` and `/portal/`.
- `booth/`: built Angular photo booth app plus `booth-cloud.json` (Supabase project URL, `sb_publishable_` key, and portal URL). Serves standalone sessions and paired iPad kiosks (`#kiosk=<token>`, `#camera=<token>`) over any Wi-Fi or 5G network.
- `portal/`: guest download view (`#download=<token>`) and four-digit PIN committee upload view plus `config.js`.
- `docs/architecture.md`, `docs/architecture.html`, `docs/architecture.png`: final four-layer system architecture diagram and reference.
- `AGENTS.md` and `handover.md`: operational rules, branch map, and hardware verification checklist.

## Branch map

- `develop`: integrated GitHub Pages + Supabase deployment bundle (`/booth/` and `/portal/`) matching `zihuaq/photobooth-web` `develop`. Before merging `develop` into `main` on `zihuaq/fir-flash-portal`, apply migration `20261224000200_remote_booth.sql` and deploy Edge Function `booth` v2 on Supabase project `qzddkztyttpdzjqyjbfd`.
- `fix/portal-supabase-hosting`: portal-only iOS and Safari fixes (`portal/`).
- `main`: untouched existing live portal branch.

## Security rules

Never commit Supabase `service_role` keys, `BOOTH_SYNC_SECRET`, `BOOTH_CLEANUP_SECRET`, `.env*` files, or `.booth-state/`. Both `portal/config.js` and `booth/booth-cloud.json` must use an `sb_publishable_` key only.
