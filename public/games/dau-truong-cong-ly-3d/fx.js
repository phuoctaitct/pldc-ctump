/* Đấu trường Công lý 3D — hiệu ứng: đòn đánh, tuyệt kỹ, trúng đòn, chiến thắng, vật phẩm */
import * as THREE from './vendor/three.module.min.js';

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

function tex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const TX = {};
const T = {
  rune: () => TX.rune || (TX.rune = tex(512, 512, (g, w, h) => {
    g.translate(w / 2, h / 2); g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 12;
    for (const [r, lw] of [[240, 6], [222, 2], [160, 4], [146, 2], [70, 3]]) { g.lineWidth = lw; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); }
    g.lineWidth = 3;
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6; g.beginPath(); g.moveTo(Math.cos(a) * 160, Math.sin(a) * 160); g.lineTo(Math.cos(a + TAU / 3) * 160, Math.sin(a + TAU / 3) * 160); g.stroke(); }
    g.font = 'bold 26px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const glyph = '§⚖ΦΣΩΔΞΛΨΘ§⚖ΦΣΩΔ';
    for (let i = 0; i < 16; i++) { const a = i * TAU / 16; g.save(); g.rotate(a); g.fillText(glyph[i], 0, -192); g.restore(); }
    g.font = 'bold 72px serif'; g.fillText('⚖', 0, 4);
  })),
  crack: () => TX.crack || (TX.crack = tex(512, 512, (g, w, h) => {
    g.translate(w / 2, h / 2); g.strokeStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 10;
    const br = (x, y, a, l, lw, d) => { if (d > 4 || l < 8) return; const x2 = x + Math.cos(a) * l, y2 = y + Math.sin(a) * l; g.lineWidth = lw; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke(); br(x2, y2, a + rand(-0.5, 0.5), l * 0.75, lw * 0.7, d + 1); if (Math.random() < 0.5) br(x2, y2, a + rand(-1, 1), l * 0.5, lw * 0.6, d + 1); };
    for (let i = 0; i < 10; i++) br(0, 0, i * TAU / 10 + rand(-0.2, 0.2), rand(60, 90), 7, 0);
  })),
  hex: () => TX.hex || (TX.hex = tex(512, 512, (g, w, h) => {
    g.strokeStyle = '#fff'; g.lineWidth = 4; g.shadowColor = '#fff'; g.shadowBlur = 8; const r = 36;
    for (let row = -1; row < 9; row++) for (let col = -1; col < 9; col++) {
      const cx = col * r * 1.5, cy = row * r * Math.sqrt(3) + (col % 2 ? r * Math.sqrt(3) / 2 : 0);
      g.beginPath(); for (let k = 0; k <= 6; k++) { const a = k * TAU / 6; g[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r); } g.stroke();
    }
  })),
  phoenix: () => TX.phoenix || (TX.phoenix = tex(512, 512, (g, w, h) => {
    const gr = g.createRadialGradient(256, 256, 10, 256, 256, 250); gr.addColorStop(0, '#fff6c0'); gr.addColorStop(0.35, '#ffb040'); gr.addColorStop(0.8, '#e0401a'); gr.addColorStop(1, 'rgba(160,20,10,0)');
    g.fillStyle = gr; g.shadowColor = '#ff9a30'; g.shadowBlur = 30;
    g.beginPath(); g.moveTo(256, 120);
    g.bezierCurveTo(300, 180, 420, 120, 500, 60); g.bezierCurveTo(440, 180, 380, 240, 300, 270);
    g.bezierCurveTo(330, 330, 330, 420, 256, 500); g.bezierCurveTo(182, 420, 182, 330, 212, 270);
    g.bezierCurveTo(132, 240, 72, 180, 12, 60); g.bezierCurveTo(92, 120, 212, 180, 256, 120); g.fill();
    g.fillStyle = '#fff8d8'; g.beginPath(); g.arc(256, 150, 18, 0, TAU); g.fill();
  })),
  page: () => TX.page || (TX.page = tex(64, 80, (g, w, h) => { g.fillStyle = '#f3ecd8'; g.fillRect(0, 0, w, h); g.fillStyle = '#5bb6f0'; for (let i = 0; i < 7; i++) g.fillRect(8, 10 + i * 9, rand(30, 48), 3); })),
  glow: () => TX.glow || (TX.glow = tex(128, 128, (g, w, h) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); })),
  streak: () => TX.streak || (TX.streak = tex(64, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.75, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,1)'); g.fillStyle = gr; g.fillRect(w * 0.35, 0, w * 0.3, h); }))
};
const add = (color, o = {}) => new THREE.MeshBasicMaterial(Object.assign({ color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }, o));
function fresnelMat(color) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { c: { value: new THREE.Color(color) }, o: { value: 1 } },
    vertexShader: 'varying vec3 n; varying vec3 v; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); n=normalize(normalMatrix*normal); v=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'uniform vec3 c; uniform float o; varying vec3 n; varying vec3 v; void main(){ float f=pow(1.0-abs(dot(n,v)),2.2); gl_FragColor=vec4(c*(0.25+f*1.8), (0.15+f)*o); }'
  });
}

