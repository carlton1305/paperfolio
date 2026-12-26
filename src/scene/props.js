import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { canvasTexture } from './textures.js';

const std = (color, roughness = 0.6, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });

function part(parent, geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function taxi() {
  const g = new THREE.Group();
  const yellow = std('#ffc22e', 0.32);
  const black = std('#17141f', 0.5);
  const glass = std('#28304f', 0.12, { metalness: 0.2 });
  part(g, new RoundedBoxGeometry(1.7, 0.34, 0.74, 5, 0.12), yellow, 0, 0.32, 0);
  // Cabin: a box narrowed at the top
  const cabin = new RoundedBoxGeometry(0.92, 0.36, 0.66, 4, 0.08);
  const p = cabin.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) * 0.76); p.setZ(i, p.getZ(i) * 0.88); }
  cabin.computeVertexNormals();
  part(g, cabin, glass, -0.08, 0.61, 0);
  part(g, new RoundedBoxGeometry(0.68, 0.06, 0.58, 3, 0.03), yellow, -0.08, 0.79, 0);
  for (const z of [-0.29, 0.29]) part(g, new THREE.BoxGeometry(0.05, 0.3, 0.05), yellow, -0.08, 0.63, z);
  const check = canvasTexture(512, 32, (ctx) => {
    for (let x = 0; x < 32; x++) for (let y = 0; y < 2; y++) { ctx.fillStyle = (x + y) % 2 ? '#17141f' : '#fff3cf'; ctx.fillRect(x * 16, y * 16, 16, 16); }
  });
  for (const s of [-1, 1]) {
    const strip = part(g, new THREE.PlaneGeometry(1.4, 0.0875), new THREE.MeshStandardMaterial({ map: check, roughness: 0.4 }), 0, 0.36, s * 0.373);
    if (s < 0) strip.rotation.y = Math.PI;
    for (const x of [-0.52, 0.52]) {
      const w = part(g, new THREE.CylinderGeometry(0.17, 0.17, 0.13, 28), black, x, 0.17, s * 0.32);
      w.rotation.x = Math.PI / 2;
      const hub = part(g, new THREE.CylinderGeometry(0.085, 0.085, 0.14, 20), std('#d8d4e0', 0.3, { metalness: 0.6 }), x, 0.17, s * 0.322);
      hub.rotation.x = Math.PI / 2;
    }
    part(g, new THREE.SphereGeometry(0.06, 16, 12), std('#fff6d8', 0.2, { emissive: '#ffd98a', emissiveIntensity: 0.7 }), 0.83, 0.36, s * 0.24);
    part(g, new THREE.BoxGeometry(0.03, 0.07, 0.13), std('#d8322a', 0.3), -0.845, 0.36, s * 0.24);
  }
  for (const x of [-0.84, 0.84]) part(g, new RoundedBoxGeometry(0.1, 0.09, 0.7, 2, 0.03), std('#cfcad8', 0.3, { metalness: 0.6 }), x, 0.22, 0);
  const sign = canvasTexture(256, 96, (ctx, w, h) => {
    ctx.fillStyle = '#fff3cf';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#17141f';
    ctx.font = '700 74px "IBM Plex Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TAXI', w / 2, h / 2 + 5);
  });
  const face = new THREE.MeshStandardMaterial({ map: sign, emissiveMap: sign, emissive: '#ffffff', emissiveIntensity: 0.45 });
  const side = std('#fff3cf', 0.5);
  part(g, new THREE.BoxGeometry(0.36, 0.14, 0.12), [side, side, side, side, face, face], -0.08, 0.89, 0);
  return g;
}

export function letters() {
  const g = new THREE.Group();
  const paint = (alert) => canvasTexture(640, 420, (ctx, w, h) => {
    ctx.fillStyle = alert ? '#f6efe0' : '#e6e0f2';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(60,40,90,.09)';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w / 2, h * 0.6); ctx.lineTo(w, 0); ctx.fill();
    ctx.strokeStyle = 'rgba(60,40,90,.35)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w / 2, h * 0.6); ctx.lineTo(w, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, h); ctx.lineTo(w * 0.4, h * 0.49); ctx.moveTo(w, h); ctx.lineTo(w * 0.6, h * 0.49); ctx.stroke();
    if (alert) {
      ctx.translate(w * 0.5, h * 0.62);
      ctx.rotate(-0.16);
      ctx.strokeStyle = ctx.fillStyle = '#d8322a';
      ctx.lineWidth = 12;
      ctx.strokeRect(-165, -58, 330, 116);
      ctx.font = '700 92px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('FRAUD', 0, 6);
    }
  });
  const edge = std('#d9d0c0', 0.9);
  [0, 1, 2].forEach((i) => {
    const top = new THREE.MeshStandardMaterial({ map: paint(i === 2), roughness: 0.9 });
    const m = part(g, new THREE.BoxGeometry(1.45, 0.045, 0.95), [edge, edge, top, edge, edge, edge], i * 0.05 - 0.05, 0.03 + i * 0.05, [0.05, -0.07, 0.03][i]);
    m.rotation.y = [0.2, -0.13, 0.07][i];
  });
  return g;
}

