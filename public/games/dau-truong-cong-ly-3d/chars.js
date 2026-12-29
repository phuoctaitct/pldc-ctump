/* Đấu trường Công lý 3D — 10 nhân vật dựng bằng mã theo bản đặc tả */
import * as THREE from './vendor/three.module.min.js';
import {
  TAU, lerp, clamp, canvasTex, skinMat, cloth, silk, leather, metal, mat, glow, hairMat, mesh, lathe, G, shell, tube, clothSheet,
  BASE, skeleton, torso, arms, legs, face, headOverlay, locks, braid, mergeGeos, optimize, HC, HR, boot
} from './body.js';

// điểm trên da đầu: az = 0 phía trước, el = 0 ngang tai
export function sp(az, el, k = 1.04) {
  const R = HR * k, c = Math.cos(el);
  const z = Math.cos(az) * c;
  return [HC.x + Math.sin(az) * c * R * 0.9, HC.y + Math.sin(el) * R * 1.12, HC.z + z * R * (z < 0 ? 1.12 : 1)];
}
const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

// thân người cơ bản + khung xương theo vóc dáng
function human(o) {
  const w = o.w, fem = !!o.fem, sh = o.sh || 1;
  const cw = (fem ? 0.162 : 0.19) * w * sh;
  const P = Object.assign({}, BASE, { shoulder: cw * 0.93, hipW: (fem ? 0.098 : 0.092) * lerp(1, w, 0.6) });
  const B = skeleton(P);
  const skin = skinMat(o.skin);
  const def = {
    top: o.top || skin, bottom: o.bottom || o.pants || skin, sleeve: o.sleeve || skin, fore: o.fore || o.sleeve || skin,
    pants: o.pants || skin, boot: o.boot || leather('#2a1d14'), neckMat: skin
  };
  const oo = Object.assign({}, o, def, { skinM: skin });
  torso(B, oo); arms(B, P, oo); legs(B, P, oo);
  const f = face(B, oo);
  return { B, P, skin, lids: f.lids, cw };
}
// lớp giáp/áo phủ ngoài thân: dùng lại mặt cắt thân với hệ số phồng
function chestPlate(B, o, cw, m, k = 1.07, from = -0.04, to = 0.31, th = null) {
  const fem = o.fem ? 1 : 0, w = o.w, waist = (fem ? 0.112 : 0.13) * w;
  const all = [[-0.04, waist * 1.1, 0.095, 0.088], [0.06, cw * 0.86, 0.11 + fem * 0.012, 0.095], [0.13, cw * 0.95, 0.125 + fem * 0.03, 0.1, fem * 0.008],
    [0.2, cw, 0.11 + fem * 0.012, 0.1], [0.27, cw * 0.95, 0.085, 0.092], [0.32, cw * 0.62, 0.06, 0.07]];
  const secs = all.filter(s => s[0] >= from - 1e-6 && s[0] <= to + 1e-6).map(s => [s[0], s[1] * k, s[2] * k + 0.004, s[3] * k + 0.004, s[4] || 0]);
  const g = shell(secs, Object.assign({ radial: 28, e: 0.85 }, th || {}));
  return mesh(g, m, B.chest);
}
function bellyWrap(B, o, m, k = 1.08, y0 = -0.03, y1 = 0.21) {
  const fem = o.fem ? 1 : 0, w = o.w, waist = (fem ? 0.112 : 0.13) * w;
  return mesh(shell([[y0, waist * 1.04 * k, 0.09 * k, 0.085 * k], [(y0 + y1) / 2, waist * k, 0.088 * k, 0.08 * k], [y1, waist * 1.1 * k, 0.095 * k, 0.088 * k]], { radial: 26, e: 0.9 }), m, B.spine);
}
function hipWrap(B, o, m, k = 1.06, y0 = -0.08, y1 = 0.1) {
  const fem = o.fem ? 1 : 0, w = o.w, hipX = lerp(0.145, 0.165, fem) * lerp(1, w, 0.5), waist = (fem ? 0.112 : 0.13) * w;
  return mesh(shell([[y0, hipX * k, 0.1 * k, (0.12 + fem * 0.015) * k], [0.02, hipX * 0.97 * k, 0.095 * k, 0.105 * k], [y1, waist * 1.04 * k, 0.09 * k, 0.085 * k]], { radial: 26, e: 0.9 }), m, B.hips);
}
// váy/vạt áo xòe từ hông
function skirt(B, m, top, bot, len, o = {}) {
  const segs = 8, pr = [];
  for (let i = 0; i <= segs; i++) { const t = i / segs; pr.push([lerp(top, bot, Math.pow(t, o.flare || 0.8)), -len * t]); }
  const g = lathe(pr, 36, o.phi0 || 0, o.phiL || TAU);
  const s = mesh(g, m, B.hips, [0, o.y || 0.04, o.z || 0]);
  s.scale.z = o.sz || 0.85;
  s.userData.sway = 1;
  return s;
}
// vạt vải buông (trước/sau)
function flap(parent, m, w, l, pos, rot = [0, 0, 0], k = 1, taper = 0.9) {
  const g = clothSheet(w, l, 4, 10, taper);
  const s = mesh(g, m, parent, pos, rot); s.userData.sheet = { k, rx: rot[0] }; s.castShadow = true;
  return s;
}
function cape(B, m, w, l, o = {}) {
  const g = clothSheet(w, l, 10, 16, o.taper || 1.35, o.curl === undefined ? -0.3 : o.curl);
  const c = mesh(g, m, B.chest, [0, o.y || 0.31, o.z || -0.11], [0.12, 0, 0]);
  c.userData.sheet = { k: o.k || 1, rx: 0.12, cape: 1 };
  return c;
}
function pauldron(B, side, m, rim, s = 1, o = {}) {
  const sx = side === 'L' ? 1 : -1;
  const g = new THREE.Group(); B['sh' + side].add(g); g.position.set(sx * 0.02, 0.03, 0); g.rotation.z = sx * -0.25;
  for (let i = 0; i < (o.layers || 3); i++) {
    const r = (0.1 - i * 0.012) * s;
    const seg = mesh(G.sphere(r, 22, 10, 0, TAU, 0, Math.PI * 0.55), m, g, [sx * i * 0.018 * s, -i * 0.04 * s, 0], [0, 0, sx * -0.25 * i], [1.15, 0.85, 1.1]);
    if (rim) mesh(G.torus(r * 0.97, 0.006 * s, 5, 26), rim, seg, [0, Math.cos(Math.PI * 0.55) * r * 0.96, 0], [Math.PI / 2, 0, 0]);
  }
  return g;
}
function belt(B, o, m, buckle, k = 1.12, y = 0.07) {
  const fem = o.fem ? 1 : 0, w = o.w, waist = (fem ? 0.112 : 0.13) * w;
  const g = shell([[y - 0.022, waist * 1.04 * k, 0.09 * k, 0.085 * k], [y + 0.022, waist * 1.03 * k, 0.09 * k, 0.085 * k]], { radial: 28, e: 0.9 });
  mesh(g, m, B.hips);
  if (buckle) mesh(G.rbox(0.06, 0.05, 0.016, 0.004), buckle, B.hips, [0, y, 0.09 * k + 0.004]);
}
function bracer(B, side, m, rim, len = 0.15, r = 0.042) {
  const g = mesh(shell([[-0.04, r, r, r], [-0.04 - len * 0.6, r * 0.95, r * 0.92, r * 0.95], [-0.04 - len, r * 0.8, r * 0.74, r * 0.78]], { radial: 18 }), m, B['fore' + side]);
  if (rim) { mesh(G.torus(r * 1.02, 0.005, 5, 20), rim, B['fore' + side], [0, -0.04, 0], [Math.PI / 2, 0, 0]); mesh(G.torus(r * 0.82, 0.005, 5, 20), rim, B['fore' + side], [0, -0.04 - len, 0], [Math.PI / 2, 0, 0]); }
  return g;
}
function greave(B, side, m, rim, w = 1) {
  mesh(shell([[-0.05, 0.054 * w, 0.06 * w, 0.058 * w], [-0.16, 0.05 * w, 0.054 * w, 0.06 * w], [-0.3, 0.04 * w, 0.044 * w, 0.042 * w], [-0.38, 0.036 * w, 0.04 * w, 0.038 * w]], { radial: 18, th0: -0.25 * Math.PI, thL: 1.5 * Math.PI }), m, B['shin' + side]);
  mesh(G.sphere(0.05 * w, 14, 10), m, B['shin' + side], [0, 0.0, 0.03], [0, 0, 0], [1, 0.9, 0.8]);
  if (rim) mesh(G.torus(0.05 * w, 0.004, 5, 18, Math.PI * 1.5), rim, B['shin' + side], [0, -0.05, 0], [Math.PI / 2, 0, Math.PI * 0.25 + Math.PI]);
}
function glyphTex(color, kind) {
  return canvasTex(256, 64, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.strokeStyle = color; g.fillStyle = color; g.lineWidth = 3; g.shadowColor = color; g.shadowBlur = 8;
    for (let i = 0; i < 8; i++) {
      const x = 16 + i * 30;
      g.beginPath();
      if (kind === 'scale') { g.moveTo(x, 14); g.lineTo(x, 50); g.moveTo(x - 10, 22); g.lineTo(x + 10, 22); g.arc(x - 10, 34, 6, Math.PI, 0, true); g.moveTo(x + 16, 34); g.arc(x + 10, 34, 6, 0, Math.PI, false); }
      else { g.moveTo(x - 8, 14); g.lineTo(x + 8, 14); g.lineTo(x, 32); g.lineTo(x + 8, 50); g.lineTo(x - 8, 50); }
      g.stroke();
    }
  });
}