// ---------------------------------------------------------------- vật phẩm (dụng cụ = điểm)
const ITEM_COLORS = { cancan: '#ffd27a', bua: '#e8b04a', boluat: '#c0392b', condau: '#d35400', cuon: '#f5e6c8', khien: '#5dade2', kiem: '#d6eaf8', chiakhoa: '#f4d03f', chungthu: '#f7dc6f' };
export function itemMesh(type) {
  const g = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: '#e0b04a', metalness: 1, roughness: 0.25, emissive: '#5a3a08', emissiveIntensity: 0.6 });
  const col = new THREE.MeshStandardMaterial({ color: ITEM_COLORS[type] || '#fff', metalness: 0.3, roughness: 0.4, emissive: ITEM_COLORS[type] || '#fff', emissiveIntensity: 0.35 });
  const M = (geo, m, p = [0, 0, 0], r = [0, 0, 0]) => { const o = new THREE.Mesh(geo, m); o.position.set(...p); o.rotation.set(...r); g.add(o); return o; };
  switch (type) {
    case 'cancan': M(new THREE.CylinderGeometry(0.008, 0.008, 0.16), gold); M(new THREE.CylinderGeometry(0.006, 0.006, 0.2), gold, [0, 0.07, 0], [0, 0, Math.PI / 2]); for (const x of [-0.09, 0.09]) M(new THREE.CylinderGeometry(0.035, 0.02, 0.012, 14), gold, [x, 0.02, 0]); M(new THREE.CylinderGeometry(0.04, 0.05, 0.015, 14), gold, [0, -0.08, 0]); break;
    case 'bua': M(new THREE.BoxGeometry(0.14, 0.07, 0.07), gold, [0, 0.06, 0]); M(new THREE.CylinderGeometry(0.012, 0.012, 0.18), col, [0, -0.03, 0]); break;
    case 'boluat': M(new THREE.BoxGeometry(0.11, 0.15, 0.035), col); M(new THREE.BoxGeometry(0.1, 0.14, 0.036), new THREE.MeshStandardMaterial({ color: '#f3ecd8' }), [0.004, 0, 0]); M(new THREE.BoxGeometry(0.04, 0.04, 0.004), gold, [0, 0.02, 0.019]); break;
    case 'condau': M(new THREE.CylinderGeometry(0.045, 0.05, 0.04, 16), col, [0, -0.05, 0]); M(new THREE.CylinderGeometry(0.015, 0.02, 0.08, 10), gold, [0, 0.01, 0]); M(new THREE.SphereGeometry(0.028, 12, 10), gold, [0, 0.06, 0]); break;
    case 'cuon': M(new THREE.CylinderGeometry(0.03, 0.03, 0.15, 14), col, [0, 0, 0], [0, 0, Math.PI / 2]); for (const x of [-0.085, 0.085]) M(new THREE.CylinderGeometry(0.012, 0.012, 0.03, 8), gold, [x, 0, 0], [0, 0, Math.PI / 2]); break;
    case 'khien': { const s = new THREE.Shape(); s.moveTo(-0.07, 0.07); s.lineTo(0.07, 0.07); s.lineTo(0.07, 0); s.quadraticCurveTo(0.06, -0.06, 0, -0.09); s.quadraticCurveTo(-0.06, -0.06, -0.07, 0); s.closePath(); const ge = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.006, bevelSegments: 1 }); ge.translate(0, 0, -0.01); M(ge, col); M(new THREE.TorusGeometry(0.03, 0.006, 6, 18), gold, [0, 0, 0.022]); break; }
    case 'kiem': M(new THREE.BoxGeometry(0.02, 0.2, 0.006), col, [0, 0.05, 0]); M(new THREE.BoxGeometry(0.08, 0.014, 0.02), gold, [0, -0.05, 0]); M(new THREE.CylinderGeometry(0.01, 0.01, 0.05), gold, [0, -0.08, 0]); break;
    case 'chiakhoa': M(new THREE.TorusGeometry(0.035, 0.01, 8, 20), gold, [0, 0.06, 0]); M(new THREE.CylinderGeometry(0.009, 0.009, 0.14), gold, [0, -0.03, 0]); M(new THREE.BoxGeometry(0.035, 0.012, 0.012), gold, [0.018, -0.08, 0]); M(new THREE.BoxGeometry(0.025, 0.012, 0.012), gold, [0.012, -0.055, 0]); break;
    default: M(new THREE.BoxGeometry(0.12, 0.15, 0.008), new THREE.MeshStandardMaterial({ color: '#fbf3da', emissive: '#5a4a20', emissiveIntensity: 0.3 })); M(new THREE.CylinderGeometry(0.025, 0.025, 0.01, 16), new THREE.MeshStandardMaterial({ color: '#c0392b' }), [0.03, -0.04, 0.008], [Math.PI / 2, 0, 0]); M(new THREE.TorusGeometry(0.05, 0.004, 4, 20), gold, [0, 0.02, 0.006]);
  }
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow(), color: ITEM_COLORS[type] || '#ffd27a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 }));
  halo.scale.setScalar(0.34); g.add(halo);
  g.userData.type = type;
  g.traverse(o => { if (o.isMesh) o.castShadow = false; });
  return g;
}