// Printed page with the "growth of $1" picture from the stock analysis.
export function chartPage() {
  const g = new THREE.Group();
  const tex = canvasTexture(640, 820, (ctx, w, h) => {
    ctx.fillStyle = '#f7f4ec'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#2a2350'; ctx.font = '700 46px "IBM Plex Sans", sans-serif';
    ctx.fillText('Growth of $1', 50, 88);
    ctx.font = '400 26px "IBM Plex Sans", sans-serif'; ctx.fillStyle = '#5b5470';
    ctx.fillText('Six tech stocks, 2020 to 2026', 50, 128);
    ctx.strokeStyle = '#d5cfe0'; ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(50, 210 + i * 100); ctx.lineTo(590, 210 + i * 100); ctx.stroke(); }
    const line = (pts, color, width) => {
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = 'round'; ctx.beginPath();
      pts.forEach((v, i) => ctx.lineTo(50 + (i / (pts.length - 1)) * 540, 610 - (v / 36) * 400)); ctx.stroke();
    };
    line([1, 1.2, 1.5, 1.8, 2, 1.6, 1.5, 1.9, 2.3, 2.6, 3, 2.7, 3.6], '#9b93b5', 5);
    line([1, 1, 1.3, 1.6, 1.9, 1.3, 1.1, 1.4, 1.7, 2, 2.4, 2.1, 2.6], '#c3bdd3', 5);
    line([1, 1.4, 2.2, 3, 5.4, 3, 2.2, 6, 8, 14, 21, 18, 24, 19, 28, 33, 31.5], '#e2492f', 9);
    ctx.fillStyle = '#e2492f'; ctx.font = '700 32px "IBM Plex Sans", sans-serif'; ctx.fillText('NVDA', 440, 210);
    ctx.fillStyle = '#c9c2d8';
    for (let i = 0; i < 4; i++) ctx.fillRect(50, 672 + i * 30, [540, 500, 520, 300][i], 9);
  });
  const edge = std('#f7f4ec', 0.95);
  const page = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 });
  const under = part(g, new THREE.BoxGeometry(1.45, 0.012, 1.86), edge, 0.05, 0.012, 0);
  under.rotation.y = -0.09;
  part(g, new THREE.BoxGeometry(1.45, 0.012, 1.86), [edge, edge, page, edge, edge, edge], 0, 0.03, 0);
  const pencil = new THREE.Group();
  const body = part(pencil, new THREE.CylinderGeometry(0.045, 0.045, 1.2, 6), std('#4a3fb5', 0.45));
  body.rotation.z = Math.PI / 2;
  const tip = part(pencil, new THREE.ConeGeometry(0.045, 0.14, 6), std('#e8c49a', 0.8), 0.67, 0, 0);
  tip.rotation.z = -Math.PI / 2;
  const cap = part(pencil, new THREE.CylinderGeometry(0.047, 0.047, 0.12, 12), std('#ff6b57', 0.7), -0.64, 0, 0);
  cap.rotation.z = Math.PI / 2;
  pencil.position.set(0.25, 0.085, 0.72);
  pencil.rotation.y = 0.42;
  g.add(pencil);
  return g;
}

