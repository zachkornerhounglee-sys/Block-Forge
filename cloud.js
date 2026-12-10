// Connects the studio to Supabase: load, save, publish, and play-only mode (?play=<id>).
(async () => {
  const C = window.CFG || {}, q = new URLSearchParams(location.search);
  if (!C.url || !C.key) { log('Cloud not configured (see README). Local mode only.', 'err'); return; }
  const sb = supabase.createClient(C.url, C.key);
  const session = (await sb.auth.getSession()).data.session, user = session?.user; window.SB = sb; window.SBU = user;
  let gameId = q.get('id');
  const load = d => { objs = d.objs; nid = d.nid; sel = null; code.value = d.code || ''; XT.setEnv(d.env); rebuild(); list(); insp(); lnUpd(); chk(); };
  const pid = q.get('play');
  if (pid) {
    const { data, error } = await sb.from('games').select('data,title').eq('id', pid).single();
    if (error) { document.body.textContent = 'Game not found or not published.'; return; }
    document.head.insertAdjacentHTML('beforeend', '<style>#top,#left,#right,#bottom,#hint{display:none!important}#app{grid-template-columns:1fr;grid-template-rows:1fr;min-width:0}#vp{grid-column:1}</style>');
    document.body.insertAdjacentHTML('beforeend', '<a href="index.html" style="position:fixed;right:12px;top:12px;color:#fff;background:#0009;padding:6px 10px;border-radius:6px;text-decoration:none;z-index:9">← Blockforge</a>');
    if (q.get('mp') && C.server) { startMP(C.server, pid, session?.access_token); sb.rpc('inc_plays', { gid: pid }); return; }
    load(data.data); window.stop = () => {};
    if (user) { const r = await sb.from('purchases').select('game_passes!inner(name,game_id)').eq('game_passes.game_id', pid); window.__passes = (r.data || []).map(x => x.game_passes.name); }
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
  if (gameId) { const r = await sb.from('game_passes').select('name').eq('game_id', gameId); window.__passes = (r.data || []).map(x => x.name); }
  async function passes() {
    if (!gameId) return log('Save the game first.', 'err');
    const d = XT.dlg('<h3>Game passes</h3><p class="mu">Virtual currency only, no real money. Players buy passes on the game page and you receive 90%. In scripts use player.ownsPass("Name").</p><div id="pl" class="ls"></div><div class="ar"><input id="pn" placeholder="Pass name" maxlength="40"><input id="pp" type="number" min="0" max="100000" value="50" style="width:80px"><button class="b" id="pa">Add</button><button class="b" data-close>Close</button></div>');
    const L = d.querySelector('#pl');
    const draw = async () => { const r = await sb.from('game_passes').select('id,name,price').eq('game_id', gameId); L.innerHTML = (r.data || []).length ? '' : '<div class="it mu">No passes yet.</div>';
      (r.data || []).forEach(p => { const row = document.createElement('div'); row.className = 'it'; const s = document.createElement('span'); s.textContent = p.name + ' — ' + p.price + ' 🪙'; const x = document.createElement('button'); x.className = 'b'; x.textContent = '🗑'; x.onclick = async () => { await sb.from('game_passes').delete().eq('id', p.id); draw(); }; row.append(s, x); L.appendChild(row); });
      window.__passes = (r.data || []).map(p => p.name); };
    d.querySelector('#pa').onclick = async () => { const n = d.querySelector('#pn').value.trim(); if (!n) return; const r = await sb.from('game_passes').insert({ game_id: gameId, name: n, price: Math.max(0, Math.min(100000, Math.floor(+d.querySelector('#pp').value || 0))) }); if (r.error) log(r.error.message, 'err'); draw(); };
    draw();
  }
  async function save(pub) {
    if (mode !== 'edit') return log('Stop the playtest first.', 'err');
    const row = { title: ti.value || 'Untitled game', data: { objs, nid, code: code.value, env: XT.env } };
    if (pub !== undefined) row.published = pub;
    const r = gameId ? await sb.from('games').update(row).eq('id', gameId).select().single()
                     : await sb.from('games').insert({ ...row, owner: user.id }).select().single();
    if (r.error) return log('Cloud error: ' + r.error.message, 'err');
    gameId = r.data.id; history.replaceState(null, '', '?id=' + gameId);
    log(pub === true ? 'Published. Players can find it on the home page.' : pub === false ? 'Unpublished.' : 'Saved to cloud (previous version kept in history).', 'sys');
  }
  add('👥 MP test', () => { if (!C.server) return log('Set server in config.js first (see README).', 'err'); if (!gameId) return log('Publish first: the server loads published games.', 'err'); window.open('?play=' + gameId + '&mp=1', '_blank'); });
  add('🎟 Passes', passes); add('☁ Save', () => save()); add('🚀 Publish', () => save(true)); add('Unpublish', () => save(false));
})();