// ---------------------------------------------------------------- bộ quản lý hiệu ứng
export class FX {
  constructor(A) {
    this.A = A; this.list = [];
    const S = A.scene;
    this.light = new THREE.PointLight('#ffffff', 0, 9, 1.6); S.add(this.light); this.lightI = 0;
    this.flash = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.flash.position.z = -0.5; this.flash.renderOrder = 999; this.flash.frustumCulled = false; this.flashA = 0;
    if (A.camera) { A.camera.add(this.flash); if (!A.camera.parent) S.add(A.camera); }
    this.dim = 1; this.dimTarget = 1;
  }
  add(o) { o.t = 0; this.list.push(o); return o; }
  update(dt) {
    this.list = this.list.filter(o => { o.t += dt; const r = o.update(o.t, dt); if (r === false) { if (o.dispose) o.dispose(); return false; } return true; });
    this.lightI = Math.max(0, this.lightI - dt * 14); this.light.intensity = this.lightI;
    this.flashA = Math.max(0, this.flashA - dt * 3.2); this.flash.material.opacity = this.flashA; this.flash.visible = this.flashA > 0.005;
    this.dim += (this.dimTarget - this.dim) * (1 - Math.exp(-dt * 5));
  }
  mesh(geo, m, pos) { const o = new THREE.Mesh(geo, m); if (pos) o.position.copy(pos); o.frustumCulled = false; this.A.scene.add(o); return o; }
  kill(o) { this.A.scene.remove(o); o.traverse(c => { if (c.geometry) c.geometry.dispose(); if (c.material && !c.material.userData.keep) c.material.dispose(); }); }
  // ---- thành phần cơ bản
  impactLight(pos, color, i = 30) { this.light.position.copy(pos); this.light.color.set(color); this.lightI = Math.max(this.lightI, i); }
  screenFlash(color, a = 0.5) { this.flash.material.color.set(color); this.flashA = Math.max(this.flashA, a); }
  shockwave(pos, color, size = 2.5, dur = 0.55) {
    const m = this.mesh(new THREE.SphereGeometry(1, 32, 16), fresnelMat(color), pos);
    return this.add({ update: (t) => { const k = t / dur; m.scale.setScalar(0.1 + ease(k) * size); m.material.uniforms.o.value = 1 - k; return k < 1; }, dispose: () => this.kill(m) });
  }
  groundRing(pos, color, size = 4, dur = 0.7, w = 0.12) {
    const m = this.mesh(new THREE.RingGeometry(1 - w, 1, 64), add(color, { opacity: 1 }), V3(pos.x, 0.04, pos.z)); m.rotation.x = -Math.PI / 2;
    return this.add({ update: (t) => { const k = t / dur; m.scale.setScalar(0.2 + ease(k) * size); m.material.opacity = 1 - k; return k < 1; }, dispose: () => this.kill(m) });
  }
  sparks(pos, color, n = 30, speed = 9, dir = null) {
    const P = this.A.parts, c = new THREE.Color(color);
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3(rand(-1, 1), rand(-0.3, 1), rand(-1, 1)).normalize();
      if (dir) v.add(dir.clone().multiplyScalar(1.2)).normalize();
      const s = speed * rand(0.4, 1);
      P.spawn({ x: pos.x, y: pos.y, z: pos.z, vx: v.x * s, vy: v.y * s, vz: v.z * s, life: rand(0.25, 0.6), size: rand(0.05, 0.11), g: -9, drag: 2.5, c: c.clone().lerp(new THREE.Color('#ffffff'), rand(0.2, 0.7)) });
    }
  }
  pillar(pos, color, dur = 2.2, r = 0.6, h = 14) {
    const g = new THREE.Group(); g.position.set(pos.x, 0, pos.z); this.A.scene.add(g);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.18, r * 0.18, h, 24, 1, true), add('#ffffff', { opacity: 0.5 })); core.position.y = h / 2; g.add(core);
    const outer = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.3, h, 32, 1, true), fresnelMat(color)); outer.position.y = h / 2; g.add(outer);
    return this.add({ update: (t) => { const k = t / dur, a = k < 0.15 ? k / 0.15 : 1 - Math.max(0, (k - 0.6) / 0.4); core.material.opacity = (r > 0.6 ? 0.22 : 0.5) * a; outer.material.uniforms.o.value = a * (r > 0.6 ? 0.38 : 0.55); g.scale.set(1 + 0.1 * Math.sin(t * 20), 1, 1 + 0.1 * Math.sin(t * 20)); g.rotation.y += 0.02; return k < 1; }, dispose: () => this.kill(g) });
  }
  rune(pos, color, dur = 2, size = 2.4) {
    const m = this.mesh(new THREE.PlaneGeometry(1, 1), add(color, { map: T.rune(), opacity: 0 }), V3(pos.x, 0.05, pos.z)); m.rotation.x = -Math.PI / 2; m.material.map = T.rune();
    m.material.userData.keep = false;
    return this.add({ update: (t) => { const k = t / dur; m.scale.setScalar(size * (0.6 + ease(k * 3) * 0.4)); m.rotation.z += 0.03; m.material.opacity = (k < 0.2 ? k / 0.2 : 1 - Math.max(0, (k - 0.75) / 0.25)) * 0.95; return k < 1; }, dispose: () => { this.A.scene.remove(m); m.geometry.dispose(); m.material.dispose(); } });
  }
  crack(pos, color, dur = 3, size = 3.2) {
    const m = this.mesh(new THREE.PlaneGeometry(size, size), add(color, { map: T.crack() }), V3(pos.x, 0.045, pos.z)); m.rotation.x = -Math.PI / 2; m.rotation.z = rand(0, TAU);
    return this.add({ update: (t) => { const k = t / dur; m.material.opacity = k < 0.05 ? 1 : 1 - (k - 0.05) / 0.95; return k < 1; }, dispose: () => { this.A.scene.remove(m); m.geometry.dispose(); m.material.dispose(); } });
  }
  converge(target, color, n = 80, dur = 0.9) {
    const P = this.A.parts, c = new THREE.Color(color);
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), r = rand(1.5, 3), y = rand(0.1, 2.6);
      const x = target.x + Math.cos(a) * r, z = target.z + Math.sin(a) * r, l = dur * rand(0.6, 1);
      P.spawn({ x, y, z, vx: (target.x - x) / l, vy: (target.y - y) / l, vz: (target.z - z) / l, life: l, size: rand(0.08, 0.18), age: -rand(0, dur * 0.4), c: c.clone().offsetHSL(0, 0, rand(0, 0.25)) });
    }
  }
  aura(f, color, dur = 1.6) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow(), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    s.scale.set(2.2, 3.4, 1); this.A.scene.add(s);
    return this.add({ update: (t) => { const k = t / dur; s.position.copy(f.root.position); s.position.y = f.height * 0.55; s.material.opacity = Math.sin(Math.PI * clamp(k, 0, 1)) * 0.42; s.scale.set(2.2 + Math.sin(t * 18) * 0.15, 3.4, 1); return k < 1; }, dispose: () => { this.A.scene.remove(s); s.material.dispose(); } });
  }
  // vệt vũ khí
  trail(f, color, dur) {
    const N = 22, pos = new Float32Array(N * 2 * 3), al = new Float32Array(N * 2), hist = [];
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('a', new THREE.BufferAttribute(al, 1));
    const idx = []; for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(idx);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(color) } },
      vertexShader: 'attribute float a; varying float va; void main(){ va=a; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 c; varying float va; void main(){ gl_FragColor=vec4(mix(c,vec3(1.0),va*va*0.6)*1.6, va*0.9); }' });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; this.A.scene.add(mesh);
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    return this.add({ update: (t) => {
      if (t < dur && f.trailPoints(a, b)) { hist.unshift([a.clone(), b.clone()]); if (hist.length > N) hist.pop(); }
      else if (hist.length) hist.pop();
      for (let i = 0; i < N; i++) { const h = hist[Math.min(i, hist.length - 1)]; if (!h) continue; pos.set([h[0].x, h[0].y, h[0].z], i * 6); pos.set([h[1].x, h[1].y, h[1].z], i * 6 + 3); const k = i < hist.length ? 1 - i / N : 0; al[i * 2] = k * 0.15; al[i * 2 + 1] = k; }
      g.attributes.position.needsUpdate = true; g.attributes.a.needsUpdate = true;
      return t < dur || hist.length > 0;
    }, dispose: () => { this.A.scene.remove(mesh); g.dispose(); m.dispose(); } });
  }
  // đạn tầm xa
  projectile(from, to, color, kind, dur = 0.38, onHit) {
    const g = new THREE.Group(); g.position.copy(from); this.A.scene.add(g);
    if (kind === 'arrow') { const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.8, 6), add(color)); sh.rotation.x = Math.PI / 2; g.add(sh); const hd = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.12, 6), add('#ffffff')); hd.rotation.x = Math.PI / 2; hd.position.z = 0.45; g.add(hd); }
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow(), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.setScalar(kind === 'orb' ? 0.7 : 0.45); g.add(s);
    if (kind === 'feather') { s.material.map = T.phoenix(); s.scale.setScalar(0.9); }
    const P = this.A.parts, c = new THREE.Color(color), d = to.clone().sub(from);
    let hit = false;
    return this.add({ update: (t) => {
      const k = Math.min(1, t / dur); g.position.copy(from).addScaledVector(d, k); g.position.y += Math.sin(k * Math.PI) * (kind === 'arrow' ? 0.25 : 0.1);
      g.lookAt(to);
      for (let i = 0; i < 3; i++) P.spawn({ x: g.position.x + rand(-0.04, 0.04), y: g.position.y + rand(-0.04, 0.04), z: g.position.z + rand(-0.04, 0.04), vx: rand(-0.3, 0.3), vy: rand(-0.3, 0.3), vz: rand(-0.3, 0.3), life: 0.35, size: rand(0.08, 0.16), c: c.clone().offsetHSL(0, 0, rand(0, 0.2)) });
      if (k >= 1 && !hit) { hit = true; onHit && onHit(); }
      return k < 1;
    }, dispose: () => this.kill(g) });
  }
  // ---- tuyệt kỹ theo từng nhân vật
  ultimate(kind, att, def, color, P) {
    const tp = def.root.position.clone(), ap = att.root.position.clone(), chest = def.chestWorld();
    const S = this.A.scene, at = this;
    if (kind === 'maul') {
      const h = new THREE.Group(); S.add(h);
      const gm = new THREE.MeshStandardMaterial({ color: '#ffcf6a', emissive: color, emissiveIntensity: 2.2, metalness: 0.6, roughness: 0.3, transparent: true, opacity: 0.85 });
      const hm = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.0, 1.0), gm); h.add(hm);
      const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3.2), gm); hl.position.y = 1.9; h.add(hl);
      const hg = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.3, 1.3), fresnelMat(color)); h.add(hg);
      this.add({ update: (t) => { const k = t / 0.45; h.position.set(tp.x, 6 - ease(k) * 5.3, tp.z); h.rotation.z = (1 - ease(k)) * 1.2; gm.opacity = 0.85 * (k < 1 ? 1 : Math.max(0, 1 - (t - 0.45) * 3)); hg.material.uniforms.o.value = gm.opacity; return t < 0.8; }, dispose: () => this.kill(h) });
      setTimeout(() => { this.crack(tp, color, 3.5, 4.2); this.shockwave(V3(tp.x, 0.3, tp.z), color, 4.5, 0.7); this.groundRing(tp, '#ffffff', 7, 0.8); P.burst(V3(tp.x, 0.2, tp.z), '#c9a46a', 90, 6, 1.2, 0.22, -6); }, 420);
    } else if (kind === 'blades') {
      for (let i = 0; i < 7; i++) setTimeout(() => {
        const m = this.mesh(new THREE.PlaneGeometry(3.2, 0.14), add(color, { map: T.streak(), opacity: 1 }), chest.clone().add(V3(rand(-0.2, 0.2), rand(-0.4, 0.5), rand(-0.2, 0.2))));
        m.rotation.set(rand(0, TAU), rand(0, TAU), rand(0, TAU));
        this.add({ update: (t) => { const k = t / 0.3; m.scale.set(0.3 + ease(k) * 1.2, 1, 1); m.material.opacity = 1 - k; return k < 1; }, dispose: () => this.kill(m) });
        this.sparks(chest, color, 14, 7);
      }, i * 70);
      this.add({ update: (t) => { if (t < 0.5 && Math.random() < 0.6) P.burst(chest, '#2a1040', 4, 1.5, 0.8, 0.5, 0.3); return t < 0.5; } });
    } else if (kind === 'fans') {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.phoenix(), color: '#ffffff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); S.add(s);
      this.add({ update: (t) => { const k = t / 0.6; s.position.lerpVectors(V3(ap.x, 2.6, ap.z), V3(tp.x, 1.4, tp.z), ease(k)); s.scale.setScalar(2.6 + Math.sin(t * 22) * 0.2); s.material.opacity = k < 0.9 ? 1 : (1 - k) * 10; if (Math.random() < 0.9) P.spawn({ x: s.position.x + rand(-0.6, 0.6), y: s.position.y + rand(-0.4, 0.4), z: s.position.z + rand(-0.6, 0.6), vy: rand(-0.5, 0.5), life: 0.6, size: rand(0.15, 0.3), c: new THREE.Color().setHSL(rand(0.02, 0.1), 1, 0.6) }); return k < 1; }, dispose: () => { S.remove(s); s.material.dispose(); } });
      setTimeout(() => { this.shockwave(chest, '#ff8a30', 3.2); P.burst(chest, '#ffb040', 120, 6, 1.4, 0.24, -1); }, 560);
    } else if (kind === 'sword') {
      const g = new THREE.Group(); g.position.set(tp.x, 4.2, tp.z); S.add(g);
      const m = add(color, { opacity: 0 });
      const beam = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.06, 0.06), m); g.add(beam);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.4), m); post.position.y = 0.7; g.add(post);
      for (const x of [-1.6, 1.6]) { const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.2, 0.1, 24, 1, true), m); pan.position.set(x, -0.9, 0); g.add(pan); }
      this.add({ update: (t) => { m.opacity = Math.min(0.8, t * 3) * (t > 1.4 ? Math.max(0, 1 - (t - 1.4) * 3) : 1); g.rotation.z = Math.sin(t * 5) * 0.25 * Math.max(0, 1 - t); g.rotation.y += 0.01; return t < 1.75; }, dispose: () => this.kill(g) });
      setTimeout(() => { this.pillar(tp, color, 1.1, 0.5); this.screenFlash('#e8f6ff', 0.3); this.shockwave(chest, color, 2.2); }, 500);
    } else if (kind === 'shield') {
      const m = this.mesh(new THREE.PlaneGeometry(2.6, 2.2), add(color, { map: T.hex(), opacity: 0 }), V3(ap.x, 1.2, ap.z));
      m.lookAt(V3(tp.x, 1.2, tp.z));
      this.add({ update: (t) => { const k = Math.min(1, t / 0.5); m.position.lerpVectors(V3(ap.x, 1.2, ap.z), V3(tp.x, 1.2, tp.z).lerp(V3(ap.x, 1.2, ap.z), 0.25), ease(k)); m.material.opacity = Math.min(0.9, t * 4) * (t > 0.7 ? Math.max(0, 1 - (t - 0.7) * 3) : 1); return t < 1.05; }, dispose: () => this.kill(m) });
      setTimeout(() => { this.shockwave(chest, color, 2.8); this.groundRing(tp, color, 5); }, 450);
    } else if (kind === 'greatsword') {
      const m = this.mesh(new THREE.TorusGeometry(2.0, 0.12, 8, 48, Math.PI * 1.1), add(color, { opacity: 1 }), V3(tp.x, 1.2, tp.z));
      m.rotation.set(Math.PI / 2 + 0.3, 0, rand(0, TAU));
      this.add({ update: (t) => { const k = t / 0.5; m.rotation.z += 0.35; m.scale.setScalar(0.6 + ease(k) * 0.8); m.material.opacity = 1 - k; if (Math.random() < 0.9) P.burst(V3(tp.x + rand(-1.5, 1.5), 1.2 + rand(-0.4, 0.4), tp.z + rand(-1.5, 1.5)), '#ff7a2a', 5, 2, 0.6, 0.3, 1.5); return k < 1; }, dispose: () => this.kill(m) });
      setTimeout(() => { P.burst(V3(tp.x, 0.3, tp.z), '#ff5a1a', 120, 5, 1.5, 0.3, 1.2); this.groundRing(tp, '#ff7a2a', 6); }, 200);
    } else if (kind === 'bow') {
      for (let i = 0; i < 28; i++) setTimeout(() => {
        const st = V3(tp.x + rand(-1.4, 1.4), 9, tp.z + rand(-1.4, 1.4)), en = V3(st.x * 0.7 + tp.x * 0.3, 0.05, st.z * 0.7 + tp.z * 0.3);
        this.projectile(st, en, color, 'arrow', 0.28, () => { this.sparks(en, color, 6, 4); });
      }, i * 35);
      setTimeout(() => this.groundRing(tp, color, 4), 600);
    } else if (kind === 'staff') {
      for (let i = 0; i < 14; i++) {
        const pg = this.mesh(new THREE.PlaneGeometry(0.22, 0.28), new THREE.MeshBasicMaterial({ map: T.page(), transparent: true, side: THREE.DoubleSide, depthWrite: false }), ap.clone());
        const a0 = i * TAU / 14, r = rand(0.9, 1.4), y0 = rand(0.6, 2.2);
        this.add({ update: (t) => { const k = t / 1.2, a = a0 + t * 5; const c = V3(ap.x, 0, ap.z).lerp(V3(tp.x, 0, tp.z), ease(Math.max(0, k - 0.35) / 0.65)); pg.position.set(c.x + Math.cos(a) * r, y0 + Math.sin(t * 3 + i) * 0.2, c.z + Math.sin(a) * r); pg.rotation.set(t * 3 + i, t * 2, 0); pg.material.opacity = k > 0.85 ? (1 - k) / 0.15 : 1; return k < 1; }, dispose: () => this.kill(pg) });
      }
      setTimeout(() => { const from = att.tipWorld(); const d = chest.clone().sub(from), L = d.length(); const b = this.mesh(new THREE.CylinderGeometry(0.12, 0.12, L, 16, 1, true), fresnelMat(color), from.clone().add(chest).multiplyScalar(0.5)); b.quaternion.setFromUnitVectors(V3(0, 1, 0), d.normalize()); this.add({ update: (t) => { b.material.uniforms.o.value = 1 - t / 0.5; b.scale.set(1 + t * 2, 1, 1 + t * 2); return t < 0.5; }, dispose: () => this.kill(b) }); this.shockwave(chest, color, 2.6); }, 700);
    } else if (kind === 'spear') {
      for (let i = 0; i < 5; i++) setTimeout(() => this.bolt(V3(tp.x + rand(-0.5, 0.5), 10, tp.z + rand(-0.5, 0.5)), V3(tp.x + rand(-0.3, 0.3), rand(0.2, 1.4), tp.z + rand(-0.3, 0.3)), color), i * 110);
      setTimeout(() => { this.screenFlash('#e8d8ff', 0.3); this.groundRing(tp, color, 5); }, 100);
    } else if (kind === 'fists') {
      for (let i = 0; i < 12; i++) setTimeout(() => { const p = chest.clone().add(V3(rand(-0.3, 0.3), rand(-0.3, 0.4), rand(-0.3, 0.3))); this.shockwave(p, color, 0.7, 0.25); this.sparks(p, color, 6, 6); }, i * 55);
      setTimeout(() => { this.shockwave(chest, color, 3.2); this.groundRing(tp, color, 5); }, 680);
    } else {
      this.shockwave(chest, color, 3);
    }
  }
  bolt(a, b, color) {
    const pts = []; const n = 12;
    for (let i = 0; i <= n; i++) { const k = i / n; const p = a.clone().lerp(b, k); if (i && i < n) p.add(V3(rand(-0.35, 0.35), 0, rand(-0.35, 0.35))); pts.push(p); }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const l1 = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, blending: THREE.AdditiveBlending })); l1.frustumCulled = false;
    const tubeG = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0), 40, 0.05, 5, false);
    const t2 = new THREE.Mesh(tubeG, add(color, { opacity: 0.8 })); t2.frustumCulled = false;
    const g = new THREE.Group(); g.add(l1, t2); this.A.scene.add(g);
    this.impactLight(b, color, 50); this.sparks(b, color, 20, 8);
    return this.add({ update: (t) => { const k = t / 0.25; l1.material.opacity = t2.material.opacity = (1 - k) * (Math.random() < 0.7 ? 1 : 0.3); return k < 1; }, dispose: () => this.kill(g) });
  }
  // ---- chiến thắng
  victory(f, color) {
    const p = f.root.position;
    this.pillar(p, color, 1.8, 0.75);
    this.groundRing(p, '#ffe08a', 6, 1.2, 0.06);
    // vương miện xoay trên đầu
    const cr = new THREE.Group(); this.A.scene.add(cr);
    const gm = new THREE.MeshStandardMaterial({ color: '#ffd24a', metalness: 1, roughness: 0.2, emissive: '#a06a10', emissiveIntensity: 1.2 });
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.03, 8, 32), gm); band.rotation.x = Math.PI / 2; cr.add(band);
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6; const sp = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.14, 4), gm); sp.position.set(Math.cos(a) * 0.22, 0.08, Math.sin(a) * 0.22); cr.add(sp); const gem = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), new THREE.MeshBasicMaterial({ color })); gem.position.set(Math.cos(a) * 0.23, 0.02, Math.sin(a) * 0.23); cr.add(gem); }
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow(), color: '#ffe08a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); halo.scale.setScalar(1.1); cr.add(halo);
    this.add({ update: (t) => { cr.position.set(p.x, f.height * f.scaleK + 0.45 + Math.sin(t * 2.5) * 0.06, p.z); cr.rotation.y += 0.04; const s = Math.min(1, t * 2) * (t > 4.2 ? Math.max(0, 1 - (t - 4.2) * 2) : 1); cr.scale.setScalar(s); return t < 4.7; }, dispose: () => this.kill(cr) });
    // pháo hoa
    for (let i = 0; i < 6; i++) setTimeout(() => {
      const q = V3(p.x + rand(-4, 4), rand(5, 8), p.z + rand(-4, 4)), c = new THREE.Color().setHSL(Math.random(), 0.9, 0.62);
      this.A.parts.burst(q, '#' + c.getHexString(), 90, 6, 1.4, 0.16, -2.2); this.A.parts.burst(q, '#ffffff', 20, 3, 0.5, 0.1, 0);
    }, 300 + i * 380);
    this.confetti(p);
  }
  confetti(p, n = 260, dur = 4.5) {
    const geo = new THREE.PlaneGeometry(0.07, 0.11);
    const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true });
    const im = new THREE.InstancedMesh(geo, m, n); im.frustumCulled = false;
    const st = [], col = new THREE.Color(), d = new THREE.Object3D();
    for (let i = 0; i < n; i++) { st.push({ x: p.x + rand(-3, 3), y: rand(4, 9), z: p.z + rand(-3, 3), vy: rand(0.8, 1.6), r: rand(0, TAU), rs: rand(2, 6), ph: rand(0, TAU) }); col.setHSL(Math.random(), 0.85, 0.6); im.setColorAt(i, col); }
    this.A.scene.add(im);
    return this.add({ update: (t, dt) => {
      st.forEach((s, i) => { s.y -= s.vy * dt; s.r += s.rs * dt; d.position.set(s.x + Math.sin(t * 2 + s.ph) * 0.3, s.y, s.z + Math.cos(t * 1.7 + s.ph) * 0.3); d.rotation.set(s.r, s.r * 0.7, s.ph); d.updateMatrix(); im.setMatrixAt(i, d.matrix); });
      im.instanceMatrix.needsUpdate = true; m.opacity = t > dur - 0.6 ? Math.max(0, (dur - t) / 0.6) : 1; return t < dur;
    }, dispose: () => { this.A.scene.remove(im); geo.dispose(); m.dispose(); im.dispose(); } });
  }
  // ---- vật phẩm bay từ người thua sang người thắng
  itemFly(type, from, to, onLand) {
    const it = itemMesh(type); it.scale.setScalar(2.2); this.A.scene.add(it);
    const P = this.A.parts, c = new THREE.Color(ITEM_COLORS[type] || '#ffd27a');
    const a = from.clone(), b = to.clone(), mid = a.clone().lerp(b, 0.5); mid.y += 2.4;
    let landed = false;
    return this.add({ update: (t) => {
      const k = clamp((t - 0.25) / 1.1, 0, 1), e = ease(k);
      const q = a.clone().lerp(mid, e).lerp(mid.clone().lerp(b, e), e);
      it.position.copy(q); it.rotation.y += 0.15; it.scale.setScalar(2.2 - e * 1.2 + (t < 0.25 ? Math.sin(t * 40) * 0.2 : 0));
      if (t < 0.25) it.position.y += t * 1.5;
      if (Math.random() < 0.9) P.spawn({ x: q.x + rand(-0.06, 0.06), y: q.y + rand(-0.06, 0.06), z: q.z + rand(-0.06, 0.06), vy: rand(-0.2, 0.3), life: 0.55, size: rand(0.08, 0.16), c: c.clone().offsetHSL(0, 0, rand(0, 0.25)) });
      if (k >= 1 && !landed) { landed = true; P.burst(b, '#ffe08a', 50, 3, 0.8, 0.14, -1); this.groundRing(V3(b.x, 0, b.z), '#ffe08a', 2.5, 0.6); onLand && onLand(); }
      return k < 1;
    }, dispose: () => this.kill(it) });
  }
}