export function glasses() {
  const g = new THREE.Group();
  const frame = std('#5a2338', 0.22);
  const lens = new THREE.MeshPhysicalMaterial({ color: '#cfd8ff', roughness: 0.05, transparent: true, opacity: 0.22 });
  const squircle = (w, h) => {
    const pts = [];
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      pts.push(new THREE.Vector3(Math.sign(c) * Math.abs(c) ** 0.7 * w, Math.sign(s) * Math.abs(s) ** 0.7 * h, 0));
    }
    return pts;
  };
  for (const s of [-1, 1]) {
    const pts = squircle(0.37, 0.29);
    part(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 80, 0.042, 10, true), frame, s * 0.46, 0.33, 0);
    const l = part(g, new THREE.ShapeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(p.x, p.y)))), lens, s * 0.46, 0.33, 0);
    l.castShadow = false;
    const arm = new THREE.CatmullRomCurve3([[s * 0.84, 0.46, 0], [s * 0.88, 0.46, -0.1], [s * 0.84, 0.43, -0.85], [s * 0.8, 0.28, -1.18], [s * 0.78, 0.05, -1.32]].map((p) => new THREE.Vector3(...p)));
    part(g, new THREE.TubeGeometry(arm, 40, 0.034, 8), frame);
  }
  part(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.11, 0.38, 0], [0, 0.43, 0.02], [0.11, 0.38, 0]].map((p) => new THREE.Vector3(...p))), 16, 0.04, 8), frame);
  return g;
}

export function coins() {
  const g = new THREE.Group();
  const gold = std('#e8b23a', 0.28, { metalness: 0.85 });
  const face = (letter) => new THREE.MeshStandardMaterial({
    roughness: 0.32, metalness: 0.75,
    map: canvasTexture(256, 256, (ctx, w) => {
      ctx.fillStyle = '#eebb45'; ctx.fillRect(0, 0, w, w);
      ctx.strokeStyle = '#a8741c'; ctx.lineWidth = 9;
      ctx.beginPath(); ctx.arc(w / 2, w / 2, 104, 0, 7); ctx.stroke();
      ctx.fillStyle = '#8f5f12'; ctx.font = '400 188px "Jersey 15", monospace';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(letter, w / 2, w / 2 + 8);
    }),
  });
  const geo = new THREE.CylinderGeometry(0.3, 0.3, 0.06, 48);
  for (let i = 0; i < 4; i++) {
    const c = part(g, geo, [gold, face(i % 2 ? 'H' : 'T'), gold], Math.sin(i * 2.3) * 0.035, 0.035 + i * 0.064, Math.cos(i * 3.1) * 0.03);
    c.rotation.y = i * 0.9 + 1.2;
  }
  // One coin leaning on the stack
  const lean = part(g, geo, [gold, face('H'), gold], 0.08, 0.27, 0.46);
  lean.rotation.set(Math.PI / 2 - 0.36, 0, 0);
  lean.rotateY(-Math.PI / 2);
  return g;
}

// Salt bread: a rolled crescent, fat in the middle, on a small plate.
export function bread() {
  const g = new THREE.Group();
  const plateMat = std('#f3eee6', 0.25);
  const profile = [[0, 0.03], [0.5, 0.03], [0.62, 0.05], [0.86, 0.13], [0.88, 0.15], [0.84, 0.155], [0.6, 0.085], [0, 0.07]].map(([x, y]) => new THREE.Vector2(x, y));
  part(g, new THREE.LatheGeometry(profile, 64), Object.assign(plateMat, { side: THREE.DoubleSide }));
  const rings = 72;
  const seg = 28;
  const pos = [];
  const col = [];
  const idx = [];
  const crust = new THREE.Color('#b8641c');
  const pale = new THREE.Color('#f0bd6a');
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    const a = (t - 0.5) * 1.9;
    const fold = Math.abs(((t * 7) % 1) - 0.5) * 2;
    const radius = Math.max(0.012, 0.25 * Math.sin(Math.PI * t) ** 0.62 * (0.9 + 0.13 * Math.sqrt(1 - fold * 0.98)));
    const cx = Math.sin(a) * 0.62;
    const cz = Math.cos(a) * 0.62 - 0.46;
    for (let j = 0; j < seg; j++) {
      const b = (j / seg) * Math.PI * 2;
      const out = Math.cos(b) * radius;
      const y = Math.sin(b) * radius * 0.86;
      pos.push(cx + Math.sin(a) * out, 0.09 + 0.2 * Math.sin(Math.PI * t) ** 0.6 + y, cz + Math.cos(a) * out);
      const c = pale.clone().lerp(crust, THREE.MathUtils.clamp(0.25 + Math.sin(b) * 0.65 - fold * 0.35, 0, 1));
      col.push(c.r, c.g, c.b);
      if (i < rings) {
        const p = i * seg + j;
        const q = i * seg + ((j + 1) % seg);
        idx.push(p, p + seg, q, q, p + seg, q + seg);
      }
    }
  }
  const roll = new THREE.BufferGeometry();
  roll.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  roll.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  roll.setIndex(idx);
  roll.computeVertexNormals();
  part(g, roll, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, side: THREE.DoubleSide }));
  const salt = new THREE.InstancedMesh(new THREE.BoxGeometry(0.028, 0.028, 0.028), std('#ffffff', 0.3), 26);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  for (let i = 0; i < 26; i++) {
    const a = Math.sin(i * 12.9) * 0.5;
    const off = Math.sin(i * 7.7) * 0.11;
    q.setFromEuler(new THREE.Euler(i, i * 2, 0));
    m.compose(new THREE.Vector3(Math.sin(a) * (0.62 + off), 0.515 - Math.abs(a) * 0.05 - off * off * 2.4, Math.cos(a) * (0.62 + off) - 0.46), q, new THREE.Vector3(1, 1, 1));
    salt.setMatrixAt(i, m);
  }
  g.add(salt);
  return g;
}

