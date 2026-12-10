// Blockforge extras: terrain, model import, asset library/marketplace, props, animation editor, lighting.
(() => {
const XT = window.XT = { time: 0, sculpt: { on: false, mode: 'raise', r: 6 } }, sculpt = XT.sculpt;
const CU = (window.CFG && CFG.url) || '', PFX = CU + '/storage/v1/object/public/assets/', pub = p => PFX + p;
const okUrl = u => typeof u === 'string' && !!CU && u.startsWith(PFX);
const mixers = new Map(), cache = new Map(), tcache = new Map(), ICON = { model: '🧊', texture: '🖼', sound: '🔊', script: '📜' };
const css = document.createElement('style');
css.textContent = 'dialog.xd{background:var(--p);color:var(--tx);border:1px solid var(--ln);border-radius:12px;padding:16px;width:560px;max-width:95vw}dialog.xd::backdrop{background:#000a}.xd input,.xd select{background:var(--bg);color:var(--tx);border:1px solid var(--ln);border-radius:6px;padding:4px 7px;font:inherit}.xd h3{margin:0 0 10px}.xd .ar{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:6px 0}.xd .ls{max-height:300px;overflow:auto;border:1px solid var(--ln);border-radius:8px}.xd .it{display:flex;gap:8px;align-items:center;padding:6px 10px;border-bottom:1px solid var(--ln)}.xd .it>span{flex:1}.xd .mu{color:var(--mu);font-size:11px}.xd canvas{width:100%;height:240px;background:#0a0d12;border-radius:8px;display:block}';
document.head.appendChild(css);
function dlg(html, modal = true) { const d = document.createElement('dialog'); d.className = 'xd'; d.innerHTML = html; document.body.appendChild(d); d.addEventListener('close', () => d.remove()); d.addEventListener('click', e => { if (e.target.dataset.close != null) d.close(); }); modal ? d.showModal() : d.show(); return d; }
XT.dlg = dlg;
const need = () => { if (!window.SB || !window.SBU) { log('Log in on the home page (and configure Supabase) to use the asset library.', 'err'); return false; } return true; };
/* ---------- environment ---------- */
const ENV0 = { sky: '#10151d', fog: 70, sun: .8, amb: .95, bright: 1, contrast: 1, sat: 1 }; XT.env = { ...ENV0 };
XT.setEnv = e => { e = XT.env = { ...ENV0, ...(e || {}) }; scene.background.set(e.sky); scene.fog.color.set(e.sky); scene.fog.far = e.fog; scene.fog.near = e.fog * .4; sun.intensity = e.sun; const hl = scene.children.find(c => c.isHemisphereLight); if (hl) hl.intensity = e.amb; cv.style.filter = `brightness(${e.bright}) contrast(${e.contrast}) saturate(${e.sat})`; };
function openLight() { const e = XT.env, row = (k, l, a, b, s) => `<div class="ar"><span style="width:130px">${l}</span><input type="range" data-k="${k}" min="${a}" max="${b}" step="${s}" value="${e[k]}" style="flex:1"></div>`;
  const d = dlg(`<h3>Lighting, atmosphere & effects</h3><div class="ar"><span style="width:130px">Sky / fog colour</span><input type="color" data-k="sky" value="${e.sky}"></div>${row('fog', 'Fog distance', 20, 300, 5)}${row('sun', 'Sun intensity', 0, 2.5, .05)}${row('amb', 'Ambient light', 0, 2.5, .05)}${row('bright', 'Brightness', .5, 1.6, .05)}${row('contrast', 'Contrast', .6, 1.6, .05)}${row('sat', 'Saturation', 0, 2, .05)}<div class="ar"><button class="b" data-close>Done</button></div>`);
  d.oninput = ev => { const k = ev.target.dataset.k; if (!k) return; XT.setEnv({ ...XT.env, [k]: k === 'sky' ? ev.target.value : +ev.target.value }); autosave(); }; }
/* ---------- shared maths ---------- */
function pose(a, t) { const k = a.keys; if (a.loop && a.dur > 0) t = t % a.dur; else t = Math.min(t, a.dur); let i = 0; while (i < k.length - 1 && k[i + 1].t <= t) i++; const A = k[i], B = k[Math.min(i + 1, k.length - 1)], f = B.t > A.t ? Math.max(0, Math.min(1, (t - A.t) / (B.t - A.t))) : 0, L = (x, y) => x.map((v, j) => v + (y[j] - v) * f); return { pos: L(A.pos, B.pos), rot: L(A.rot, B.rot), size: L(A.size, B.size) }; }
function terrainH(o, x, z) { const N = Math.round(Math.sqrt(o.hm.length)), u = (x - o.pos[0]) / o.size[0] + .5, v = (z - o.pos[2]) / o.size[2] + .5; if (u < 0 || u > 1 || v < 0 || v > 1) return -Infinity; const gx = u * (N - 1), gz = v * (N - 1), x0 = Math.min(N - 2, gx | 0), z0 = Math.min(N - 2, gz | 0), fx = gx - x0, fz = gz - z0, H = (i, j) => o.hm[j * N + i]; return o.pos[1] + o.size[1] * ((H(x0, z0) * (1 - fx) + H(x0 + 1, z0) * fx) * (1 - fz) + (H(x0, z0 + 1) * (1 - fx) + H(x0 + 1, z0 + 1) * fx) * fz); }
XT.pose = pose; XT.terrainH = terrainH;
XT.ground = p => { for (const o of objs) if (o.type === 'terrain' && o.collide && !o.dead) { const h = terrainH(o, p.pos.x, p.pos.z); if (h > -Infinity && p.pos.y - 1 < h) { p.pos.y = h + 1; if (p.vel.y < 0) p.vel.y = 0; p.ground = true; } } };
XT.sound = u => { if (okUrl(u)) { try { new Audio(u).play(); } catch (e) { } } };
/* ---------- terrain ---------- */
const STOPS = [[0, [.29, .49, .25]], [.45, [.46, .56, .3]], [.72, [.5, .48, .45]], [1, [.95, .95, .97]]];
function hcol(h) { for (let i = 1; i < STOPS.length; i++) if (h <= STOPS[i][0] || i === STOPS.length - 1) { const a = STOPS[i - 1], b = STOPS[i], f = Math.max(0, Math.min(1, (h - a[0]) / (b[0] - a[0]))); return a[1].map((v, j) => v + (b[1][j] - v) * f); } }
function terrainFill(g, o, N) { const pos = g.attributes.position, col = new Float32Array(pos.count * 3); for (let i = 0; i < pos.count; i++) { pos.setY(i, o.hm[i]); col.set(hcol(o.hm[i]), i * 3); } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); pos.needsUpdate = true; g.computeVertexNormals(); }
function terrainGeo(o) { const N = Math.round(Math.sqrt(o.hm.length)), g = new THREE.PlaneGeometry(1, 1, N - 1, N - 1); g.rotateX(-Math.PI / 2); terrainFill(g, o, N); return g; }
function hills(N) { const p = [0, 1, 2, 3].map(() => Math.random() * 6), a = []; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i / (N - 1), z = j / (N - 1), v = .28 + .22 * Math.sin(x * 5 + p[0]) * Math.cos(z * 4 + p[1]) + .12 * Math.sin(x * 11 + p[2] + z * 7) * Math.cos(z * 9 + p[3]) + .06 * Math.sin(x * 23 + z * 19 + p[0]); a.push(+Math.max(0, Math.min(1, v)).toFixed(3)); } return a; }
const terrHit = e => { const o = cur(); if (!o || o.type !== 'terrain') return null; const r = cv.getBoundingClientRect(); ray.setFromCamera({ x: (e.clientX - r.left) / r.width * 2 - 1, y: -((e.clientY - r.top) / r.height * 2 - 1) }, cam); const h = ray.intersectObjects([...meshes.values()].filter(m => m.visible))[0]; return h && h.object === meshes.get(o.id) ? h : null; };
function sculptAt(hit) { const o = cur(), m = meshes.get(o.id), N = Math.round(Math.sqrt(o.hm.length)), lp = m.worldToLocal(hit.point.clone()), hm = o.hm, cx = (lp.x + .5) * (N - 1), cz = (lp.z + .5) * (N - 1), rx = sculpt.r / o.size[0] * (N - 1), rz = sculpt.r / o.size[2] * (N - 1), src = hm.slice();
  for (let j = Math.max(0, Math.floor(cz - rz)); j <= Math.min(N - 1, Math.ceil(cz + rz)); j++) for (let i = Math.max(0, Math.floor(cx - rx)); i <= Math.min(N - 1, Math.ceil(cx + rx)); i++) { const d = Math.hypot((i - cx) / rx, (j - cz) / rz); if (d >= 1) continue; const f = 1 - d * d, k = j * N + i; let v = src[k];
    if (sculpt.mode === 'raise') v += .02 * f; else if (sculpt.mode === 'lower') v -= .02 * f;
    else if (sculpt.mode === 'smooth') { const n = [src[k - (i > 0 ? 1 : 0)], src[k + (i < N - 1 ? 1 : 0)], src[k - (j > 0 ? N : 0)], src[k + (j < N - 1 ? N : 0)]]; v += ((n[0] + n[1] + n[2] + n[3]) / 4 - v) * f * .5; }
    else v += (Math.max(0, Math.min(1, (lp.y))) - v) * f * .3;
    hm[k] = +Math.max(0, Math.min(1, v)).toFixed(3); }
  terrainFill(m.geometry, o, N); }
