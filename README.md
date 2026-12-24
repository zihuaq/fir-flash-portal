# Fir & Flash Portal (`fix/portal-supabase-hosting`)

Guest download and committee photo upload portal for Fir & Flash.

## What changed on this branch

- **Inline guest previews.** Guests see photo previews above the download buttons so iPhone and iPad users can press and hold to save to Photos or tap Download.
- **iOS Safari bfcache fix.** Returning to a guest download tab no longer resets the screen back to the committee PIN login form.
- **Safer downloads.** Added 30-second request timeouts, 5 MiB size caps, preview race guards, and JPEG start/end marker verification when Storage returns `application/octet-stream`.
- **iPhone HEIC uploads.** Updated the committee file picker (`accept`) and validator to allow HEIC and HEIF images, and disabled the Snowy Carnival option cleanly if its overlay fails to load on slow mobile data.
- **Publishable key guard.** `portal/app.js` now refuses any non-`sb_publishable_` key in `portal/config.js`.

## Configuration

`portal/config.js` keeps this repository's existing Supabase project URL and publishable key (`main` is untouched). Never put service-role or sync secrets in `portal/config.js`.