// ---------------------------------------------------------------- 1. AUREON — Thẩm phán tối cao
function aureon() {
  const black = cloth('#141417', { roughness: 0.75 }), wine = silk('#6e1a2a'), bronze = metal('#a07943', 0.36), gold = metal('#d9ad57', 0.22), steel = metal('#2c2f35', 0.4);
  const o = { w: 1.22, sh: 1.08, skin: '#c08d6c', eye: '#c98b2c', hair: '#3a3a3e', brow: '#8b8e94', jaw: 1.0, square: true, chin: 0.06, ridge: 0.06, browC: '#8b8e94', cheek: 0.04, noseW: 1.15,
    top: black, bottom: black, sleeve: black, fore: bronze, pants: black, boot: leather('#1b1612'), glove: leather('#2a2018'), browY: -0.004, browW: 1.3 };
  const { B, P, lids, cw } = human(o);
  // tóc bạc đen vuốt ngược + râu cắt tỉa
  headOverlay(B, o, 'hair', '#a9adb3', 1.04, 1, { sy: 1.06, lift: 0.005, line: 0.66, temple: 0.06, side: 0.55 });
  headOverlay(B, o, 'shortbeard', '#7d8087', 1.03, 1);
  headOverlay(B, o, 'stubble', '#55575c', 1.012, 0.6);
  // giáp ngực đồng + cổ áo đỏ rượu vang
  chestPlate(B, o, cw, bronze, 1.08, 0.04, 0.3, { th0: -Math.PI * 0.05, thL: Math.PI * 1.1, flip: false });
  const plate = chestPlate(B, o, cw, steel, 1.03, -0.04, 0.32);
  mesh(G.torus(0.07, 0.03, 10, 26), wine, B.chest, [0, 0.33, 0.005], [Math.PI / 2 - 0.2, 0, 0], [1.25, 1.1, 1]);
  mesh(G.torus(0.105, 0.01, 6, 30, Math.PI), gold, B.chest, [0, 0.3, 0.03], [Math.PI / 2 - 0.15, 0, Math.PI], [1.2, 0.9, 1]);
  const emb = mesh(new THREE.CircleGeometry(0.045, 28), glow('#ffc45e', 1.1), B.chest, [0, 0.17, cw * 0.0 + 0.148], [-0.08, 0, 0]); emb.castShadow = false;
  mesh(G.torus(0.05, 0.007, 6, 28), gold, B.chest, [0, 0.17, 0.146], [-0.08, 0, 0]);
  for (const s of ['L', 'R']) pauldron(B, s, bronze, gold, 1.15, { layers: 3 });
  bellyWrap(B, o, black, 1.1);
  belt(B, o, leather('#2a1e16'), gold, 1.16);
  // áo choàng thẩm phán dài + lớp lót đỏ
  skirt(B, black, 0.19, 0.38, 0.86, { y: 0.06, sz: 0.88 });
  skirt(B, wine, 0.17, 0.33, 0.8, { y: 0.05, phi0: -0.45, phiL: 0.9, z: 0.004 });
  cape(B, cloth('#24090f'), 0.48, 1.05, { taper: 1.5 });
  for (const s of ['L', 'R']) { bracer(B, s, bronze, gold, 0.17, 0.046); greave(B, s, bronze, gold, 1.15); }
  // đại chùy Phán quyết
  const wpn = new THREE.Group(); wpn.position.set(0, -0.075, 0.015); B.handR.add(wpn);
  mesh(G.cyl(0.021, 0.025, 1.2, 14), leather('#3a2718'), wpn, [0, 0, 0.36], [Math.PI / 2, 0, 0]);
  for (const z of [-0.16, -0.06, 0.04, 0.14]) mesh(G.torus(0.025, 0.006, 6, 16), gold, wpn, [0, 0, z]);
  mesh(G.sphere(0.04, 14, 10), gold, wpn, [0, 0, -0.26]);
  const head = new THREE.Group(); head.position.z = 0.98; wpn.add(head);
  mesh(G.rbox(0.48, 0.26, 0.26, 0.03), steel, head);
  for (const x of [-0.2, 0.2]) mesh(G.rbox(0.06, 0.3, 0.3, 0.012), gold, head, [x, 0, 0]);
  for (const x of [-0.26, 0.26]) mesh(G.cyl(0.11, 0.12, 0.03, 24), gold, head, [x, 0, 0], [0, 0, Math.PI / 2]);
  const rune = glow('#ffc861', 2.2, { map: glyphTex('#ffd27a', 'scale'), transparent: true, depthWrite: false });
  for (const zs of [-1, 1]) { const r = mesh(new THREE.PlaneGeometry(0.34, 0.085), rune, head, [0, 0, zs * 0.1315], [0, zs < 0 ? Math.PI : 0, 0]); r.castShadow = false; }
  for (const ys of [-1, 1]) { const r = mesh(new THREE.PlaneGeometry(0.34, 0.085), rune, head, [0, ys * 0.1315, 0], [-ys * Math.PI / 2, 0, 0]); r.castShadow = false; }
  return { B, P, lids, weapon: wpn, tip: head, glowMats: [rune, emb.material], color: '#ffc861', kind: 'maul' };
}

