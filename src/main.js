import { deskObjects, person } from './content.js';
import { createOS } from './os/os.js';

const stage = document.querySelector('#stage');
const hud = document.querySelector('#hud');
const labels = document.querySelector('#labels');
const full = document.querySelector('#full');
document.querySelector('#tagline').textContent = person.tagline;

let room = null;
const os = createOS({ onLeave: leave });
os.el.inert = true;

// Sit down at the computer, and open something if asked.
async function sit(target, { instant = false } = {}) {
  const wasOn = os.isOn();
  document.body.classList.add('sitting');
  room?.setPower(true);
  const booting = os.boot({ quick: instant || !!target });
  await room?.go('screen', instant);
  if (!document.body.classList.contains('sitting')) return;
  fit();
  await booting;
  os.el.inert = false;
  if (target) os.open(target);
  else if (!wasOn) os.open('about');
  else os.el.querySelector('.icons button').focus({ preventScroll: true });
}

function leave() {
  if (!room) return;
  document.body.classList.remove('sitting');
  os.el.inert = true;
  room.holder.append(os.el);
  full.hidden = true;
  room.go('room');
  history.replaceState(null, '', location.pathname + location.search);
  document.querySelector('#power').textContent = 'Back to the computer';
  document.querySelector('#power').focus({ preventScroll: true });
}

// On small windows the monitor would be too tiny to read, so the desktop
// takes the whole window instead.
function fit() {
  const sitting = document.body.classList.contains('sitting');
  const useFull = !room || (sitting && room.needsFullscreen);
  const parent = useFull ? full : room.holder;
  if (os.el.parentElement !== parent) parent.append(os.el);
  full.hidden = !useFull;
}

const fromHash = () => location.hash.slice(1).replace(/[^a-z]/g, '');

async function init() {
  document.querySelector('#power').addEventListener('click', () => sit());
  addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && document.body.classList.contains('sitting') && !os.el.inert) leave();
  });
  addEventListener('hashchange', () => { if (fromHash()) sit(fromHash()); });

  try {
    await Promise.all(['400 20px "Jersey 15"', '500 20px "IBM Plex Sans"'].map((f) => document.fonts.load(f)));
    const { createRoom } = await import('./scene/room.js');
    room = createRoom(stage, os.el, { onPick: (what) => sit(deskObjects.find((d) => d.object === what)?.project) });
  } catch (error) {
    // No WebGL: go straight to the desktop.
    console.warn('3D room unavailable', error);
    document.body.classList.add('flat');
    sit(fromHash() || undefined, { instant: true });
    return;
  }

  for (const d of deskObjects) {
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = `<span>${d.label}</span>`;
    b.dataset.object = d.object;
    b.addEventListener('click', () => sit(d.project));
    labels.append(b);
  }
  const place = () => {
    for (const b of labels.children) {
      const { x, y } = room.project(b.dataset.object);
      b.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
      b.hidden = x < 20 || x > innerWidth - 20;
      b.classList.toggle('flip-left', x > innerWidth - 150);
      b.classList.toggle('flip-right', x < 150);
    }
  };
  room.onRender(place);
  place();
  stage.addEventListener('hoverobject', (event) => {
    for (const b of labels.children) b.classList.toggle('on', b.dataset.object === event.detail);
  });
  addEventListener('resize', fit);
  document.body.classList.add('ready');
  if (fromHash()) sit(fromHash(), { instant: true });
}

init();
