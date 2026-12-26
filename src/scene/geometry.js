import * as THREE from 'three';

// Points around a rounded rectangle, counter-clockwise, always the same count
// so that two outlines of different sizes can be stitched together.
export function outline(w, h, r, segments = 8) {
  const pts = [];
  const corners = [
    [w / 2 - r, h / 2 - r, 0],
    [-w / 2 + r, h / 2 - r, Math.PI / 2],
    [-w / 2 + r, -h / 2 + r, Math.PI],
    [w / 2 - r, -h / 2 + r, Math.PI * 1.5],
  ];
  for (const [cx, cy, start] of corners) {
    for (let i = 0; i <= segments; i++) {
      const a = start + (i / segments) * (Math.PI / 2);
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
  }
  return pts;
}

// Skin a list of rounded-rectangle sections {w, h, r, z, y}. The computer's
// shell, bezel and case are all made this way.
export function loft(sections, { capEnd = false } = {}) {
  const positions = [];
  const index = [];
  const rings = sections.map((s) => outline(s.w, s.h, s.r));
  const n = rings[0].length;
  rings.forEach((ring, i) => {
    for (const [x, y] of ring) positions.push(x, y + (sections[i].y || 0), sections[i].z);
  });
  for (let s = 0; s < rings.length - 1; s++) {
    for (let j = 0; j < n; j++) {
      const a = s * n + j;
      const b = s * n + ((j + 1) % n);
      const c = a + n;
      const d = b + n;
      index.push(a, c, b, b, c, d);
    }
  }
  if (capEnd) {
    const last = sections[sections.length - 1];
    const centre = positions.length / 3;
    positions.push(0, last.y || 0, last.z);
    const base = (rings.length - 1) * n;
    for (let j = 0; j < n; j++) index.push(base + j, centre, base + ((j + 1) % n));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// Quarter-round lip from a flat front face back to the full size.
export function lip(w, h, r, e, z = 0, y = 0) {
  const out = [];
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * (Math.PI / 2);
    const inset = e * (1 - Math.sin(a));
    out.push({ w: w - 2 * inset, h: h - 2 * inset, r: Math.max(0.01, r - inset), z: z - e * (1 - Math.cos(a)), y });
  }
  return out;
}

// Flat shape with rounded corners, facing +z.
export function plate(w, h, r) {
  const s = new THREE.Shape(outline(w, h, r).map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ShapeGeometry(s);
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
  return g;
}
