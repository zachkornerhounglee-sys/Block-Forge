// Connects the studio to Supabase: load, save, publish, and play-only mode (?play=<id>).
(async () => {
  const C = window.CFG || {}, q = new URLSearchParams(location.search);
  if (!C.url || !C.key) { log('Cloud not configured (see README). Local mode only.', 'err'); return; }
  const sb = supabase.createClient(C.url, C.key);
  const user = (await sb.auth.getSession()).data.session?.user;
  let gameId = q.get('id');
  const load = d => { objs = d.objs; nid = d.nid; sel = null; code.value = d.code || ''; rebuild(); list(); insp(); lnUpd(); chk(); };
  const pid = q.get('play');
  if (pid) {
    const { data, error } = await sb.from('games').select('data,title').eq('id', pid).single();
    if (error) { document.body.textContent = 'Game not found or not published.'; return; }
    document.head.insertAdjacentHTML('beforeend', '<style>#top,#left,#right,#bottom,#hint{display:none!important}#app{grid-template-columns:1fr;grid-template-rows:1fr;min-width:0}#vp{grid-column:1}</style>');
    document.body.insertAdjacentHTML('beforeend', '<a href="index.html" style="position:fixed;right:12px;top:12px;color:#fff;background:#0009;padding:6px 10px;border-radius:6px;text-decoration:none;z-index:9">← Blockforge</a>');
    load(data.data); window.stop = () => {};
    setTimeout(() => { play(); sb.rpc('inc_plays', { gid: pid }); }, 150); return;
  }
  const bar = $('#top'), pb = $('#play');
  const add = (t, f) => { const b = document.createElement('button'); b.className = 'b'; b.textContent = t; b.onclick = f; bar.insertBefore(b, pb); return b; };
  if (!user) { add('Log in to save & publish', () => location.href = 'index.html'); return; }
  const ti = document.createElement('input'); ti.className = 'b'; ti.style.width = '150px'; ti.placeholder = 'Game title'; bar.insertBefore(ti, pb);
  if (gameId) {
    const { data } = await sb.from('games').select('*').eq('id', gameId).eq('owner', user.id).single();
    if (data) { ti.value = data.title; load(data.data); } else gameId = null;
  }
  async function save(pub) {
    if (mode !== 'edit') return log('Stop the playtest first.', 'err');
    const row = { title: ti.value || 'Untitled game', data: { objs, nid, code: code.value } };
    if (pub !== undefined) row.published = pub;
    const r = gameId ? await sb.from('games').update(row).eq('id', gameId).select().single()
                     : await sb.from('games').insert({ ...row, owner: user.id }).select().single();
    if (r.error) return log('Cloud error: ' + r.error.message, 'err');
    gameId = r.data.id; history.replaceState(null, '', '?id=' + gameId);
    log(pub === true ? 'Published. Players can find it on the home page.' : pub === false ? 'Unpublished.' : 'Saved to cloud (previous version kept in history).', 'sys');
  }
  add('☁ Save', () => save()); add('🚀 Publish', () => save(true)); add('Unpublish', () => save(false));
})();
