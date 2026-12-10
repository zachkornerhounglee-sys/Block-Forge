# Blockforge

## Part 1: website (GitHub Pages, repo root)
1. Supabase > SQL Editor: run `schema.sql`, then run `schema2.sql` (assets, marketplace, moderation, wallet, passes).
   Authentication > Email: turn off "Confirm email" while testing.
2. Edit `config.js`: window.CFG={url:"https://YOUR-PROJECT.supabase.co",key:"YOUR-ANON-KEY",server:""};
3. Upload to the repo root: index.html, studio.html, cloud.js, extras.js, mp.js, config.js.
4. Settings > Pages > Deploy from a branch > main > / (root).
5. Supabase > Authentication > URL Configuration > Site URL = your Pages address.

## Part 2: multiplayer server (Render)
1. Upload the `server` folder to the same repo.
2. render.com > New Web Service > this repo. Root Directory `server`, Build `npm install`, Start `node index.js`.
3. Environment variables: SUPABASE_URL, SUPABASE_ANON_KEY.
4. Put its address in config.js as server:"wss://your-app.onrender.com" (https:// becomes wss://).
Free Render servers sleep when idle; the first join can take ~30 s. **Redeploy the server after updating**: it now understands terrain, models, animation, lighting and passes.

## Studio features
- **Terrain:** "⛰ Terrain" then sculpt (raise, lower, smooth, flatten), "Generate hills". Players walk on it (single-player and server).
- **Props:** tree, water (visual only, no swimming), road, building. **💡 Lighting:** sky/fog colour, sun, ambient, brightness/contrast/saturation (saved with the game).
- **⬆ Import:** GLB, GLTF (single file), OBJ (+MTL), PNG/JPG textures, MP3/OGG/WAV sounds, JS script templates. Validated (type, size 5 MB, file signature, malformed/binary/external-link checks), previewed in 3D, rotate/scale, collision box, saved to your library (needs login). **FBX is rejected** with advice to convert to GLB (no safe in-browser converter).
- **📦 Library:** My assets (folders, rename, delete, share with licence CC0/CC-BY/Blockforge-free, share a folder as a pack) and Community (search, filter, like, report, insert). The home page has an Assets tab.
- **🎞 Animate:** keyframe timeline (position/rotation/size), scrub, preview, loop, auto-play. Runs on the server too in multiplayer, so animated platforms are solid for everyone.
- Imported GLB animations: first clip loops automatically; choose a clip in Properties; `obj.playAnimation("name")` in single-player scripts.
- **Passes (monetisation):** "🎟 Passes" in the studio; players buy them on the game page with **virtual Forge Coins** (100 free on first visit, +50 daily). Creators get 90%. Scripts: `player.ownsPass("VIP")` (checked by the server in multiplayer). Atomic purchase function with a ledger.

## Moderation
Players can report games, assets and comments (table `reports`). To make someone a moderator, add their profile id to table `moderators` in the Supabase Table Editor. Moderators can hide assets (set `hidden` = true), delete comments and read reports. There is no moderator screen yet: use the Table Editor.

## Honest limits
- **Money:** virtual coins only. Real payments need a payment provider and legal/compliance work; none is included.
- **Sound:** `playSound(url)` works in single-player only. **Texture** applies to blocks/spheres/cylinders only.
- **Models:** collision is a box around the model; OBJ textures referenced by an MTL are not uploaded (use GLB for textured models). Skeletal character rigs/controllers are not built: imported clips play, but the player is still a box.
- **Terrain:** collision is height-only (no caves/overhangs); rotation is ignored.
- **Animation:** transform keyframes only (no skeletal animation editor).
- **Marketplace:** no thumbnails/3D previews on the Assets page; UI templates, animations and "complete asset packs" are covered only by folders-as-packs.
- **Multiplayer:** no client-side prediction, no player-vs-player collision, no voice, basic word filter (use a moderation API for production).
- **Not tested against live services:** the studio logic and server were tested locally (28 browser-logic checks with jsdom, server smoke tests), but not against a real Supabase project, real GLB files in a real browser/GPU, or a Render deployment.