// mái tóc khối (bob, tóc dài): ôm quanh đầu, chừa khoảng mặt
function hairCap(B, m, o = {}) {
  const k = o.k || 1.12, bot = o.bottom === undefined ? HC.y - HR * 0.4 : o.bottom, flare = o.flare || 1.0, open = o.open === undefined ? 0.95 : o.open, back = o.back || 1.18;
  const y0 = HC.y, secs = [];
  const tops = [[1.2, 0.04], [1.15, 0.45], [1.0, 0.8], [0.75, 0.96], [0.4, 1.02], [0.0, 1.03]];
  for (const [yy, r] of tops) secs.push([y0 + yy * HR * 1.12, HR * r * k * 0.92, HR * r * k * 0.98, HR * r * k * back, HC.z - 0.006, 0]);
  const yb = y0;
  const n = 4;
  for (let i = 1; i <= n; i++) { const t = i / n, y = lerp(yb, bot, t); const r = HR * 1.03 * k * lerp(1, flare, t); secs.push([y, r * 0.92, r * 0.9 * (1 - 0.25 * t), r * back, HC.z - 0.006 - 0.02 * t, 0]); }
  const g = shell(secs, { radial: 30, th0: Math.PI / 2 + open, thL: TAU - 2 * open, sub: 3 });
  const h = mesh(g, m, B.head);
  if (o.bangs) {
    const bg = shell([[HC.y + HR * 1.02, HR * 0.6, HR * 1.06, HR * 0.3, HC.z, o.bangX || 0], [HC.y + HR * 0.72, HR * 0.86, HR * 1.12, HR * 0.3, HC.z, o.bangX || 0], [HC.y + HR * (o.bangs), HR * 0.8, HR * 1.12, HR * 0.3, HC.z + 0.004, (o.bangX || 0) * 1.3]],
      { radial: 24, th0: Math.PI / 2 - (o.bangW || 0.9), thL: 2 * (o.bangW || 0.9) });
    mesh(bg, m, B.head);
  }
  return h;
}
function ponytail(parent, m, base, dir, len, r = 0.03, n = 9) {
  const L = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, ox = Math.cos(a) * r * 0.5, oz = Math.sin(a) * r * 0.5;
    const pts = [add(base, [ox * 0.4, 0, oz * 0.4]), add(base, [ox + dir[0] * len * 0.25, dir[1] * len * 0.25, oz + dir[2] * len * 0.25 - 0.02]),
      add(base, [ox * 1.4 + dir[0] * len * 0.6, dir[1] * len * 0.6, oz * 1.3 + dir[2] * len * 0.6 - 0.04]), add(base, [ox * 0.8 + dir[0] * len, dir[1] * len, oz + dir[2] * len - 0.05])];
    L.push(pts);
  }
  const g = new THREE.Group(); parent.add(g);
  locks(g, m, L.map(p => p.map(q => [q[0] - base[0], q[1] - base[1], q[2] - base[2]])), r * 0.55, 0.003, 0.7);
  g.position.set(base[0], base[1], base[2]); g.userData.hair = 1;
  return g;
}
function bladeGeo(len, w0, w1, thick = 0.008, curve = 0, tip = 0.12) {
  const s = new THREE.Shape();
  s.moveTo(-w0 / 2, 0); s.quadraticCurveTo(-w1 / 2 - curve, len * 0.5, -w1 / 2, len * (1 - tip)); s.lineTo(0, len); s.lineTo(w1 / 2, len * (1 - tip));
  s.quadraticCurveTo(w1 / 2 - curve, len * 0.5, w0 / 2, 0); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelThickness: thick * 0.6, bevelSize: Math.min(w0, w1) * 0.22, bevelSegments: 1, curveSegments: 10 });
  g.translate(0, 0, -thick / 2); g.rotateX(Math.PI / 2);
  return g; // lưỡi hướng +z
}
function weaponGroup(B, side = 'R') { const g = new THREE.Group(); g.position.set(0, -0.075, 0.015); B['hand' + side].add(g); return g; }

// ---------------------------------------------------------------- 2. THEMIRA — Nữ thần Công lý
function themira() {
  const ivory = metal('#e8e0cc', 0.32, { metalness: 0.6 }), gold = metal('#d8b04a', 0.22), white = silk('#f6f2e8'), sky = glow('#bde6fa', 1.8), steel = metal('#e6eaee', 0.15);
  const o = { w: 0.94, fem: true, skin: '#efcfb5', eye: '#7aa6c8', hair: '#e9e4d6', browC: '#cfc7b2', jaw: 0.72, chin: 0.03, cheek: 0.03,
    top: ivory, bottom: white, sleeve: white, fore: ivory, pants: white, boot: metal('#d8cfb8', 0.3, { metalness: 0.7 }), glove: leather('#efe6d6') };
  const { B, P, lids, cw } = human(o);
  const hm = hairMat('#ece6d4');
  headOverlay(B, o, 'hair', '#e4ddc8', 1.035, 1, { sy: 1.05, line: 0.66, temple: 0.02, side: 0.45, part: 0.25 });
  hairCap(B, hm, { k: 1.1, bottom: HC.y - 0.02, open: 1.05, flare: 1.0 });
  braid(B.head, hm, [sp(Math.PI, 0.2, 1.1), add(sp(Math.PI, -0.3, 1.2), [0, -0.02, -0.02]), [0.02, -0.18, -0.17], [0.03, -0.4, -0.16]], 0.026, 16).userData.hair = 1;
  // khăn bịt mắt
  mesh(shell([[0.098, HR * 0.98, HR * 1.0, HR * 1.02, HC.z], [0.13, HR * 0.99, HR * 1.0, HR * 1.03, HC.z]], { radial: 32 }), silk('#ffffff'), B.head);
  for (let i = 0; i < 2; i++) flap(B.head, silk('#ffffff'), 0.03, 0.2, [0.02 - i * 0.04, 0.112, HC.z - HR * 1.04], [0.2, 0, (i ? -0.2 : 0.2)], 1.2, 0.6);
  // vương miện 5 cánh
  const cr = new THREE.Group(); cr.position.set(0, HC.y + 0.072, HC.z); cr.rotation.x = -0.12; B.head.add(cr);
  mesh(G.torus(HR * 0.93, 0.006, 6, 40), gold, cr, [0, 0, 0], [Math.PI / 2, 0, 0], [1, 1.12, 1]);
  for (let i = -2; i <= 2; i++) { const a = i * 0.38; const p = mesh(new THREE.ConeGeometry(0.012, 0.07 - Math.abs(i) * 0.012, 4), gold, cr, [Math.sin(a) * HR * 0.93, 0.03 - Math.abs(i) * 0.006, Math.cos(a) * HR * 1.04], [0.15, 0, -a * 0.2]); }
  mesh(G.sphere(0.011, 10, 8), sky, cr, [0, 0.012, HR * 1.05]);
  // giáp vảy ngà
  chestPlate(B, o, cw, ivory, 1.06, 0.0, 0.3);
  mesh(G.torus(0.09, 0.008, 6, 30, Math.PI), gold, B.chest, [0, 0.29, 0.02], [Math.PI / 2 - 0.2, 0, Math.PI], [1.3, 1, 1]);
  mesh(new THREE.OctahedronGeometry(0.022), sky, B.chest, [0, 0.18, 0.15]);
  for (const s of ['L', 'R']) pauldron(B, s, ivory, gold, 0.85, { layers: 2 });
  belt(B, o, gold, sky, 1.1);
  skirt(B, white, 0.16, 0.34, 0.78, { y: 0.06, sz: 0.85 });
  for (let i = -1; i <= 1; i++) flap(B.hips, ivory, 0.09, 0.32, [i * 0.1, 0.04, 0.12], [0.08, 0, 0], 0.5, 0.8);
  // áo choàng 3 vạt
  for (let i = -1; i <= 1; i++) { const c = cape(B, silk('#f3efe3'), 0.18, 1.05 - Math.abs(i) * 0.12, { taper: 1.2, y: 0.3, z: -0.11 }); c.position.x = i * 0.13; c.rotation.y = i * 0.25; }
  for (const s of ['L', 'R']) { bracer(B, s, ivory, gold, 0.15, 0.036); greave(B, s, ivory, gold, 0.95); }
  // trường kiếm rãnh sáng
  const wpn = weaponGroup(B);
  mesh(G.cyl(0.016, 0.018, 0.2, 12), leather('#efe6d6'), wpn, [0, 0, 0.0], [Math.PI / 2, 0, 0]);
  mesh(G.rbox(0.2, 0.025, 0.035, 0.008), gold, wpn, [0, 0, 0.11]);
  mesh(G.sphere(0.024, 12, 10), gold, wpn, [0, 0, -0.11]);
  mesh(bladeGeo(0.88, 0.05, 0.042, 0.008, 0, 0.1), steel, wpn, [0, 0, 0.12]);
  const fuller = glow('#d8f2ff', 2.6); mesh(G.box(0.012, 0.014, 0.72), fuller, wpn, [0, 0, 0.5]);
  // cán cân vàng tay trái
  const sc = new THREE.Group(); sc.position.set(0, -0.09, 0.02); B.handL.add(sc);
  mesh(G.cyl(0.006, 0.006, 0.22, 8), gold, sc, [0, 0.06, 0]);
  mesh(G.sphere(0.014, 10, 8), gold, sc, [0, 0.175, 0]);
  const beam = new THREE.Group(); beam.position.y = 0.16; sc.add(beam);
  mesh(G.cyl(0.005, 0.005, 0.3, 8), gold, beam, [0, 0, 0], [0, 0, Math.PI / 2]);
  const pans = [];
  for (const x of [-0.15, 0.15]) {
    const pan = new THREE.Group(); pan.position.set(x, 0, 0); beam.add(pan);
    for (let k = 0; k < 3; k++) { const a = k * TAU / 3; mesh(G.cyl(0.0015, 0.0015, 0.12, 4), gold, pan, [Math.cos(a) * 0.02, -0.06, Math.sin(a) * 0.02], [Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3]); }
    mesh(lathe([[0, 0], [0.045, 0.004], [0.055, 0.02]], 20), gold, pan, [0, -0.13, 0]);
    mesh(G.sphere(0.014, 10, 8), sky, pan, [0, -0.115, 0]);
    pans.push(pan);
  }
  beam.userData.scale = pans;
  return { B, P, lids, weapon: wpn, tip: wpn, glowMats: [fuller, sky], color: '#bde6fa', kind: 'sword', scaleBeam: beam };
}