XT.sculptAt = sculptAt;
const d0 = cv.onpointerdown, m0 = cv.onpointermove, u0 = cv.onpointerup; let sculpting = false;
cv.onpointerdown = e => { if (sculpt.on && mode === 'edit' && e.button === 0) { const h = terrHit(e); if (h) { push(); cv.setPointerCapture(e.pointerId); sculpting = true; sculptAt(h); return; } } d0(e); };
cv.onpointermove = e => { if (sculpting) { const h = terrHit(e); if (h) sculptAt(h); return; } m0(e); };
cv.onpointerup = e => { if (sculpting) { sculpting = false; autosave(); return; } u0(e); };
function addTerrain() { push(); const N = 48; select(newObj('terrain', { name: 'Terrain', pos: [0, 0, 0], size: [60, 12, 60], color: '#ffffff', hm: new Array(N * N).fill(.08) }).id); sculpt.on = true; insp(); log('Terrain added. Pick a brush in Properties and drag on the terrain. Use Generate hills for a quick start.', 'sys'); }
/* ---------- props ---------- */
function prop(kind) { push(); const x = sn(orbit.t.x), z = sn(orbit.t.z), P = {
  tree: () => { newObj('cyl', { name: 'Trunk', tag: 'tree', size: [.7, 3, .7], pos: [x, 1.5, z], color: '#6b4a2b' }); select(newObj('sphere', { name: 'Leaves', tag: 'tree', size: [3.2, 3.2, 3.2], pos: [x, 4.2, z], color: '#2f8a3a', collide: false }).id); },
  water: () => select(newObj('box', { name: 'Water', tag: 'water', size: [30, .3, 30], pos: [x, .15, z], color: '#2a6fdb', alpha: .6, collide: false }).id),
  road: () => select(newObj('box', { name: 'Road', tag: 'road', size: [5, .1, 30], pos: [x, .05, z], color: '#2b2f36' }).id),
  building: () => { newObj('box', { name: 'Walls', tag: 'building', size: [8, 6, 8], pos: [x, 3, z], color: '#b8a58a' }); select(newObj('box', { name: 'Roof', tag: 'building', size: [9, .6, 9], pos: [x, 6.3, z], color: '#7a3b2e' }).id); } }; P[kind](); }
