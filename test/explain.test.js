import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { aiSettings, createExplainer } from '../lib/explain.js';
import { demoMarket } from '../public/shared/demo.js';

async function fakeAi(t, answer) {
  const asked = [];
  const app = createServer(async (req, res) => {
    let body = ''; for await (const c of req) body += c;
    asked.push({ key: req.headers.authorization, ...JSON.parse(body) });
    const [status, data] = answer(asked.length);
    res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(data));
  }).listen(0, '127.0.0.1');
  t.after(() => app.close());
  await new Promise((r) => app.once('listening', r));
  return { asked, ai: (model) => ({ url: `http://127.0.0.1:${app.address().port}/`, key: 'k', models: [model].flat() }) };
}
const ok = (content, finish_reason = 'stop') => [200, { choices: [{ message: { content }, finish_reason }] }];

test('the AI gets prices and numbered headlines, and repeat questions are free', async (t) => {
  const { asked, ai } = await fakeAi(t, () => ok('Sales rose [1].'));
  const why = createExplainer(demoMarket, ai('one')); let used = 0;
  const allow = async () => { used++; };
  const r = await why(['BRWN'], '6M', allow);
  assert.equal(r.text, 'Sales rose [1].'); assert.ok(r.sources.length);
  const prompt = asked[0].messages[1].content;
  assert.match(prompt, /Brown Kettle Coffee \(BRWN\): [+-]?\d/); assert.match(prompt, /\[1\] /); assert.match(prompt, /whole market \(MKT\)/); assert.match(prompt, /Why is BRWN (up|down)\?/);
  await why(['BRWN'], '6M', allow); assert.equal(used, 1); assert.equal(asked.length, 1);
  await why(['BRWN', 'VOLT'], '20Y', allow); assert.match(asked[1].messages[1].content, /VOLT[\s\S]*so differently/);
  for (const range of ['1D', '5D', '1M', '3M', '1Y', '2Y', '5Y', '10Y']) await why(['MKT'], range, allow);
  assert.throws(() => why(['BRWN'], 'toString', allow)); assert.throws(() => why([], '6M', allow));
});

test('AI failures are explained, not cached, and never show the details', async (t) => {
  const { ai } = await fakeAi(t, (n) => [[429, { error: 'quota for secret-project' }], [500, {}], ok('half an ans', 'length'), ok('Fine now.')][n - 1]);
  t.mock.method(console, 'error', () => {});
  const why = createExplainer(demoMarket, ai('two')), go = () => why(['VOLT'], '1M', async () => {});
  await assert.rejects(go, (e) => /limit for now/.test(e.message) && !/secret/.test(e.message));
  await assert.rejects(go, /could not answer/); await assert.rejects(go, /did not finish/);
  assert.equal((await go()).text, 'Fine now.');
  await assert.rejects(why(['VOLT'], '5D', async () => { throw new Error('used up'); }), /used up/);
});

test('a busy model is skipped for the next one', async (t) => {
  const { asked, ai } = await fakeAi(t, (n) => (n === 1 ? [503, {}] : ok('From the second.')));
  t.mock.method(console, 'error', () => {});
  assert.equal((await createExplainer(demoMarket, ai(['busy', 'free']))(['LEAF'], '1M', async () => {})).text, 'From the second.');
  assert.deepEqual(asked.map((x) => x.model), ['busy', 'free']);
});

test('without a key the feature is off', () => {
  assert.equal(aiSettings({}), null); assert.equal(createExplainer(demoMarket, null), null);
  assert.equal(aiSettings({ GEMINI_API_KEY: ' abc ' }).key, 'abc');
});