export function mug() {
  const g = new THREE.Group();
  const glaze = std('#ff6b57', 0.3, { side: THREE.DoubleSide });
  const pts = [[0, 0.02], [0.34, 0.02], [0.4, 0.07], [0.42, 0.2], [0.42, 0.86], [0.405, 0.89], [0.375, 0.86], [0.375, 0.15], [0, 0.12]].map(([x, y]) => new THREE.Vector2(x, y));
  part(g, new THREE.LatheGeometry(pts, 56), glaze);
  const tea = part(g, new THREE.CircleGeometry(0.376, 40), std('#3b1a12', 0.12), 0, 0.72, 0);
  tea.rotation.x = -Math.PI / 2;
  const handle = new THREE.CatmullRomCurve3([[0.4, 0.7, 0], [0.62, 0.72, 0], [0.7, 0.48, 0], [0.6, 0.24, 0], [0.4, 0.26, 0]].map((p) => new THREE.Vector3(...p)));
  part(g, new THREE.TubeGeometry(handle, 32, 0.058, 12), glaze);
  return g;
}

export function lamp() {
  const g = new THREE.Group();
  const paint = std('#2f6f73', 0.34, { side: THREE.DoubleSide, metalness: 0.15 });
  const steel = std('#c9c2d2', 0.25, { metalness: 0.85 });
  part(g, new THREE.CylinderGeometry(0.72, 0.8, 0.16, 56), paint, 0, 0.08, 0);
  const rod = (a, b, r) => {
    const from = new THREE.Vector3(...a);
    const to = new THREE.Vector3(...b);
    const m = part(g, new THREE.CylinderGeometry(r, r, from.distanceTo(to), 16), steel);
    m.position.copy(from).lerp(to, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
  };
  rod([0, 0.1, 0], [-0.75, 2.5, 0], 0.05);
  rod([0.13, 0.1, 0], [-0.62, 2.5, 0], 0.03);
  rod([-0.75, 2.5, 0], [0.55, 3.75, 0.35], 0.05);
  for (const p of [[-0.71, 2.5, 0], [0.55, 3.75, 0.35]]) {
    const j = part(g, new THREE.CylinderGeometry(0.13, 0.13, 0.2, 24), paint, ...p);
    j.rotation.x = Math.PI / 2;
  }
  const head = new THREE.Group();
  head.position.set(0.6, 3.72, 0.36);
  head.rotation.set(0.34, 0, 0.62);
  g.add(head);
  const pts = [[0.13, 0.26], [0.2, 0.24], [0.25, 0.05], [0.36, -0.1], [0.78, -0.72], [0.8, -0.76], [0.76, -0.74]].map(([x, y]) => new THREE.Vector2(x, y));
  part(head, new THREE.LatheGeometry(pts, 64), paint);
  part(head, new THREE.CylinderGeometry(0.13, 0.13, 0.1, 24), paint, 0, 0.27, 0);
  const inner = part(head, new THREE.LatheGeometry([[0.2, 0], [0.33, -0.12], [0.75, -0.73]].map(([x, y]) => new THREE.Vector2(x, y)), 64), new THREE.MeshStandardMaterial({ color: '#fff0d2', emissive: '#ffb765', emissiveIntensity: 0.8, side: THREE.BackSide }));
  inner.castShadow = false;
  const bulb = part(head, new THREE.SphereGeometry(0.2, 24, 18), new THREE.MeshBasicMaterial({ color: '#fff1cf', toneMapped: false }), 0, -0.36, 0);
  bulb.castShadow = false;
  const target = new THREE.Object3D();
  target.position.set(0, -4, 0);
  head.add(target);
  return { group: g, head, target };
}