/* ---------- models ---------- */
function fit(root, ori) { root.rotation.set(...(ori || [0, 0, 0]).map(d => d * Math.PI / 180)); const bb = new THREE.Box3().setFromObject(root), s = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3()), g = new THREE.Group(); root.position.sub(c); g.add(root); g.scale.set(1 / Math.max(s.x, 1e-6), 1 / Math.max(s.y, 1e-6), 1 / Math.max(s.z, 1e-6)); return { g, dims: s }; }
XT.fit = fit;
function getModel(o) { const k = o.url + '|' + (o.mtl || ''); if (!cache.has(k)) { const p = new Promise((res, rej) => { const e = o.url.split('?')[0].split('.').pop().toLowerCase();
    if (e === 'glb' || e === 'gltf') new THREE.GLTFLoader().load(o.url, g => res({ root: g.scene, anims: g.animations || [] }), undefined, rej);
    else if (e === 'obj') { const go = l => l.load(o.url, r => res({ root: r, anims: [] }), undefined, rej); if (o.mtl && okUrl(o.mtl)) new THREE.MTLLoader().load(o.mtl, mt => { mt.preload(); const l = new THREE.OBJLoader(); l.setMaterials(mt); go(l); }, undefined, rej); else go(new THREE.OBJLoader()); }
    else rej(new Error('unsupported model type')); }); p.catch(() => cache.delete(k)); cache.set(k, p); } return cache.get(k); }
function setClip(o, name) { const v = mixers.get(o.id); if (!v) return; const i = Math.max(0, v.clips.indexOf(name)); v.mx.stopAllAction(); v.act = v.mx.clipAction(v.anims[i]).play(); }
XT.clip = (o, n) => { o.clip = n; setClip(o, n); };
XT.made = (o, m) => { if (o.type === 'terrain') { m.geometry = terrainGeo(o); return; } if (o.type !== 'model' || !okUrl(o.url)) return;
  getModel(o).then(r => { if (meshes.get(o.id) !== m) return; const root = THREE.SkeletonUtils.clone(r.root), { g } = fit(root, o.ori); m.add(g);
    if (r.anims.length) { mixers.set(o.id, { mx: new THREE.AnimationMixer(root), m, clips: r.anims.map(a => a.name || 'clip'), anims: r.anims }); setClip(o, o.clip); } }).catch(e => log('Model failed to load: ' + e.message, 'err')); };
XT.tex = (o, m) => { const u = okUrl(o.tex) ? o.tex : null; if (m.userData.tu === u || !m.material.isMeshStandardMaterial) return; m.userData.tu = u; if (!u) { m.material.map = null; m.material.needsUpdate = true; return; }
  if (!tcache.has(u)) tcache.set(u, new THREE.TextureLoader().load(u, t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; if (THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding; })); m.material.map = tcache.get(u); m.material.needsUpdate = true; };
