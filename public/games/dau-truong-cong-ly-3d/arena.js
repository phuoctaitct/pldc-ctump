/* Đấu trường Công lý 3D — sân đấu, nhân vật và hiệu ứng (three.js r169)
 * 10 nhân vật dựng bằng mã (khung xương phân cấp + bề mặt điêu khắc theo mặt cắt, vật liệu PBR), xem chars.js / body.js.
 * Hiệu ứng đòn đánh, tuyệt kỹ, trúng đòn, chiến thắng, vật phẩm: fx.js. Hậu kỳ bloom nạp động, có phương án dự phòng.
 */
import * as THREE from './vendor/three.module.min.js';
import { buildCharacter } from './chars.js';
import { FX, itemMesh } from './fx.js';

const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ss = t => t * t * (3 - 2 * t);
const rand = (a, b) => a + Math.random() * (b - a);

export const TEAM_COLORS = ['#C0392B', '#2E86C1', '#D4AC0D', '#229954', '#8E44AD', '#E67E22', '#17A589', '#C2185B', '#5D6D7E', '#A04000',
  '#1F618D', '#B7950B', '#196F3D', '#6C3483', '#BA4A00', '#117A65', '#943126', '#2874A6', '#7D6608', '#4A235A'];

// ---------------------------------------------------------------- vật liệu
function mat(color, o = {}) {
  return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.6, metalness: 0.0 }, o));
}
function metal(color, rough = 0.32) { return new THREE.MeshStandardMaterial({ color, metalness: 0.9, roughness: rough }); }
function glow(color, intensity = 1.6) { return new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, roughness: 0.4 }); }
function cloth(color, o = {}) { return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.85, metalness: 0, side: THREE.DoubleSide }, o)); }

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// ---------------------------------------------------------------- hình khối
function mesh(geo, m, parent, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(p[0], p[1], p[2]); o.rotation.set(r[0], r[1], r[2]);
  if (typeof s === 'number') o.scale.setScalar(s); else o.scale.set(s[0], s[1], s[2]);
  o.castShadow = true; o.receiveShadow = true;
  if (parent) parent.add(o);
  return o;
}
function lathe(profile, seg = 28, phiStart = 0, phiLen = TAU) {
  return new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(p[0], p[1])), seg, phiStart, phiLen);
}
const G = {
  sphere: (r, w = 20, h = 14) => new THREE.SphereGeometry(r, w, h),
  cap: (r, l, rs = 12) => new THREE.CapsuleGeometry(r, l, 6, rs),
  cyl: (rt, rb, h, s = 18) => new THREE.CylinderGeometry(rt, rb, h, s),
  box: (x, y, z) => new THREE.BoxGeometry(x, y, z),
  torus: (r, t, rs = 8, ts = 28, arc = TAU) => new THREE.TorusGeometry(r, t, rs, ts, arc)
};
const ULT_IMPACT = { maul: 420, blades: 260, fans: 560, sword: 500, shield: 450, greatsword: 230, bow: 460, staff: 700, spear: 220, fists: 680 };
// ---------------------------------------------------------------- tư thế và hoạt ảnh
const POSE_KEYS = ['hips.x', 'hips.y', 'hips.z', 'spine.x', 'spine.y', 'spine.z', 'chest.x', 'chest.y', 'neck.x', 'head.x', 'head.y',
  'armL.x', 'armL.y', 'armL.z', 'armR.x', 'armR.y', 'armR.z', 'foreL.x', 'foreR.x', 'handL.x', 'handR.x', 'handL.z', 'handR.z', 'handL.y', 'handR.y',
  'thighL.x', 'thighL.z', 'thighR.x', 'thighR.z', 'shinL.x', 'shinR.x', 'footL.x', 'footR.x', 'P.y', 'P.z', 'P.h'];
