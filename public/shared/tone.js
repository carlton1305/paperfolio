// A rough good-news / bad-news guess from the words in a headline.
const GOOD = 'beat beats surge surges soar soars jump jumps rally rallies gain gains rise rises record upgrade upgrades upgraded outperform strong tops growth climbs wins win boost boosts raises bullish higher expands approval'.split(' ');
const BAD = 'miss misses plunge plunges drop drops fall falls slump slumps sink sinks downgrade downgrades downgraded underperform weak lawsuit sues probe recall recalls cut cuts layoffs loss losses warns warning tumbles slides bearish lower decline declines fraud delays delay investigation'.split(' ');
export function tone(title) {
  const words = title.toLowerCase().match(/[a-z]+/g) ?? [];
  const n = words.reduce((s, w) => s + (GOOD.includes(w) ? 1 : 0) - (BAD.includes(w) ? 1 : 0), 0);
  return n > 0 ? 'positive' : n < 0 ? 'negative' : 'neutral';
}
