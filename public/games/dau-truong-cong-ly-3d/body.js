/* Đấu trường Công lý 3D — bộ dựng cơ thể nhân vật (three.js r169)
 * Cơ thể, khuôn mặt, tóc và trang phục được dựng hoàn toàn bằng mã: mặt cắt điêu khắc theo giải phẫu,
 * vật liệu vật lý (da, vải, kim loại, da thuộc) và kết cấu vẽ bằng canvas. Không dùng mô hình thương mại.
 */
import * as THREE from './vendor/three.module.min.js';

export const TAU = Math.PI * 2;
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const ss = t => t * t * (3 - 2 * t);
export const rand = (a, b) => a + Math.random() * (b - a);
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const gauss = (d, s) => Math.exp(-(d * d) / (2 * s * s));

// ---------------------------------------------------------------- kết cấu canvas
export function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const TX = {};
function weaveTex() {
  return TX.weave || (TX.weave = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 2) { g.fillStyle = y % 4 ? 'rgba(255,255,255,.18)' : 'rgba(0,0,0,.18)'; g.fillRect(0, y, w, 1); }
    for (let x = 0; x < w; x += 2) { g.fillStyle = x % 4 ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.12)'; g.fillRect(x, 0, 1, h); }
    for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? 0 : 255},0,0,.06)`; g.fillRect(Math.random() * w, Math.random() * h, 3, 1); }
  }, false));
}
function noiseTex() {
  return TX.noise || (TX.noise = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { const v = Math.random() * 120 + 70; g.fillStyle = `rgba(${v},${v},${v},.35)`; g.fillRect(Math.random() * w, Math.random() * h, rand(1, 5), rand(1, 5)); }
    g.strokeStyle = 'rgba(220,220,220,.35)'; g.lineWidth = 1;
    for (let i = 0; i < 90; i++) { const x = Math.random() * w, y = Math.random() * h, a = rand(0, TAU), l = rand(6, 40); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  }, false));
}
function skinTex() {
  return TX.skin || (TX.skin = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#7f7f7f'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5000; i++) { const v = rand(100, 150); g.fillStyle = `rgba(${v},${v},${v},.25)`; g.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); }
  }, false));
}

// ---------------------------------------------------------------- vật liệu
export function skinMat(color, o = {}) {
  const c = new THREE.Color(color);
  return new THREE.MeshPhysicalMaterial(Object.assign({ color: c, roughness: 0.52, metalness: 0, sheen: 0.45, sheenColor: new THREE.Color(color).offsetHSL(-0.02, 0.25, 0.12), sheenRoughness: 0.55, bumpMap: skinTex(), bumpScale: 0.25, clearcoat: 0.08, clearcoatRoughness: 0.6 }, o));
}
export function cloth(color, o = {}) {
  const t = weaveTex();
  return new THREE.MeshPhysicalMaterial(Object.assign({ color, roughness: 0.86, metalness: 0, sheen: 0.8, sheenColor: new THREE.Color(color).offsetHSL(0, -0.1, 0.22), sheenRoughness: 0.45, side: THREE.DoubleSide, bumpMap: t, bumpScale: 0.6 }, o));
}
export function silk(color, o = {}) {
  return new THREE.MeshPhysicalMaterial(Object.assign({ color, roughness: 0.42, metalness: 0, sheen: 1, sheenColor: new THREE.Color(color).offsetHSL(0, 0, 0.3), sheenRoughness: 0.25, side: THREE.DoubleSide }, o));
}
export function leather(color, o = {}) {
  return new THREE.MeshPhysicalMaterial(Object.assign({ color, roughness: 0.55, metalness: 0.05, clearcoat: 0.25, clearcoatRoughness: 0.5, bumpMap: noiseTex(), bumpScale: 0.5 }, o));
}
export function metal(color, rough = 0.3, o = {}) {
  return new THREE.MeshPhysicalMaterial(Object.assign({ color, metalness: 1, roughness: rough, roughnessMap: noiseTex(), clearcoat: 0.35, clearcoatRoughness: 0.25, bumpMap: noiseTex(), bumpScale: 0.12 }, o));
}
export function mat(color, o = {}) { return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.6, metalness: 0 }, o)); }
export function glow(color, intensity = 1.6, o = {}) { return new THREE.MeshStandardMaterial(Object.assign({ color, emissive: color, emissiveIntensity: intensity, roughness: 0.35 }, o)); }
export function strandTex() {
  return TX.strand || (TX.strand = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#d0d0d0'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) { const x = Math.random() * w, y = Math.random() * h, l = rand(30, 120); g.strokeStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.4)' : 'rgba(60,60,60,.45)'; g.lineWidth = rand(0.6, 1.8); g.beginPath(); g.moveTo(x, y); g.lineTo(x + rand(-4, 4), y + l); g.stroke(); }
  }));
}
export function hairMat(color, o = {}) {
  return new THREE.MeshPhysicalMaterial(Object.assign({ map: strandTex(), bumpMap: strandTex(), bumpScale: 0.8, color, roughness: 0.5, metalness: 0, sheen: 1, sheenColor: new THREE.Color(color).offsetHSL(0, -0.1, 0.25), sheenRoughness: 0.3, clearcoat: 0.3, clearcoatRoughness: 0.35, side: THREE.DoubleSide }, o));
}

// ---------------------------------------------------------------- hình khối cơ bản
export function mesh(geo, m, parent, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(p[0], p[1], p[2]); o.rotation.set(r[0], r[1], r[2]);
  if (typeof s === 'number') o.scale.setScalar(s); else o.scale.set(s[0], s[1], s[2]);
  o.castShadow = true; o.receiveShadow = true;
  if (parent) parent.add(o);
  return o;
}
export function lathe(profile, seg = 28, phiStart = 0, phiLen = TAU) {
  return new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(p[0], p[1])), seg, phiStart, phiLen);
}
export const G = {
  sphere: (r, w = 20, h = 14, a, b, c, d) => new THREE.SphereGeometry(r, w, h, a, b, c, d),
  cap: (r, l, rs = 12) => new THREE.CapsuleGeometry(r, l, 6, rs),
  cyl: (rt, rb, h, s = 18, open = false) => new THREE.CylinderGeometry(rt, rb, h, s, 1, open),
  box: (x, y, z) => new THREE.BoxGeometry(x, y, z),
  torus: (r, t, rs = 8, ts = 28, arc = TAU) => new THREE.TorusGeometry(r, t, rs, ts, arc),
  rbox: (x, y, z, r = 0.01) => roundBox(x, y, z, r)
};
export function roundBox(x, y, z, r) {
  const s = new THREE.Shape(); const w = x / 2 - r, h = y / 2 - r;
  s.moveTo(-w, -y / 2); s.lineTo(w, -y / 2); s.quadraticCurveTo(x / 2, -y / 2, x / 2, -h); s.lineTo(x / 2, h); s.quadraticCurveTo(x / 2, y / 2, w, y / 2);
  s.lineTo(-w, y / 2); s.quadraticCurveTo(-x / 2, y / 2, -x / 2, h); s.lineTo(-x / 2, -h); s.quadraticCurveTo(-x / 2, -y / 2, -w, -y / 2);
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, z - 2 * r), bevelEnabled: true, bevelThickness: r, bevelSize: r * 0.9, bevelSegments: 2, curveSegments: 4 });
  g.translate(0, 0, -(z - 2 * r) / 2);
  return g;
}

// Mặt cắt điêu khắc: secs = [[y, rx, rFront, rBack, zOff, xOff], ...] nội suy Catmull-Rom theo chiều dọc
export function shell(secs, o = {}) {
  const radial = o.radial || 22, sub = o.sub || 3, e = o.e || 1, th0 = o.th0 || 0, thL = o.thL || TAU, open = thL < TAU - 1e-6;
  const S = [];
  const get = i => secs[clamp(i, 0, secs.length - 1)];
  for (let i = 0; i < secs.length - 1; i++) {
    for (let k = 0; k < sub; k++) {
      const t = k / sub, p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
      const row = [];
      for (let j = 0; j < 6; j++) {
        const a = p0[j] || 0, b = p1[j] || 0, c = p2[j] || 0, d = p3[j] || 0;
        row.push(0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t));
      }
      row[1] = Math.max(0.0005, row[1]); row[2] = Math.max(0.0005, row[2]); row[3] = Math.max(0.0005, row[3]);
      S.push(row);
    }
  }
  const last = secs[secs.length - 1]; S.push([last[0], last[1], last[2], last[3], last[4] || 0, last[5] || 0]);
  const cols = open ? radial + 1 : radial;
  const pos = [], uv = [], idx = [];
  S.forEach((r, i) => {
    for (let j = 0; j < cols; j++) {
      const th = th0 + (j / radial) * thL, c = Math.cos(th), s = Math.sin(th);
      const cx = Math.sign(c) * Math.pow(Math.abs(c), e), sz = Math.sign(s) * Math.pow(Math.abs(s), e);
      pos.push(r[5] + r[1] * cx, r[0], r[4] + (s >= 0 ? r[2] : r[3]) * sz);
      uv.push(j / radial, i / (S.length - 1));
    }
  });
  for (let i = 0; i < S.length - 1; i++) for (let j = 0; j < radial; j++) {
    const a = i * cols + j, b = i * cols + ((j + 1) % cols), c2 = (i + 1) * cols + j, d = (i + 1) * cols + ((j + 1) % cols);
    if (o.flip) idx.push(a, c2, b, b, c2, d); else idx.push(a, b, c2, b, d, c2);
  }
  const cap = (ri, top) => {
    const r = S[ri], ci = pos.length / 3; pos.push(r[5], r[0], r[4]); uv.push(0.5, top ? 1 : 0);
    for (let j = 0; j < radial; j++) { const a = ri * cols + j, b = ri * cols + ((j + 1) % cols); if (top !== !!o.flip) idx.push(a, b, ci); else idx.push(b, a, ci); }
  };
  if (o.capBot && !open) cap(0, false);
  if (o.capTop && !open) cap(S.length - 1, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// Ống thuôn dọc theo đường cong (tóc, dây, dải lụa, cánh cung)
export function tube(points, r0, r1, seg = 16, radial = 7, flat = 1) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => p.isVector3 ? p : new THREE.Vector3(p[0], p[1], p[2])));
  const frames = curve.computeFrenetFrames(seg, false);
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, P = curve.getPointAt(t), N = frames.normals[i], Bn = frames.binormals[i];
    const r = lerp(r0, r1, t) * (i === seg && r1 < 0.0011 ? 0.2 : 1);
    for (let j = 0; j < radial; j++) {
      const a = (j / radial) * TAU, c = Math.cos(a) * r, s = Math.sin(a) * r * flat;
      pos.push(P.x + N.x * c + Bn.x * s, P.y + N.y * c + Bn.y * s, P.z + N.z * c + Bn.z * s);
      uv.push(j / radial, t);
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < radial; j++) {
    const a = i * radial + j, b = i * radial + (j + 1) % radial, c = (i + 1) * radial + j, d = (i + 1) * radial + (j + 1) % radial;
    idx.push(a, c, b, b, c, d);
  }
  const ci = pos.length / 3, end = curve.getPointAt(1); pos.push(end.x, end.y, end.z); uv.push(0.5, 1);
  for (let j = 0; j < radial; j++) idx.push(seg * radial + j, ci, seg * radial + (j + 1) % radial);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// mảnh vải động: mép trên gắn cố định, phần dưới bay theo chuyển động
export function clothSheet(w, l, segW = 6, segL = 12, taper = 1, curl = 0) {
  const g = new THREE.PlaneGeometry(w, l, segW, segL);
  g.translate(0, -l / 2, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), v = -y / l, x = p.getX(i);
    p.setX(i, x * lerp(1, taper, v));
    p.setZ(i, -curl * Math.pow(x / (w / 2), 2) * 0.5);
  }
  g.computeVertexNormals();
  g.userData.base = p.array.slice(); g.userData.l = l; g.userData.w = w;
  return g;
}

// ---------------------------------------------------------------- khung xương
export const BASE = { legLen: 0.93, thigh: 0.46, shin: 0.43, spineLen: 0.2, chestLen: 0.3, shoulder: 0.2, hipW: 0.1, upperArm: 0.3, foreArm: 0.26 };
export function skeleton(P) {
  const B = {};
  const root = new THREE.Group();
  const hips = new THREE.Group(); hips.position.y = P.legLen; root.add(hips);
  const spine = new THREE.Group(); spine.position.y = 0.06; hips.add(spine);
  const chest = new THREE.Group(); chest.position.y = P.spineLen; spine.add(chest);
  const neck = new THREE.Group(); neck.position.y = P.chestLen; chest.add(neck);
  const head = new THREE.Group(); head.position.y = 0.09; neck.add(head);
  Object.assign(B, { root, hips, spine, chest, neck, head });
  for (const side of ['L', 'R']) {
    const sx = side === 'L' ? 1 : -1;
    const sh = new THREE.Group(); sh.position.set(sx * P.shoulder, P.chestLen - 0.06, 0); chest.add(sh);
    const arm = new THREE.Group(); sh.add(arm);
    const fore = new THREE.Group(); fore.position.y = -P.upperArm; arm.add(fore);
    const hand = new THREE.Group(); hand.position.y = -P.foreArm; fore.add(hand);
    const thigh = new THREE.Group(); thigh.position.set(sx * P.hipW, 0, 0); hips.add(thigh);
    const shin = new THREE.Group(); shin.position.y = -P.thigh; thigh.add(shin);
    const foot = new THREE.Group(); foot.position.y = -P.shin; shin.add(foot);
    B['sh' + side] = sh; B['arm' + side] = arm; B['fore' + side] = fore; B['hand' + side] = hand;
    B['thigh' + side] = thigh; B['shin' + side] = shin; B['foot' + side] = foot;
  }
  return B;
}

// ---------------------------------------------------------------- thân người
// o: { w: độ vạm vỡ, fem: nữ, sh: độ rộng vai, skin, top (vật liệu thân trên), bottom, sleeve, fore, glove, pants, boot, bare: {upper, fore, thigh, shin} }
export function torso(B, o) {
  const w = o.w, f = o.fem ? 1 : 0, sh = o.sh || 1;
  const hipX = lerp(0.155, 0.17, f) * lerp(1, w, 0.75), waist = lerp(0.13, 0.112, f) * w;
  mesh(shell([
    [-0.15, hipX * 0.86, 0.09, 0.095], [-0.06, hipX, 0.1, 0.12 + f * 0.015], [0.02, hipX * 0.97, 0.095, 0.105], [0.1, waist * 1.04, 0.09, 0.085]
  ], { radial: 24, e: 0.9, capBot: true }), o.bottom, B.hips);
  mesh(shell([
    [-0.02, waist * 1.04, 0.09, 0.085], [0.08, waist, 0.088 + (1 - f) * 0.006, 0.08], [0.2, waist * 1.1, 0.095, 0.088]
  ], { radial: 24, e: 0.9 }), o.top, B.spine);
  const cw = lerp(0.19, 0.162, f) * w * sh;
  mesh(shell([
    [-0.04, waist * 1.1, 0.095, 0.088], [0.06, cw * 0.86, 0.11 + f * 0.012, 0.095], [0.13, cw * 0.95, 0.125 + f * 0.03, 0.1, f * 0.008],
    [0.2, cw, 0.11 + f * 0.012, 0.1], [0.27, cw * 0.95, 0.085, 0.092], [0.32, cw * 0.62, 0.06, 0.07], [0.355, 0.06 * lerp(1, w, 0.5), 0.048, 0.05]
  ], { radial: 26, e: 0.85, capTop: true }), o.top, B.chest);
  // cổ
  mesh(shell([[-0.04, 0.06 * lerp(1, w, 0.6), 0.055, 0.055], [0.05, 0.052 * lerp(1, w, 0.8), 0.048, 0.05], [0.13, 0.05 * lerp(1, w, 0.5), 0.046, 0.05]], { radial: 16 }), o.neckMat || skinMat(o.skin), B.neck);
}
export function arms(B, P, o) {
  const w = o.w, f = o.fem ? 0.88 : 1;
  for (const s of ['L', 'R']) {
    const ua = P.upperArm, fa = P.foreArm;
    mesh(shell([
      [0.05, 0.05 * w * f, 0.05 * w * f, 0.05 * w * f], [0, 0.062 * w * f, 0.058 * w * f, 0.06 * w * f], [-0.07, 0.055 * w * f, 0.058 * w * f, 0.052 * w * f],
      [-0.14, 0.047 * w * f, 0.054 * w * f, 0.045 * w * f], [-ua * 0.78, 0.042 * w * f, 0.044 * w * f, 0.043 * w * f], [-ua - 0.012, 0.036 * w * f, 0.036 * w * f, 0.038 * w * f]
    ], { radial: 16, capTop: true, capBot: true }), o.sleeve, B['arm' + s]);
    mesh(shell([
      [0.02, 0.037 * w * f, 0.037 * w * f, 0.04 * w * f], [-0.05, 0.043 * w * f, 0.042 * w * f, 0.044 * w * f], [-0.13, 0.036 * w * f, 0.034 * w * f, 0.036 * w * f],
      [-fa * 0.85, 0.027 * w * f, 0.022 * w * f, 0.024 * w * f], [-fa - 0.005, 0.025 * w * f, 0.02 * w * f, 0.021 * w * f]
    ], { radial: 16, capTop: true, capBot: true }), o.fore || o.sleeve, B['fore' + s]);
    mesh(G.sphere(0.064 * w * f, 18, 14), o.sleeve, B['arm' + s], [0, -0.01, 0], [0, 0, 0], [1, 1.05, 1.02]);
    hand(B['hand' + s], o.glove || skinMat(o.skin), s === 'L' ? 1 : -1, w * f, o.fist);
  }
}
export function hand(parent, m, sx, w, fist) {
  const parts = [];
  const palm = shell([[0.004, 0.026 * w, 0.012 * w, 0.012 * w], [-0.04, 0.034 * w, 0.013 * w, 0.014 * w], [-0.074, 0.035 * w, 0.011 * w, 0.012 * w], [-0.082, 0.03 * w, 0.009 * w, 0.01 * w]], { radial: 12, capTop: true, capBot: true });
  parts.push(palm);
  const curl = fist ? 1.5 : 0.55;
  for (let i = 0; i < 4; i++) {
    const x = (-0.024 + i * 0.016) * w * sx, len = [0.052, 0.058, 0.055, 0.044][i] * lerp(1, w, 0.3), r = 0.0078 * lerp(1, w, 0.6);
    const pts = []; for (let k = 0; k <= 3; k++) { const a = (k / 3) * curl; pts.push([x, -0.078 - Math.sin(a) * len * 0.62, Math.cos(a) * 0.0 + (1 - Math.cos(a)) * len * 0.55]); }
    parts.push(tube(pts, r, r * 0.82, 8, 6));
  }
  const tp = [[0.03 * w * sx, -0.03, 0.006], [0.042 * w * sx, -0.055, 0.02], [0.038 * w * sx, -0.075, 0.034 * (fist ? 1.2 : 1)]];
  parts.push(tube(tp, 0.0095 * w, 0.008 * w, 8, 6));
  const geo = mergeGeos(parts);
  return mesh(geo, m, parent, [0, -0.002, 0.004]);
}
export function legs(B, P, o) {
  const w = o.w, f = o.fem ? 1 : 0;
  for (const s of ['L', 'R']) {
    const th = P.thigh, sn = P.shin;
    mesh(shell([
      [0.03, 0.05 * w, 0.06 * w, 0.065 * w], [-0.03, 0.08 * w * lerp(1, 1.04, f), 0.082 * w, 0.088 * w], [-0.12, 0.08 * w, 0.085 * w, 0.078 * w],
      [-0.27, 0.066 * w, 0.07 * w, 0.064 * w], [-th * 0.88, 0.052 * w, 0.054 * w, 0.05 * w], [-th - 0.015, 0.047 * w, 0.048 * w, 0.046 * w]
    ], { radial: 18, capTop: true, capBot: true }), o.pants, B['thigh' + s]);
    mesh(shell([
      [0.02, 0.048 * w, 0.052 * w, 0.048 * w], [-0.07, 0.05 * w, 0.048 * w, 0.064 * w], [-0.16, 0.046 * w, 0.044 * w, 0.056 * w],
      [-sn * 0.72, 0.034 * w, 0.034 * w, 0.034 * w], [-sn - 0.01, 0.03 * w, 0.031 * w, 0.032 * w]
    ], { radial: 18, capTop: true, capBot: true }), o.shinMat || o.pants, B['shin' + s]);
    boot(B['foot' + s], o.boot, w, o.bootH || 0.14);
  }
}
export function boot(parent, m, w, hgt = 0.14) {
  const g = new THREE.Group(); parent.add(g);
  // phần ống (theo trục đứng)
  mesh(shell([[0.0, 0.036 * w, 0.036 * w, 0.038 * w], [hgt, 0.04 * w, 0.042 * w, 0.044 * w], [hgt + 0.01, 0.042 * w, 0.044 * w, 0.046 * w]], { radial: 16, capBot: false }), m, g, [0, -0.02, 0]);
  // bàn chân hướng về phía trước (+z)
  const foot = shell([[-0.05, 0.034 * w, 0.028, 0.03], [0.0, 0.04 * w, 0.03, 0.045], [0.08, 0.045 * w, 0.028, 0.03], [0.15, 0.04 * w, 0.022, 0.018], [0.18, 0.026 * w, 0.014, 0.012]],
    { radial: 16, capTop: true, capBot: true });
  foot.rotateX(Math.PI / 2);
  mesh(foot, m, g, [0, -0.012, 0.012], [0, 0, 0], [1, 1, 1]);
  mesh(G.box(0.088 * w, 0.012, 0.235), mat('#1a1410', { roughness: 0.8 }), g, [0, -0.036, 0.052]);
  return g;
}

// ---------------------------------------------------------------- khuôn mặt
// HC = tâm đầu, HR = bán kính (đơn vị khung xương)
export const HC = new THREE.Vector3(0, 0.1, 0.012), HR = 0.112;
export function headGeo(o) {
  const g = new THREE.SphereGeometry(HR, 40, 30);
  const p = g.attributes.position, v = new THREE.Vector3();
  const jaw = o.jaw || 0.8, chin = o.chin || 0, cheek = o.cheek || 0, brow = o.ridge || 0, fem = o.fem ? 1 : 0;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).divideScalar(HR);
    let { x, y, z } = v;
    const front = Math.max(0, z);
    // hàm và cằm
    const low = sstep(0.05, -1, y);
    x *= 1 - (1 - jaw) * Math.pow(low, o.square ? 1.8 : 1.1);
    z *= 1 - 0.08 * low * (z < 0 ? 1.6 : 0);
    if (z > 0) z += chin * sstep(-0.45, -0.95, y) * front;
    // hộp sọ dài ra sau, hai bên thon
    if (z < 0 && y > -0.35) z *= 1.1 + 0.04 * (1 - fem);
    x *= 0.9 - 0.02 * fem;
    // gờ chân mày, hốc mắt, gò má
    z += brow * gauss(y - 0.27, 0.08) * gauss(Math.abs(x) - 0.3, 0.22) * front;
    z -= 0.09 * gauss(Math.hypot(Math.abs(x) - 0.36, y - 0.1), 0.15) * sstep(0.6, 0.95, front);
    x += Math.sign(x) * cheek * gauss(y + 0.05, 0.14) * gauss(front - 0.55, 0.25);
    // mặt phẳng hơn ở phía trước
    if (z > 0.75) z = 0.75 + (z - 0.75) * 0.8;
    y *= 1.12;
    if (y < -0.75 && z < 0.2) y = -0.75 + (y + 0.75) * 0.6;
    p.setXYZ(i, x * HR, y * HR, z * HR);
  }
  g.computeVertexNormals();
  return g;
}
function irisTex(color) {
  return canvasTex(64, 64, (g, w, h) => {
    const c = new THREE.Color(color);
    const dark = '#' + c.clone().multiplyScalar(0.45).getHexString(), light = '#' + c.clone().lerp(new THREE.Color('#ffffff'), 0.35).getHexString();
    g.fillStyle = '#050505'; g.fillRect(0, 0, w, h * 0.32);
    const gr = g.createLinearGradient(0, h * 0.3, 0, h * 0.86); gr.addColorStop(0, dark); gr.addColorStop(0.35, light); gr.addColorStop(1, '#' + c.getHexString());
    g.fillStyle = gr; g.fillRect(0, h * 0.3, w, h * 0.56);
    for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},.18)`; g.lineWidth = 1; const x = Math.random() * w; g.beginPath(); g.moveTo(x, h * 0.32); g.lineTo(x + rand(-2, 2), h * 0.85); g.stroke(); }
    g.fillStyle = '#120d0a'; g.fillRect(0, h * 0.84, w, h * 0.16);
  });
}
export function face(B, o) {
  const skin = o.skinM || skinMat(o.skin);
  const head = mesh(headGeo(o), skin, B.head, [HC.x, HC.y, HC.z]);
  const lipC = new THREE.Color(o.skin).lerp(new THREE.Color(o.fem ? '#b0545a' : '#8a5a50'), o.fem ? 0.45 : 0.3);
  const lipM = skinMat('#' + lipC.getHexString(), { roughness: o.fem ? 0.35 : 0.5 });
  const white = new THREE.MeshPhysicalMaterial({ color: '#f2ede6', roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 });
  const irisM = new THREE.MeshPhysicalMaterial({ map: irisTex(o.eye || '#5a3a22'), roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.02, emissive: o.eyeGlow || '#000000', emissiveIntensity: o.eyeGlow ? 0.7 : 0 });
  const browM = hairMat(o.browC || o.hair || '#2a1d14', { side: THREE.FrontSide, clearcoat: 0, sheen: 0.3, roughness: 0.8 });
  const lids = [];
  for (const sx of [-1, 1]) {
    const ex = sx * 0.04, ey = 0.112, ez = 0.094;
    const eye = new THREE.Group(); eye.position.set(ex, ey, ez); B.head.add(eye);
    mesh(G.sphere(0.019, 18, 14), white, eye, [0, 0, 0], [0, 0, 0], [1, 1, 0.92]);
    const iris = mesh(G.sphere(0.0192, 20, 8, 0, TAU, 0, 0.6), irisM, eye, [0, 0, 0.0004], [Math.PI / 2, 0, 0]);
    iris.castShadow = false;
    const lidU = new THREE.Group(); lidU.position.copy(eye.position); lidU.rotation.x = -0.62; B.head.add(lidU);
    mesh(G.sphere(0.0202, 18, 8, 0, TAU, 0, Math.PI * 0.5), skin, lidU, [0, 0, 0], [0, 0, 0], [1.05, 1, 0.98]);
    mesh(G.torus(0.0201, 0.0017, 4, 18, Math.PI), mat('#120c09', { roughness: 0.9 }), lidU, [0, 0.0004, 0], [Math.PI / 2, 0, 0], [1.05, 1, 1]);
    lidU.userData.lid = { base: -0.62, sx };
    lids.push(lidU);
    mesh(G.sphere(0.02, 14, 6, 0, TAU, Math.PI * 0.62, Math.PI * 0.38), skin, B.head, [ex, ey, ez], [0.42, 0, 0], [1.04, 1, 0.98]);
    // chân mày
    const by = 0.143 + (o.browY || 0), bz = 0.108;
    mesh(tube([[sx * 0.014, by - 0.003, bz + 0.005], [sx * 0.038, by + 0.004 + (o.browArch || 0), bz + 0.003], [sx * 0.064, by - 0.004 - (o.browTilt || 0), bz - 0.012]], 0.0078 * (o.browW || 1), 0.0034, 10, 7, 0.42), browM, B.head);
    // tai
    mesh(G.sphere(0.024, 12, 10), skin, B.head, [sx * 0.098, 0.1, -0.005], [0, sx * 0.3, 0], [0.42, 1, 0.78]);
  }
  // mũi
  mesh(shell([[0.124, 0.006, 0.004, 0.004, 0.112], [0.104, 0.008, 0.008, 0.005, 0.114], [0.084, 0.011 * (o.noseW || 1), 0.012, 0.006, 0.116], [0.072, 0.015 * (o.noseW || 1), 0.012, 0.006, 0.115], [0.065, 0.01, 0.006, 0.005, 0.112]], { radial: 12, capBot: true, capTop: true }), skin, B.head);
  // môi
  mesh(tube([[-0.021, 0.054, 0.108], [-0.008, 0.057, 0.116], [0, 0.0555, 0.1175], [0.008, 0.057, 0.116], [0.021, 0.054, 0.108]], 0.0035, 0.0035, 12, 7, 0.75), lipM, B.head);
  mesh(tube([[-0.018, 0.05, 0.107], [-0.006, 0.046, 0.115], [0.006, 0.046, 0.115], [0.018, 0.05, 0.107]], 0.0036 * (o.fem ? 1.1 : 1), 0.0036, 12, 7, 0.7), lipM, B.head);
  return { head, lids };
}
// lớp phủ trên đầu: tóc ngắn, râu, râu lún phún; vẽ vùng phủ bằng ảnh alpha theo tọa độ cầu
export function headOverlay(B, o, kind, color, scale = 1.03, opacity = 1, opt = {}) {
  const g = headGeo(o); g.scale(scale, scale * (opt.sy || 1), scale);
  if (opt.lift) g.translate(0, opt.lift, 0);
  const W = 512, H = 256, X = u => u * W, Y = v => (1 - v) * H;
  const alpha = canvasTex(W, H, (c) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, W, H); c.fillStyle = '#fff';
    if (kind === 'hair') {
      const line = opt.line || 0.66, nape = opt.nape || 0.22, temple = opt.temple || 0.05;
      c.filter = 'blur(3px)'; c.beginPath(); c.moveTo(0, Y(nape));
      // vòng chân tóc: phía sau thấp, hai bên trên tai, phía trước là đường chân tóc
      const sd = opt.side || 0.5; const pts = [[0, sd], [0.06, sd + 0.04], [0.1, line - 0.02], [0.16, line + temple], [0.25, line], [0.34, line + temple], [0.4, line - 0.02], [0.44, sd + 0.04], [0.5, sd], [0.56, nape + 0.08], [0.75, nape], [0.94, nape + 0.08], [1, sd]];
      c.moveTo(X(pts[0][0]), Y(pts[0][1])); for (const p of pts) c.lineTo(X(p[0]), Y(p[1]));
      c.lineTo(W, 0); c.lineTo(0, 0); c.closePath(); c.fill(); c.filter = 'none';
      if (opt.part) { c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(X(opt.part) - 1, 0, 2, Y(line + 0.15)); }
    }
    if (kind === 'stubble' || kind === 'shortbeard' || kind === 'beard') {
      const low = kind === 'beard' ? 0.0 : 0.08, hi = kind === 'stubble' ? 0.47 : 0.46;
      c.filter = kind === 'stubble' ? 'blur(1px)' : 'blur(3px)';
      const top = opt.top || 0.42; c.beginPath(); c.moveTo(X(0.06), Y(top)); c.quadraticCurveTo(X(0.08), Y(low + 0.12), X(0.25), Y(low)); c.quadraticCurveTo(X(0.42), Y(low + 0.12), X(0.44), Y(top));
      c.lineTo(X(0.4), Y(top - 0.02)); c.quadraticCurveTo(X(0.33), Y(0.34), X(0.3), Y(0.4)); c.lineTo(X(0.27), Y(hi)); c.lineTo(X(0.23), Y(hi)); c.lineTo(X(0.2), Y(0.4)); c.quadraticCurveTo(X(0.17), Y(0.34), X(0.1), Y(top - 0.02)); c.closePath(); c.fill();
      c.filter = 'none';
      c.fillStyle = '#000'; c.filter = 'blur(2px)'; c.beginPath(); c.ellipse(X(0.25), Y(0.395), 0.028 * W, 0.022 * H, 0, 0, TAU); c.fill(); c.filter = 'none';
      if (kind === 'stubble') { c.globalCompositeOperation = 'multiply'; for (let i = 0; i < 9000; i++) { c.fillStyle = Math.random() < 0.5 ? '#000' : '#888'; c.fillRect(Math.random() * W, Math.random() * H, 1, 1); } c.globalCompositeOperation = 'source-over'; }
    }
  }, false);
  const base = new THREE.Color(color), light = base.clone().lerp(new THREE.Color('#ffffff'), 0.25), dark = base.clone().multiplyScalar(0.55);
  const map = canvasTex(W, H, (c) => {
    c.fillStyle = '#' + base.getHexString(); c.fillRect(0, 0, W, H);
    if (kind === 'hair' || kind === 'beard' || kind === 'shortbeard') {
      for (let i = 0; i < 2200; i++) {
        const x = Math.random() * W, y = Math.random() * H, l = rand(20, 90), sway = opt.wave ? Math.sin(y * 0.05) * 6 : rand(-3, 3);
        c.strokeStyle = Math.random() < 0.5 ? `rgba(${light.r * 255 | 0},${light.g * 255 | 0},${light.b * 255 | 0},.35)` : `rgba(${dark.r * 255 | 0},${dark.g * 255 | 0},${dark.b * 255 | 0},.45)`;
        c.lineWidth = rand(0.6, 1.6); c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + sway, y + l / 2, x + sway * 0.5, y + l); c.stroke();
      }
    }
  });
  const bump = kind === 'hair' ? map : null;
  const m = hairMat('#ffffff', { map, alphaMap: alpha, transparent: kind !== 'hair', opacity, depthWrite: kind === 'hair', side: THREE.FrontSide, alphaTest: kind === 'hair' ? 0.5 : 0.02, bumpMap: bump, bumpScale: 1.2, polygonOffset: true, polygonOffsetFactor: -1 });
  const o2 = mesh(g, m, B.head, [HC.x, HC.y, HC.z]);
  o2.castShadow = kind === 'hair'; o2.renderOrder = kind === 'hair' ? 1 : 2;
  o2.userData.overlay = 1;
  return o2;
}
// lọn tóc: các ống thuôn bắt đầu từ da đầu
export function locks(parent, m, list, r0 = 0.014, r1 = 0.004, flat = 0.6) {
  const geos = list.map(pts => tube(pts, r0, r1, 14, 7, flat));
  return mesh(mergeGeos(geos), m, parent);
}
export function braid(parent, m, pts, r = 0.016, n = 14) {
  const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2])));
  const geos = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), P = curve.getPointAt(t), rr = r * lerp(1, 0.55, t);
    const g = new THREE.SphereGeometry(rr, 10, 8); g.scale(1, 1.4, 0.85); g.rotateZ((i % 2 ? 0.5 : -0.5)); g.translate(P.x + (i % 2 ? 0.004 : -0.004), P.y, P.z);
    geos.push(g);
  }
  return mesh(mergeGeos(geos), m, parent);
}