const LEGS_GUARD = { 'thighL.x': -0.22, 'thighR.x': 0.16, 'shinL.x': 0.3, 'shinR.x': 0.18, 'footL.x': -0.08, 'thighL.z': 0.05, 'thighR.z': -0.05, 'P.h': -0.04 };
const STANCE = {
  maul: Object.assign({}, LEGS_GUARD, { 'armR.x': -0.55, 'armR.z': -0.15, 'foreR.x': -1.0, 'armL.x': -0.75, 'armL.z': -0.1, 'armL.y': -0.35, 'foreL.x': -1.15, 'handR.x': 0.65, 'spine.y': 0.15 }),
  sword: Object.assign({}, LEGS_GUARD, { 'armR.x': -0.45, 'armR.z': -0.12, 'foreR.x': -1.15, 'handR.x': 0.35, 'armL.x': -0.15, 'armL.z': 0.32, 'foreL.x': -0.55, 'spine.y': 0.12, 'head.y': -0.08 }),
  shield: Object.assign({}, LEGS_GUARD, { 'armL.x': -0.65, 'armL.z': 0.12, 'foreL.x': -1.35, 'handL.z': 0.2, 'armR.x': -0.25, 'armR.z': -0.22, 'foreR.x': -0.9, 'handR.x': 0.5, 'spine.y': -0.12 }),
  greatsword: Object.assign({}, LEGS_GUARD, { 'armR.x': -0.35, 'armR.z': -0.1, 'foreR.x': -0.75, 'handR.x': -0.25, 'armL.x': -0.55, 'armL.z': -0.05, 'armL.y': -0.5, 'foreL.x': -1.0, 'spine.y': 0.35, 'spine.x': 0.08, 'head.y': -0.3, 'P.h': -0.07 }),
  spear: Object.assign({}, LEGS_GUARD, { 'armR.x': -0.25, 'armR.z': -0.25, 'foreR.x': -1.25, 'handR.x': 0.55, 'armL.x': -0.85, 'armL.z': -0.05, 'armL.y': -0.25, 'foreL.x': -0.5, 'spine.y': 0.45, 'head.y': -0.4, 'thighL.x': -0.32, 'shinL.x': 0.4 }),
  blades: { 'armR.x': -0.45, 'armR.z': -0.35, 'foreR.x': -1.1, 'armL.x': -0.25, 'armL.z': 0.45, 'foreL.x': -1.2, 'handR.x': -0.4, 'handL.x': -0.5, 'spine.x': 0.12, 'spine.y': -0.2, 'thighL.x': -0.32, 'thighR.x': 0.22, 'shinL.x': 0.45, 'shinR.x': 0.3, 'thighL.z': 0.08, 'thighR.z': -0.08, 'P.h': -0.08 },
  fans: { 'armR.x': -0.4, 'armR.z': -0.55, 'foreR.x': -0.9, 'armL.x': -0.9, 'armL.z': 0.25, 'foreL.x': -1.2, 'handR.z': -0.4, 'spine.z': 0.05, 'thighL.x': -0.15, 'thighR.x': 0.18, 'shinL.x': 0.18, 'shinR.x': 0.1, 'head.y': -0.1 },
  fists: Object.assign({}, LEGS_GUARD, { 'armR.x': -0.9, 'armR.z': -0.15, 'foreR.x': -1.9, 'armL.x': -1.05, 'armL.z': 0.12, 'foreL.x': -1.9, 'spine.x': 0.12, 'spine.y': 0.2, 'P.h': -0.06 }),
  bow: { 'armL.x': -0.35, 'armL.z': 0.12, 'foreL.x': -0.35, 'armR.x': -0.1, 'armR.z': -0.2, 'foreR.x': -0.4, 'spine.y': 0.15, 'thighL.x': -0.18, 'thighR.x': 0.12 },
  staff: { 'armR.x': -0.3, 'armR.z': -0.25, 'foreR.x': -0.9, 'handR.x': -0.35, 'armL.x': -0.6, 'armL.z': 0.2, 'foreL.x': -1.3, 'thighL.x': -0.1, 'thighR.x': 0.08 }
};
STANCE.blade = STANCE.sword;
function idlePose(t, kind, phase) {
  const b = Math.sin(t * 1.7 + phase), w = Math.sin(t * 0.55 + phase);
  const p = {
    'P.y': 0, 'P.z': 0, 'P.h': -0.012 * (b + 1), 'hips.z': -0.025 * w, 'hips.y': 0.03 * w,
    'spine.x': 0.04 + 0.015 * b, 'spine.z': 0.025 * w, 'chest.x': 0.015 * Math.sin(t * 1.7 + phase + 0.6),
    'head.y': 0.12 * Math.sin(t * 0.33 + phase), 'head.x': 0.03 * Math.sin(t * 0.5 + phase),
    'armL.z': 0.16 + 0.02 * b, 'armR.z': -0.16 - 0.02 * b, 'armL.x': 0.04, 'armR.x': 0.04, 'foreL.x': -0.2, 'foreR.x': -0.2,
    'thighL.x': -0.04, 'thighR.x': 0.04, 'shinL.x': 0.06, 'shinR.x': 0.06
  };
  const st = STANCE[kind] || {};
  for (const k in st) p[k] = (k === 'head.y' ? p[k] : 0) + st[k];
  p['armR.x'] += 0.03 * b; p['armL.x'] -= 0.03 * b; p['P.h'] += -0.01 * (b + 1);
  return p;
}
// mỗi hoạt ảnh: thời lượng, khung hình [u, tư thế], thời điểm trúng, khoảng vệt vũ khí
function attackDef(kind, power) {
  const ult = power >= 2;
  const D = (dur, hit, frames, trail, extra) => Object.assign({ dur: ult ? dur * 1.35 : dur, hit, frames, trail: trail || [hit - 0.18, hit + 0.06] }, extra || {});
  if (kind === 'maul') return D(1.7, ult ? 0.62 : 0.55, [
    [0, {}],
    [0.3, { 'armR.x': -2.9, 'armL.x': -2.7, 'foreR.x': -0.5, 'foreL.x': -0.6, 'spine.x': -0.28, 'chest.x': -0.15, 'thighL.x': -0.5, 'shinL.x': 0.6, 'P.h': ult ? 0.7 : 0.05, 'P.z': 0.15, 'head.x': -0.2 }],
    [ult ? 0.62 : 0.55, { 'armR.x': -0.5, 'armL.x': -0.6, 'foreR.x': -0.2, 'foreL.x': -0.3, 'handR.x': 0.7, 'spine.x': 0.5, 'chest.x': 0.25, 'thighL.x': -0.9, 'shinL.x': 0.9, 'thighR.x': 0.5, 'P.h': -0.18, 'P.z': 0.85 }],
    [0.78, { 'armR.x': -0.45, 'armL.x': -0.6, 'spine.x': 0.5, 'thighL.x': -0.85, 'shinL.x': 0.9, 'thighR.x': 0.45, 'P.h': -0.16, 'P.z': 0.85 }],
    [1, {}]
  ], [0.32, 0.62]);
  if (kind === 'blades') return D(1.6, 0.5, [
    [0, {}],
    [0.18, { 'spine.x': 0.35, 'P.h': -0.15, 'thighL.x': -0.7, 'shinL.x': 0.9, 'thighR.x': 0.5, 'armR.x': 0.4, 'armL.x': 0.4, 'P.z': 0.3 }],
    [0.4, { 'P.z': 2.2, 'P.h': 0.05, 'armR.x': -1.6, 'armR.z': -1.2, 'foreR.x': -0.3, 'armL.x': -0.2, 'armL.z': 1.2, 'spine.y': -0.7, 'hips.y': -0.3, 'thighL.x': -0.4, 'thighR.x': 0.6 }],
    [0.52, { 'P.z': 2.4, 'armR.x': -0.3, 'armR.z': 0.6, 'armL.x': -1.6, 'armL.z': -0.4, 'spine.y': 0.8, 'hips.y': ult ? 6.28 : 0.4, 'P.h': ult ? 0.3 : 0 }],
    [0.72, { 'P.z': 1.4, 'armR.x': -0.6, 'armL.x': -0.6, 'spine.y': 0, 'hips.y': ult ? 6.28 : 0, 'P.h': 0.15 }],
    [1, { 'hips.y': ult ? 6.28 : 0 }]
  ], [0.36, 0.6]);
  if (kind === 'fans') return D(1.8, ult ? 0.65 : 0.55, [
    [0, {}],
    [0.25, { 'armR.x': -1.4, 'armR.z': -1.3, 'armL.x': -1.4, 'armL.z': 1.3, 'foreR.x': -0.2, 'foreL.x': -0.2, 'spine.x': -0.15, 'head.x': -0.2, 'P.h': ult ? 0.45 : 0.05 }],
    [0.45, { 'hips.y': 3.14, 'armR.x': -1.6, 'armR.z': -1.5, 'armL.x': -1.6, 'armL.z': 1.5, 'P.z': 0.4, 'P.h': ult ? 0.55 : 0.08 }],
    [0.58, { 'hips.y': 6.28, 'armR.x': -1.5, 'armR.z': 0.2, 'armL.x': -1.5, 'armL.z': -0.2, 'foreR.x': 0, 'foreL.x': 0, 'spine.x': 0.3, 'thighL.x': -0.6, 'shinL.x': 0.4, 'P.z': 0.6, 'P.h': 0 }],
    [0.8, { 'hips.y': 6.28, 'armR.x': -1.3, 'armL.x': -1.3, 'spine.x': 0.2, 'P.z': 0.5 }],
    [1, { 'hips.y': 6.28 }]
  ], [0.25, 0.62], { ranged: 'feather' });
  if (kind === 'sword') return D(1.55, 0.5, [
    [0, {}],
    [0.26, { 'armR.x': -2.5, 'armR.z': -0.5, 'foreR.x': -0.5, 'handR.x': 0.2, 'spine.y': 0.55, 'spine.x': -0.12, 'armL.x': -0.6, 'armL.z': 0.6, 'P.z': 0.4, 'P.h': ult ? 0.35 : 0 }],
    [0.5, { 'armR.x': -0.5, 'armR.z': 0.4, 'foreR.x': -0.15, 'handR.x': 0.4, 'spine.y': -0.55, 'spine.x': 0.32, 'armL.x': 0.3, 'armL.z': 0.8, 'thighL.x': -0.85, 'shinL.x': 0.75, 'thighR.x': 0.55, 'P.z': 1.7, 'P.h': -0.14 }],
    [0.75, { 'P.z': 1.5, 'spine.y': -0.4, 'armR.x': -0.55, 'armR.z': 0.35 }],
    [1, {}]
  ], [0.3, 0.58]);
  if (kind === 'shield') return D(1.6, 0.52, [
    [0, {}],
    [0.25, { 'armL.x': -0.9, 'foreL.x': -1.6, 'spine.y': -0.45, 'armR.x': -2.3, 'armR.z': -0.4, 'foreR.x': -0.6, 'thighL.x': -0.4, 'shinL.x': 0.5, 'P.h': -0.08, 'P.z': 0.3 }],
    [0.4, { 'armL.x': -1.3, 'foreL.x': -0.7, 'spine.y': -0.65, 'P.z': 1.5, 'thighL.x': -0.8, 'shinL.x': 0.7, 'thighR.x': 0.5, 'P.h': -0.12 }],
    [0.52, { 'armL.x': -0.6, 'foreL.x': -1.4, 'spine.y': 0.5, 'spine.x': 0.25, 'armR.x': -0.6, 'armR.z': 0.4, 'foreR.x': -0.2, 'P.z': 1.75 }],
    [0.75, { 'P.z': 1.5, 'spine.y': 0.3 }],
    [1, {}]
  ], [0.4, 0.6]);
  if (kind === 'greatsword') return D(1.85, ult ? 0.6 : 0.55, [
    [0, {}],
    [0.32, { 'armR.x': -2.7, 'armR.z': 0.25, 'foreR.x': -0.6, 'handR.x': 0.3, 'armL.x': -2.6, 'armL.z': -0.35, 'armL.y': 0, 'foreL.x': -0.7, 'spine.x': -0.3, 'spine.y': 0.6, 'P.h': ult ? 0.85 : 0.05, 'P.z': 0.3, 'thighL.x': -0.4, 'shinL.x': 0.5 }],
    [ult ? 0.6 : 0.55, { 'armR.x': -0.35, 'armR.z': 0.2, 'foreR.x': -0.1, 'handR.x': 0.8, 'armL.x': -0.4, 'armL.z': -0.2, 'foreL.x': -0.2, 'spine.x': 0.6, 'spine.y': -0.3, 'chest.x': 0.25, 'thighL.x': -1.0, 'shinL.x': 1.0, 'thighR.x': 0.55, 'P.h': -0.24, 'P.z': 1.2, 'hips.y': ult ? -6.28 : 0 }],
    [0.8, { 'spine.x': 0.55, 'P.h': -0.22, 'P.z': 1.2, 'hips.y': ult ? -6.28 : 0 }],
    [1, { 'hips.y': ult ? -6.28 : 0 }]
  ], [0.34, 0.62]);
  if (kind === 'spear') return D(1.5, 0.48, [
    [0, {}],
    [0.28, { 'armR.x': -0.1, 'foreR.x': -1.6, 'armL.x': -0.7, 'foreL.x': -0.8, 'spine.y': 0.75, 'spine.x': -0.1, 'thighR.x': 0.45, 'shinR.x': 0.5, 'P.z': -0.2, 'P.h': ult ? 0.4 : -0.05 }],
    [0.48, { 'armR.x': -1.25, 'foreR.x': -0.15, 'handR.x': -0.2, 'armL.x': -1.45, 'foreL.x': -0.1, 'spine.y': 0.15, 'spine.x': 0.35, 'thighL.x': -1.05, 'shinL.x': 0.85, 'thighR.x': 0.7, 'P.z': 2.1, 'P.h': -0.18 }],
    [0.72, { 'P.z': 1.9, 'armR.x': -1.15, 'armL.x': -1.35 }],
    [1, {}]
  ], [0.3, 0.55]);
  if (kind === 'fists') {
    const fr = ult ? [
      [0, {}], [0.12, { 'P.z': 1.3, 'armR.x': -1.55, 'foreR.x': -0.1, 'spine.y': -0.5 }], [0.2, { 'armL.x': -1.6, 'foreL.x': -0.1, 'armR.x': -0.9, 'foreR.x': -1.9, 'spine.y': 0.5, 'P.z': 1.5 }],
      [0.28, { 'armR.x': -1.6, 'foreR.x': -0.1, 'armL.x': -1, 'foreL.x': -1.9, 'spine.y': -0.5, 'P.z': 1.6 }], [0.36, { 'armL.x': -1.6, 'foreL.x': -0.1, 'armR.x': -0.9, 'foreR.x': -1.9, 'spine.y': 0.5 }],
      [0.44, { 'armR.x': -1.6, 'foreR.x': -0.1, 'armL.x': -1, 'foreL.x': -1.9, 'spine.y': -0.5 }],
      [0.55, { 'armR.x': -0.3, 'foreR.x': -2.2, 'spine.x': 0.2, 'P.h': -0.2, 'thighL.x': -0.9, 'shinL.x': 1.0 }],
      [0.66, { 'armR.x': -2.6, 'foreR.x': -0.2, 'spine.x': -0.2, 'spine.y': -0.4, 'P.h': 0.25, 'P.z': 1.8 }], [0.85, { 'P.z': 1.5 }], [1, {}]
    ] : [
      [0, {}], [0.2, { 'P.z': 0.8, 'armL.x': -1.6, 'foreL.x': -0.1, 'spine.y': 0.45, 'P.h': -0.08 }],
      [0.35, { 'armL.x': -1, 'foreL.x': -1.9, 'armR.x': -0.5, 'foreR.x': -2.1, 'spine.y': 0.6, 'P.z': 1.2 }],
      [0.52, { 'armR.x': -1.62, 'foreR.x': -0.05, 'spine.y': -0.65, 'spine.x': 0.2, 'thighL.x': -0.9, 'shinL.x': 0.8, 'thighR.x': 0.5, 'P.z': 1.7, 'P.h': -0.12 }],
      [0.75, { 'P.z': 1.5 }], [1, {}]
    ];
    return D(1.4, ult ? 0.66 : 0.52, fr, ult ? [0.1, 0.7] : [0.15, 0.58]);
  }
  if (kind === 'bow') return D(1.7, 0.62, [
    [0, {}],
    [0.3, { 'armL.x': -1.5, 'armL.z': 0.05, 'foreL.x': -0.05, 'armR.x': -1.45, 'armR.z': -0.35, 'foreR.x': -1.9, 'spine.y': 0.6, 'head.y': -0.55, 'P.h': ult ? 0.5 : 0 }],
    [0.58, { 'armL.x': -1.5, 'foreL.x': -0.05, 'armR.x': -1.35, 'armR.z': -0.6, 'foreR.x': -2.3, 'spine.y': 0.65, 'head.y': -0.55 }],
    [0.66, { 'armL.x': -1.5, 'foreL.x': -0.05, 'armR.x': -0.9, 'armR.z': -0.8, 'foreR.x': -0.6, 'spine.y': 0.6, 'head.y': -0.5 }],
    [1, {}]
  ], [0, 0], { ranged: 'arrow' });
  if (kind === 'staff') return D(1.7, 0.6, [
    [0, {}],
    [0.32, { 'armR.x': -2.2, 'foreR.x': -0.4, 'handR.x': 0.4, 'armL.x': -1.2, 'armL.z': 0.6, 'foreL.x': -0.6, 'spine.x': -0.2, 'head.x': -0.2, 'P.h': ult ? 0.5 : 0.04 }],
    [0.58, { 'armR.x': -1.45, 'foreR.x': -0.1, 'handR.x': 1.4, 'armL.x': -1.1, 'foreL.x': -0.4, 'spine.x': 0.25, 'thighL.x': -0.5, 'shinL.x': 0.5, 'P.z': 0.35 }],
    [0.8, { 'armR.x': -1.4, 'handR.x': 1.4, 'P.z': 0.3 }],
    [1, {}]
  ], [0.3, 0.6], { ranged: 'orb' });
  return D(1.5, 0.5, [[0, {}], [0.3, { 'armR.x': -2.4, 'foreR.x': -0.6, 'spine.y': 0.5, 'spine.x': -0.1, 'P.z': 0.6 }],
    [0.5, { 'armR.x': -0.6, 'foreR.x': -0.2, 'spine.y': -0.5, 'spine.x': 0.35, 'thighL.x': -0.8, 'shinL.x': 0.8, 'P.z': 1.6, 'P.h': -0.1 }], [0.75, { 'P.z': 1.2 }], [1, {}]]);
}
const ACTS = {
  hit: { dur: 0.95, frames: [[0, {}], [0.12, { 'spine.x': -0.55, 'chest.x': -0.3, 'head.x': -0.45, 'head.y': 0.3, 'armL.z': 1.0, 'armR.z': -1.0, 'armL.x': 0.4, 'armR.x': 0.4, 'P.z': -0.65, 'thighL.x': 0.3, 'shinL.x': 0.35, 'P.h': -0.06 }], [0.45, { 'spine.x': -0.15, 'P.z': -0.75 }], [1, { 'P.z': 0 }]] },
  hitBig: { dur: 1.6, frames: [[0, {}], [0.1, { 'spine.x': -0.8, 'chest.x': -0.35, 'head.x': -0.6, 'armL.z': 1.4, 'armR.z': -1.4, 'armL.x': 0.6, 'armR.x': 0.6, 'P.z': -1.6, 'P.h': 0.25, 'thighL.x': 0.5, 'thighR.x': -0.3, 'shinL.x': 0.6 }],
    [0.35, { 'spine.x': 0.4, 'head.x': 0.4, 'P.z': -1.9, 'P.h': -0.3, 'thighL.x': -1.2, 'shinL.x': 1.5, 'thighR.x': 0.2, 'shinR.x': 1.3 }], [0.75, { 'spine.x': 0.2, 'P.z': -1.7, 'P.h': -0.12 }], [1, { 'P.z': 0 }]] },
  miss: { dur: 1.4, frames: [[0, {}], [0.35, { 'spine.x': 0.2, 'head.x': 0.35, 'head.y': 0.3, 'armL.z': 0.4, 'armR.z': -0.4, 'foreL.x': -0.9, 'foreR.x': -0.9 }], [0.75, { 'head.x': 0.25, 'head.y': -0.3 }], [1, {}]] },
  block: { dur: 0.8, frames: [[0, {}], [0.2, { 'armL.x': -1.3, 'armL.z': 0.3, 'foreL.x': -1.6, 'armR.x': -1.2, 'armR.z': -0.3, 'foreR.x': -1.6, 'spine.x': 0.15, 'P.z': -0.25, 'P.h': -0.08 }], [0.7, { 'P.z': -0.3 }], [1, {}]] },
  charge: { dur: 1.1, frames: [[0, {}], [0.3, { 'armL.z': 0.9, 'armR.z': -0.9, 'armL.x': -0.3, 'armR.x': -0.3, 'foreL.x': -0.4, 'foreR.x': -0.4, 'spine.x': -0.2, 'head.x': -0.3, 'P.h': -0.12, 'thighL.z': 0.2, 'thighR.z': -0.2 }], [0.8, { 'P.h': -0.12, 'spine.x': -0.25 }], [1, {}]] },
  challenge: { dur: 1.6, frames: [[0, {}], [0.35, { 'armR.x': -1.55, 'armR.z': -0.2, 'foreR.x': -0.1, 'spine.x': -0.05, 'head.x': -0.1, 'P.z': 0.3 }], [0.7, { 'armR.x': -1.5, 'foreR.x': -0.15, 'P.z': 0.35 }], [1, {}]] },
  salute: { dur: 1.8, frames: [[0, {}], [0.35, { 'spine.x': 0.45, 'head.x': 0.3, 'armR.x': -1.1, 'armR.z': 0.6, 'foreR.x': -1.6 }], [0.7, { 'spine.x': 0.4, 'head.x': 0.3, 'armR.x': -1.1, 'armR.z': 0.6, 'foreR.x': -1.6 }], [1, {}]] }
};
function victoryPose(kind, t) {
  const b = Math.sin(t * 3) * 0.04;
  if (kind === 'maul' || kind === 'greatsword') return { 'armR.x': -2.95 + b, 'armR.z': -0.2, 'foreR.x': -0.25, 'handR.x': 1.2, 'armL.x': -0.1, 'armL.z': 0.5, 'foreL.x': -1.4, 'spine.x': -0.12, 'head.x': -0.25, 'thighL.x': -0.25, 'thighR.x': 0.15, 'shinL.x': 0.2 };
  if (kind === 'blades') return { 'armR.x': -1.3, 'armR.z': 0.55, 'foreR.x': -1.2, 'armL.x': -1.3, 'armL.z': -0.55, 'foreL.x': -1.2, 'handR.x': 0.6, 'handL.x': 0.6, 'spine.y': 0.35, 'head.y': -0.35, 'head.x': -0.1 + b, 'hips.z': 0.08, 'thighR.x': 0.1, 'thighL.x': -0.25 };
  if (kind === 'fans') return { 'armR.x': -2.6, 'armR.z': -0.4, 'foreR.x': -0.3, 'armL.x': -0.8, 'armL.z': 1.3, 'foreL.x': -0.2, 'spine.z': -0.12, 'head.x': -0.2, 'head.y': 0.3, 'thighL.x': -0.4, 'thighL.z': 0.3, 'shinL.x': 0.6, 'P.h': b };
  if (kind === 'shield') return { 'armR.x': -2.8 + b, 'armR.z': -0.15, 'foreR.x': -0.2, 'handR.x': 1.3, 'armL.x': -0.5, 'foreL.x': -1.5, 'spine.x': -0.1, 'head.x': -0.2, 'thighL.x': -0.2 };
  if (kind === 'staff' || kind === 'spear') return { 'armR.x': -2.6 + b, 'armR.z': -0.25, 'foreR.x': -0.3, 'handR.x': 1.3, 'armL.z': 0.5, 'armL.x': -0.3, 'foreL.x': -1.2, 'spine.x': -0.12, 'head.x': -0.25 };
  if (kind === 'fists') return { 'armR.x': -3.0 + b, 'armR.z': -0.1, 'foreR.x': -0.1, 'armL.x': -0.4, 'armL.z': 0.2, 'foreL.x': -2.0, 'spine.x': -0.15, 'head.x': -0.25, 'thighL.x': -0.3, 'shinL.x': 0.3 };
  if (kind === 'bow') return { 'armL.x': -2.7 + b, 'armL.z': 0.2, 'foreL.x': -0.2, 'armR.z': -0.5, 'foreR.x': -1.2, 'spine.x': -0.12, 'head.x': -0.25 };
  return { 'armR.x': -2.7 + b, 'armR.z': -0.2, 'foreR.x': -0.3, 'handR.x': 1.4, 'armL.z': 0.4, 'spine.x': -0.12, 'head.x': -0.2 };
}
const DEFEAT = { 'spine.x': 0.6, 'chest.x': 0.25, 'head.x': 0.5, 'armL.x': 0.2, 'armR.x': 0.2, 'armL.z': 0.1, 'armR.z': -0.1, 'foreL.x': -0.5, 'foreR.x': -0.5, 'thighL.x': -1.55, 'shinL.x': 1.6, 'thighR.x': 0.1, 'shinR.x': 1.65, 'footR.x': 0.5, 'P.h': -0.42 };
function walkPose(t) {
  const s = Math.sin(t * 8), c = Math.cos(t * 8);
  return { 'thighL.x': -0.55 * s, 'thighR.x': 0.55 * s, 'shinL.x': 0.35 + 0.35 * Math.max(0, c), 'shinR.x': 0.35 + 0.35 * Math.max(0, -c), 'armL.x': 0.35 * s, 'armR.x': -0.35 * s, 'spine.y': 0.08 * s, 'P.h': 0.03 * Math.abs(c) - 0.02, 'spine.x': 0.08 };
}
function sample(frames, u, base) {
  let i = 0; while (i < frames.length - 2 && u > frames[i + 1][0]) i++;
  const [ta, pa] = frames[i], [tb, pb] = frames[i + 1];
  const w = ss(clamp((u - ta) / Math.max(1e-6, tb - ta), 0, 1));
  const out = {};
  for (const k of POSE_KEYS) {
    const a = k in pa ? pa[k] : base[k], b = k in pb ? pb[k] : base[k];
    if (a === undefined && b === undefined) continue;
    out[k] = lerp(a === undefined ? 0 : a, b === undefined ? 0 : b, w);
  }
  return out;
}
// tỉ lệ thân hình theo điểm: mất 10% điểm thì nhỏ đi khoảng 8,5%; nhỏ nhất 55%, lớn nhất 125%
export function bodyScale(pts, start) {
  if (!start || pts == null) return 1;
  return clamp(1 + (Math.max(0, pts) / start - 1) * 0.85, 0.55, 1.25);
}

