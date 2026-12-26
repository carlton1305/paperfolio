// The rules of the Java Coin-Flip-Game: call the side, build a streak, cash out
// for one of two random prizes. The sixth prize needs a streak above five.
const PRIZES = [
  ['Bronny James', 'The goat son'],
  ['Luka Doncic', 'Mavs player. Sadly no longer :('],
  ['Anthony Davis', 'Lakers player. Sadly no longer :('],
  ['Austin Reaves', 'Lakers shooting guard'],
  ['Nikola Jokic', 'Likes horse'],
  ['Lebron James', 'The goat'],
];

export function mountCoinFlip(root) {
  let streak = 0;
  let best = 0;
  let offer = null;
  let flipping = false;
  const bag = [];
  root.innerHTML = `
    <div class="coin"><div class="disc" aria-hidden="true">H</div></div>
    <p class="say" aria-live="polite">Call it in the air.</p>
    <div class="calls"><button type="button" data-call="H">Heads</button><button type="button" data-call="T">Tails</button><button type="button" data-cash>Cash out</button></div>
    <div class="offer" hidden></div>
    <dl><div><dt>Streak</dt><dd data-streak>0</dd></div><div><dt>Best</dt><dd data-best>0</dd></div></dl>
    <h3>Your bag</h3><ul class="bag"></ul>`;
  const $ = (s) => root.querySelector(s);
  const say = (t) => { $('.say').textContent = t; };

  function show() {
    $('[data-streak]').textContent = streak;
    $('[data-best]').textContent = best;
    $('[data-cash]').disabled = !streak || !!offer || flipping;
    root.querySelectorAll('[data-call]').forEach((b) => { b.disabled = !!offer || flipping; });
    $('.offer').hidden = !offer;
    $('.offer').innerHTML = offer ? `<p>Pick one prize to keep.</p>${offer.map(([n], i) => `<button type="button" data-pick="${i}">${n}</button>`).join('')}` : '';
    $('.bag').innerHTML = bag.length
      ? bag.map(([n, d], i) => `<li><span><strong>${n}</strong> ${d}</span><button type="button" data-drop="${i}" aria-label="Remove ${n}">Remove</button></li>`).join('')
      : '<li>Empty. Win at least once, then cash out.</li>';
  }

  root.addEventListener('click', (event) => {
    const b = event.target.closest('button');
    if (!b) return;
    if (b.dataset.call) {
      const side = Math.random() < 0.5 ? 'H' : 'T';
      flipping = true;
      show();
      say('…');
      $('.disc').classList.add('spin');
      setTimeout(() => {
        flipping = false;
        $('.disc').classList.remove('spin');
        $('.disc').textContent = side;
        const name = side === 'H' ? 'Heads' : 'Tails';
        if (side === b.dataset.call) {
          streak += 1;
          say(`${name}. You win.`);
        } else {
          streak = 0;
          say(`${name}. You lose the streak.`);
        }
        best = Math.max(best, streak);
        show();
      }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 750);
    } else if ('cash' in b.dataset) {
      const pool = streak > 5 ? PRIZES : PRIZES.slice(0, 5);
      const draw = () => pool[Math.floor(Math.random() * pool.length)];
      offer = [draw(), draw()];
      streak = 0;
      say('Cashed out.');
      show();
    } else if (b.dataset.pick) {
      const prize = offer[b.dataset.pick];
      bag.push(prize);
      offer = null;
      say(`${prize[0]} is in your bag.`);
      show();
    } else if (b.dataset.drop) {
      bag.splice(Number(b.dataset.drop), 1);
      show();
    }
  });
  show();
}