// ---------------------------------------------------------------- tiện ích hình học
export function mergeGeos(list) {
  const geos = list.map(g => { const n = g.index ? g : g; const c = n.index ? n.toNonIndexed() : n.clone(); for (const k of Object.keys(c.attributes)) if (!['position', 'normal', 'uv'].includes(k)) c.deleteAttribute(k); if (!c.attributes.uv) c.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(c.attributes.position.count * 2), 2)); if (!c.attributes.normal) c.computeVertexNormals(); return c; });
  let n = 0; geos.forEach(g => n += g.attributes.position.count);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  let o = 0;
  geos.forEach(g => { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); uv.set(g.attributes.uv.array, o * 2); o += g.attributes.position.count; });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}
// gộp các khối tĩnh cùng vật liệu trong từng khớp để giảm số lần vẽ
export function optimize(root) {
  const groups = [];
  root.traverse(o => { if (o.isGroup || o === root) groups.push(o); });
  for (const grp of groups) {
    const byMat = new Map();
    for (const c of grp.children) {
      if (!c.isMesh || c.children.length || Object.keys(c.userData).length || c.material.transparent || c.renderOrder) continue;
      if (!byMat.has(c.material)) byMat.set(c.material, []);
      byMat.get(c.material).push(c);
    }
    for (const [m, list] of byMat) {
      if (list.length < 2) continue;
      const geos = list.map(c => { c.updateMatrix(); const g = c.geometry.clone(); g.applyMatrix4(c.matrix); return g; });
      const merged = mergeGeos(geos);
      list.forEach(c => grp.remove(c));
      const mm = new THREE.Mesh(merged, m); mm.castShadow = true; mm.receiveShadow = true; grp.add(mm);
    }
  }
}