class Fighter {
  constructor(ch, opts = {}) {
    this.ch = ch;
    const H = ch.h / 100;
    const r = buildCharacter(ch);
    this.info = r; this.B = r.B; this.P = r.P;
    const B = this.B;
    this.kind = r.kind;
    this.root = new THREE.Group();
    this.body = new THREE.Group(); this.root.add(this.body);
    this.body.add(B.root);
    this.sc = H / 1.8;
    B.root.scale.setScalar(this.sc);
    this.height = H;
    this.phase = Math.random() * 10;
    this.cur = {}; this.act = null; this.state = 'idle'; this.t = 0; this.flash = 0;
    this.home = new THREE.Vector3(); this.target = null; this.facing = 0; this.walkT = 0;
    this.scaleK = 1; this.scaleTarget = 1; this.items = []; this.itemGroup = new THREE.Group(); this.root.add(this.itemGroup);
    this.blink = rand(1, 4); this.blinkT = 0;
    this.sway = []; this.sheets = []; this.rings = []; this.lids = r.lids || [];
    B.root.traverse(o => {
      const u = o.userData || {};
      if (u.sway || u.cape || u.flap || u.ribbon || u.hair) this.sway.push(o);
      if (u.sheet && o.geometry && o.geometry.userData && o.geometry.userData.base) { o.geometry = o.geometry.clone(); o.geometry.userData = Object.assign({}, o.geometry.userData, { base: o.geometry.attributes.position.array.slice() }); this.sheets.push(o); }
      if (u.rings) this.rings.push(...u.rings);
    });
    this.mats = []; B.root.traverse(o => { if (o.isMesh && o.material && o.material.emissive && !this.mats.includes(o.material)) this.mats.push(o.material); });
    this.mats.forEach(m => { m.userData.baseEm = m.emissive.clone(); m.userData.baseI = m.emissiveIntensity; });
    this.glowMats = (r.glowMats || []).filter(m => m && m.emissive);
    this.ring = null;
    if (opts.ring !== false) {
      const rg = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.62, 40), new THREE.MeshBasicMaterial({ color: opts.color || '#ffffff', transparent: true, opacity: 0.55, depthWrite: false }));
      rg.rotation.x = -Math.PI / 2; rg.position.y = 0.012; this.root.add(rg); this.ring = rg;
    }
    // đầu mũi vũ khí theo toạ độ của vũ khí (để vẽ vệt)
    this.trailA = null; this.trailB = null;
    const w = r.weapon;
    if (w && this.kind !== 'fists') {
      B.root.updateMatrixWorld(true);
      const inv = w.matrixWorld.clone().invert(), box = new THREE.Box3(), tmp = new THREE.Box3();
      w.traverse(o => { if (o.isMesh && o.geometry) { o.geometry.computeBoundingBox(); tmp.copy(o.geometry.boundingBox).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)); box.union(tmp); } });
      if (!box.isEmpty()) {
        const ext = [['x', box.max.x], ['y', box.max.y], ['z', box.max.z]].sort((a, b) => b[1] - a[1])[0];
        const end = new THREE.Vector3(); end[ext[0]] = ext[1];
        const start = end.clone().multiplyScalar(this.kind === 'fans' ? 0.35 : this.kind === 'staff' || this.kind === 'spear' ? 0.75 : 0.25);
        this.trailA = start; this.trailB = end; this.trailObj = w;
      }
    }
  }
  play(name, power = 1, onHit) {
    const def = name === 'attack' ? attackDef(this.kind, power) : ACTS[name];
    if (!def) return;
    this.act = { name, def, t: 0, power, onHit, hitDone: false };
    if (name === 'hit' || name === 'hitBig') this.flash = 1;
    return def;
  }
  setState(s) { this.state = s; this.t = 0; if (s !== 'idle' && s !== 'walk') this.act = null; }
  walkTo(v, face) { this.target = v.clone(); this.faceAfter = face; this.state = 'walk'; }
  setScale(k, delay = 0) { this.scaleTarget = k; this.scaleDelay = delay; }
  setItems(list) {
    const types = (list || []).slice(0, 8).map(it => it.type || it);
    const key = types.join(',');
    if (key === this._itemsKey) return;
    this._itemsKey = key;
    this.itemGroup.clear(); this.items = [];
    types.forEach((t, i) => { const m = itemMesh(t); this.itemGroup.add(m); this.items.push(m); });
  }
  trailPoints(a, b) {
    if (this.kind === 'fists') { this.B.foreR.getWorldPosition(a); this.B.handR.getWorldPosition(b); b.sub(a).multiplyScalar(1.6).add(a); return true; }
    if (!this.trailObj) return false;
    a.copy(this.trailA).applyMatrix4(this.trailObj.matrixWorld); b.copy(this.trailB).applyMatrix4(this.trailObj.matrixWorld); return true;
  }
  update(dt, time) {
    this.t += dt;
    let pose = idlePose(time, this.kind, this.phase);
    if (this.state === 'walk' && this.target) {
      const p = this.root.position, d = this.target.clone().sub(p); d.y = 0;
      const dist = d.length();
      if (dist < 0.05) { p.copy(this.target); this.target = null; this.state = 'idle'; if (this.faceAfter !== undefined) this.facing = this.faceAfter; }
      else {
        const step = Math.min(dist, dt * 2.4); d.normalize(); p.addScaledVector(d, step);
        this.facing = Math.atan2(d.x, d.z); this.walkT += dt;
        Object.assign(pose, walkPose(this.walkT));
      }
    }
    if (this.state === 'victory') Object.assign(pose, victoryPose(this.kind, time));
    if (this.state === 'defeat') Object.assign(pose, DEFEAT);
    if (this.act) {
      const a = this.act; a.t += dt;
      const u = clamp(a.t / a.def.dur, 0, 1);
      pose = Object.assign(pose, sample(a.def.frames, u, pose));
      if (a.def.hit && !a.hitDone && u >= a.def.hit) { a.hitDone = true; a.onHit && a.onHit(this); }
      if (u >= 1) this.act = null;
    }
    const k = 1 - Math.exp(-dt * (this.act ? 22 : 9));
    for (const key in pose) { const v = pose[key]; this.cur[key] = this.cur[key] === undefined ? v : lerp(this.cur[key], v, k); }
    const B = this.B;
    for (const key in this.cur) {
      if (key[0] === 'P') continue;
      const [bn, ax] = key.split('.'); const bone = B[bn]; if (bone) bone.rotation[ax] = this.cur[key];
    }
    B.hips.position.y = this.P.legLen + (this.cur['P.h'] || 0);
    const fz = this.cur['P.z'] || 0;
    B.root.position.set(0, 0, fz / this.sc);
    this.root.rotation.y = lerpAngle(this.root.rotation.y, this.facing, 1 - Math.exp(-dt * 8));
    // thân hình to nhỏ theo điểm
    if (this.scaleDelay > 0) this.scaleDelay -= dt;
    else this.scaleK = lerp(this.scaleK, this.scaleTarget, 1 - Math.exp(-dt * 2.2));
    this.body.scale.setScalar(this.scaleK);
    // chớp mắt
    this.blink -= dt;
    if (this.blink <= 0) { this.blinkT = 0.16; this.blink = rand(2.2, 5.5); }
    const bl = this.blinkT > 0 ? Math.sin((1 - this.blinkT / 0.16) * Math.PI) : 0; this.blinkT = Math.max(0, this.blinkT - dt);
    const closed = this.state === 'defeat' ? 0.6 : bl;
    for (const l of this.lids) { const L = l.userData.lid; if (L) l.rotation.x = L.base + closed * 1.55; }
    // vải, tóc bay theo chuyển động
    const sw = Math.sin(time * 2.1 + this.phase), vz = ((this.cur['P.z'] || 0) - (this.lastZ || 0)) / Math.max(dt, 1e-3);
    const motion = clamp(Math.abs(vz) * 0.08, 0, 0.6); this.lastZ = this.cur['P.z'] || 0;
    this.motion = lerp(this.motion || 0, motion + (this.state === 'walk' ? 0.25 : 0), 1 - Math.exp(-dt * 4));
    const mo = this.motion;
    for (const o of this.sway) {
      const u = o.userData;
      if (u.sway) { o.rotation.x = -0.03 * sw - mo * 0.5 - (this.cur['thighL.x'] || 0) * 0.15; o.rotation.z = 0.02 * Math.sin(time * 1.3 + this.phase); }
      if (u.cape) o.rotation.x = 0.08 + 0.05 * sw + mo;
      if (u.flap) o.rotation.x = u.flap * (-0.08 - 0.04 * sw) + (u.flap > 0 ? Math.min(0, this.cur['thighL.x'] || 0) * 0.6 : -mo * 0.8);
      if (u.ribbon) { o.rotation.x = 0.15 + 0.12 * Math.sin(time * 3 + u.ribbon) + mo; o.rotation.z = u.ribbon * (0.1 + 0.08 * sw); }
      if (u.hair) o.rotation.x = 0.06 + 0.04 * sw + mo * 0.5;
    }
    for (const o of this.sheets) {
      const S = o.userData.sheet, g = o.geometry, a = g.attributes.position.array, base = g.userData.base, L = g.userData.l || 1, cape = S.cape;
      for (let i = 0; i < a.length; i += 3) {
        const x = base[i], y = base[i + 1], d = clamp(-y / L, 0, 1), d2 = d * d;
        const wave = Math.sin(time * 3.1 + this.phase + d * 4 + x * 6) * 0.03 + Math.sin(time * 1.7 + x * 3) * 0.015;
        a[i + 2] = base[i + 2] - (wave * S.k + mo * (cape ? 0.6 : 0.25 * S.k)) * d2;
        if (cape) a[i] = base[i] * (1 - mo * 0.12 * d2);
      }
      g.attributes.position.needsUpdate = true;
      if (((this._sheetN = (this._sheetN || 0) + 1) & 7) === 0) g.computeVertexNormals();
    }
    this.rings.forEach((rg, i) => { rg.rotation.x += dt * (0.8 + i * 0.5); rg.rotation.y += dt * (0.5 + i * 0.3) * (i % 2 ? -1 : 1); });
    if (this.info.scaleBeam) this.info.scaleBeam.rotation.z = Math.sin(time * 1.3 + this.phase) * 0.12;
    if (this.info.book) this.info.book.position.y = -0.05 + Math.sin(time * 2) * 0.01;
    if (this.info.arrow) this.info.arrow.visible = !!(this.act && this.act.name === 'attack' && this.act.t / this.act.def.dur < 0.64);
    // vật phẩm xoay quanh nhân vật
    const n = this.items.length;
    this.items.forEach((m, i) => {
      const a = time * 0.7 + i * TAU / n + this.phase;
      const rr = 0.62 * this.scaleK + 0.1;
      m.position.set(Math.cos(a) * rr, (0.55 + 0.12 * Math.sin(time * 1.6 + i)) * this.height * this.scaleK + (i % 2) * 0.12, Math.sin(a) * rr);
      m.rotation.y = -a + time; m.scale.setScalar(0.85 + 0.25 * this.scaleK);
    });
    // chớp sáng khi trúng đòn, tích tụ năng lượng khi tấn công
    this.flash = Math.max(0, this.flash - dt * 2.2);
    const charge = this.act && this.act.name === 'attack' ? Math.sin(clamp(this.act.t / this.act.def.dur, 0, 1) * Math.PI) * (this.act.power >= 2 ? 2.4 : 1) : (this.act && this.act.name === 'charge' ? 2 : 0);
    for (const m of this.mats) {
      if (this.flash > 0) { m.emissive.setRGB(1, 0.25, 0.18); m.emissiveIntensity = this.flash * 1.1; }
      else { m.emissive.copy(m.userData.baseEm); m.emissiveIntensity = m.userData.baseI * (1 + charge * (this.glowMats.includes(m) ? 1.6 : 0.5)); }
    }
    if (this.ring) this.ring.material.opacity = 0.35 + 0.2 * Math.sin(time * 2 + this.phase);
  }
  weaponWorld(v = new THREE.Vector3()) { if (this.trailObj) return v.copy(this.trailB).applyMatrix4(this.trailObj.matrixWorld); const o = this.info.tip || this.info.weapon; return o.getWorldPosition(v); }
  tipWorld(v = new THREE.Vector3()) { const o = this.info.tip || this.info.weapon; return o.getWorldPosition(v); }
  chestWorld(v = new THREE.Vector3()) { return this.B.chest.getWorldPosition(v); }
  headWorld(v = new THREE.Vector3()) { return this.B.head.getWorldPosition(v); }
}
function lerpAngle(a, b, t) { let d = ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI; return a + d * t; }