// ---------------------------------------------------------------- 3. VALTOR — Hộ vệ Hiến pháp
function valtor() {
  const plate = metal('#3f5d78', 0.3), dark = metal('#1f3346', 0.38), silver = metal('#b9c7d4', 0.2), lea = leather('#6b4a2b'), blue = glow('#a8c8ff', 1.6);
  const o = { w: 1.3, sh: 1.12, skin: '#6e4a34', eye: '#3a2a1e', hair: '#1b1512', browC: '#1b1512', jaw: 1.0, square: true, chin: 0.05, ridge: 0.08, cheek: 0.05, noseW: 1.25,
    top: dark, bottom: dark, sleeve: plate, fore: plate, pants: leather('#2b2622'), boot: plate, glove: leather('#3a2a1e'), browW: 1.25 };
  const { B, P, lids, cw } = human(o);
  headOverlay(B, o, 'hair', '#1d1714', 1.008, 1, { line: 0.66, side: 0.5, temple: 0.03 });
  headOverlay(B, o, 'shortbeard', '#1d1714', 1.022, 1, { top: 0.38 });
  // vết sẹo
  const scar = mesh(new THREE.PlaneGeometry(0.006, 0.05), skinMat('#8a5a44', { roughness: 0.4 }), B.head, [-0.05, 0.128, 0.1], [0, -0.45, 0.25]); scar.castShadow = false;
  chestPlate(B, o, cw, plate, 1.09, -0.04, 0.32);
  chestPlate(B, o, cw, silver, 1.1, 0.12, 0.2, { th0: Math.PI * 0.25, thL: Math.PI * 0.5 });
  bellyWrap(B, o, plate, 1.12); hipWrap(B, o, dark, 1.1);
  mesh(G.torus(0.085, 0.022, 8, 26), lea, B.chest, [0, 0.31, -0.005], [Math.PI / 2 - 0.1, 0, 0], [1.25, 1.1, 1]);
  for (const s of ['L', 'R']) pauldron(B, s, plate, silver, 1.3, { layers: 3 });
  belt(B, o, lea, silver, 1.18);
  for (let i = -1; i <= 1; i += 2) flap(B.hips, plate, 0.13, 0.28, [i * 0.09, 0.03, 0.115], [0.05, 0, 0], 0.4, 0.8);
  flap(B.hips, lea, 0.12, 0.34, [0, 0.04, 0.12], [0.05, 0, 0], 0.6, 0.9);
  cape(B, cloth('#24384c'), 0.55, 0.95, { taper: 1.3 });
  for (const s of ['L', 'R']) { bracer(B, s, plate, silver, 0.17, 0.05); greave(B, s, plate, silver, 1.25); }
  // tháp khiên đỉnh cong + biểu tượng sách mở
  const sh = new THREE.Group(); sh.position.set(0.07, -0.12, 0.05); sh.rotation.set(0, Math.PI / 2, 0); B.foreL.add(sh);
  const ss = new THREE.Shape(); ss.moveTo(-0.28, -0.42); ss.lineTo(0.28, -0.42); ss.lineTo(0.3, 0.3); ss.quadraticCurveTo(0, 0.5, -0.3, 0.3); ss.closePath();
  const sg = new THREE.ExtrudeGeometry(ss, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.02, bevelSegments: 2, curveSegments: 16 });
  sg.translate(0, 0, -0.02);
  const pa = sg.attributes.position; for (let i = 0; i < pa.count; i++) { const x = pa.getX(i); pa.setZ(i, pa.getZ(i) - x * x * 0.5); } sg.computeVertexNormals();
  mesh(sg, plate, sh);
  const rim = new THREE.Shape(); rim.moveTo(-0.3, -0.44); rim.lineTo(0.3, -0.44); rim.lineTo(0.32, 0.31); rim.quadraticCurveTo(0, 0.53, -0.32, 0.31); rim.closePath();
  const hole = new THREE.Path(); hole.moveTo(-0.27, -0.41); hole.lineTo(0.27, -0.41); hole.lineTo(0.29, 0.3); hole.quadraticCurveTo(0, 0.48, -0.29, 0.3); hole.closePath(); rim.holes.push(hole);
  const rg = new THREE.ExtrudeGeometry(rim, { depth: 0.07, bevelEnabled: false }); rg.translate(0, 0, -0.035);
  const rp = rg.attributes.position; for (let i = 0; i < rp.count; i++) { const x = rp.getX(i); rp.setZ(i, rp.getZ(i) - x * x * 0.5); } rg.computeVertexNormals();
  mesh(rg, silver, sh);
  const book = new THREE.Group(); book.position.set(0, 0.02, 0.045); sh.add(book);
  for (const sx of [-1, 1]) mesh(G.rbox(0.13, 0.17, 0.012, 0.004), silver, book, [sx * 0.068, 0, 0], [0, sx * -0.25, 0]);
  const bl = mesh(G.box(0.008, 0.18, 0.02), blue, book, [0, 0, 0.004]);
  // đoản kiếm
  const wpn = weaponGroup(B);
  mesh(G.cyl(0.018, 0.02, 0.16, 10), lea, wpn, [0, 0, 0], [Math.PI / 2, 0, 0]);
  mesh(G.rbox(0.16, 0.03, 0.04, 0.008), silver, wpn, [0, 0, 0.09]);
  mesh(bladeGeo(0.55, 0.06, 0.05, 0.01), metal('#d6dde4', 0.18), wpn, [0, 0, 0.1]);
  return { B, P, lids, weapon: wpn, tip: wpn, glowMats: [blue], color: '#a8c8ff', kind: 'shield', shield: sh };
}

