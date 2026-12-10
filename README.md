# Blockforge (no hidden files, deploys from the repo root)

1. Supabase: create a project > SQL Editor > paste schema.sql > Run.
   Authentication > Providers > Email: turn off "Confirm email" while testing.
2. Edit config.js and put in your Project URL and anon public key (Project Settings > API):
   window.CFG={url:"https://YOUR-PROJECT.supabase.co",key:"YOUR-ANON-KEY"};
3. Upload index.html, studio.html, cloud.js, config.js (and this README) to your GitHub repo root.
   Do NOT upload schema.sql if you prefer; it is only for Supabase.
4. Repo Settings > Pages > Deploy from a branch > main > / (root) > Save.
5. Open https://YOUR-USERNAME.github.io/YOUR-REPO/ then in Supabase set
   Authentication > URL Configuration > Site URL to that address.