// ---------------------------------------------------------------- hiệu ứng hạt
class Particles {
  constructor(scene, max) {
    this.max = max; this.n = 0;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3); this.size = new Float32Array(max); this.alpha = new Float32Array(max);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
      vertexShader: 'attribute float size; attribute float alpha; varying vec3 vC; varying float vA; void main(){ vC=color; vA=alpha; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=size*(300.0/-mv.z); gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'varying vec3 vC; varying float vA; void main(){ vec2 d=gl_PointCoord-0.5; float r=dot(d,d); if(r>0.25) discard; float f=smoothstep(0.25,0.0,r); gl_FragColor=vec4(vC*f*1.4, vA*f); }'
    });
    this.points = new THREE.Points(g, m); this.points.frustumCulled = false; scene.add(this.points);
    this.p = [];
  }
  spawn(o) {
    if (this.p.length >= this.max) this.p.shift();
    this.p.push(Object.assign({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 1, age: 0, size: 0.2, g: 0, drag: 0, c: new THREE.Color('#fff'), to: null }, o));
  }
  burst(pos, color, n, speed = 3, life = 0.9, size = 0.18, g = -2, spread = 1) {
    const c = new THREE.Color(color);
    for (let i = 0; i < n; i++) {
      const th = Math.random() * TAU, ph = Math.acos(rand(-1, 1)), sp = speed * rand(0.3, 1);
      this.spawn({ x: pos.x, y: pos.y, z: pos.z, vx: Math.sin(ph) * Math.cos(th) * sp * spread, vy: Math.abs(Math.cos(ph)) * sp, vz: Math.sin(ph) * Math.sin(th) * sp * spread, life: life * rand(0.6, 1.2), size: size * rand(0.6, 1.4), g, drag: 1.2, c: c.clone().offsetHSL(rand(-0.03, 0.03), 0, rand(-0.1, 0.15)) });
    }
  }
  stream(from, to, color, n, life = 0.7, size = 0.2) {
    const c = new THREE.Color(color);
    for (let i = 0; i < n; i++) {
      const d = to.clone().sub(from), dl = d.length(); d.normalize();
      this.spawn({ x: from.x + rand(-0.15, 0.15), y: from.y + rand(-0.15, 0.15), z: from.z + rand(-0.15, 0.15), vx: d.x * dl / life * rand(0.8, 1.1), vy: d.y * dl / life + rand(-0.3, 0.6), vz: d.z * dl / life * rand(0.8, 1.1), life: life * rand(0.8, 1.1), size: size * rand(0.6, 1.3), age: -i * 0.012, c: c.clone().offsetHSL(rand(-0.04, 0.04), 0, rand(-0.1, 0.2)) });
    }
  }
  update(dt) {
    let n = 0;
    const keep = [];
    for (const p of this.p) {
      p.age += dt; if (p.age > p.life) continue; keep.push(p);
      if (p.age < 0) continue;
      p.vy += p.g * dt; const dr = Math.exp(-p.drag * dt); p.vx *= dr; p.vy *= dr; p.vz *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (n >= this.max) continue;
      const k = p.age / p.life;
      this.pos[n * 3] = p.x; this.pos[n * 3 + 1] = p.y; this.pos[n * 3 + 2] = p.z;
      this.col[n * 3] = p.c.r; this.col[n * 3 + 1] = p.c.g; this.col[n * 3 + 2] = p.c.b;
      this.size[n] = p.size * (1 - k * 0.5); this.alpha[n] = (1 - k) * (k < 0.1 ? k * 10 : 1);
      n++;
    }
    this.p = keep;
    const g = this.points.geometry; g.setDrawRange(0, n);
    for (const a of ['position', 'color', 'size', 'alpha']) g.attributes[a].needsUpdate = true;
  }
}

