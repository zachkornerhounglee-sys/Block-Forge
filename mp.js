// Multiplayer client: the server is authoritative; this only sends input and renders what the server says.
function startMP(url, gid, token) {
  mode = 'play'; window.MPMODE = true; document.body.classList.add('playing');
  const ws = new WebSocket(url), pls = new Map(), byId = new Map(); let me = null, acc = 0;
  const sprite = name => { const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d'); x.font = 'bold 30px system-ui'; x.textAlign = 'center'; x.fillStyle = '#fff'; x.strokeStyle = '#000'; x.lineWidth = 5; x.strokeText(name, 128, 42); x.fillText(name, 128, 42);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false })); s.scale.set(3, .75, 1); s.position.y = 1.7; return s; };
  const addP = (id, name, pos) => { if (pls.has(id)) return; const m = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 1), new THREE.MeshStandardMaterial({ color: id === me ? 0xff6a3d : 0x3dd6c6 }));
    m.position.set(...pos); m.add(sprite(name)); scene.add(m); pls.set(id, { m, t: new THREE.Vector3(...pos), ry: 0 }); };
  const label = (id, t) => ui.label(id, t);
  document.body.insertAdjacentHTML('beforeend', '<div id="chat" style="position:fixed;left:12px;bottom:12px;width:320px;z-index:9"><div id="cl" style="max-height:140px;overflow:hidden;font-size:13px;text-shadow:0 1px 3px #000"></div><input id="ci" maxlength="120" placeholder="Press Enter to chat" style="width:100%;margin-top:4px;background:#0009;border:1px solid #fff3;color:#fff;border-radius:6px;padding:5px 8px"></div>');
  const say = (n, t) => { const d = document.createElement('div'); d.textContent = (n ? n + ': ' : '') + t; $('#cl').appendChild(d); while ($('#cl').children.length > 8) $('#cl').firstChild.remove(); };
  $('#ci').onkeydown = e => { if (e.key === 'Enter') { const v = e.target.value.trim(); if (v) ws.send(JSON.stringify({ t: 'chat', text: v })); e.target.value = ''; e.target.blur(); } e.stopPropagation(); };
  addEventListener('keydown', e => { if (e.key === 'Enter' && document.activeElement !== $('#ci')) { e.preventDefault(); $('#ci').focus(); } });
  ws.onopen = () => ws.send(JSON.stringify({ t: 'join', game: gid, token }));
  ws.onclose = () => say('', 'Disconnected from server.');
  ws.onmessage = ev => { const m = JSON.parse(ev.data);
    if (m.t === 'init') { me = m.id; objs = m.objs; if (m.env) XT.setEnv(m.env); rebuild(); objs.forEach(o => byId.set(o.id, o)); m.players.forEach(p => addP(p.id, p.name, p.pos)); m.labels.forEach(l => label(l[0], l[1])); say('', 'Joined as ' + m.name); }
    else if (m.t === 's') { m.pl.forEach(a => { const p = pls.get(a[0]); if (p) { p.t.set(a[1], a[2], a[3]); p.ry = a[4]; } if (a[0] === me) $('#hp').style.width = a[5] + '%'; });
      m.ob.forEach(d => { const o = byId.get(d.id); if (o) { Object.assign(o, d); apply(o); } }); }
    else if (m.t === 'pj') { addP(m.id, m.name, m.pos); say('', m.name + ' joined'); }
    else if (m.t === 'pq') { const p = pls.get(m.id); if (p) { scene.remove(p.m); pls.delete(m.id); } }
    else if (m.t === 'ui') label(m.id, m.text); else if (m.t === 'uic') ui.clear();
    else if (m.t === 'chat') say(m.from, m.text); else if (m.t === 'err') say('', m.text); };
  window.stop = () => {};
  window.tick = dt => {
    acc += dt; if (acc >= .05 && ws.readyState === 1) { acc = 0; const k = c => keys.has(c);
      ws.send(JSON.stringify({ t: 'in', f: (k('KeyW') || k('ArrowUp')) - (k('KeyS') || k('ArrowDown')), r: (k('KeyD') || k('ArrowRight')) - (k('KeyA') || k('ArrowLeft')), j: k('Space') ? 1 : 0, yaw: orbit.yaw })); }
    for (const p of pls.values()) { p.m.position.lerp(p.t, 1 - Math.exp(-18 * dt)); p.m.rotation.y = p.ry; }
    const mine = pls.get(me); if (mine) orbit.t.set(mine.m.position.x, mine.m.position.y + 1, mine.m.position.z); };
  orbit.dist = 14; orbit.pitch = .45;
}
