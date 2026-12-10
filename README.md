# Blockforge

Browser 3D game studio + game hosting. Static site on **GitHub Pages**, accounts/database on **Supabase** (free tiers).

## What works
- Sign up / log in, discovery page (trending, newest, most liked, search, my games), likes
- 3D studio: build worlds, write JavaScript game scripts, playtest
- Save to cloud, Publish/Unpublish, automatic version history (`game_versions` table)
- Play any published game at `studio.html?play=<id>` (scripts run in the player's browser)
- Row Level Security: users can only edit their own data

## Not built yet (needs more than a static host)
Real-time multiplayer, server-side script sandbox, model import (GLB/OBJ), asset marketplace, comments/follow UI (tables and policies already exist), payments.

## Deploy
1. **Supabase**: create a project, open SQL Editor, run `supabase/schema.sql`.
   Authentication > Providers > Email: turn off "Confirm email" while testing.
   Authentication > URL Configuration: set Site URL to your Pages URL.
2. **GitHub**: create a repo, push this folder to `main`.
   Settings > Pages > Source: **GitHub Actions**.
   Settings > Secrets and variables > Actions > **Variables**: add `SUPABASE_URL` and `SUPABASE_ANON_KEY` (Project Settings > API). The anon key is public by design; RLS protects the data.
3. Push to `main`. The workflow in `.github/workflows/pages.yml` publishes `web/`.

Local test: put your URL/key in `web/config.js`, run `python3 -m http.server -d web`.

## Security notes
Scripts run in the browser with browser globals hidden; this is not a hard sandbox. Only play games you trust, and add server-side validation plus a real sandbox (Luau/WASM) before opening publishing to untrusted users.
