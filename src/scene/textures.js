import * as THREE from 'three';
import { paintView } from './view.js';

export function canvasTexture(w, h, paint, { srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export const viewTexture = () => canvasTexture(1024, 768, paintView);

export const woodTexture = () => {
  const t = canvasTexture(1024, 512, (ctx, w, h) => {
    ctx.fillStyle = '#7b4a35';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 520; i++) {
      const y = Math.random() * h;
      ctx.strokeStyle = Math.random() > 0.5 ? 'rgba(52,24,22,.13)' : 'rgba(196,128,86,.10)';
      ctx.lineWidth = 0.6 + Math.random() * 2.4;
      ctx.beginPath();
      ctx.moveTo(0, y);
      const a = Math.random() * 9;
      const f = 1 + Math.floor(Math.random() * 2);
      for (let x = 0; x <= w; x += 32) ctx.lineTo(x, y + Math.sin((x / w) * Math.PI * 2 * f) * a);
      ctx.stroke();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};

// Soft dark blob that seats an object on the desk.
export const contactTexture = () =>
  canvasTexture(128, 128, (ctx, w) => {
    const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, 'rgba(14,5,18,.85)');
    g.addColorStop(0.55, 'rgba(14,5,18,.42)');
    g.addColorStop(1, 'rgba(14,5,18,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, w);
  });

// Reflection on the CRT glass: a soft window shape and a vignette.
export const glassTexture = () =>
  canvasTexture(1024, 704, (ctx, w, h) => {
    const v = ctx.createRadialGradient(w / 2, h / 2, h * 0.5, w / 2, h / 2, w * 0.66);
    v.addColorStop(0, 'rgba(6,4,24,0)');
    v.addColorStop(1, 'rgba(6,4,24,.2)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, w, h);
    const g = ctx.createLinearGradient(0, 0, w * 0.5, h * 0.75);
    g.addColorStop(0, 'rgba(255,255,255,.12)');
    g.addColorStop(0.55, 'rgba(255,255,255,.02)');
    g.addColorStop(0.56, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
