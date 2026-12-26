// Project charts. Every number comes from the project's own notebook or README.
const GRID = '#dedaea';
const BASE = '#4a3fb5';
const HOT = '#e2492f';

const figure = (caption, html) => `<figure class="chart"><figcaption>${caption}</figcaption>${html}</figure>`;
const bars = (rows, max) => `<div class="bars">${rows.map(([name, value, text, hot]) => `
  <div><span>${name}</span><i><b class="${hot ? 'hot' : ''}" style="width:${(value / max) * 100}%"></b></i><strong>${text}</strong></div>`).join('')}</div>`;

const STOCKS = [
  // name, volatility, return, maximum drawdown
  ['NVDA', 53.0, 71.1, 66.3],
  ['GOOG', 32.2, 31.6, 44.6],
  ['META', 43.7, 29.0, 76.7],
  ['AAPL', 31.7, 26.0, 33.4],
  ['MSFT', 29.5, 23.3, 37.1],
  ['AMZN', 35.6, 22.0, 56.1],
];

function scatter(w) {
  const h = Math.min(340, Math.max(250, w * 0.52));
  const m = { l: 44, r: 20, t: 14, b: 44 };
  const x = (v) => m.l + ((v - 20) / 40) * (w - m.l - m.r);
  const y = (v) => h - m.b - (v / 80) * (h - m.t - m.b);
  const place = { NVDA: ['end', -12, 5], GOOG: ['start', 11, -4], META: ['start', 11, 5], AAPL: ['end', -11, -3], MSFT: ['end', -11, 6], AMZN: ['start', 11, 6] };
  return `<svg width="${w}" height="${h}" role="img" aria-label="Annual return against volatility for six stocks. Nvidia is highest on both.">
    ${[0, 20, 40, 60, 80].map((v) => `<path d="M${m.l} ${y(v)}H${w - m.r}" stroke="${GRID}"/><text x="${m.l - 8}" y="${y(v) + 4}" text-anchor="end">${v}%</text>`).join('')}
    ${[20, 30, 40, 50, 60].map((v) => `<text x="${x(v)}" y="${h - m.b + 20}" text-anchor="${v === 60 ? 'end' : 'middle'}">${v}%</text>`).join('')}
    <text x="${(m.l + w - m.r) / 2}" y="${h - 5}" text-anchor="middle">Volatility per year</text>
    ${STOCKS.map(([n, vol, ret]) => `<g><title>${n}: ${ret}% return, ${vol}% volatility</title>
      <circle cx="${x(vol)}" cy="${y(ret)}" r="18" fill="transparent"/>
      <circle cx="${x(vol)}" cy="${y(ret)}" r="6" fill="${n === 'NVDA' ? HOT : BASE}" stroke="#fff" stroke-width="2"/>
      <text class="name" x="${x(vol) + place[n][1]}" y="${y(ret) + place[n][2]}" text-anchor="${place[n][0]}">${n}</text></g>`).join('')}
  </svg>`;
}

function slope(w) {
  const h = 270;
  const l = Math.max(64, w * 0.12);
  const r = w - Math.max(150, w * 0.3);
  const y = (v) => 230 - ((v - 20) / 40) * 200;
  const row = (name, a, b, color, da, db) => `<g><title>${name}: ${a}% before 65, ${b}% after</title>
    <path d="M${l} ${y(a)}L${r} ${y(b)}" stroke="${color}" stroke-width="2.5"/>
    ${[[l, a], [r, b]].map(([cx, v]) => `<circle cx="${cx}" cy="${y(v)}" r="6" fill="${color}" stroke="#fff" stroke-width="2"/>`).join('')}
    <text class="name" x="${l - 12}" y="${y(a) + da}" text-anchor="end">${a}%</text>
    <text class="name" x="${r + 12}" y="${y(b) + db}">${b}%</text>
    <text x="${r + 12}" y="${y(b) + db + 18}">${name}</text></g>`;
  return `<svg width="${w}" height="${h}" role="img" aria-label="Share of people out of the labour force. Not eligible: 28.6% to 55.2%. Eligible: 30.2% to 47.4%.">
    <path d="M${l} 24V232M${r} 24V232" stroke="${GRID}"/>
    ${row('Not eligible', 28.6, 55.2, HOT, 14, 2)}${row('Eligible for OAS', 30.2, 47.4, BASE, -4, 6)}
    <text x="${l}" y="256" text-anchor="middle">Age 60 to 64</text><text x="${r}" y="256" text-anchor="middle">Age 65 to 69</text>
  </svg>`;
}

const flow = (left, right, mid, store) => `<div class="flow">
  <div><strong>${left[0]}</strong><span>${left[1]}</span></div><div><strong>${right[0]}</strong><span>${right[1]}</span></div>
  <div class="mid">${mid}</div><div class="db">${store}</div></div>`;

const CHARTS = {
  fraud: () => figure('Results on 2,386 emails the model had not seen', `<div class="matrix" role="table" aria-label="Confusion matrix">
    <div role="row"><span></span><span role="columnheader">Called real</span><span role="columnheader">Called fraud</span></div>
    <div role="row"><span role="rowheader">Real email</span><b role="cell">1,347</b><b role="cell" class="miss">2</b></div>
    <div role="row"><span role="rowheader">Fraud email</span><b role="cell" class="miss">31</b><b role="cell">1,006</b></div></div>`),
  stocks: () => figure('Average yearly return against volatility, 2020 to 2026', '<div data-draw="scatter"></div>') +
    figure('Largest fall from a peak', bars([...STOCKS].sort((a, b) => b[3] - a[3]).map(([n, , , d]) => [n, d, `−${d.toFixed(1)}%`, n === 'NVDA']), 100)),
  oas: () => figure('Share of each group not in the labour force', '<div data-draw="slope"></div>'),
  life: () => figure('Estimated change in life expectancy, in years, for one more unit of each factor. GDP was not significant at the 5% level.', `<div class="bars split">${[
    ['Year of schooling', 1.79], ['Log of GDP per person', 0.51], ['BMI point', 0.16], ['Litre of alcohol', -0.46], ['Developing country', -3.32],
  ].map(([n, v]) => `<div><span>${n}</span><i><b class="${n === 'Year of schooling' ? 'hot' : ''}" style="${v > 0 ? `left:62%;width:${v * 17}%` : `right:38%;width:${-v * 17}%`}"></b></i><strong>${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}</strong></div>`).join('')}</div>`),
  minecraft: () => figure('Hours played by amateur players', bars([['Average player', 5.9, '5.9 h'], ['Model error (RMSPE)', 13.5, '13.5 h', true]], 16)),
  ieye: () => figure('How the store fits together', flow(['Customers', 'Browse, order, pay'], ['Staff', 'Products, promotions, orders'], 'PHP storefront and admin', 'MySQL')),
  bakes: () => figure('How the site fits together', flow(['Visitors', 'Products, events, catering'], ['Bakery', 'Prices, badges, photos'], 'PHP pages and admin', 'MySQL')),
};
const DRAW = { scatter, slope };

export const chart = (name) => CHARTS[name]();

// Some charts are drawn to the width they are given, so labels stay readable.
export function mountCharts(root) {
  for (const el of root.querySelectorAll('[data-draw]')) {
    let last = 0;
    const draw = new ResizeObserver(() => {
      const w = Math.floor(el.clientWidth);
      if (w && w !== last) {
        last = w;
        el.innerHTML = DRAW[el.dataset.draw](w);
      }
    });
    draw.observe(el);
  }
}