// ---------------------------------------------------------------- 4. NYXARA — Luật sư Bóng đêm
function nyxara() {
  const coat = leather('#1c1424'), purple = silk('#3a2850'), trim = metal('#9a8fb0', 0.3), vio = glow('#b07cf0', 2.2), bladeM = metal('#2a2633', 0.18);
  const o = { w: 0.9, fem: true, skin: '#e3c0a6', eye: '#8b7aa8', hair: '#0e0b12', browC: '#14101a', jaw: 0.7, chin: 0.03, cheek: 0.035, browTilt: 0.006,
    top: coat, bottom: coat, sleeve: coat, fore: coat, pants: leather('#141018'), boot: leather('#120e16'), glove: leather('#18121e'), eyeGlow: '#2a1240' };
  const { B, P, lids, cw } = human(o);
  const hm = hairMat('#121016');
  headOverlay(B, o, 'hair', '#141118', 1.03, 1, { line: 0.66, side: 0.45 });
  hairCap(B, hm, { k: 1.12, bottom: HC.y - HR * 0.62, open: 0.85, flare: 1.08, bangs: 0.48, bangW: 0.8, bangX: 0.012 });
  braid(B.head, hm, [sp(-1.3, 0.3, 1.1), sp(-1.5, -0.2, 1.15), [-0.1, -0.06, 0.0]], 0.012, 10);
  // mũ trùm hạ sau gáy
  mesh(shell([[0.32, 0.07, 0.05, 0.08, -0.02], [0.37, 0.1, 0.07, 0.12, -0.05], [0.42, 0.11, 0.06, 0.14, -0.08], [0.47, 0.08, 0.03, 0.12, -0.1]], { radial: 24, th0: Math.PI * 0.7, thL: Math.PI * 1.6 }), purple, B.chest);
  chestPlate(B, o, cw, coat, 1.05, -0.04, 0.32);
  // áo khoác bất đối xứng: một vạt dài bên trái
  skirt(B, coat, 0.16, 0.26, 0.42, { y: 0.06, sz: 0.85, phi0: Math.PI * 0.6, phiL: Math.PI * 1.6 });
  flap(B.hips, coat, 0.16, 0.72, [0.1, 0.04, 0.1], [0.04, 0.2, 0], 0.8, 0.7);
  flap(B.hips, purple, 0.1, 0.6, [-0.12, 0.04, 0.08], [0.04, -0.3, 0], 0.8, 0.6);
  belt(B, o, leather('#2a2030'), trim, 1.12, 0.06); belt(B, o, leather('#2a2030'), null, 1.14, 0.0);
  for (const sx of [-1, 1]) mesh(G.rbox(0.012, 0.18, 0.006, 0.002), trim, B.chest, [sx * 0.045, 0.14, 0.135], [0, 0, sx * 0.12]);
  for (const s of ['L', 'R']) { bracer(B, s, leather('#2a2030'), trim, 0.14, 0.036); }
  mesh(G.torus(0.09, 0.006, 6, 24), trim, B.thighL, [0, -0.2, 0], [Math.PI / 2, 0, 0]);
  const mkBlade = (side, rev) => {
    const w = weaponGroup(B, side);
    mesh(G.cyl(0.015, 0.016, 0.13, 10), leather('#2a2030'), w, [0, 0, 0], [Math.PI / 2, 0, 0]);
    mesh(G.rbox(0.09, 0.02, 0.03, 0.006), trim, w, [0, 0, 0.07 * (rev ? -1 : 1)]);
    const b = mesh(bladeGeo(0.5, 0.04, 0.03, 0.006, 0.05, 0.22), bladeM, w, [0, 0, 0.075 * (rev ? -1 : 1)], [rev ? Math.PI : 0, 0, 0]);
    const edge = mesh(G.box(0.004, 0.006, 0.42), vio, b, [0.018, 0, 0.22]); edge.rotation.y = -0.04;
    return w;
  };
  const wR = mkBlade('R', false), wL = mkBlade('L', true);
  return { B, P, lids, weapon: wR, weapon2: wL, tip: wR, glowMats: [vio], color: '#b07cf0', kind: 'blades' };
}

// ---------------------------------------------------------------- 5. RAGNOR — Chiến binh Pháp quyền
function ragnor() {
  const armor = metal('#1c1a1a', 0.42), red = metal('#7a1e16', 0.38, { metalness: 0.7 }), lea = leather('#5a3a26'), fire = glow('#ff7a2a', 2.6), fur = cloth('#3a2a1c', { roughness: 1 });
  const o = { w: 1.3, sh: 1.1, skin: '#c58a64', eye: '#5a3a22', hair: '#7a2e14', browC: '#6a2a12', jaw: 0.98, square: true, chin: 0.05, ridge: 0.09, cheek: 0.04, browW: 1.3,
    top: armor, bottom: lea, sleeve: skinMat('#c58a64'), fore: skinMat('#c58a64'), pants: leather('#2a201a'), boot: leather('#221812'), glove: leather('#3a2216') };
  const { B, P, lids, cw } = human(o);
  const hm = hairMat('#8a3418');
  headOverlay(B, o, 'hair', '#7a2e14', 1.04, 1, { line: 0.66, side: 0.52, sy: 1.04, temple: 0.07 });
  ponytail(B.head, hm, sp(Math.PI, 1.05, 1.08), [0, -0.9, -0.5], 0.42, 0.034, 10);
  headOverlay(B, o, 'beard', '#7a2e14', 1.03, 1, { top: 0.4 });
  // hình xăm trên cánh tay
  const tat = canvasTex(128, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = '#1a1414'; g.lineWidth = 5; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(0, 20 + i * 28); g.lineTo(32, 6 + i * 28); g.lineTo(64, 20 + i * 28); g.lineTo(96, 6 + i * 28); g.lineTo(128, 20 + i * 28); g.stroke(); } });
  mesh(shell([[-0.05, 0.064, 0.062, 0.062], [-0.2, 0.052, 0.058, 0.05]], { radial: 16 }), new THREE.MeshStandardMaterial({ map: tat, transparent: true, roughness: 0.6, depthWrite: false }), B.armL).userData.overlay = 1;
  chestPlate(B, o, cw, armor, 1.08, -0.04, 0.32);
  chestPlate(B, o, cw, red, 1.09, 0.08, 0.24, { th0: Math.PI * 0.2, thL: Math.PI * 0.6 });
  bellyWrap(B, o, armor, 1.1);
  mesh(G.torus(0.09, 0.028, 8, 24), fur, B.chest, [0, 0.31, -0.015], [Math.PI / 2 - 0.12, 0, 0], [1.3, 1.15, 1]);
  pauldron(B, 'L', red, metal('#2a2626', 0.3), 1.55, { layers: 4 });
  for (let i = 0; i < 3; i++) mesh(new THREE.ConeGeometry(0.018, 0.08, 6), metal('#b8b0a8', 0.3), B.shL, [0.05 + i * 0.04, 0.12 - i * 0.02, 0], [0, 0, -0.3 - i * 0.2]);
  belt(B, o, lea, red, 1.18);
  for (let i = -1; i <= 1; i++) flap(B.hips, i ? lea : red, 0.12, 0.36, [i * 0.11, 0.03, 0.115], [0.06, 0, 0], 0.5, 0.75);
  cape(B, cloth('#3a0e0a'), 0.5, 0.9, { taper: 1.2 });
  for (const s of ['L', 'R']) { bracer(B, s, armor, red, 0.17, 0.05); greave(B, s, armor, red, 1.25); }
  // đại đao 185 cm, rãnh đỏ → cam
  const wpn = weaponGroup(B);
  mesh(G.cyl(0.02, 0.022, 0.42, 12), lea, wpn, [0, 0, 0.02], [Math.PI / 2, 0, 0]);
  mesh(G.rbox(0.3, 0.04, 0.06, 0.012), red, wpn, [0, 0, 0.24]);
  mesh(G.sphere(0.03, 12, 10), red, wpn, [0, 0, -0.2]);
  const bl = mesh(bladeGeo(1.3, 0.14, 0.12, 0.014, 0, 0.12), metal('#3a3330', 0.3), wpn, [0, 0, 0.26]);
  mesh(G.box(0.014, 0.022, 1.08), fire, wpn, [0.03, 0, 0.82]); mesh(G.box(0.014, 0.022, 1.08), fire, wpn, [-0.03, 0, 0.82]);
  return { B, P, lids, weapon: wpn, tip: wpn, glowMats: [fire], color: '#ff7a2a', kind: 'greatsword' };
}

