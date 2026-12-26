// The view north from Vancouver at dusk: sky, the North Shore mountains, the
// inlet and the far shore. It is painted once for the window in the room, and
// once more, dithered to a few colours, as the desktop wallpaper.

function rng(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

function ridge(ctx, w, h, base, height, peaks, seed, fill) {
  const rand = rng(seed);
  const pts = [];
  const steps = 160;
  for (let i = 0; i <= steps; i++) {
    const x = i / steps;
    let y = 0;
    for (const [px, ph, pw] of peaks) y = Math.max(y, ph * Math.max(0, 1 - Math.abs(x - px) / pw) ** 0.85);
    y += (rand() - 0.5) * 0.045 + Math.sin(x * 40 + seed) * 0.014;
    pts.push([x * w, base * h - y * height * h]);
  }
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (const [x, y] of pts) ctx.lineTo(x, y);
  ctx.lineTo(w, h);
  ctx.fill();
  return pts;
}

export function paintView(ctx, w, h) {
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.66);
  sky.addColorStop(0, '#1c1a4a');
  sky.addColorStop(0.45, '#5a3f8f');
  sky.addColorStop(0.75, '#d9657a');
  sky.addColorStop(1, '#ffb56b');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  const rand = rng(77);
  ctx.fillStyle = '#e9e4ff';
  for (let i = 0; i < 60; i++) {
    ctx.globalAlpha = 0.25 + rand() * 0.6;
    const s = Math.max(1, w / 640);
    ctx.fillRect(rand() * w, rand() * h * 0.3, s, s);
  }
  ctx.globalAlpha = 1;

  ridge(ctx, w, h, 0.62, 0.3, [[0.1, 0.55, 0.3], [0.34, 0.8, 0.22], [0.43, 0.95, 0.16], [0.5, 0.92, 0.13], [0.78, 0.7, 0.3], [1, 0.6, 0.3]], 11, '#7a4d8c');
  ridge(ctx, w, h, 0.66, 0.22, [[0, 0.7, 0.3], [0.24, 0.9, 0.25], [0.62, 0.75, 0.24], [0.9, 0.95, 0.26]], 23, '#4b3576');
  ridge(ctx, w, h, 0.68, 0.12, [[0.1, 0.6, 0.4], [0.5, 0.5, 0.4], [0.85, 0.7, 0.4]], 31, '#2e2559');

  const sea = ctx.createLinearGradient(0, h * 0.68, 0, h);
  sea.addColorStop(0, '#b65a7c');
  sea.addColorStop(0.35, '#5b3c82');
  sea.addColorStop(1, '#1f1b48');
  ctx.fillStyle = sea;
  ctx.fillRect(0, h * 0.68, w, h * 0.32);

  // Ski runs on the near mountain and lights along the far shore.
  const dot = Math.max(1, Math.round(w / 420));
  ctx.fillStyle = '#ffe9b0';
  for (let i = 0; i < 9; i++) ctx.fillRect((0.225 + i * 0.006) * w, (0.475 + i * 0.012) * h, dot, dot);
  for (let i = 0; i < 90; i++) {
    const x = rand() * w;
    const y = (0.655 + rand() * 0.022) * h;
    ctx.fillStyle = rand() > 0.3 ? '#ffd98a' : '#ff9d7a';
    ctx.fillRect(x, y, dot, dot);
    if (rand() > 0.5) {
      ctx.globalAlpha = 0.28;
      ctx.fillRect(x, h * 0.69, dot, h * (0.02 + rand() * 0.06));
      ctx.globalAlpha = 1;
    }
  }
  ctx.fillStyle = 'rgba(255,190,140,.35)';
  for (let i = 0; i < 40; i++) {
    const y = 0.7 + rand() ** 2 * 0.26;
    ctx.fillRect(rand() * w, y * h, w * (0.01 + rand() * 0.06), Math.max(1, h / 320));
  }

  // A freighter at anchor.
  ctx.fillStyle = '#191640';
  ctx.fillRect(w * 0.6, h * 0.735, w * 0.12, h * 0.016);
  ctx.fillRect(w * 0.695, h * 0.71, w * 0.017, h * 0.027);
  ctx.fillRect(w * 0.63, h * 0.722, w * 0.006, h * 0.014);
  ctx.fillRect(w * 0.66, h * 0.722, w * 0.006, h * 0.014);
}

const PALETTE = ['#1c1a4a', '#2e2559', '#4b3576', '#7a4d8c', '#b65a7c', '#e8736f', '#ffb56b', '#ffe9b0'].map((c) => [
  parseInt(c.slice(1, 3), 16),
  parseInt(c.slice(3, 5), 16),
  parseInt(c.slice(5, 7), 16),
]);
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export function ditheredView(w = 480, h = 330) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  paintView(ctx, w, h);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const t = (BAYER[(y % 4) * 4 + (x % 4)] / 16 - 0.47) * 42;
      let best = 0;
      let dist = Infinity;
      for (let p = 0; p < PALETTE.length; p++) {
        const c = PALETTE[p];
        const e = (d[i] + t - c[0]) ** 2 + (d[i + 1] + t - c[1]) ** 2 + (d[i + 2] + t - c[2]) ** 2;
        if (e < dist) {
          dist = e;
          best = p;
        }
      }
      [d[i], d[i + 1], d[i + 2]] = PALETTE[best];
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL('image/png');
}