// ---------------------------------------------------------------- sân đấu
function marbleTexture() {
  return canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#0b0b0e'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { const v = Math.random() * 22; g.fillStyle = `rgba(${40 + v},${40 + v},${46 + v},0.35)`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    const vein = (alpha, width, col) => {
      g.strokeStyle = col.replace('A', alpha); g.lineWidth = width; g.beginPath();
      let x = Math.random() * w, y = Math.random() * h; g.moveTo(x, y);
      for (let k = 0; k < 7; k++) { const nx = x + rand(-260, 260), ny = y + rand(-260, 260); g.quadraticCurveTo(x + rand(-120, 120), y + rand(-120, 120), nx, ny); x = nx; y = ny; }
      g.stroke();
    };
    for (let i = 0; i < 26; i++) vein(rand(0.05, 0.18), rand(0.6, 2.2), 'rgba(205,205,215,A)');
    for (let i = 0; i < 7; i++) vein(rand(0.15, 0.32), rand(0.8, 1.6), 'rgba(201,160,80,A)');
  });
}
function emblemTexture() {
  return canvasTex(1024, 1024, (g, w, h) => {
    const cx = w / 2, cy = h / 2;
    g.clearRect(0, 0, w, h);
    g.strokeStyle = '#E2B65C'; g.fillStyle = '#E2B65C';
    g.lineWidth = 10; g.beginPath(); g.arc(cx, cy, 470, 0, TAU); g.stroke();
    g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, 445, 0, TAU); g.stroke();
    g.lineWidth = 6; g.beginPath(); g.arc(cx, cy, 330, 0, TAU); g.stroke();
    g.font = 'bold 44px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const text = ' CÔNG LÝ ✦ PHÁP QUYỀN ✦ TRI THỨC ✦ CÔNG LÝ ✦ PHÁP QUYỀN ✦ TRI THỨC ✦';
    const chars = [...text]; chars.forEach((c, i) => { const a = (i / chars.length) * TAU - Math.PI / 2; g.save(); g.translate(cx + Math.cos(a) * 388, cy + Math.sin(a) * 388); g.rotate(a + Math.PI / 2); g.fillText(c, 0, 0); g.restore(); });
    // cán cân
    g.lineWidth = 16; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx, cy - 210); g.lineTo(cx, cy + 190); g.stroke();
    g.beginPath(); g.moveTo(cx - 210, cy - 140); g.lineTo(cx + 210, cy - 140); g.stroke();
    g.beginPath(); g.moveTo(cx - 90, cy + 200); g.lineTo(cx + 90, cy + 200); g.stroke();
    g.beginPath(); g.arc(cx, cy - 226, 22, 0, TAU); g.fill();
    for (const sx of [-1, 1]) {
      const px = cx + sx * 210;
      g.lineWidth = 5; g.beginPath(); g.moveTo(px, cy - 140); g.lineTo(px - 80, cy + 20); g.moveTo(px, cy - 140); g.lineTo(px + 80, cy + 20); g.stroke();
      g.lineWidth = 12; g.beginPath(); g.arc(px, cy + 20, 85, 0, Math.PI); g.stroke();
    }
  });
}
function bannerTexture(color, num) {
  return canvasTex(256, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, color); gr.addColorStop(1, shade(color, -0.45));
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#E2B65C'; g.lineWidth = 10; g.strokeRect(12, 12, w - 24, h - 60);
    g.fillStyle = '#E2B65C'; g.beginPath(); g.moveTo(0, h - 50); g.lineTo(w / 2, h); g.lineTo(w, h - 50); g.closePath(); g.globalAlpha = 0.35; g.fill(); g.globalAlpha = 1;
    g.fillStyle = '#F6E7C1'; g.font = 'bold 150px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(num).padStart(2, '0'), w / 2, h * 0.36);
    g.strokeStyle = '#F6E7C1'; g.lineWidth = 6;
    g.beginPath(); g.moveTo(w / 2, h * 0.58); g.lineTo(w / 2, h * 0.8); g.moveTo(w * 0.28, h * 0.62); g.lineTo(w * 0.72, h * 0.62); g.stroke();
    for (const x of [0.28, 0.72]) { g.beginPath(); g.arc(w * x, h * 0.7, 22, 0, Math.PI); g.stroke(); }
  });
}
function shade(hex, f) { const c = new THREE.Color(hex); c.offsetHSL(0, 0, f * 0.5); return '#' + c.getHexString(); }
function cloudTexture() {
  return canvasTex(256, 128, (g, w, h) => {
    for (let i = 0; i < 26; i++) {
      const x = rand(40, w - 40), y = rand(45, h - 30), r = rand(18, 42);
      const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,240,220,0.55)'); gr.addColorStop(1, 'rgba(255,240,220,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    }
  });
}