// ---------------------------------------------------------------- 6. ELARIA — Cung thủ Chân lý
function elaria() {
  const moss = leather('#4b5b32'), brown = leather('#6b4e31'), green = glow('#7cd67a', 2.2), dark = leather('#3a2a1c'), wood = leather('#5a3d22');
  const o = { w: 0.9, fem: true, skin: '#e8c4a4', eye: '#4f8a42', hair: '#6b3a1e', browC: '#5a3018', jaw: 0.72, chin: 0.03, cheek: 0.03,
    top: moss, bottom: brown, sleeve: cloth('#5a6a3c'), fore: brown, pants: leather('#3e3424'), boot: dark, glove: dark };
  const { B, P, lids, cw } = human(o);
  const hm = hairMat('#7a4320');
  headOverlay(B, o, 'hair', '#6b3a1e', 1.035, 1, { line: 0.66, side: 0.48, sy: 1.04 });
  ponytail(B.head, hm, sp(Math.PI, 0.95, 1.06), [0, -0.95, -0.35], 0.4, 0.03, 10);
  chestPlate(B, o, cw, moss, 1.05, -0.04, 0.32);
  mesh(G.rbox(0.05, 0.42, 0.01, 0.004), brown, B.chest, [0.0, 0.16, 0.13], [0, 0, 0.62]);
  skirt(B, moss, 0.16, 0.25, 0.34, { y: 0.06, sz: 0.86 });
  belt(B, o, brown, metal('#b08d3c', 0.3), 1.12);
  for (const s of ['L', 'R']) bracer(B, s, brown, null, 0.16, 0.034);
  mesh(G.sphere(0.06, 14, 10, 0, TAU, 0, Math.PI / 2), brown, B.shL, [0.02, 0.02, 0], [0, 0, -0.3], [1.1, 0.7, 1]);
  // ống tên sau lưng
  const q = new THREE.Group(); q.position.set(-0.06, 0.12, -0.12); q.rotation.set(0.15, 0, 0.45); B.chest.add(q);
  mesh(G.cyl(0.045, 0.04, 0.48, 14), brown, q, [0, 0, 0]);
  for (let i = 0; i < 6; i++) { const a = i * 1.1; mesh(G.cyl(0.003, 0.003, 0.14, 4), wood, q, [Math.cos(a) * 0.025, 0.3, Math.sin(a) * 0.025]); mesh(G.box(0.02, 0.04, 0.002), cloth('#e8e2d0'), q, [Math.cos(a) * 0.025, 0.35, Math.sin(a) * 0.025], [0, a, 0]); }
  // cung 165 cm, đầu cánh
  const bow = new THREE.Group(); bow.position.set(0, -0.08, 0.02); B.handL.add(bow);
  const limbPts = []; for (let i = 0; i <= 12; i++) { const t = i / 12 - 0.5, y = t * 1.5; limbPts.push([0, y, -0.18 * (1 - Math.pow(2 * t, 2)) + 0.06 * Math.pow(2 * t, 4)]); }
  const bm = mesh(tube(limbPts, 0.018, 0.012, 24, 8), wood, bow, [0, 0, 0.16]);
  for (const ys of [-1, 1]) mesh(new THREE.ConeGeometry(0.03, 0.12, 4), metal('#b08d3c', 0.3), bow, [0, ys * 0.76, 0.22], [ys > 0 ? -0.4 : Math.PI + 0.4, 0, 0], [1, 1, 0.3]);
  mesh(G.cyl(0.0025, 0.0025, 1.52, 4), green, bow, [0, 0, -0.02]);
  mesh(G.cyl(0.022, 0.022, 0.12, 10), dark, bow, [0, 0, -0.02]);
  const arrow = new THREE.Group(); arrow.position.set(0, -0.06, 0.02); B.handR.add(arrow); arrow.visible = false;
  mesh(G.cyl(0.004, 0.004, 0.75, 6), green, arrow, [0, 0, 0.37], [Math.PI / 2, 0, 0]);
  const wpn = new THREE.Group(); B.handR.add(wpn);
  return { B, P, lids, weapon: wpn, tip: bow, glowMats: [green], color: '#7cd67a', kind: 'bow', bow, arrow };
}

// ---------------------------------------------------------------- 7. ORION — Hiền giả Tri thức
function orion() {
  const indigo = cloth('#24305e'), indigo2 = cloth('#1a2448'), gold = metal('#b08d3c', 0.3), cream = cloth('#d8d2c2'), blue = glow('#5bb6f0', 2.4);
  const o = { w: 1.0, skin: '#d9b294', eye: '#6a8aa8', hair: '#d8dade', browC: '#e6e6e8', jaw: 0.82, chin: 0.04, ridge: 0.05, browW: 1.4, browTilt: 0.008,
    top: indigo, bottom: indigo, sleeve: indigo, fore: indigo, pants: indigo2, boot: leather('#2a2018'), glove: skinMat('#d9b294') };
  const { B, P, lids, cw } = human(o);
  const hm = hairMat('#e4e6ea');
  headOverlay(B, o, 'hair', '#d6d8dc', 1.035, 1, { line: 0.64, side: 0.5, part: 0.25 });
  hairCap(B, hm, { k: 1.12, bottom: HC.y - 0.26, open: 1.1, flare: 1.15 });
  // râu dài trắng
  headOverlay(B, o, 'beard', '#e8e8ea', 1.03, 1, { top: 0.4 });
  const bd = []; for (let i = -3; i <= 3; i++) bd.push([[i * 0.012, 0.035, 0.095 - Math.abs(i) * 0.008], [i * 0.016, -0.04, 0.1 - Math.abs(i) * 0.01], [i * 0.01, -0.14, 0.085 - Math.abs(i) * 0.008], [i * 0.004, -0.22, 0.07]]);
  const beard = locks(B.head, hm, bd, 0.022, 0.004, 0.6);
  // kính một mắt vàng
  mesh(G.torus(0.022, 0.0025, 6, 24), gold, B.head, [-0.04, 0.112, 0.118]);
  mesh(new THREE.CircleGeometry(0.021, 20), new THREE.MeshPhysicalMaterial({ color: '#cfe8ff', transparent: true, opacity: 0.25, roughness: 0, transmission: 0.5 }), B.head, [-0.04, 0.112, 0.118]).userData.overlay = 1;
  // áo choàng nhiều lớp
  chestPlate(B, o, cw, indigo, 1.06, -0.04, 0.32);
  mesh(G.rbox(0.07, 0.5, 0.012, 0.004), cream, B.chest, [0.03, 0.1, 0.13], [0, 0, -0.1]);
  for (const sx of [-1, 1]) mesh(G.rbox(0.03, 0.38, 0.008, 0.003), gold, B.chest, [sx * 0.07, 0.14, 0.126], [0, 0, sx * -0.18]);
  mesh(G.torus(0.09, 0.03, 8, 24), indigo2, B.chest, [0, 0.33, 0], [Math.PI / 2 - 0.15, 0, 0], [1.2, 1.1, 1]);
  skirt(B, indigo, 0.17, 0.36, 0.88, { y: 0.06, sz: 0.88 });
  skirt(B, cream, 0.15, 0.3, 0.84, { y: 0.05, phi0: -0.25, phiL: 0.5, z: 0.004 });
  belt(B, o, gold, blue, 1.12);
  for (const s of ['L', 'R']) { const sl = mesh(lathe([[0.05, 0], [0.07, -0.12], [0.11, -0.28]], 20), indigo, B['fore' + s], [0, 0, 0]); sl.userData.sway = 1; }
  cape(B, cloth('#151d3a'), 0.46, 1.1, { taper: 1.4 });
  // pháp trượng 210 cm, 3 vòng xoay, pha lê
  const wpn = weaponGroup(B);
  mesh(G.cyl(0.018, 0.022, 2.0, 12), leather('#5a4226'), wpn, [0, 0, 0.42], [Math.PI / 2, 0, 0]);
  for (const z of [-0.2, 0.3, 0.9]) mesh(G.torus(0.024, 0.006, 6, 14), gold, wpn, [0, 0, z]);
  const top = new THREE.Group(); top.position.z = 1.45; wpn.add(top);
  const crystal = mesh(new THREE.OctahedronGeometry(0.07, 0), new THREE.MeshPhysicalMaterial({ color: '#7cc8ff', emissive: '#3a8ad0', emissiveIntensity: 1.6, roughness: 0.05, transmission: 0.3, clearcoat: 1 }), top, [0, 0, 0], [0, 0, 0], [0.8, 0.8, 1.3]);
  const rings = [];
  for (let i = 0; i < 3; i++) { const r = new THREE.Group(); top.add(r); mesh(G.torus(0.11 + i * 0.025, 0.006, 6, 36), i === 1 ? blue : gold, r); r.rotation.set(i * 1.0, i * 0.7, 0); rings.push(r); }
  top.userData.rings = rings;
  // sách bay
  const book = new THREE.Group(); book.position.set(0.0, -0.05, 0.12); B.handL.add(book);
  mesh(G.rbox(0.2, 0.26, 0.05, 0.006), cloth('#5a1e1e'), book);
  mesh(G.box(0.19, 0.25, 0.046), cream, book, [0.006, 0, 0]);
  mesh(G.rbox(0.08, 0.08, 0.004, 0.002), gold, book, [0, 0, 0.026]);
  const bglow = mesh(new THREE.CircleGeometry(0.03, 16), blue, book, [0, 0, 0.029]); bglow.castShadow = false;
  return { B, P, lids, weapon: wpn, tip: top, glowMats: [blue, crystal.material], color: '#5bb6f0', kind: 'staff', rings, book, beard };
}

