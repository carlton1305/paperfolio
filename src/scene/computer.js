import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { loft, lip, plate } from './geometry.js';
import { canvasTexture, glassTexture } from './textures.js';

// Size of the visible screen in scene units.
export const SCREEN = { w: 3.62, h: 2.5 };

const CASE = { w: 5.1, h: 0.92, d: 3.9, front: 1.25 };
const MON = { w: 4.72, h: 3.86, front: 0.95, y: 1.13 + 3.86 / 2, openingY: 0.24 };

export function buildComputer() {
  const group = new THREE.Group();

  const shell = new THREE.MeshStandardMaterial({ color: '#d8cdb4', roughness: 0.62, side: THREE.DoubleSide, shadowSide: THREE.BackSide });
  const shellDark = new THREE.MeshStandardMaterial({ color: '#b9ab91', roughness: 0.7, side: THREE.DoubleSide });
  const dark = new THREE.MeshStandardMaterial({ color: '#1d1a26', roughness: 0.55, side: THREE.DoubleSide });
  const slot = new THREE.MeshStandardMaterial({ color: '#0c0a12', roughness: 0.9 });

  const add = (geometry, material, parent, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  /* ---- case under the monitor ---- */
  const box = new THREE.Group();
  box.position.set(0, CASE.h / 2 + 0.06, CASE.front);
  group.add(box);
  const e = 0.07;
  add(loft([...lip(CASE.w, CASE.h, 0.12, e), { w: CASE.w, h: CASE.h, r: 0.12, z: -CASE.d }], { capEnd: true }), shell, box);
  add(plate(CASE.w - 2 * e, CASE.h - 2 * e, 0.05), shell, box, 0, 0, 0).castShadow = false;
  // Seam that splits the face from the lid
  add(new THREE.BoxGeometry(CASE.w + 0.012, 0.018, CASE.d - 0.4), slot, box, 0, 0.27, -CASE.d / 2 - 0.12);
  for (const x of [-2.1, 2.1]) add(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 20), slot, box, x, -CASE.h / 2 - 0.03, -0.4);

  // Floppy drive
  add(new RoundedBoxGeometry(1.5, 0.42, 0.06, 3, 0.03), shellDark, box, 0.62, 0.06, 0.005);
  add(new THREE.BoxGeometry(1.24, 0.045, 0.05), slot, box, 0.62, 0.1, 0.022);
  add(new RoundedBoxGeometry(0.26, 0.1, 0.07, 2, 0.02), shell, box, 1.13, -0.05, 0.02);
  const disk = add(new RoundedBoxGeometry(1.14, 0.035, 0.5, 2, 0.01), new THREE.MeshStandardMaterial({ color: '#4a3fb5', roughness: 0.5 }), box, 0.62, 0.1, -0.05);
  disk.castShadow = false;

  // Cooling slots
  for (let i = 0; i < 9; i++) add(new RoundedBoxGeometry(0.045, 0.46, 0.03, 2, 0.015), slot, box, -0.98 + i * 0.1, 0.02, 0);

  // Name badge
  const badge = canvasTexture(768, 128, (ctx, w, h) => {
    ctx.fillStyle = '#2a2350';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ff6b57';
    ctx.fillRect(0, 0, 96, h);
    ctx.fillStyle = '#ffc83d';
    ctx.fillRect(96, 0, 28, h);
    ctx.fillStyle = '#f4efe2';
    ctx.font = '400 92px "Jersey 15", monospace';
    ctx.textBaseline = 'middle';
    ctx.fillText('Subrata CS-28', 158, h / 2 + 4);
  });
  add(plate(1.18, 0.197, 0.03), new THREE.MeshStandardMaterial({ map: badge, roughness: 0.35, metalness: 0.1 }), box, -1.74, 0.04, 0.012);

  // Power light and button
  const led = add(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 20), new THREE.MeshStandardMaterial({ color: '#3a4632', emissive: '#b8ff6a', emissiveIntensity: 0 }), box, 1.72, 0.05, 0.01);
  led.rotation.x = Math.PI / 2;
  add(new RoundedBoxGeometry(0.44, 0.34, 0.05, 3, 0.03), slot, box, 2.12, 0.05, 0);
  const power = add(new RoundedBoxGeometry(0.36, 0.26, 0.14, 4, 0.04), new THREE.MeshStandardMaterial({ color: '#f0503a', roughness: 0.38 }), box, 2.12, 0.05, 0.03);
  power.name = 'power';

  /* ---- monitor ---- */
  const mon = new THREE.Group();
  mon.position.set(0, MON.y, MON.front);
  group.add(mon);
  add(new THREE.CylinderGeometry(1.25, 1.4, 0.2, 48), shellDark, group, 0, 1.06, -0.45);

  const oy = MON.openingY;
  const lipE = 0.13;
  // Front frame, then a groove, then the tapered tube housing
  add(loft([...lip(MON.w, MON.h, 0.3, lipE), { w: MON.w, h: MON.h, r: 0.3, z: -0.62 }]), shell, mon);
  add(loft([
    { w: MON.w - 0.09, h: MON.h - 0.09, r: 0.27, z: -0.56 },
    { w: MON.w - 0.09, h: MON.h - 0.09, r: 0.27, z: -0.69 },
  ]), slot, mon);
  add(loft([
    { w: MON.w - 0.06, h: MON.h - 0.06, r: 0.28, z: -0.68 },
    { w: MON.w - 0.1, h: MON.h - 0.1, r: 0.3, z: -1.75 },
    { w: MON.w - 0.35, h: MON.h - 0.3, r: 0.4, z: -2.05, y: -0.03 },
    { w: 3.3, h: 2.6, r: 0.4, z: -3.0, y: -0.2 },
    { w: 3.0, h: 2.3, r: 0.35, z: -3.2, y: -0.22 },
  ], { capEnd: true }), shell, mon);
  // Cooling slots along the top and sides
  for (let i = 0; i < 12; i++) add(new RoundedBoxGeometry(0.1, 0.03, 0.72, 2, 0.012), slot, mon, -1.4 + i * 0.255, MON.h / 2 - 0.045, -1.25);
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) add(new RoundedBoxGeometry(0.03, 0.06, 0.8, 2, 0.012), slot, mon, s * (MON.w / 2 - 0.045), 0.9 - i * 0.16, -1.25);

  // Flat face around the opening
  const open = { w: SCREEN.w + 0.38, h: SCREEN.h + 0.36, r: 0.24 };
  add(loft([
    { w: MON.w - 2 * lipE, h: MON.h - 2 * lipE, r: 0.3 - lipE, z: 0 },
    { w: open.w, h: open.h, r: open.r, z: 0, y: oy },
  ]), shell, mon).castShadow = false;
  // Rolled edge, dark bezel, and the mask that meets the glass
  add(loft([
    { w: open.w, h: open.h, r: open.r, z: 0, y: oy },
    { w: open.w - 0.03, h: open.h - 0.03, r: open.r - 0.01, z: -0.015, y: oy },
    { w: open.w - 0.07, h: open.h - 0.07, r: open.r - 0.02, z: -0.06, y: oy },
  ]), shellDark, mon);
  add(loft([
    { w: open.w - 0.07, h: open.h - 0.07, r: open.r - 0.02, z: -0.055, y: oy },
    { w: open.w - 0.12, h: open.h - 0.12, r: open.r - 0.02, z: -0.065, y: oy },
    { w: SCREEN.w + 0.06, h: SCREEN.h + 0.06, r: 0.15, z: -0.2, y: oy },
    { w: SCREEN.w - 0.02, h: SCREEN.h - 0.02, r: 0.12, z: -0.212, y: oy },
  ]), dark, mon);

  // Knobs under the screen
  const chin = -MON.h / 2 + 0.33;
  for (const [i, x] of [1.32, 1.74].entries()) {
    const knob = new THREE.Group();
    knob.position.set(x, chin, 0);
    knob.rotation.z = i ? -0.7 : 0.5;
    mon.add(knob);
    const k = add(new THREE.CylinderGeometry(0.11, 0.125, 0.12, 32), shellDark, knob, 0, 0, 0.05);
    k.rotation.x = Math.PI / 2;
    add(new THREE.BoxGeometry(0.022, 0.1, 0.02), slot, knob, 0, 0.045, 0.11);
  }
  const mark = canvasTexture(640, 96, (ctx, w, h) => {
    ctx.fillStyle = '#4b4360';
    ctx.font = '400 78px "Jersey 15", monospace';
    ctx.textBaseline = 'middle';
    ctx.fillText('Vancouver, BC', 4, h / 2);
  });
  add(plate(1.4, 0.21, 0.01), new THREE.MeshStandardMaterial({ map: mark, transparent: true, roughness: 0.8 }), mon, -1.36, chin, 0.004).castShadow = false;

  /* ---- screen ----
     The desktop is real HTML drawn behind the WebGL canvas. This plate writes
     fully transparent pixels, so the HTML shows through the monitor. */
  const screen = new THREE.Group();
  screen.position.set(0, oy, -0.22);
  mon.add(screen);
  const hole = new THREE.Mesh(
    plate(SCREEN.w, SCREEN.h, 0.12),
    new THREE.MeshBasicMaterial({ color: 0, opacity: 0, transparent: false, blending: THREE.NoBlending }),
  );
  hole.name = 'screen';
  screen.add(hole);
  const glass = new THREE.Mesh(
    plate(SCREEN.w, SCREEN.h, 0.12),
    new THREE.MeshBasicMaterial({ map: glassTexture(), transparent: true, toneMapped: false }),
  );
  glass.position.z = 0.012;
  screen.add(glass);

  /* ---- keyboard ---- */
  const kb = buildKeyboard(shell, shellDark);
  kb.position.set(-0.1, 0.02, 2.95);
  group.add(kb);

  /* ---- mouse ---- */
  const mouse = new THREE.Group();
  mouse.position.set(2.95, 0, 2.95);
  mouse.rotation.y = -0.18;
  group.add(mouse);
  add(new RoundedBoxGeometry(0.62, 0.27, 0.95, 6, 0.13), shell, mouse, 0, 0.15, 0);
  for (const x of [-0.14, 0.14]) add(new RoundedBoxGeometry(0.25, 0.05, 0.36, 3, 0.02), shellDark, mouse, x, 0.275, -0.25);

  const cable = (pts) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 48, 0.035, 8), shellDark, group);
  cable([[2.88, 0.12, 2.5], [2.8, 0.04, 2.1], [3.05, 0.04, 1.5], [2.9, 0.04, 0.4], [2.4, 0.1, -1.6]]);
  cable([[-1.9, 0.12, 2.35], [-2.1, 0.04, 2.05], [-2.75, 0.04, 1.6], [-2.95, 0.04, 0.2], [-2.4, 0.1, -1.8]]);

  return { group, power, led, hole, screen };
}