class Arena {
  constructor(container, opts = {}) {
    this.container = container; this.low = !!opts.low; this.shake = opts.shake !== false;
    this.onFloat = opts.onFloat || null;
    const r = new THREE.WebGLRenderer({ antialias: !this.low, powerPreference: 'high-performance', alpha: false });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.low ? 1 : 1.75));
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = !this.low; r.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(r.domElement); r.domElement.className = 'arena-canvas';
    this.renderer = r;
    const scene = this.scene = new THREE.Scene();
    scene.fog = new THREE.Fog('#c99a6a', 45, 170);
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 500);
    this.clock = new THREE.Clock(); this.time = 0;
    this.camState = { yaw: 0.6, pitch: 0.36, dist: 19, target: new THREE.Vector3(0, 1.2, 0), userUntil: 0, shake: 0, push: 0 };
    this.fighters = {}; this.teams = []; this.focus = null; this.parts = new Particles(scene, this.low ? 600 : 1800);
    this.rings = []; this.slashes = []; this.queue = [];
    this.buildEnv(); this.buildArena(); this.buildSky();
    this.fx = new FX(this);
    if (!this.low && opts.bloom !== false) this.initBloom();
    this.resize(); this._ro = new ResizeObserver(() => this.resize()); this._ro.observe(container);
    this.bindInput();
    this.active = true;
    this._loop = () => { this.raf = requestAnimationFrame(this._loop); if (this.active) this.frame(); };
    this._loop();
  }
  buildEnv() {
    const pm = new THREE.PMREMGenerator(this.renderer);
    const env = new THREE.Scene();
    const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: {}, vertexShader: 'varying vec3 p; void main(){p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}', fragmentShader: 'varying vec3 p; void main(){ float h=normalize(p).y; vec3 top=vec3(0.25,0.33,0.5); vec3 hor=vec3(1.4,0.95,0.6); vec3 bot=vec3(0.12,0.1,0.09); vec3 c=h>0.0?mix(hor,top,pow(h,0.6)):mix(hor,bot,pow(-h,0.4)); gl_FragColor=vec4(c,1.0);} ' }));
    env.add(sky);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 5, 4) }));
    panel.position.set(0, 6, -6); panel.lookAt(0, 0, 0); env.add(panel);
    this.scene.environment = pm.fromScene(env, 0.04).texture;
    pm.dispose();
  }
  buildArena() {
    const S = this.scene;
    S.add(new THREE.HemisphereLight('#ffe2b8', '#2a2230', 0.55));
    const sun = new THREE.DirectionalLight('#ffd2a0', 2.4);
    sun.position.set(-18, 26, 14); sun.castShadow = !this.low;
    sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = -16; sc.right = 16; sc.top = 16; sc.bottom = -16; sc.near = 5; sc.far = 80; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
    S.add(sun);
    const rim = new THREE.DirectionalLight('#8fb0ff', 0.9); rim.position.set(16, 10, -20); S.add(rim);
    this.centerLight = new THREE.PointLight('#ffc46b', 6, 14, 1.6); this.centerLight.position.set(0, 3.2, 0); S.add(this.centerLight);
    // sàn đá cẩm thạch đen
    const marble = marbleTexture(); marble.wrapS = marble.wrapT = THREE.RepeatWrapping; marble.repeat.set(2, 2);
    const floorM = new THREE.MeshStandardMaterial({ map: marble, roughness: 0.22, metalness: 0.15, envMapIntensity: 0.9 });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(12, 96), floorM); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; S.add(floor);
    const emb = new THREE.Mesh(new THREE.CircleGeometry(5.2, 64), new THREE.MeshStandardMaterial({ map: emblemTexture(), transparent: true, emissive: '#E2B65C', emissiveMap: null, emissiveIntensity: 0.0, metalness: 0.9, roughness: 0.3, depthWrite: false }));
    emb.material.emissiveMap = emb.material.map; emb.material.emissiveIntensity = 0.55;
    emb.rotation.x = -Math.PI / 2; emb.position.y = 0.006; S.add(emb); this.emblem = emb;
    const goldM = new THREE.MeshStandardMaterial({ color: '#D6A84F', metalness: 1, roughness: 0.25, emissive: '#5a3a10', emissiveIntensity: 0.4 });
    for (const [a, b] of [[5.6, 5.72], [8.2, 8.28], [11.7, 12]]) { const rg = new THREE.Mesh(new THREE.RingGeometry(a, b, 128), goldM); rg.rotation.x = -Math.PI / 2; rg.position.y = 0.008; S.add(rg); }
    // bậc thềm
    const stone = new THREE.MeshStandardMaterial({ color: '#d9cfbf', roughness: 0.7 });
    const stoneD = new THREE.MeshStandardMaterial({ color: '#b6ab99', roughness: 0.8 });
    [[12, 13.4, -0.3, stone], [13.4, 14.8, -0.6, stoneD], [14.8, 16.4, -0.9, stone]].forEach(([r0, r1, y, m]) => {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(r1, r1, 0.3, 96, 1, true), m); st.position.y = y + 0.15; st.receiveShadow = true; S.add(st);
      const top = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 96), m); top.rotation.x = -Math.PI / 2; top.position.y = y + 0.3; top.receiveShadow = true; S.add(top);
    });
    const ground = new THREE.Mesh(new THREE.CircleGeometry(220, 64), new THREE.MeshStandardMaterial({ color: '#8b7a60', roughness: 1 })); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.92; ground.receiveShadow = true; S.add(ground);
    // cột đá và cờ hiệu
    this.colGroup = new THREE.Group(); S.add(this.colGroup);
    this.columnGeo = lathe([[0.62, 0], [0.62, 0.18], [0.5, 0.3], [0.44, 0.5], [0.4, 5.6], [0.48, 5.75], [0.62, 5.9], [0.62, 6.1], [0, 6.1]], 24);
    this.colMat = new THREE.MeshStandardMaterial({ color: '#efe8dc', roughness: 0.45, metalness: 0.02 });
    // chậu lửa
    this.braziers = [];
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + i * Math.PI / 2, x = Math.cos(a) * 13.9, z = Math.sin(a) * 13.9;
      const g = new THREE.Group(); g.position.set(x, -0.3, z); S.add(g);
      mesh(lathe([[0.12, 0], [0.18, 0.1], [0.1, 0.9], [0.35, 1.05], [0.5, 1.3], [0.45, 1.35]], 18), goldM, g);
      const L = new THREE.PointLight('#ff8a3a', 3, 9, 1.8); L.position.y = 1.8; g.add(L);
      this.braziers.push({ g, L, pos: new THREE.Vector3(x, 1.1, z) });
    }
    // tòa án phía xa
    const far = new THREE.Group(); far.position.set(0, -0.9, -78); S.add(far);
    const fm = new THREE.MeshStandardMaterial({ color: '#e3d5bd', roughness: 0.85 });
    mesh(G.box(70, 3, 22), fm, far, [0, 1.5, 0]);
    for (let i = 0; i < 14; i++) mesh(G.cyl(0.9, 1, 16, 16), fm, far, [-26 + i * 4, 11, 9]);
    mesh(G.box(62, 2.2, 6), fm, far, [0, 20, 9]);
    const ped = new THREE.Shape(); ped.moveTo(-32, 0); ped.lineTo(0, 9); ped.lineTo(32, 0); ped.lineTo(-32, 0);
    mesh(new THREE.ExtrudeGeometry(ped, { depth: 5, bevelEnabled: false }), fm, far, [0, 21.1, 6.5]);
    mesh(G.box(56, 18, 14), new THREE.MeshStandardMaterial({ color: '#cbbb9f', roughness: 0.9 }), far, [0, 12, -2]);
    mesh(G.cyl(9, 9, 6, 32), fm, far, [0, 33, -2]);
    mesh(new THREE.SphereGeometry(9.2, 32, 16, 0, TAU, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#7e9c8c', roughness: 0.5, metalness: 0.4 }), far, [0, 36, -2]);
    for (const sx of [-1, 1]) { mesh(G.box(24, 14, 16), fm, far, [sx * 46, 8, -4]); mesh(G.cyl(3.5, 3.5, 22, 20), fm, far, [sx * 58, 11, 0]); mesh(new THREE.ConeGeometry(4.2, 7, 20), new THREE.MeshStandardMaterial({ color: '#6f8c7d', roughness: 0.6, metalness: 0.3 }), far, [sx * 58, 25.5, 0]); }
    far.traverse(o => { if (o.isMesh) { o.castShadow = false; } });
    // tượng nữ thần công lý ở hai bên lối vào
    for (const sx of [-1, 1]) {
      const st = new THREE.Group(); st.position.set(sx * 20, -0.9, -16); S.add(st);
      mesh(G.box(2.4, 2.4, 2.4), stone, st, [0, 1.2, 0]);
      const fig = new THREE.Group(); fig.position.y = 2.4; st.add(fig);
      mesh(lathe([[0.9, 0], [0.7, 1.4], [0.45, 2.6], [0.55, 3.2], [0.3, 3.6], [0, 3.6]], 20), goldM, fig);
      mesh(G.sphere(0.36, 16, 12), goldM, fig, [0, 4, 0]);
      mesh(G.cyl(0.05, 0.05, 2.4), goldM, fig, [sx * -0.7, 3.8, 0], [0, 0, Math.PI / 2]);
      for (const x of [-1.2, 1.2]) mesh(G.cyl(0.35, 0.2, 0.08, 14), goldM, fig, [sx * -0.7 + x, 3.1, 0]);
    }
  }
  buildSky() {
    const S = this.scene;
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, fog: false, depthWrite: false,
      uniforms: { sunDir: { value: new THREE.Vector3(-0.5, 0.28, -0.82).normalize() } },
      vertexShader: 'varying vec3 vP; void main(){ vP=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 sunDir; varying vec3 vP; void main(){ float h=vP.y; vec3 top=vec3(0.11,0.17,0.32); vec3 mid=vec3(0.55,0.45,0.52); vec3 hor=vec3(0.98,0.68,0.4); vec3 c=mix(hor,mid,smoothstep(0.0,0.25,h)); c=mix(c,top,smoothstep(0.2,0.75,h)); if(h<0.0) c=mix(hor,vec3(0.45,0.35,0.27),smoothstep(0.0,-0.2,h)); float s=max(dot(vP,sunDir),0.0); c+=vec3(1.0,0.7,0.35)*pow(s,40.0)*0.9+vec3(1.0,0.55,0.25)*pow(s,6.0)*0.25; gl_FragColor=vec4(c,1.0); }'
    }));
    S.add(this.sky);
    this.clouds = [];
    if (!this.low) {
      const tex = cloudTexture();
      for (let i = 0; i < 16; i++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: rand(0.35, 0.7), depthWrite: false, fog: false, color: new THREE.Color().setHSL(0.07, 0.5, rand(0.75, 0.92)) }));
        const a = rand(0, TAU), rr = rand(110, 200); sp.position.set(Math.cos(a) * rr, rand(28, 70), Math.sin(a) * rr); const s = rand(40, 80); sp.scale.set(s, s / 2, 1);
        S.add(sp); this.clouds.push({ sp, a, rr, sp0: rand(0.004, 0.01) });
      }
    }
    // chim bay
    this.birds = [];
    const bm = new THREE.MeshBasicMaterial({ color: '#2a2220', side: THREE.DoubleSide, fog: false });
    for (let i = 0; i < (this.low ? 3 : 9); i++) {
      const g = new THREE.Group();
      const wgeo = new THREE.BufferGeometry(); wgeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1.2, 0, -0.3, 0.2, 0, 0.4], 3));
      const l = new THREE.Mesh(wgeo, bm), rr = new THREE.Mesh(wgeo, bm); rr.scale.x = -1; g.add(l, rr);
      S.add(g); this.birds.push({ g, l, r: rr, a: rand(0, TAU), rad: rand(30, 60), y: rand(24, 40), sp: rand(0.05, 0.11), ph: rand(0, 10) });
    }
  }
  async initBloom() {
    try {
      const base = './vendor/jsm/postprocessing/';
      const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all([
        import(base + 'EffectComposer.js'), import(base + 'RenderPass.js'), import(base + 'UnrealBloomPass.js'), import(base + 'OutputPass.js')]);
      if (this.low) return;
      const c = new EffectComposer(this.renderer);
      c.addPass(new RenderPass(this.scene, this.camera));
      const b = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.32, 0.4, 1.6);
      c.addPass(b); c.addPass(new OutputPass());
      this.composer = c; this.bloom = b; this.resize();
    } catch (e) { this.composer = null; }
  }
  setTeams(teams) {
    // teams: [{id, name, char, color, ch, points, start, items}]
    const key = teams.map(t => t.id + ':' + t.char).join('|');
    if (key !== this.teamKey) {
      this.teamKey = key;
      this.colGroup.clear();
      const n = teams.length; this.teams = teams;
      teams.forEach((t, i) => {
        const a = -Math.PI / 2 + (i / n) * TAU + Math.PI / n;
        const x = Math.cos(a) * 12.9, z = Math.sin(a) * 12.9;
        const col = new THREE.Mesh(this.columnGeo, this.colMat); col.position.set(x, -0.3, z); col.castShadow = true; col.receiveShadow = true; this.colGroup.add(col);
        const ban = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.4, 6, 12), new THREE.MeshStandardMaterial({ map: bannerTexture(t.color, t.id), side: THREE.DoubleSide, roughness: 0.8 }));
        ban.position.set(x * 0.955, 4.0, z * 0.955); ban.lookAt(0, 4, 0); ban.castShadow = true; this.colGroup.add(ban);
        ban.userData.base = ban.geometry.attributes.position.array.slice(); ban.userData.ph = i;
        t._ban = ban;
        t._home = new THREE.Vector3(Math.cos(a) * 10.4, 0, Math.sin(a) * 10.4); t._face = Math.atan2(-t._home.x, -t._home.z);
      });
      const keep = {};
      teams.forEach(t => {
        let f = this.fighters[t.id];
        if (!t.ch) { if (f) { this.scene.remove(f.root); } return; }
        if (!f || f.ch.id !== t.ch.id) {
          if (f) this.scene.remove(f.root);
          f = new Fighter(t.ch, { color: t.color }); f.root.traverse(o => { if (o.isMesh) o.castShadow = !this.low; });
          f.root.position.copy(t._home); f.facing = t._face; f.root.rotation.y = t._face;
          this.scene.add(f.root);
        }
        f.home = t._home.clone(); f.homeFace = t._face; f.teamId = t.id;
        keep[t.id] = f;
      });
      Object.keys(this.fighters).forEach(id => { if (!keep[id]) this.scene.remove(this.fighters[id].root); });
      this.fighters = keep;
      if (this.focus) { const fa = this.focus; this.focus = null; this.setFocus(fa); }
    } else {
      teams.forEach((t, i) => { if (this.teams[i]) { t._ban = this.teams[i]._ban; t._home = this.teams[i]._home; t._face = this.teams[i]._face; } });
      this.teams = teams;
    }
    // điểm → vóc dáng, dụng cụ → vật phẩm bay quanh người
    teams.forEach(t => {
      const f = this.fighters[t.id]; if (!f) return;
      f.name = t.name;
      if (t.items) f.setItems(t.items);
      if (t.points != null && t.start) {
        const k = bodyScale(t.points, t.start), wait = Math.max(0, (f.holdScale || 0) - (this.time || 0));
        if (Math.abs(k - f.scaleTarget) > 0.004) {
          const shrink = k < f.scaleTarget - 0.01 && f.scaleTarget !== 1;
          f.setScale(k, wait);
          if (shrink && this.parts) this.later(wait, () => { const p = f.root.position.clone(); p.y = f.height * 0.5; this.parts.burst(p, '#b9c2d0', 40, 2.5, 1, 0.3, 0.5); });
        }
      }
    });
  }
  setFocus(m) {
    const prev = this.focus;
    if (prev && m && prev.id === m.id) return;
    if (prev) for (const tid of [prev.a, prev.b]) { const f = this.fighters[tid]; if (f && (!m || (m.a !== tid && m.b !== tid))) { f.setState('idle'); f.walkTo(f.home, f.homeFace); } }
    this.focus = m ? { id: m.id, a: m.a, b: m.b } : null;
    if (m) {
      const fa = this.fighters[m.a], fb = this.fighters[m.b];
      if (fa) { fa.setState('idle'); fa.walkTo(new THREE.Vector3(-2.3, 0, 0), Math.PI / 2); }
      if (fb) { fb.setState('idle'); fb.walkTo(new THREE.Vector3(2.3, 0, 0), -Math.PI / 2); }
    }
  }
  // lịch hẹn theo thời gian trong game (bị chậm lại khi có hiệu ứng chậm)
  later(sec, fn) { (this._sched || (this._sched = [])).push({ at: (this.gameTime || 0) + sec, fn }); }
  get F() { return this.fx || (this.fx = new FX(this)); }
  // ----- sự kiện từ lõi luật chơi
  event(e) {
    const F = this.focus; if (!F) return;
    if (e.match && e.match !== F.id) return;
    const fa = this.fighters[F.a], fb = this.fighters[F.b];
    if (!fa || !fb) return;
    if (e.type === 'matchStart') {
      this.later(1.3, () => { fa.play('challenge'); this.F.groundRing(fa.root.position, fa.info.color, 2.5, 0.8); });
      this.later(1.9, () => { fb.play('salute'); this.F.groundRing(fb.root.position, fb.info.color, 2.5, 0.8); });
    }
    if (e.type === 'exchange') {
      const ra = e.ra, rb = e.rb;
      const pa = e.comboA >= 5 ? 2 : e.comboA >= 3 ? 1.5 : 1, pb = e.comboB >= 5 ? 2 : e.comboB >= 3 ? 1.5 : 1;
      const ultA = pa >= 2 || e.lv === 'VDC' && ra, ultB = pb >= 2 || e.lv === 'VDC' && rb;
      const PA = ultA ? 2 : pa, PB = ultB ? 2 : pb;
      if (ra && rb) { const d = this.attack(fa, fb, PA, e.tb); this.later(d + 0.3, () => this.attack(fb, fa, PB, e.tb)); }
      else if (ra) this.attack(fa, fb, PA, e.tb);
      else if (rb) this.attack(fb, fa, PB, e.tb);
      else { fa.play('miss'); fb.play('miss'); this.float(fa, 'Chưa chính xác', 'miss'); this.float(fb, 'Chưa chính xác', 'miss'); }
    }
    if (e.type === 'settle') {
      const w = e.winner;
      this.later(0.9, () => {
        if (!w) { fa.play('salute'); fb.play('salute'); this.parts.burst(new THREE.Vector3(0, 1.5, 0), '#ffd27a', 60, 4, 1.4, 0.2, -1); this.float(fa, 'Hòa', 'combo'); return; }
        const win = w === F.a ? fa : fb, lose = w === F.a ? fb : fa;
        win.setState('victory'); lose.setState('defeat');
        win.holdScale = lose.holdScale = (this.time || 0) + 1.8;
        const p = win.root.position.clone(); p.y = 2.2;
        this.parts.burst(p, win.info.color, 140, 6, 1.8, 0.25, -1.5); this.parts.burst(p, '#ffe3a1', 80, 5, 2, 0.15, -1);
        this.F.victory(win, win.info.color);
        this.camState.push = 0.5; this.camState.orbit = 4;
        const c = e.wager;
        if (c) { this.float(win, '+' + c + ' điểm', 'gain'); this.later(0.25, () => this.float(lose, '−' + c + ' điểm', 'loss')); }
        if (e.item) {
          const from = lose.root.position.clone(); from.y = lose.height * 0.6;
          const to = win.root.position.clone(); to.y = win.height * 0.6;
          this.later(0.5, () => {
            this.float(lose, 'Mất: ' + e.item.name, 'loss');
            this.F.itemFly(e.item.type, from, to, () => { this.float(win, 'Lấy: ' + e.item.name, 'item'); });
          });
        }
      });
    }
    if (e.type === 'refund') { fa.setState('idle'); fb.setState('idle'); }
  }
  // trả về số giây tới lúc đòn trúng
  attack(att, def, power, tb) {
    const fx = this.F, col = att.info.color, ult = power >= 2;
    const go = () => {
      const d = att.play('attack', power, () => this.onSwingHit(att, def, power, tb));
      if (d && d.trail && d.trail[1] > d.trail[0]) this.later(d.trail[0] * d.dur, () => fx.trail(att, col, (d.trail[1] - d.trail[0]) * d.dur));
      if (power >= 1.5 && !ult) fx.aura(att, col, d ? d.dur * 0.6 : 1);
      return d;
    };
    if (!ult) { const d = attackDef(att.kind, power); go(); return d.dur * d.hit + (d.ranged ? 0.4 : 0); }
    // tuyệt kỹ: tụ lực, vòng phù văn, máy quay áp sát rồi tung đòn
    att.play('charge');
    fx.rune(att.root.position, col, 2.6, 2.6);
    fx.aura(att, col, 2.4);
    fx.converge(att.chestWorld(), col, this.low ? 40 : 110, 0.9);
    fx.dimTarget = 0.45;
    this.cine = { f: att, until: this.time + 1.2 };
    this.float(att, 'Tuyệt kỹ!', 'ult');
    this.later(1.0, () => { fx.screenFlash(col, 0.2); go(); });
    const d = attackDef(att.kind, 2);
    return 1.0 + d.dur * d.hit + (ULT_IMPACT[att.kind] || 400) / 1000;
  }
  onSwingHit(att, def, power, tb) {
    const fx = this.F, col = att.info.color, ult = power >= 2;
    if (ult) {
      fx.dimTarget = 1;
      fx.ultimate(att.kind, att, def, col, this.parts);
      this.slow(0.9, 0.35);
      this.later((ULT_IMPACT[att.kind] || 400) / 1000, () => this.impact(att, def, power, tb));
      return;
    }
    const ranged = attackDef(att.kind, power).ranged;
    if (ranged) {
      const from = att.weaponWorld(), to = def.chestWorld();
      fx.projectile(from, to, col, ranged, 0.38, () => this.impact(att, def, power, tb));
      if (power >= 1.5) this.later(0.12, () => fx.projectile(att.weaponWorld(), def.chestWorld().add(new THREE.Vector3(0, 0.25, 0)), col, ranged, 0.36));
    } else this.impact(att, def, power, tb);
  }
  impact(att, def, power, tb) {
    const fx = this.F, col = att.info.color, ult = power >= 2, big = power >= 1.5;
    const p = def.chestWorld();
    def.play(ult ? 'hitBig' : 'hit');
    const dir = def.root.position.clone().sub(att.root.position).setY(0).normalize();
    fx.sparks(p, col, ult ? 70 : big ? 45 : 28, ult ? 12 : 9, dir);
    fx.sparks(p, '#ffffff', 14, 6, dir);
    fx.shockwave(p, col, ult ? 3.4 : big ? 2 : 1.3, ult ? 0.6 : 0.4);
    fx.impactLight(p, col, ult ? 60 : big ? 35 : 22);
    fx.groundRing(def.root.position, col, ult ? 6 : big ? 3.5 : 2.2, ult ? 0.9 : 0.6);
    this.parts.burst(p, col, ult ? 150 : big ? 80 : 45, ult ? 7 : 4.5, 0.9, 0.2, -3);
    if (att.kind === 'blades' || att.kind === 'sword' || att.kind === 'greatsword' || att.kind === 'blade') this.slash(p, col, power);
    if (ult) fx.screenFlash('#ffffff', 0.3);
    this.hitStop = Math.max(this.hitStop || 0, ult ? 0.16 : big ? 0.1 : 0.07);
    this.camState.shake = Math.max(this.camState.shake, ult ? 0.7 : big ? 0.38 : 0.22);
    this.float(def, tb ? 'Trúng đòn' : '−100 HP', ult ? 'ult' : 'hit');
    if (big && !ult) this.float(att, 'Chuỗi đúng ×3', 'combo');
  }
  slow(dur, k) { this.slowT = Math.max(this.slowT || 0, dur); this.slowK = k; }
  ring(pos, color, power) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.45, 48), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.copy(pos); this.scene.add(m); this.rings.push({ m, t: 0, s: power >= 2 ? 9 : 5 });
  }
  slash(pos, color, power) {
    const m = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.035, 4, 40, Math.PI * 0.95), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.copy(pos); m.rotation.set(rand(-0.5, 0.5), Math.PI / 2, rand(0, TAU)); this.scene.add(m); this.slashes.push({ m, t: 0 });
    if (power >= 1.5) { const m2 = m.clone(); m2.material = m.material.clone(); m2.material.color.set('#ffffff'); m2.rotation.z += 1.4; m2.scale.setScalar(0.8); this.scene.add(m2); this.slashes.push({ m: m2, t: -0.05 }); }
  }
  float(f, text, kind) {
    if (!this.onFloat) return;
    const p = f.root.position.clone(); p.y = f.height + 0.35;
    p.project(this.camera);
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.onFloat(text, (p.x * 0.5 + 0.5) * rect.width, (-p.y * 0.5 + 0.5) * rect.height, kind);
  }
  resize() {
    const w = this.container.clientWidth || 800, h = this.container.clientHeight || 450;
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    if (this.composer) this.composer.setSize(w, h);
  }
  bindInput() {
    const el = this.renderer.domElement; let drag = null;
    el.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, yaw: this.camState.yaw, pitch: this.camState.pitch }; el.setPointerCapture(e.pointerId); });
    el.addEventListener('pointermove', e => { if (!drag) return; this.camState.yaw = drag.yaw - (e.clientX - drag.x) * 0.006; this.camState.pitch = clamp(drag.pitch + (e.clientY - drag.y) * 0.004, 0.08, 1.1); this.camState.userUntil = this.time + 8; });
    el.addEventListener('pointerup', () => { drag = null; });
    el.addEventListener('wheel', e => { e.preventDefault(); this.camState.dist = clamp(this.camState.dist + e.deltaY * 0.01, 6, 30); this.camState.userUntil = this.time + 8; }, { passive: false });
  }
  frame() {
    const rdt = Math.min(0.05, this.clock.getDelta()); this.time += rdt; const t = this.time;
    // dừng hình khi trúng đòn, quay chậm khi tung tuyệt kỹ
    let dt = rdt;
    if (this.hitStop > 0) { this.hitStop -= rdt; dt = rdt * 0.06; }
    else if (this.slowT > 0) { this.slowT -= rdt; dt = rdt * (this.slowK || 0.4); }
    this.gameTime = (this.gameTime || 0) + dt;
    if (this._sched && this._sched.length) { const gt = this.gameTime, due = this._sched.filter(s => s.at <= gt); if (due.length) { this._sched = this._sched.filter(s => s.at > gt); due.forEach(s => s.fn()); } }
    for (const id in this.fighters) this.fighters[id].update(dt, this.gameTime);
    this.parts.update(dt);
    const fx = this.F; fx.update(dt);
    if (this.renderer) this.renderer.toneMappingExposure = 1.05 * (0.5 + 0.5 * fx.dim);
    // hiệu ứng vòng, vết chém
    this.rings = this.rings.filter(r => { r.t += dt; const k = r.t / 0.8; r.m.scale.setScalar(1 + k * r.s); r.m.material.opacity = 0.9 * (1 - k); if (k >= 1) { this.scene.remove(r.m); r.m.geometry.dispose(); return false; } return true; });
    this.slashes = this.slashes.filter(r => { r.t += dt; const k = r.t / 0.4; r.m.scale.setScalar(1 + k * 0.8); r.m.material.opacity = 1 - k; if (k >= 1) { this.scene.remove(r.m); r.m.geometry.dispose(); return false; } return true; });
    // môi trường sống động
    this.emblem.material.emissiveIntensity = 0.45 + 0.15 * Math.sin(t * 1.2) + (this.focus ? 0.2 : 0);
    this.centerLight.intensity = (this.focus ? 7 : 4) + Math.sin(t * 2.3) * 0.4;
    for (const b of this.braziers) {
      b.L.intensity = 2.6 + Math.sin(t * 13 + b.pos.x) * 0.5 + Math.random() * 0.5;
      if (Math.random() < (this.low ? 0.3 : 0.9)) this.parts.spawn({ x: b.pos.x + rand(-0.2, 0.2), y: b.pos.y + 0.25, z: b.pos.z + rand(-0.2, 0.2), vx: rand(-0.15, 0.15), vy: rand(1.2, 2.2), vz: rand(-0.15, 0.15), life: rand(0.5, 0.9), size: rand(0.25, 0.45), c: new THREE.Color().setHSL(rand(0.04, 0.1), 1, 0.55), drag: 0.5 });
    }
    // khí tím quanh chân NYXARA, lông vũ quanh SERAPHINA
    for (const id in this.fighters) {
      const f = this.fighters[id];
      if (f.ch.id === 'nyxara' && Math.random() < 0.35) { const p = f.root.position; this.parts.spawn({ x: p.x + rand(-0.4, 0.4), y: 0.08, z: p.z + rand(-0.4, 0.4), vy: rand(0.2, 0.5), vx: rand(-0.1, 0.1), life: 1.4, size: 0.4, c: new THREE.Color('#6b3fb0'), drag: 0.3 }); }
      if (f.ch.id === 'seraphina' && Math.random() < 0.12) { const p = f.root.position; this.parts.spawn({ x: p.x + rand(-0.5, 0.5), y: rand(0.8, 1.8), z: p.z + rand(-0.5, 0.5), vy: rand(0.1, 0.4), vx: rand(-0.2, 0.2), life: 1.8, size: 0.14, c: new THREE.Color('#ffb347'), drag: 0.2 }); }
      if (f.ch.id === 'aureon' && f.act && f.act.name === 'attack' && Math.random() < 0.6) { const w = f.weaponWorld(); this.parts.spawn({ x: w.x, y: w.y, z: w.z, vy: 0.3, life: 0.5, size: 0.22, c: new THREE.Color('#ffc861') }); }
    }
    for (const t0 of this.teams) if (t0._ban) {
      const g = t0._ban.geometry, a = g.attributes.position.array, base = t0._ban.userData.base, ph = t0._ban.userData.ph;
      for (let i = 0; i < a.length; i += 3) { const yy = base[i + 1], k = (1.2 - yy) / 2.4; a[i + 2] = base[i + 2] + Math.sin(t * 2.2 + base[i] * 3 + yy * 2 + ph) * 0.06 * k; }
      g.attributes.position.needsUpdate = true;
    }
    this.clouds.forEach(c => { c.a += c.sp0 * dt; c.sp.position.x = Math.cos(c.a) * c.rr; c.sp.position.z = Math.sin(c.a) * c.rr; });
    this.birds.forEach(b => { b.a += b.sp * dt; const x = Math.cos(b.a) * b.rad, z = Math.sin(b.a) * b.rad - 20; b.g.position.set(x, b.y + Math.sin(t * 0.7 + b.ph) * 2, z); b.g.rotation.y = -b.a; const f = Math.sin(t * 9 + b.ph) * 0.6; b.l.rotation.z = f; b.r.rotation.z = -f; });
    // máy quay
    const C = this.camState;
    let tgt, yaw, pitch, dist;
    if (this.focus) {
      tgt = new THREE.Vector3(0, 1.25, 0);
      const auto = Math.PI * 0 + 0.0 + Math.sin(t * 0.12) * 0.35;
      yaw = this.time < C.userUntil ? C.yaw : auto; pitch = this.time < C.userUntil ? C.pitch : 0.18 + Math.sin(t * 0.2) * 0.03; dist = this.time < C.userUntil ? C.dist : 9.2 - C.push * 3;
      if (this.time >= C.userUntil) { C.yaw = yaw; C.pitch = pitch; }
    } else {
      tgt = new THREE.Vector3(0, 1.4, 0);
      if (this.time >= C.userUntil) { C.yaw += dt * 0.05; C.pitch = lerp(C.pitch, 0.38, dt); C.dist = lerp(C.dist, 21, dt * 0.5); }
      yaw = C.yaw; pitch = C.pitch; dist = C.dist;
    }
    if (C.orbit > 0) { C.orbit -= rdt; if (this.time >= C.userUntil) { C.yaw += rdt * 0.45; yaw = C.yaw; } }
    if (this.cine && this.time < this.cine.until && this.time >= C.userUntil) {
      const f = this.cine.f, fp = f.root.position, a = f.facing + 0.75;
      tgt = new THREE.Vector3(fp.x, f.height * 0.62, fp.z);
      yaw = a; pitch = 0.12; dist = 3.4;
    } else this.cine = null;
    C.push = Math.max(0, C.push - dt * 0.15);
    C.target.lerp(tgt, 1 - Math.exp(-rdt * (this.cine ? 6 : 3)));
    const cp = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(dist).add(C.target);
    if (!this._cp) this._cp = cp.clone();
    this._cp.lerp(cp, 1 - Math.exp(-rdt * (this.cine ? 5 : 2.5)));
    this.camera.position.copy(this._cp);
    if (this.shake && C.shake > 0) { this.camera.position.x += rand(-1, 1) * C.shake * 0.25; this.camera.position.y += rand(-1, 1) * C.shake * 0.25; }
    C.shake = Math.max(0, C.shake - rdt * 1.4);
    this.camera.lookAt(C.target);
    if (this.composer) { try { this.composer.render(rdt); } catch (e) { this.composer = null; this.renderer.render(this.scene, this.camera); } }
    else this.renderer.render(this.scene, this.camera);
  }
  mount(el) { if (el === this.container) return; this._ro.unobserve(this.container); this.container = el; el.appendChild(this.renderer.domElement); this._ro.observe(el); this.resize(); }
  setActive(v) { this.active = v; if (v) this.clock.getDelta(); }
  setLow(v) { this.low = v; if (v) this.composer = null; else if (!this.composer) this.initBloom(); this.renderer.shadowMap.enabled = !v; this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, v ? 1 : 1.75)); this.resize(); }
  dispose() { cancelAnimationFrame(this.raf); this._ro.disconnect(); this.renderer.dispose(); this.renderer.domElement.remove(); }
}