// ---------------------------------------------------------------- 8. VOLTARA — Kiểm sát viên Sấm sét
function voltara() {
  const silver = metal('#c2c6d0', 0.22), violet = metal('#5b3b8c', 0.3, { metalness: 0.75 }), dark = leather('#2a2a33'), arc = glow('#c9a8ff', 2.6);
  const o = { w: 0.92, fem: true, skin: '#e9cbb4', eye: '#9b7ad8', hair: '#cfc8e8', browC: '#9890b8', jaw: 0.68, chin: 0.04, cheek: 0.04, browTilt: 0.01, eyeGlow: '#3a1a6a',
    top: silver, bottom: dark, sleeve: dark, fore: silver, pants: dark, boot: silver, glove: dark };
  const { B, P, lids, cw } = human(o);
  const hm = hairMat('#d2c8f0');
  headOverlay(B, o, 'hair', '#bdb2e0', 1.035, 1, { line: 0.68, side: 0.48 });
  hairCap(B, hm, { k: 1.1, bottom: HC.y - 0.035, open: 0.95, flare: 1.0, bangs: 0.5, bangW: 0.7, bangX: -0.03 });
  locks(B.head, hairMat('#9a78e0'), [[sp(-0.6, 0.9, 1.08), sp(-0.9, 0.2, 1.15), sp(-1.0, -0.5, 1.18), [-0.1, -0.05, 0.04]]], 0.02, 0.004, 0.5);
  // thiết bị thái dương
  mesh(G.rbox(0.012, 0.03, 0.04, 0.004), silver, B.head, [0.1, 0.11, 0.03]);
  mesh(G.box(0.004, 0.008, 0.03), arc, B.head, [0.107, 0.115, 0.03]);
  chestPlate(B, o, cw, silver, 1.06, -0.04, 0.32);
  chestPlate(B, o, cw, violet, 1.07, 0.04, 0.18, { th0: Math.PI * 0.3, thL: Math.PI * 0.4 });
  for (const sx of [-1, 1]) mesh(G.box(0.004, 0.006, 0.18), arc, B.chest, [sx * 0.06, 0.14, 0.132], [Math.PI / 2, 0, sx * 0.4]);
  bellyWrap(B, o, dark, 1.06);
  for (const s of ['L', 'R']) pauldron(B, s, violet, silver, 0.85, { layers: 2 });
  belt(B, o, silver, arc, 1.1);
  for (const sx of [-1, 1]) flap(B.hips, silk('#5b3b8c'), 0.07, 0.62, [sx * 0.1, 0.03, -0.05 + sx * 0.03], [0.04, sx * 0.4, 0], 1.3, 0.7);
  for (const s of ['L', 'R']) { bracer(B, s, silver, violet, 0.15, 0.036); greave(B, s, silver, violet, 0.9); }
  // trường thương 230 cm, 3 đoạn, mũi pha lê, đối trọng
  const wpn = weaponGroup(B);
  for (let i = 0; i < 3; i++) mesh(G.cyl(0.015, 0.017, 0.62, 10), i === 1 ? violet : silver, wpn, [0, 0, -0.4 + i * 0.66], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 2; i++) mesh(G.torus(0.02, 0.006, 6, 14), arc, wpn, [0, 0, -0.07 + i * 0.66]);
  const tip = new THREE.Group(); tip.position.z = 1.3; wpn.add(tip);
  mesh(new THREE.OctahedronGeometry(0.05, 0), new THREE.MeshPhysicalMaterial({ color: '#d8c4ff', emissive: '#8a5ad8', emissiveIntensity: 1.8, roughness: 0.05, clearcoat: 1 }), tip, [0, 0, 0.12], [0, 0, 0], [0.6, 0.6, 3.2]);
  mesh(G.rbox(0.12, 0.02, 0.05, 0.008), silver, tip, [0, 0, 0]);
  mesh(G.sphere(0.045, 12, 10), violet, wpn, [0, 0, -0.76]);
  return { B, P, lids, weapon: wpn, tip, glowMats: [arc], color: '#c9a8ff', kind: 'spear' };
}

