// The office without WebGL: one ready-made picture, a depth picture so furniture can stand in front of people, and staff as sprites.
// It answers the same calls as stage.js, so app.js runs unchanged on top of it.
const img = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('gambar ' + src)); i.src = src; });
const DIR = Math.PI / 4;

export async function createFlat(canvas) {
  const [meta, bg, sheet, dimg] = await Promise.all([fetch('flat.json').then(r => r.json()), img('flat-bg.webp'), img('flat-staff.webp'), img('flat-depth.png')]);
  const { vp: M, pos, center, dist: D0, fov, cw, ch, foot, per, names, keys } = meta, BW = meta.W, BH = meta.H, key = Object.fromEntries(keys.map((k, i) => [k, i]));
  const dc = document.createElement('canvas'); dc.width = dimg.width; dc.height = dimg.height; const dg = dc.getContext('2d', { willReadFrequently: true }); dg.drawImage(dimg, 0, 0);
  const dd = dg.getImageData(0, 0, dc.width, dc.height).data, dw = dc.width, dh = dc.height, ds = BW / dw;
  let g = canvas.getContext('2d'); if (!g) { const own = canvas.cloneNode(); own.removeAttribute('id'); own.style.cssText = 'position:fixed;inset:0;width:100%;height:100%'; canvas.before(own); canvas.style.opacity = 0; g = own.getContext('2d'); } // the 3D attempt may have claimed this canvas
  const out = g.canvas;
  const cell = document.createElement('canvas'); cell.width = cw; cell.height = ch; const cg = cell.getContext('2d', { willReadFrequently: true });
  const base = (x, y, z) => { const w = M[3] * x + M[7] * y + M[11] * z + M[15]; return [((M[0] * x + M[4] * y + M[8] * z + M[12]) / w + 1) / 2 * BW, (1 - (M[1] * x + M[5] * y + M[9] * z + M[13]) / w) / 2 * BH]; };
  const away = (x, y, z) => Math.hypot(x - pos[0], y - pos[1], z - pos[2]), home = away(center[0], 0, center[2]);
  const back = document.createElement('canvas'); let rooms = [], view0 = '', drawn = '', still = 0;
  let W = 1, H = 1, dpr = 1, k = 1, ox = 0, oy = 0; const c = { p: [0, 0, 0], t: center, o: [0, 0] }, people = new Set();
  const camera = { position: { set: (...a) => { c.p = a; } }, lookAt: (...a) => { c.t = a; }, setViewOffset: (w, h, x, y) => { c.o = [x, y]; } };
  function frame() { // turn the 3D camera's distance and target into a zoom and a shift of the picture
    const d = Math.hypot(c.p[0] - c.t[0], c.p[1] - c.t[1], c.p[2] - c.t[2]) || D0, view = (W < H ? 52 : 38) * Math.PI / 360, full = BH / 2 / Math.tan(fov * Math.PI / 360);
    k = Math.min(4, Math.max(W / BW, H / BH, H / 2 / Math.tan(view) / full * D0 / d)); const q = base(...c.t);
    ox = Math.min(0, Math.max(W - BW * k, W / 2 - q[0] * k - c.o[0])); oy = Math.min(0, Math.max(H - BH * k, H / 2 - q[1] * k - c.o[1]));
  }
  function key4(P) {
    const n = ((Math.round(P.yaw / DIR) % 8) + 8) % 8, even = Math.round(n / 2) * 2 % 8;
    if (P.pose === 'walk') return 'w' + n + Math.floor(((P.phase / 1.5708) % 4 + 4) % 4);
    if (P.pose === 'type') return 'type4_' + (Math.floor(P.t * 7) % 2); if (P.pose === 'play') return 'play4'; if (P.pose === 'floor') return 'floor6'; if (P.pose === 'swim') return n > 4 ? 'swim6' : 'swim0';
    return (P.pose === 'sit' ? 'sit' : P.pose === 'fold' ? 'fold' : 'stand') + even;
  }
  // Cutting a person out behind furniture is the slow part, so the cut-out is kept until that person moves or changes pose.
  function person(P) {
    const pose = key4(P), i = key[pose], n = names.indexOf(P.model); if (i == null || n < 0) return; const spot = P.x.toFixed(2) + ',' + P.z.toFixed(2) + ',' + P.seat; if (P.spot !== spot) { P.spot = spot; P.kept = new Map(); } const lift = P.pose === 'sit' ? P.seat - .49 : 0, q = base(P.x, lift, P.z), z = away(P.x, .8, P.z), s = home / z, x0 = q[0] - cw / 2 * s, y0 = q[1] - (ch - foot) * s;
    let own = P.kept.get(pose); if (!own) {
    cg.globalCompositeOperation = 'source-over'; cg.clearRect(0, 0, cw, ch); cg.drawImage(sheet, (i % 30) * cw, (n * per + Math.floor(i / 30)) * ch, cw, ch, 0, 0, cw, ch);
    const near = (z - .75 - meta.d0) / meta.dr * 255, im = cg.getImageData(0, 0, cw, ch), d = im.data, wet = P.pose === 'swim' ? ch - foot + 5 : 1e9;
    for (let y = 0, j = 3; y < ch; y++) { const v = Math.floor((y0 + y * s) / ds); for (let x = 0; x < cw; x++, j += 4) { if (!d[j]) continue; if (y > wet) { d[j] = 0; continue; } const u = Math.floor((x0 + x * s) / ds); if (u >= 0 && v >= 0 && u < dw && v < dh && dd[(v * dw + u) * 4] < near) d[j] = 0; } }
    own = P.at === spot ? document.createElement('canvas') : cell; if (own !== cell) { own.width = cw; own.height = ch; own.getContext('2d').putImageData(im, 0, 0); P.kept.set(pose, own); } else cg.putImageData(im, 0, 0); P.at = spot; }
    if (!P.seat && P.pose !== 'swim' && P.pose !== 'floor') { g.fillStyle = 'rgba(25,8,25,.3)'; g.beginPath(); g.ellipse(q[0], q[1], 11 * s, 4.5 * s, 0, 0, 7); g.fill(); }
    g.drawImage(own, x0, y0, cw * s, ch * s);
  }
  return {
    flat: true, camera, info: () => ({ tier: 'flat', people: people.size }), setSigns() { }, setRooms(l) { rooms = l; drawn = ''; }, setBoard() { }, setDesk() { }, paint() { }, setTier() { },
    size(w, h) { W = w; H = h; dpr = Math.min(1.5, devicePixelRatio || 1); view0 = drawn = ''; out.width = w * dpr; out.height = h * dpr; },
    makePerson(model) { const P = { model, yaw: 0, x: 0, z: 0, t: Math.random() * 9, phase: 0, hipY: 0, pose: 'stand', seat: 0 }; people.add(P); return P; }, removePerson: P => people.delete(P),
    animate(P, pose, dt, speed, seat) { P.pose = pose; P.seat = seat || 0; P.t += dt; if (pose === 'walk') P.phase += Math.min(dt, .1) * speed / 1.45 * 6.283; P.hipY = pose === 'sit' || pose === 'type' ? seat - .85 : pose === 'floor' ? -.8 : pose === 'swim' ? -1.5 : 0; },
    place(P, x, z, yaw, dt) { P.x = x; P.z = z; const a = Math.atan2(Math.sin(yaw - P.yaw), Math.cos(yaw - P.yaw)); P.yaw += a * (1 - Math.exp(-dt * 9)); },
    project(x, y, z) { const q = base(x, y, z); return [q[0] * k + ox, q[1] * k + oy, away(x, y, z), true]; },
    render() { // the big picture is resized only when the view moves; an unchanged frame is not drawn again
      frame(); const v = [k, ox, oy, dpr, W, H].map(n => n.toFixed(3)).join(), list = [...people].sort((a, b) => away(b.x, 0, b.z) - away(a.x, 0, a.z)), now = v + list.map(P => key4(P) + P.x.toFixed(2) + P.z.toFixed(2)).join('|'); if (now === drawn) return; drawn = now;
      const set = c => c.setTransform(k * dpr, 0, 0, k * dpr, ox * dpr, oy * dpr);
      if (v !== view0) { still = 0; view0 = v; set(g); g.imageSmoothingQuality = 'low'; g.drawImage(bg, 0, 0); drawn = ''; }
      else { if (!still) { still = 1; if (back.width !== out.width || back.height !== out.height) { back.width = out.width; back.height = out.height; } const b = back.getContext('2d', { alpha: false }); set(b); b.imageSmoothingQuality = 'high'; b.drawImage(bg, 0, 0); } g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(back, 0, 0); set(g); }
      g.imageSmoothingQuality = 'medium'; for (const P of list) person(P);
      if (k > .62) for (const r of rooms) { const q = base(r.x, 1.72, r.z), s = 1 / k; g.font = `700 ${15 * s}px "Barlow Condensed","Arial Narrow",sans-serif`; const a = g.measureText(r.name).width; g.font = `600 ${13 * s}px "Barlow Condensed","Arial Narrow",sans-serif`; const t = r.app.length > 20 ? r.app.slice(0, 19) + '…' : r.app, b = g.measureText(t).width, w = a + b + 20 * s, x = q[0] - w / 2, y = q[1] - 10 * s; g.fillStyle = '#1b0f26e6'; g.fillRect(x, y, w, 20 * s); g.fillStyle = r.color; g.fillRect(x, y, 3 * s, 20 * s); g.textBaseline = 'middle'; g.fillStyle = '#ffc9a8'; g.fillText(t, x + a + 13 * s, y + 10.5 * s); g.fillStyle = '#fff'; g.font = `700 ${15 * s}px "Barlow Condensed","Arial Narrow",sans-serif`; g.fillText(r.name, x + 7 * s, y + 10.5 * s); } },
  };
}
