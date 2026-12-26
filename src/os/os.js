import { about, education, experience, person, projects, skills } from '../content.js';
import { ditheredView } from '../scene/view.js';
import { chart, mountCharts } from './charts.js';
import { mountCoinFlip } from './coinflip.js';
import { icon } from './icons.js';
import { resumeHtml } from './resume.js';

const outside = 'target="_blank" rel="noopener"';

const APPS = {
  about: { title: 'About me', w: 0.56, h: 0.8, x: 0.2, y: 0.05, open: openAbout },
  projects: { title: 'Projects', w: 0.8, h: 0.86, x: 0.16, y: 0.04, open: openProjects },
  experience: { title: 'Experience', w: 0.58, h: 0.78, x: 0.28, y: 0.09, open: openExperience },
  resume: { title: 'Résumé', w: 0.62, h: 0.88, x: 0.25, y: 0.04, open: openResume },
  contact: { title: 'Contact', w: 0.44, h: 0.5, x: 0.36, y: 0.2, open: openContact },
  coinflip: { title: 'Coin flip', w: 0.4, h: 0.86, x: 0.42, y: 0.05, open: (el) => { el.classList.add('flip'); mountCoinFlip(el); } },
};

let os;
let desk;
let top = 1;
const windows = new Map();
let api;

export function createOS({ onLeave }) {
  os = document.createElement('div');
  os.className = 'os off';
  os.innerHTML = `
    <div class="post" aria-hidden="true"></div>
    <div class="screen">
      <div class="menubar">
        <strong>Carlton Subrata</strong><span class="where">${person.location}</span>
        <time></time>
        <button type="button" class="leave">Back to the desk</button>
      </div>
      <div class="desktop">
        <nav class="icons" aria-label="Desktop">${Object.entries(APPS).map(([id, a]) => `<button type="button" data-open="${id}">${icon(id, 48)}<span>${a.title}</span></button>`).join('')}</nav>
      </div>
    </div>`;
  desk = os.querySelector('.desktop');
  desk.style.backgroundImage = `url(${ditheredView()})`;

  const time = os.querySelector('time');
  const tick = () => { time.textContent = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); };
  tick();
  setInterval(tick, 20000);

  os.querySelector('.leave').addEventListener('click', onLeave);
  os.addEventListener('click', (event) => {
    const opener = event.target.closest('[data-open]');
    if (opener) open(opener.dataset.open);
    const project = event.target.closest('[data-project]');
    if (project) open(project.dataset.project);
  });
  os.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    const front = [...windows.entries()].sort((a, b) => b[1].style.zIndex - a[1].style.zIndex)[0];
    if (front) close(front[0]);
    else onLeave();
  });
  api = { el: os, boot, open, isOn: () => !os.classList.contains('off') };
  return api;
}

/* ---- start-up ---- */
function boot({ quick = false } = {}) {
  if (api.isOn()) return Promise.resolve();
  os.classList.remove('off');
  if (quick || matchMedia('(prefers-reduced-motion: reduce)').matches) return Promise.resolve();
  os.classList.add('booting');
  const post = os.querySelector('.post');
  const lines = ['Subrata CS-28', 'Memory check ........ ok', `Projects found ...... ${projects.length}`, 'Coffee .............. low', 'Starting desktop'];
  return new Promise((done) => {
    let i = 0;
    const finish = () => {
      clearInterval(timer);
      os.classList.remove('booting');
      done();
    };
    const timer = setInterval(() => {
      if (i < lines.length) post.append(Object.assign(document.createElement('p'), { textContent: lines[i++] }));
      else finish();
    }, 260);
    post.addEventListener('click', finish, { once: true });
  });
}

/* ---- windows ---- */
function open(id) {
  const project = projects.find((p) => p.id === id && !(id in APPS));
  const app = project ? 'projects' : id;
  if (!APPS[app]) return;
  let win = windows.get(app);
  if (!win) {
    win = makeWindow(app);
    windows.set(app, win);
  }
  focus(app);
  if (app === 'projects') win.show(project?.id);
  history.replaceState(null, '', `#${id}`);
  win.querySelector('.body').focus({ preventScroll: true });
}

function focus(app) {
  for (const w of windows.values()) w.classList.remove('front');
  const win = windows.get(app);
  win.classList.add('front');
  win.style.zIndex = ++top;
}

function close(app) {
  windows.get(app).remove();
  windows.delete(app);
  const next = [...windows.entries()].sort((a, b) => b[1].style.zIndex - a[1].style.zIndex)[0];
  if (next) focus(next[0]);
  else history.replaceState(null, '', location.pathname + location.search);
  (next ? next[1].querySelector('.body') : os.querySelector(`[data-open="${app}"]`)).focus({ preventScroll: true });
}

function makeWindow(app) {
  const a = APPS[app];
  const win = document.createElement('section');
  win.className = 'window';
  win.setAttribute('aria-label', a.title);
  Object.assign(win.style, { width: `${a.w * 100}%`, height: `${a.h * 100}%`, left: `${a.x * 100}%`, top: `${a.y * 100}%` });
  win.innerHTML = `<header>${icon(app, 16)}<h2>${a.title}</h2>
      <button type="button" class="max" aria-label="Make ${a.title} bigger or smaller"></button>
      <button type="button" class="close" aria-label="Close ${a.title}"></button></header>
    <div class="body" tabindex="-1"></div>`;
  desk.append(win);
  a.open(win.querySelector('.body'), win);
  win.addEventListener('pointerdown', () => focus(app));
  win.querySelector('.close').addEventListener('click', () => close(app));
  win.querySelector('.max').addEventListener('click', () => win.classList.toggle('big'));

  const bar = win.querySelector('header');
  bar.addEventListener('dblclick', (event) => { if (!event.target.closest('button')) win.classList.toggle('big'); });
  bar.addEventListener('pointerdown', (event) => {
    if (event.target.closest('button') || win.classList.contains('big') || os.clientWidth < 700) return;
    const from = { x: event.clientX - win.offsetLeft, y: event.clientY - win.offsetTop };
    bar.setPointerCapture(event.pointerId);
    const drag = (e) => {
      win.style.left = `${Math.min(desk.clientWidth - 90, Math.max(90 - win.offsetWidth, e.clientX - from.x))}px`;
      win.style.top = `${Math.min(desk.clientHeight - 44, Math.max(0, e.clientY - from.y))}px`;
    };
    bar.addEventListener('pointermove', drag);
    bar.addEventListener('lostpointercapture', () => bar.removeEventListener('pointermove', drag), { once: true });
  });
  return win;
}

