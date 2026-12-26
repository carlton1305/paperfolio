// Lets people install the site as an app. Chrome and Edge announce when that is possible; other browsers have it in their own menu.
const alone = matchMedia('(display-mode: standalone)');
const button = document.getElementById('install');
let offer = null;
const paint = () => {
  const inApp = alone.matches || navigator.standalone === true;
  document.documentElement.classList.toggle('app', inApp);
  button.hidden = inApp || !offer;
};
alone.addEventListener('change', paint);
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e; paint(); });
addEventListener('appinstalled', () => { offer = null; paint(); });
button.addEventListener('click', () => { const o = offer; offer = null; paint(); o?.prompt(); }); // an offer works only once
paint();
navigator.serviceWorker?.register('sw.js').catch(() => {}); // without it, only the offline page is missing