function buildKeyboard(shell, shellDark) {
  const kb = new THREE.Group();
  const W = 4.5;
  const D = 1.55;
  const tilt = new THREE.Group();
  tilt.rotation.x = 0.09;
  tilt.position.y = 0.17;
  kb.add(tilt);
  const body = new THREE.Mesh(new RoundedBoxGeometry(W, 0.24, D, 4, 0.07), shell);
  body.castShadow = body.receiveShadow = true;
  tilt.add(body);
  const well = new THREE.Mesh(new RoundedBoxGeometry(W - 0.24, 0.05, D - 0.26, 2, 0.02), new THREE.MeshStandardMaterial({ color: '#4a4358', roughness: 0.9 }));
  well.position.y = 0.105;
  tilt.add(well);

  const rows = [
    ['esc|1', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '=', 'delete|2'],
    ['tab|1.5', 'Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P', '[', ']', '\\|1.5'],
    ['ctrl|1.75', 'A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', ';', "'", 'return|2.25'],
    ['shift|2.25', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', ',', '.', '/', 'shift|2.75'],
    ['alt|2', 'cmd|1.75', '|7.5', 'cmd|1.75', 'alt|2'],
  ];
  const u = (W - 0.32) / 15;
  const keyD = (D - 0.34) / 5;
  const light = new THREE.MeshStandardMaterial({ color: '#efe8d6', roughness: 0.6 });
  const accent = { esc: new THREE.MeshStandardMaterial({ color: '#f0503a', roughness: 0.5 }), return: new THREE.MeshStandardMaterial({ color: '#4a3fb5', roughness: 0.5 }) };
  const labels = [];
  const shapes = new Map();
  rows.forEach((row, r) => {
    let x = -7.5;
    for (const key of row) {
      const cut = key.lastIndexOf('|');
      const label = cut >= 0 && key.length > 1 ? key.slice(0, cut) : key;
      const w = cut >= 0 && key.length > 1 ? Number(key.slice(cut + 1)) : 1;
      if (!shapes.has(w)) shapes.set(w, new RoundedBoxGeometry(w * u - 0.035, 0.15, keyD - 0.035, 3, 0.035));
      const m = new THREE.Mesh(shapes.get(w), accent[label] || (w > 1 && w < 7 ? shellDark : light));
      m.position.set((x + w / 2) * u, 0.185, (r - 2) * keyD);
      m.castShadow = m.receiveShadow = true;
      tilt.add(m);
      labels.push({ label, x: x + w / 2, r, w });
      x += w;
    }
  });
  const S = 128;
  const legend = canvasTexture(15 * S, 5 * S, (ctx) => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const k of labels) {
      ctx.fillStyle = accent[k.label] ? '#fff' : '#3a3350';
      ctx.font = `500 ${k.label.length > 1 ? 36 : 52}px "IBM Plex Sans", sans-serif`;
      ctx.fillText(k.label, (k.x + 7.5) * S, (k.r + 0.5) * S);
    }
  });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(15 * u, 5 * keyD), new THREE.MeshBasicMaterial({ map: legend, transparent: true, opacity: 0.85 }));
  sheet.rotation.x = -Math.PI / 2;
  sheet.position.y = 0.2635;
  tilt.add(sheet);
  return kb;
}