/* ---- apps ---- */
function openAbout(el) {
  el.innerHTML = `<div class="page">
    <h3 class="big">Hi, I'm Carlton.</h3>
    ${about.map((p) => `<p>${p}</p>`).join('')}
    <div class="actions"><button type="button" class="main" data-open="projects">See projects</button><button type="button" data-open="contact">Get in touch</button></div>
    <h3>What I work with</h3>
    <dl class="facts">${skills.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
  </div>`;
}

function openProjects(el, win) {
  el.classList.add('split-view');
  const groups = [['Data', 'data'], ['Websites', 'web'], ['Games', 'game']];
  el.innerHTML = `<nav aria-label="Projects">${groups.map(([title, kind]) => `<h3>${title}</h3>${projects.filter((p) => p.kind === kind).map((p) => `
      <button type="button" data-id="${p.id}">${icon(kind, 32)}<span>${p.name}</span></button>`).join('')}`).join('')}</nav>
    <article class="page"></article>`;
  const article = el.querySelector('article');
  win.show = (id) => {
    el.classList.toggle('reading', !!id);
    const p = projects.find((x) => x.id === (id || projects[0].id));
    el.querySelectorAll('[data-id]').forEach((b) => b.setAttribute('aria-current', b.dataset.id === p.id));
    article.innerHTML = projectHtml(p);
    article.scrollTop = 0;
    mountCharts(article);
  };
  el.addEventListener('click', (event) => {
    const b = event.target.closest('[data-id]');
    if (b) {
      win.show(b.dataset.id);
      history.replaceState(null, '', `#${b.dataset.id === 'coinflip' ? 'projects' : b.dataset.id}`);
    }
    if (event.target.closest('.back')) win.show();
  });
}

function projectHtml(p) {
  const links = [
    p.play && '<button type="button" class="main" data-open="coinflip">Play it</button>',
    p.repo && `<a class="button ${p.play ? '' : 'main'}" href="${p.repo}" ${outside}>View code on GitHub</a>`,
  ].filter(Boolean).join('');
  return `<button type="button" class="back">All projects</button>
    <h3 class="big">${p.name}</h3>
    <p class="result">${p.result}</p>
    ${p.chart ? chart(p.chart) : ''}
    ${(p.images || []).slice(0, 1).map(picture).join('')}
    ${p.body.map((t) => `<p>${t}</p>`).join('')}
    ${(p.images || []).slice(1).map(picture).join('')}
    <h4>What I did</h4><ul>${p.did.map((t) => `<li>${t}</li>`).join('')}</ul>
    <h4>Made with</h4><p>${p.tools}</p>
    ${links ? `<div class="actions">${links}</div>` : ''}`;
}

const picture = (i) => `<figure><img src="./${i.src}" width="${i.w}" height="${i.h}" alt="${i.alt}" loading="lazy" /><figcaption>${i.caption}</figcaption></figure>`;

function openExperience(el) {
  el.innerHTML = `<div class="page">
    ${experience.map((e) => `<section class="job"><h3>${e.org}</h3><p>${e.role}, ${e.when}</p><ul>${e.points.map((t) => `<li>${t}</li>`).join('')}</ul>
      ${e.project ? `<div class="actions"><button type="button" data-project="${e.project}">See the project</button></div>` : ''}</section>`).join('')}
    <section class="job"><h3>Education</h3><dl class="facts wide">${education.map((e) => `<div><dt>${e.when}</dt><dd><strong>${e.name}</strong><br>${e.link ? `<a href="${e.link}" ${outside}>${e.org}, view certificate</a>` : e.org}</dd></div>`).join('')}</dl></section>
  </div>`;
}

function openResume(el) {
  el.innerHTML = `<div class="page"><div class="actions"><a class="button main" href="./${person.resumePdf}" download>Download PDF</a></div><div class="resume">${resumeHtml()}</div></div>`;
  el.querySelectorAll('.resume a[href^="http"]').forEach((a) => Object.assign(a, { target: '_blank', rel: 'noopener' }));
}

function openContact(el) {
  el.innerHTML = `<div class="page"><h3 class="big">Say hello</h3>
    <p>Email is the best way to reach me.</p>
    <p class="email"><a href="mailto:${person.email}">${person.email}</a></p>
    <div class="actions"><button type="button" class="main copy">Copy email</button><a class="button" href="${person.linkedin}" ${outside}>LinkedIn</a><a class="button" href="${person.github}" ${outside}>GitHub</a></div></div>`;
  const copy = el.querySelector('.copy');
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(person.email);
      copy.textContent = 'Copied';
    } catch {
      getSelection().selectAllChildren(el.querySelector('.email'));
      copy.textContent = 'Selected, press Ctrl+C';
    }
    setTimeout(() => { copy.textContent = 'Copy email'; }, 2500);
  });
}