XT.frame = dt => { mixers.forEach((v, id) => { if (meshes.get(id) !== v.m) mixers.delete(id); else v.mx.update(dt); }); if (mode !== XT._m) { XT._m = mode; XT.time = 0; }
  if (mode === 'play' && !window.MPMODE) { XT.time += dt; for (const o of objs) if (o.anim && o.anim.auto && o.anim.keys.length && !o.dead) { const q = pose(o.anim, XT.time); o.pos = q.pos; o.rot = q.rot; o.size = q.size; apply(o); } } };
/* ---------- upload validation ---------- */
const MAXB = 5 * 1024 * 1024, EXT = { model: ['glb', 'gltf', 'obj'], texture: ['png', 'jpg', 'jpeg'], sound: ['mp3', 'ogg', 'wav'], script: ['js'] };
const extOf = n => n.split('.').pop().toLowerCase(), kindOf = n => { const e = extOf(n); for (const k in EXT) if (EXT[k].includes(e)) return k; return e === 'mtl' ? 'mtl' : e === 'fbx' ? 'fbx' : null; };
async function validate(f) { const k = kindOf(f.name), e = extOf(f.name);
  if (k === 'fbx') throw new Error('FBX cannot be read safely in the browser. Convert it to GLB first (Blender: File > Export > glTF Binary).');
  if (!k) throw new Error('Unsupported file type: ' + f.name); if (f.size > MAXB) throw new Error(f.name + ' is larger than 5 MB'); if (f.size < 8) throw new Error(f.name + ' is empty');
  const b = new Uint8Array(await f.slice(0, 16).arrayBuffer()), s = String.fromCharCode(...b), bad = t => { throw new Error(f.name + ' is not a valid ' + t + ' file'); };
  if (e === 'glb' && s.slice(0, 4) !== 'glTF') bad('GLB'); if (e === 'png' && !(b[0] === 0x89 && s.slice(1, 4) === 'PNG')) bad('PNG'); if ((e === 'jpg' || e === 'jpeg') && !(b[0] === 0xFF && b[1] === 0xD8)) bad('JPEG');
  if (e === 'ogg' && s.slice(0, 4) !== 'OggS') bad('OGG'); if (e === 'wav' && s.slice(0, 4) !== 'RIFF') bad('WAV'); if (e === 'mp3' && !(s.slice(0, 3) === 'ID3' || (b[0] === 0xFF && (b[1] & 0xE0) === 0xE0))) bad('MP3');
  if (['obj', 'mtl', 'gltf', 'js'].includes(e)) { const t = await f.text(); if (t.includes('\0')) bad('text'); if (e === 'js' && t.length > 100000) throw new Error('Script is larger than 100 KB');
    if (e === 'gltf') { let j; try { j = JSON.parse(t); } catch (x) { bad('glTF'); } if (!j.asset) bad('glTF'); if ([...(j.buffers || []), ...(j.images || [])].some(x => x.uri && !x.uri.startsWith('data:'))) throw new Error('This .gltf links to separate files. Export a single .glb instead.'); }
    if (e === 'obj' && !/^\s*(v|vn|vt|f|o|g|#|mtllib|usemtl|s)\b/m.test(t)) bad('OBJ'); }
  return k; }
XT.validate = validate;
async function parseModel(files) { const m = files.find(f => kindOf(f.name) === 'model'), mt = files.find(f => extOf(f.name) === 'mtl'), e = extOf(m.name);
  if (e === 'glb' || e === 'gltf') { const buf = await m.arrayBuffer(); return new Promise((res, rej) => new THREE.GLTFLoader().parse(e === 'gltf' ? new TextDecoder().decode(buf) : buf, '', g => res({ root: g.scene, anims: g.animations || [] }), rej)); }
  const l = new THREE.OBJLoader(); if (mt) { const mats = new THREE.MTLLoader().parse(await mt.text(), ''); mats.preload(); l.setMaterials(mats); } return { root: l.parse(await m.text()), anims: [] }; }
async function up(file) { const e = extOf(file.name), path = `${SBU.id}/${crypto.randomUUID()}.${e}`, ct = ['obj', 'mtl', 'js', 'gltf'].includes(e) ? 'text/plain' : (file.type || 'application/octet-stream'); const { error } = await SB.storage.from('assets').upload(path, file, { contentType: ct }); if (error) throw error; return path; }
function openImport() { if (!need()) return; let model = null, files = [], ori = [0, 0, 0], dims = null, pr = null;
  const d = dlg(`<h3>Import asset</h3><div class="ar"><input type="file" id="xf" multiple accept=".glb,.gltf,.obj,.mtl,.png,.jpg,.jpeg,.mp3,.ogg,.wav,.js"></div><div class="mu">GLB, GLTF, OBJ (+MTL), PNG/JPG textures, MP3/OGG/WAV sounds, JS script templates. Max 5 MB each. Only import files you have the right to share.</div><div id="xm" class="mu" style="margin:6px 0"></div><canvas id="xc" style="display:none"></canvas>
  <div class="ar"><input id="xn" placeholder="Name"><input id="xfo" placeholder="Folder (optional)"></div><div id="xo" style="display:none"><div class="ar"><label>Scale <input id="xs" type="number" step="0.1" value="1" style="width:70px"></label><button class="b" data-r="0">Rotate X 90°</button><button class="b" data-r="1">Rotate Y 90°</button><button class="b" data-r="2">Rotate Z 90°</button><label><input type="checkbox" id="xcol" checked> Collision box</label></div></div>
  <div class="ar"><button class="b" id="xgo" disabled style="background:var(--ac);color:#150a05">Import</button><button class="b" data-close>Cancel</button></div>`);
  const $d = s => d.querySelector(s), msg = $d('#xm');
  function preview() { const cvp = $d('#xc'); cvp.style.display = 'block'; if (!pr) { const r = new THREE.WebGLRenderer({ canvas: cvp, antialias: true }), sc = new THREE.Scene(); sc.background = new THREE.Color(0x0a0d12); sc.add(new THREE.HemisphereLight(0xffffff, 0x334455, 1.1)); const dl = new THREE.DirectionalLight(0xffffff, .7); dl.position.set(3, 5, 4); sc.add(dl); const pc = new THREE.PerspectiveCamera(45, 1.6, .1, 100); pc.position.set(2.2, 1.6, 2.6); pc.lookAt(0, 0, 0); pr = { r, sc, pc, g: null };
      (function spin() { if (!d.open) { r.dispose(); return; } if (pr.g) pr.g.rotation.y += .01; r.setSize(cvp.clientWidth, cvp.clientHeight, false); pc.aspect = cvp.clientWidth / cvp.clientHeight; pc.updateProjectionMatrix(); r.render(sc, pc); requestAnimationFrame(spin); })(); }
    if (pr.g) pr.sc.remove(pr.g); const { g, dims: dm } = fit(THREE.SkeletonUtils.clone(model.root), ori); dims = dm; g.scale.setScalar(1.6 / Math.max(dm.x, dm.y, dm.z, 1e-6)); pr.g = g; pr.sc.add(g); }
  d.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { if (!model) return; ori[+b.dataset.r] = (ori[+b.dataset.r] + 90) % 360; preview(); });
  $d('#xf').onchange = async e => { files = [...e.target.files]; msg.textContent = 'Checking files…'; $d('#xgo').disabled = true;
    try { if (!files.length) return; const kinds = []; for (const f of files) kinds.push(await validate(f)); const mods = files.filter((f, i) => kinds[i] === 'model');
      if (mods.length > 1) throw new Error('Import one model at a time (plus its .mtl).'); if (kinds.includes('mtl') && !(mods.length && extOf(mods[0].name) === 'obj')) throw new Error('An .mtl file needs its .obj file as well.');
      $d('#xn').value = (mods[0] || files[0]).name.replace(/\.[^.]+$/, '');
      if (mods.length) { msg.textContent = 'Loading preview…'; model = await parseModel(files); ori = [0, 0, 0]; preview(); $d('#xo').style.display = ''; msg.textContent = '✓ Valid. Adjust scale and orientation, then import.'; }
      else { model = null; $d('#xo').style.display = 'none'; $d('#xc').style.display = 'none'; msg.textContent = '✓ ' + files.length + ' file(s) ready to save to your library.'; }
      $d('#xgo').disabled = false; } catch (err) { msg.textContent = '❌ ' + (err.message || err); } };
  $d('#xgo').onclick = async () => { $d('#xgo').disabled = true; msg.textContent = 'Uploading…';
    try { const folder = $d('#xfo').value.trim().slice(0, 40), name = ($d('#xn').value.trim() || 'Asset').slice(0, 80);
      if (model) { const mf = files.find(f => kindOf(f.name) === 'model'), mt = files.find(f => extOf(f.name) === 'mtl'), path = await up(mf), mp = mt ? await up(mt) : null;
        const { error } = await SB.from('assets').insert({ owner: SBU.id, name, kind: 'model', path, mtl_path: mp, folder, size: mf.size }); if (error) throw error;
        const k = 4 / Math.max(dims.x, dims.y, dims.z, 1e-6) * (+$d('#xs').value || 1), size = [dims.x * k, dims.y * k, dims.z * k].map(v => +Math.max(.05, v).toFixed(2));
        push(); select(newObj('model', { name, url: pub(path), mtl: mp ? pub(mp) : undefined, ori: ori.slice(), size, collide: $d('#xcol').checked, pos: [sn(orbit.t.x), size[1] / 2, sn(orbit.t.z)] }).id); }
      else for (const f of files) { const k = kindOf(f.name); if (k === 'mtl') continue; const path = await up(f); const { error } = await SB.from('assets').insert({ owner: SBU.id, name: files.length === 1 ? name : f.name, kind: k, path, folder, size: f.size }); if (error) throw error; }
      log('Imported "' + name + '" and saved it to your library.', 'sys'); d.close(); } catch (err) { msg.textContent = '❌ ' + (err.message || err); $d('#xgo').disabled = false; } }; }
/* ---------- asset library + community marketplace ---------- */
async function insertAsset(a) { const url = pub(a.path);
  if (a.kind === 'model') { const mtl = a.mtl_path ? pub(a.mtl_path) : undefined, r = await getModel({ url, mtl }), { dims } = fit(THREE.SkeletonUtils.clone(r.root), [0, 0, 0]), k = 4 / Math.max(dims.x, dims.y, dims.z, 1e-6), size = [dims.x * k, dims.y * k, dims.z * k].map(v => +Math.max(.1, v).toFixed(2)); push(); select(newObj('model', { name: a.name, url, mtl, size, pos: [sn(orbit.t.x), size[1] / 2, sn(orbit.t.z)] }).id); }
  else if (a.kind === 'texture') { const o = cur(); if (!o || o.type === 'terrain' || o.type === 'model') return log('Select a block, sphere or cylinder first.', 'err'); push(); o.tex = url; apply(o); insp(); }
  else if (a.kind === 'sound') { code.value += '\n// ' + a.name.replace(/[\r\n]/g, ' ') + '\n// playSound("' + url + '")\n'; lnUpd(); chk(); }
  else { const t = await (await fetch(url)).text(); code.value += '\n// ---- ' + a.name.replace(/[\r\n]/g, ' ') + ' ----\n' + t + '\n'; lnUpd(); chk(); }
  SB.rpc('inc_asset_use', { aid: a.id }); log('Inserted ' + a.name, 'sys'); }
function openLib() { if (!need()) return; let tab = 'mine', kind = '', q = '';
  const d = dlg(`<h3>Asset library</h3><div class="ar"><button class="b" data-t="mine">My assets</button><button class="b" data-t="pub">Community</button><select id="lk"><option value="">All types</option><option>model</option><option>texture</option><option>sound</option><option>script</option></select><input id="lq" placeholder="Search" style="flex:1"><button class="b" data-close>✕</button></div><div class="ls" id="ll"></div><p class="mu">Insert places models in the world, applies textures to the selected block, and adds sounds or scripts to your script editor. Use Import to add new files. Share assets you made or may share only.</p>`);
  const L = d.querySelector('#ll');
  async function render() { L.innerHTML = '<div class="it mu">Loading…</div>'; let r = SB.from('assets').select('id,name,kind,path,mtl_path,folder,visibility,license,likes,uses,owner,profiles(username)').order('folder').order('created_at', { ascending: false }).limit(200);
    r = tab === 'mine' ? r.eq('owner', SBU.id) : r.eq('visibility', 'public').eq('hidden', false); if (kind) r = r.eq('kind', kind); if (q) r = r.ilike('name', '%' + q.replace(/[%,()]/g, '') + '%');
    const { data, error } = await r; L.innerHTML = ''; if (error) { const e = document.createElement('div'); e.className = 'it err'; e.textContent = error.message; L.appendChild(e); return; }
    if (!data.length) { L.innerHTML = '<div class="it mu">Nothing here yet.</div>'; return; } let lastF = null;
    for (const a of data) { if (tab === 'mine' && a.folder !== lastF) { lastF = a.folder; const h = document.createElement('div'); h.className = 'it mu'; const s = document.createElement('span'); s.textContent = '📁 ' + (a.folder || 'No folder'); h.appendChild(s); if (a.folder) { const b = document.createElement('button'); b.className = 'b'; b.textContent = 'Share folder as pack'; b.dataset.act = 'pack'; b._f = a.folder; h.appendChild(b); } L.appendChild(h); }
      const row = document.createElement('div'); row.className = 'it'; const s = document.createElement('span'); s.textContent = ICON[a.kind] + ' ' + a.name; const m = document.createElement('div'); m.className = 'mu';
      m.textContent = (tab === 'mine' ? (a.visibility === 'public' ? 'public' : 'private') : 'by ' + (a.profiles && a.profiles.username || '?')) + ' · ' + a.license + ' · ' + a.uses + ' uses · ♥' + a.likes; s.appendChild(m); row.appendChild(s);
      const add = (t, act) => { const b = document.createElement('button'); b.className = 'b'; b.textContent = t; b.dataset.act = act; b._a = a; row.appendChild(b); };
      add('Insert', 'ins'); if (tab === 'mine') { add('Rename', 'ren'); add('Folder', 'fold'); add(a.visibility === 'public' ? 'Make private' : 'Share', 'vis'); add('🗑', 'del'); } else { add('♥', 'like'); add('Report', 'rep'); } L.appendChild(row); } }
  d.onclick = async e => { const t = e.target; if (t.dataset.t) { tab = t.dataset.t; render(); return; } const act = t.dataset.act; if (!act) return; const a = t._a;
    try { if (act === 'ins') await insertAsset(a);
      else if (act === 'ren') { const n = prompt('New name', a.name); if (n) await SB.from('assets').update({ name: n.slice(0, 80) }).eq('id', a.id); }
      else if (act === 'fold') { const f = prompt('Folder name (empty for none)', a.folder || ''); if (f !== null) await SB.from('assets').update({ folder: f.slice(0, 40) }).eq('id', a.id); }
      else if (act === 'vis') { if (a.visibility === 'public') await SB.from('assets').update({ visibility: 'private' }).eq('id', a.id); else { const l = prompt('Licence for others: CC0, CC-BY or Blockforge-free\nOnly share assets you made or have the right to share.', 'Blockforge-free'); if (['CC0', 'CC-BY', 'Blockforge-free'].includes(l)) await SB.from('assets').update({ visibility: 'public', license: l }).eq('id', a.id); } }
      else if (act === 'pack') { if (confirm('Share every asset in "' + t._f + '" publicly as a pack?')) await SB.from('assets').update({ visibility: 'public' }).eq('owner', SBU.id).eq('folder', t._f); }
      else if (act === 'del') { if (confirm('Delete "' + a.name + '"? Games using it will lose it.')) { await SB.storage.from('assets').remove([a.path, a.mtl_path].filter(Boolean)); await SB.from('assets').delete().eq('id', a.id); } }
      else if (act === 'like') { const r = await SB.from('asset_likes').insert({ user_id: SBU.id, asset_id: a.id }); if (r.error) await SB.from('asset_likes').delete().eq('user_id', SBU.id).eq('asset_id', a.id); }
      else if (act === 'rep') { const why = prompt('Why are you reporting this asset (stolen, inappropriate, malicious)?'); if (why) { const r = await SB.from('reports').insert({ reporter: SBU.id, target_type: 'asset', target_id: a.id, reason: why.slice(0, 500) }); log(r.error ? r.error.message : 'Report sent. Thank you.', r.error ? 'err' : 'sys'); } }
    } catch (err) { log('Library error: ' + (err.message || err), 'err'); } if (act !== 'ins') render(); };
  d.querySelector('#lk').onchange = e => { kind = e.target.value; render(); }; d.querySelector('#lq').oninput = e => { q = e.target.value.trim(); render(); }; render(); }
/* ---------- animation editor ---------- */
function openAnim() { const o = cur(); if (!o) return; if (!o.anim) { push(); o.anim = { dur: 4, loop: true, auto: true, keys: [] }; } const a = o.anim; let playing = false;
  const d = dlg(`<h3>Animate: ${esc(o.name)}</h3><div class="ar"><label>Duration (s) <input id="ad" type="number" step=".5" min=".5" max="120" value="${a.dur}" style="width:70px"></label><label><input type="checkbox" id="al" ${a.loop ? 'checked' : ''}> Loop</label><label><input type="checkbox" id="aa" ${a.auto ? 'checked' : ''}> Play automatically in game</label></div><div class="ar"><input type="range" id="at" min="0" max="${a.dur}" step=".01" value="0" style="flex:1"><span id="atv">0.00s</span></div><div id="ak" class="ls"></div><div class="ar"><button class="b" id="aadd">◆ Add key at playhead</button><button class="b" id="apl">▶ Preview</button><button class="b" id="aclr">Clear</button><button class="b" data-close>Done</button></div><p class="mu">Set the object to how it should look, add a key. Move the playhead, change it, add another key. Animated solid objects also move their collision.</p>`, false);
  d.style.cssText = 'position:fixed;right:262px;bottom:212px;margin:0;width:480px'; const $d = s => d.querySelector(s), tl = $d('#at'), live = () => objs.includes(o), H = f => () => { if (!live()) return d.close(); f(); };
  const show = () => { $d('#atv').textContent = (+tl.value).toFixed(2) + 's'; }, scrub = () => { show(); const q = a.keys.length ? pose(a, +tl.value) : null; if (q) { o.pos = q.pos; o.rot = q.rot; o.size = q.size; apply(o); } };
  const draw = () => { const L = $d('#ak'); L.innerHTML = a.keys.length ? '' : '<div class="it mu">No keys yet.</div>'; a.keys.forEach((k, i) => { const r = document.createElement('div'); r.className = 'it'; const s = document.createElement('span'); s.textContent = '◆ ' + k.t.toFixed(2) + 's   pos ' + k.pos.map(v => +v.toFixed(1)).join(', '); const g = document.createElement('button'); g.className = 'b'; g.textContent = 'Go'; g.onclick = H(() => { tl.value = k.t; scrub(); insp(); }); const x = document.createElement('button'); x.className = 'b'; x.textContent = '✕'; x.onclick = H(() => { push(); a.keys.splice(i, 1); draw(); autosave(); }); r.append(s, g, x); L.appendChild(r); }); };
  tl.onpointerdown = H(() => push()); tl.oninput = H(scrub); tl.onchange = H(() => insp());
  $d('#aadd').onclick = H(() => { push(); const T = +(+tl.value).toFixed(2); a.keys = a.keys.filter(k => Math.abs(k.t - T) > .004); a.keys.push({ t: T, pos: o.pos.slice(), rot: o.rot.slice(), size: o.size.slice() }); a.keys.sort((x, y) => x.t - y.t); draw(); autosave(); });
  $d('#aclr').onclick = H(() => { push(); a.keys = []; draw(); autosave(); });
  $d('#ad').onchange = H(() => { a.dur = Math.max(.5, Math.min(120, +$d('#ad').value || 4)); tl.max = a.dur; autosave(); }); $d('#al').onchange = H(() => { a.loop = $d('#al').checked; autosave(); }); $d('#aa').onchange = H(() => { a.auto = $d('#aa').checked; autosave(); });
  $d('#apl').onclick = H(() => { playing = !playing; $d('#apl').textContent = playing ? '■ Stop' : '▶ Preview'; if (!playing) return; push(); let last = performance.now(); const step = n => { if (!playing || !d.open || !live()) return; const dt = (n - last) / 1000; last = n; let v = +tl.value + dt; if (v > a.dur) { if (a.loop) v = 0; else { playing = false; v = a.dur; } } tl.value = v; scrub(); requestAnimationFrame(step); }; requestAnimationFrame(step); });
  d.addEventListener('close', () => { playing = false; if (live() && !a.keys.length && o.anim === a) delete o.anim; autosave(); }); draw(); }
/* ---------- inspector extras + toolbar ---------- */
const insp0 = insp; window.insp = () => { insp0(); XT.inspExtra(); };
XT.inspExtra = () => { const o = cur(), el = $('#insp'); if (!o) return; const w = document.createElement('div'); let h = '<h4>Extras</h4>';
  if (o.type === 'terrain') h += `<label class="chk"><input type="checkbox" data-x="sc" ${sculpt.on ? 'checked' : ''}> Sculpt (drag on terrain)</label><div class="f"><span>Brush</span><select data-x="sm">${['raise', 'lower', 'smooth', 'flatten'].map(m => `<option ${m === sculpt.mode ? 'selected' : ''}>${m}</option>`).join('')}</select></div><div class="f"><span>Radius</span><input type="range" min="1" max="20" value="${sculpt.r}" data-x="sr"></div><div class="f"><button class="b" data-x="hills">Generate hills</button> <button class="b" data-x="flat">Flatten all</button></div>`;
  const mx = mixers.get(o.id); if (mx && mx.clips.length) h += `<div class="f"><span>Animation clip</span><select data-x="clip">${mx.clips.map(c => `<option ${c === (o.clip || mx.clips[0]) ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>`;
  if (o.tex) h += '<div class="f"><button class="b" data-x="untex">Remove texture</button></div>'; h += '<div class="f"><button class="b" data-x="anim">Animation editor…</button></div>'; w.innerHTML = h; el.appendChild(w);
  w.oninput = e => { if (e.target.dataset.x === 'sr') sculpt.r = +e.target.value; };
  w.onchange = e => { const t = e.target, x = t.dataset.x; if (x === 'sc') sculpt.on = t.checked; else if (x === 'sm') sculpt.mode = t.value; else if (x === 'clip') { push(); XT.clip(o, t.value); } };
  w.onclick = e => { const x = e.target.dataset.x; if (!x) return; if (x === 'hills' || x === 'flat') { push(); const N = Math.round(Math.sqrt(o.hm.length)); o.hm = x === 'hills' ? hills(N) : o.hm.map(() => .08); terrainFill(meshes.get(o.id).geometry, o, N); autosave(); } else if (x === 'untex') { push(); o.tex = null; apply(o); insp(); } else if (x === 'anim') openAnim(); }; };
const bar = $('#top'), tpl = $('#tpl'), btn = (t, f) => { const b = document.createElement('button'); b.className = 'b'; b.textContent = t; b.onclick = () => { if (mode === 'edit') f(); }; bar.insertBefore(b, tpl); return b; };
btn('⬆ Import', openImport); btn('📦 Library', openLib); btn('⛰ Terrain', addTerrain);
const ps = document.createElement('select'); ps.innerHTML = '<option value="">+ Prop…</option><option value="tree">Tree</option><option value="water">Water</option><option value="road">Road</option><option value="building">Building</option>'; ps.onchange = () => { if (ps.value && mode === 'edit') prop(ps.value); ps.value = ''; }; bar.insertBefore(ps, tpl);
btn('💡 Lighting', openLight); btn('🎞 Animate', () => { if (cur()) openAnim(); else log('Select an object first.', 'err'); });
rebuild(); // build terrain/models from a locally saved project that loaded before this script
})();