// ---------------------------------------------------------------- xem trước nhân vật
class Preview {
  constructor(container) {
    this.container = container;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75)); r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true;
    container.appendChild(r.domElement);
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
    this.scene.add(new THREE.HemisphereLight('#fff1dc', '#30263a', 0.9));
    const k = new THREE.DirectionalLight('#ffd9a8', 2.6); k.position.set(2, 4, 3); k.castShadow = true; this.scene.add(k);
    const rim = new THREE.DirectionalLight('#9fb8ff', 1.4); rim.position.set(-3, 2, -3); this.scene.add(rim);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1, 0.12, 48), new THREE.MeshStandardMaterial({ color: '#141416', roughness: 0.3, metalness: 0.3 })); disc.position.y = -0.06; disc.receiveShadow = true; this.scene.add(disc);
    const rg = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.015, 6, 64), new THREE.MeshStandardMaterial({ color: '#D6A84F', metalness: 1, roughness: 0.25, emissive: '#5a3a10' })); rg.rotation.x = Math.PI / 2; this.scene.add(rg);
    const pm = new THREE.PMREMGenerator(r); const env = new THREE.Scene(); env.background = new THREE.Color('#5a4a40'); const pl = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.5, 4) })); pl.position.set(0, 4, 2); pl.lookAt(0, 0, 0); env.add(pl); this.scene.environment = pm.fromScene(env, 0.04).texture; pm.dispose();
    this.clock = new THREE.Clock(); this.t = 0; this.fighter = null; this.yaw = 0.4;
    this.parts = new Particles(this.scene, 700); this.fx = new FX(this); this.fx.light.distance = 5;
    this._ro = new ResizeObserver(() => this.resize()); this._ro.observe(container); this.resize();
    let drag = null; const el = r.domElement;
    el.addEventListener('pointerdown', e => { drag = { x: e.clientX, yaw: this.yaw }; el.setPointerCapture(e.pointerId); });
    el.addEventListener('pointermove', e => { if (drag) this.yaw = drag.yaw + (e.clientX - drag.x) * 0.01; });
    el.addEventListener('pointerup', () => { drag = null; });
    const loop = () => { this.raf = requestAnimationFrame(loop); const dt = Math.min(0.05, this.clock.getDelta()); this.t += dt; if (this.fighter) { this.fighter.update(dt, this.t); this.fighter.root.rotation.y = this.yaw; } this.parts.update(dt); this.fx.update(dt); this.fx.light.intensity = this.fx.lightI; this.fx.lightI *= Math.pow(0.02, dt); this.fx.flash.material.opacity = this.fx.flashA; this.fx.flashA *= Math.pow(0.01, dt); this.renderer.render(this.scene, this.camera); };
    loop();
  }
  set(ch) {
    if (this.fighter) this.scene.remove(this.fighter.root);
    if (!ch) { this.fighter = null; return; }
    this.fighter = new Fighter(ch, { ring: false }); this.scene.add(this.fighter.root);
    this.fighter.root.traverse(o => { if (o.isMesh) o.castShadow = true; });
    const H = this.fighter.height || ch.h / 100; this.H = H; this.camera.position.set(0, H * 0.72, H * 3.2); this.camera.lookAt(0, H * 0.64, 0);
    clearTimeout(this._tm); this._tm = setTimeout(() => this.demo('attack'), 600);
  }
  // xem trước kèm hiệu ứng: tấn công, tuyệt kỹ, chiến thắng, trúng đòn
  demo(name) {
    const f = this.fighter; if (!f) return;
    const col = (f.info && f.info.color) || '#ffd27a', fx = this.fx, H = this.H || 1.9;
    const front = () => { const v = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); return f.root.position.clone().addScaledVector(v, 0.9).setY(H * 0.55); };
    const swing = (power) => {
      const d = f.play('attack', power, () => { const p = front(); fx.sparks(p, col, power > 1 ? 50 : 28, 7); fx.shockwave(p, col, power > 1 ? 1.6 : 1, 0.45); fx.impactLight(p, col, power > 1 ? 40 : 22); if (power > 1) fx.screenFlash(col, 0.35); });
      if (d && d.trail && d.trail[1] > d.trail[0]) setTimeout(() => fx.trail(f, col, (d.trail[1] - d.trail[0]) * d.dur), d.trail[0] * d.dur * 1000);
    };
    if (name === 'victory') {
      f.setState('victory'); fx.pillar(f.root.position, col, 1.6, 0.42, 4); fx.groundRing(f.root.position, '#ffe08a', 2.6, 1.1, 0.04);
      fx.confetti(f.root.position.clone().setY(H * 1.6), 120, 3);
      setTimeout(() => this.fighter === f && f.setState('idle'), 2800);
    } else if (name === 'ult') {
      f.play('charge'); fx.rune(f.root.position, col, 1.8, 1.6); fx.aura(f, col, 1.4); fx.converge(f.root.position.clone().setY(H * 0.6), col, 60, 0.9);
      setTimeout(() => this.fighter === f && swing(2), 1000);
    } else if (name === 'hit') {
      f.play('hit'); const p = f.root.position.clone().setY(H * 0.6);
      fx.sparks(p, '#ff6b5b', 36, 6); fx.shockwave(p, '#ff6b5b', 0.7, 0.35); fx.impactLight(p, '#ff6b5b', 26);
    } else if (name === 'attack') swing(1);
    else f.play(name, 1);
  }
  resize() { const w = this.container.clientWidth || 300, h = this.container.clientHeight || 300; this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  dispose() { cancelAnimationFrame(this.raf); this._ro.disconnect(); this.renderer.dispose(); this.renderer.domElement.remove(); }
}

function webglOK() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } }

export const JAArena = {
  supported: webglOK,
  create: (el, opts) => new Arena(el, opts),
  preview: el => new Preview(el),
  TEAM_COLORS, _Fighter: Fighter, _Arena: Arena, _Particles: Particles
};
if (typeof window !== 'undefined') { window.JAArena = JAArena; window.dispatchEvent(new Event('ja-arena-ready')); }
