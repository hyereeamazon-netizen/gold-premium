import test from 'node:test';
import assert from 'node:assert/strict';
import { premium, premiumHistory, GRAMS_PER_TROY_OZ } from '../premium.js';
import { parseNaver, parseYahoo } from '../sources.js';
import { parseLimits } from '../alerts.js';
import { run } from '../update.js';

test('프리미엄 계산과 부호', () => {
  const b = { usdPerOz: GRAMS_PER_TROY_OZ * 100, krwPerUsd: 1000 };
  assert.ok(Math.abs(premium({ ...b, krxKrwPerGram: 105000 }).pct - 5) < 1e-9);
  assert.throws(() => premium({ ...b, krxKrwPerGram: NaN }));
});

test('과거값은 KRX 마감 직전 해외 시세를 쓴다', () => {
  const h = premiumHistory([{ date: '2026-01-30', value: 100 }],
    [{ t: Date.parse('2026-01-30T15:00+09:00'), value: 3000 }, { t: Date.parse('2026-01-31T06:00+09:00'), value: 2000 }],
    [{ t: Date.parse('2026-01-30T15:00+09:00'), value: 1000 }]);
  assert.ok(Math.abs(h[0].fair - 3e6 / GRAMS_PER_TROY_OZ) < 1e-6);
});

test('파서', () => {
  assert.equal(parseNaver({ result: [{ localTradedAt: '2026-01-02', closePrice: '201,340' }] })[0].value, 201340);
  assert.throws(() => parseNaver({}));
  assert.throws(() => parseYahoo({}));
});

test('알람 기준 읽기', () => {
  assert.deepEqual(parseLimits('', '3%'), { lo: null, hi: 3 });
  assert.deepEqual(parseLimits('-1.5', undefined), { lo: -1.5, hi: null });
  assert.throws(() => parseLimits('5', '3'));
  assert.throws(() => parseLimits('abc', ''));
});

const OPEN = Date.parse('2026-12-28T10:00:00+09:00');
function harness() {
  const h = { prev: null, sent: [], fail: false, limits: { lo: 0, hi: 3 } };
  h.step = async (pct, { now = OPEN, date = '2026-12-28' } = {}) => {
    const q = async () => ({ price: GRAMS_PER_TROY_OZ, time: now, history: [] });
    const r = await run({ prev: h.prev, limits: h.limits, now, wait: 0,
      sources: { fetchKrx: async () => [{ date, value: GRAMS_PER_TROY_OZ * (1 + pct / 100) }], fetchGold: q, fetchFx: q },
      send: async (m) => { if (h.fail) throw new Error('x'); h.sent.push(m); } });
    h.prev = JSON.parse(JSON.stringify(r.data));
    return r;
  };
  return h;
}

test('도달 시 한 번, 되돌아온 뒤 재도달하면 다시', async () => {
  const h = harness();
  await h.step(1); await h.step(3.01); await h.step(3.5); await h.step(2.95); await h.step(3.1);
  assert.equal(h.sent.length, 1);
  await h.step(2); await h.step(3.2); assert.equal(h.sent.length, 2);
  await h.step(-0.1); assert.equal(h.sent.length, 3);
  h.limits = { lo: -5, hi: -1 }; await h.step(-0.1); assert.equal(h.sent.length, 4);
});

test('장외 시간과 휴장일에는 울리지 않음', async () => {
  const h = harness();
  await h.step(9, { now: Date.parse('2026-12-28T16:00:00+09:00') });
  await h.step(9, { date: '2026-12-24' });
  assert.equal(h.sent.length, 0);
});

test('전송 실패하면 다음 실행 때 재시도', async () => {
  const h = harness(); h.fail = true;
  assert.ok((await h.step(4)).error);
  h.fail = false; await h.step(4); await h.step(4);
  assert.equal(h.sent.length, 1);
});