// ---------------------------------------------------------------- 9. KAIZEN — Chấp pháp giả
function kaizen() {
  const dark = cloth('#2e2f33'), teal = silk('#1e8c84'), steel = metal('#6e7076', 0.3), core = glow('#5ff2e0', 2.6), skin = '#c99a72';
  const o = { w: 1.18, sh: 1.05, skin, eye: '#2a1e16', hair: '#101012', browC: '#121214', jaw: 0.92, chin: 0.04, ridge: 0.07, cheek: 0.05, browW: 1.3, fist: true,
    top: dark, bottom: dark, sleeve: skinMat(skin), fore: skinMat(skin), pants: cloth('#26272b'), boot: leather('#1a1a1c'), glove: leather('#1a1a1c') };
  const { B, P, lids, cw } = human(o);
  const hm = hairMat('#131316');
  headOverlay(B, o, 'hair', '#121215', 1.05, 1, { line: 0.68, side: 0.55, sy: 1.08, lift: 0.006 });
  locks(B.head, hm, Array.from({ length: 9 }, (_, i) => { const az = (i - 4) * 0.22; return [sp(az, 0.75, 1.02), sp(az * 1.1, 1.0, 1.16), sp(az * 1.2, 1.12, 1.2)]; }), 0.016, 0.003, 0.6);
  const scar = mesh(new THREE.PlaneGeometry(0.004, 0.02), skinMat('#9a6a50'), B.head, [0.012, 0.062, 0.114], [0, 0.1, 0.2]); scar.castShadow = false;
  // áo không tay + đai thắt lưng xanh
  chestPlate(B, o, cw, dark, 1.04, -0.04, 0.3, { th0: 0, thL: TAU });
  bellyWrap(B, o, teal, 1.08, 0.0, 0.14);
  for (let i = 0; i < 2; i++) flap(B.hips, teal, 0.08, 0.48, [0.08 + i * 0.05, 0.08, 0.1], [0.05, 0.3, 0.1], 1.2, 0.6);
  skirt(B, cloth('#26272b'), 0.17, 0.24, 0.3, { y: 0.06 });
  // găng cơ khí có piston + vòng cổ tay + lõi năng lượng sau lưng
  for (const s of ['L', 'R']) {
    const f = B['fore' + s], h = B['hand' + s];
    mesh(shell([[-0.06, 0.05, 0.05, 0.05], [-0.18, 0.052, 0.05, 0.052], [-0.26, 0.045, 0.042, 0.045]], { radial: 16, capBot: true }), steel, f);
    for (const sx of [-1, 1]) { mesh(G.cyl(0.008, 0.008, 0.16, 8), metal('#c8ccd2', 0.15), f, [sx * 0.04, -0.15, 0.03]); }
    mesh(G.torus(0.05, 0.008, 6, 22), core, f, [0, -0.24, 0], [Math.PI / 2, 0, 0]);
    mesh(G.rbox(0.1, 0.11, 0.09, 0.02), steel, h, [0, -0.06, 0.012]);
    mesh(G.rbox(0.1, 0.02, 0.095, 0.006), core, h, [0, -0.11, 0.014]);
  }
  const coreG = new THREE.Group(); coreG.position.set(0, 0.17, -0.12); B.chest.add(coreG);
  mesh(G.cyl(0.07, 0.07, 0.04, 20), steel, coreG, [0, 0, 0], [Math.PI / 2, 0, 0]);
  mesh(G.sphere(0.045, 16, 12), core, coreG, [0, 0, -0.02]);
  for (const sx of [-1, 1]) mesh(G.rbox(0.02, 0.24, 0.012, 0.004), steel, B.chest, [sx * 0.07, 0.17, 0.0], [0, 0, sx * 0.4]);
  const wpn = weaponGroup(B);
  return { B, P, lids, weapon: wpn, tip: B.handR, glowMats: [core], color: '#5ff2e0', kind: 'fists' };
}

// ---------------------------------------------------------------- 10. SERAPHINA — Người bảo vệ Công lý
function seraphina() {
  const red = silk('#8a1a24'), ivory = silk('#f1e6d0'), gold = metal('#e0b04a', 0.22), amber = glow('#ffb84a', 2.2);
  const o = { w: 0.9, fem: true, skin: '#edcbb0', eye: '#3a2418', hair: '#120c0a', browC: '#1a120e', jaw: 0.68, chin: 0.03, cheek: 0.03,
    top: red, bottom: ivory, sleeve: red, fore: red, pants: ivory, boot: leather('#5a2a1e'), glove: skinMat('#edcbb0') };
  const { B, P, lids, cw } = human(o);
  const hm = hairMat('#16100c');
  headOverlay(B, o, 'hair', '#16100c', 1.035, 1, { line: 0.66, side: 0.48, part: 0.25, sy: 1.03 });
  // búi tóc + trâm vàng
  mesh(G.sphere(0.055, 18, 14), hm, B.head, [0, HC.y + 0.075, HC.z - 0.095], [0, 0, 0], [1.1, 0.9, 1]);
  mesh(G.torus(0.04, 0.012, 8, 22), hm, B.head, [0, HC.y + 0.075, HC.z - 0.1], [0.4, 0, 0]);
  mesh(G.cyl(0.004, 0.003, 0.2, 6), gold, B.head, [0, HC.y + 0.09, HC.z - 0.1], [0, 0, 1.25]);
  mesh(G.sphere(0.012, 10, 8), amber, B.head, [0.095, HC.y + 0.115, HC.z - 0.1]);
  // áo dài: thân ôm, tà trước/sau dài, quần trắng
  chestPlate(B, o, cw, red, 1.03, -0.04, 0.32);
  mesh(G.torus(0.06, 0.016, 8, 24), red, B.chest, [0, 0.36, 0], [Math.PI / 2, 0, 0], [1.05, 1, 1]);
  mesh(G.torus(0.062, 0.004, 6, 24), gold, B.chest, [0, 0.375, 0], [Math.PI / 2, 0, 0], [1.05, 1, 1]);
  bellyWrap(B, o, red, 1.04);
  // họa tiết phượng trên ngực
  const ph = canvasTex(128, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = '#f0c060'; g.lineWidth = 3; g.beginPath(); g.moveTo(20, 100); g.bezierCurveTo(40, 40, 80, 70, 100, 20); g.moveTo(60, 70); g.bezierCurveTo(70, 50, 100, 60, 110, 50); g.moveTo(60, 70); g.bezierCurveTo(50, 50, 30, 60, 22, 48); g.stroke(); });
  mesh(new THREE.PlaneGeometry(0.12, 0.12), new THREE.MeshStandardMaterial({ map: ph, transparent: true, roughness: 0.4, metalness: 0.5, depthWrite: false }), B.chest, [0.05, 0.16, 0.145], [-0.1, 0.25, 0]).userData.overlay = 1;
  flap(B.hips, red, 0.26, 0.95, [0, 0.1, 0.105], [0.04, 0, 0], 0.8, 0.85);
  flap(B.hips, red, 0.28, 0.98, [0, 0.1, -0.12], [-0.04, Math.PI, 0], 1.2, 0.85);
  belt(B, o, gold, null, 1.06, 0.1);
  for (const s of ['L', 'R']) { const sl = mesh(lathe([[0.034, 0], [0.04, -0.1], [0.052, -0.24]], 18), red, B['fore' + s]); sl.userData.sway = 1; }
  // song phiến phượng hoàng 12 nan
  const mkFan = (side) => {
    const w = weaponGroup(B, side);
    const f = new THREE.Group(); f.position.z = 0.02; w.add(f);
    const ribs = 12, R = 0.36, spread = Math.PI * 0.75;
    for (let i = 0; i < ribs; i++) { const a = -spread / 2 + (i / (ribs - 1)) * spread; mesh(G.box(0.006, 0.004, R), gold, f, [Math.sin(a) * R / 2, 0, Math.cos(a) * R / 2], [0, a, 0]); }
    const leaf = new THREE.RingGeometry(R * 0.35, R, 32, 1, Math.PI / 2 - spread / 2, spread);
    const lm = new THREE.MeshPhysicalMaterial({ color: '#c0302a', emissive: '#ff7a2a', emissiveIntensity: 0.35, side: THREE.DoubleSide, sheen: 1, roughness: 0.5 });
    mesh(leaf, lm, f, [0, 0.003, 0], [-Math.PI / 2, 0, 0]);
    mesh(G.torus(R, 0.006, 4, 40, spread), amber, f, [0, 0.004, 0], [-Math.PI / 2, 0, Math.PI / 2 - spread / 2]);
    mesh(G.cyl(0.014, 0.014, 0.02, 10), gold, f, [0, 0, 0]);
    return { w, lm };
  };
  const fR = mkFan('R'), fL = mkFan('L');
  return { B, P, lids, weapon: fR.w, weapon2: fL.w, tip: fR.w, glowMats: [amber, fR.lm, fL.lm], color: '#ffb84a', kind: 'fans' };
}

export const BUILDERS = { aureon, themira, valtor, nyxara, ragnor, elaria, orion, voltara, kaizen, seraphina };
export function buildCharacter(ch) {
  const f = BUILDERS[ch.id] || aureon;
  const r = f(ch);
  optimize(r.B.root);
  return r;
}
