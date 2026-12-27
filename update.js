// GitHub Actions에서 실행: 시세 조회 -> 알람 판단 -> out/data.json 작성
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { premium, premiumHistory } from './premium.js';
import * as live from './sources.js';
import { evaluate, marketOpen, parseLimits } from './alerts.js';

const HISTORY_TTL = 12 * 36e5;

export async function sendNtfy(topic, body) {
  const res = await fetch('https://ntfy.sh/', {
    method: 'POST',
    body: JSON.stringify({ topic, priority: 4, ...body }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`ntfy 응답 ${res.status}`);
}

async function retry(fn, wait) {
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (e) {
      if (i === 2) throw e;
      await new Promise((r) => setTimeout(r, wait * (i + 1)));
    }
  }
}

export async function run({ prev, limits, send, sources = live, now = Date.now(), wait = 3000 }) {
  const get = (fn) => retry(fn, wait);
  const [krx, gold, fx] = await Promise.all(
    [get(() => sources.fetchKrx(1)), get(() => sources.fetchGold()), get(() => sources.fetchFx())]);
  let { history, historyAt } = prev ?? {};
  if (!history || now - historyAt > HISTORY_TTL) {
    const [k, g, f] = await Promise.all(
      [get(() => sources.fetchKrx(5)), get(() => sources.fetchGold('1y')), get(() => sources.fetchFx('1y'))]);
    history = premiumHistory(k, g.history, f.history);
    historyAt = now;
  }
  const last = krx.at(-1);
  const p = premium({ krxKrwPerGram: last.value, usdPerOz: gold.price, krwPerUsd: fx.price });
  const open = marketOpen(last.date, now);
  let { state, message } = evaluate({ limits, prev: prev?.alert, premium: p, open });
  let error = null;
  if (message) {
    try { await send(message); } catch (e) {
      error = e; // 전송 실패: 상태를 되돌려 다음 실행 때 다시 보낸다
      state = { ...state, zone: 'in' };
    }
  }
  const data = {
    fetchedAt: now, open,
    krx: { price: last.value, date: last.date },
    gold: { price: gold.price, time: gold.time },
    fx: { price: fx.price, time: fx.time },
    premium: p, alert: state, historyAt, history,
  };
  return { data, sent: Boolean(message) && !error, error };
}

async function main() {
  const { NTFY_TOPIC: topic, ALERT_LOW, ALERT_HIGH, PAGE_URL, TEST } = process.env;
  const send = async (m) => {
    if (!topic) throw new Error('NTFY_TOPIC 비밀 값이 설정되지 않았습니다');
    await sendNtfy(topic, { ...m, ...(PAGE_URL && { click: PAGE_URL }) });
  };
  if (TEST === 'true') {
    await send({ title: '금 프리미엄', message: '테스트 알람입니다.' });
    console.log('테스트 알람을 보냈습니다');
  }
  let prev = null;
  try { prev = JSON.parse(await readFile('out/data.json', 'utf8')); } catch { /* 첫 실행 */ }
  const { data, sent, error } = await run({ prev, limits: parseLimits(ALERT_LOW, ALERT_HIGH), send });
  await mkdir('out', { recursive: true });
  await writeFile('out/data.json', JSON.stringify(data));
  console.log(`프리미엄 ${data.premium.pct.toFixed(2)}%, KRX ${data.krx.date}, 장중 ${data.open}, 알람 전송 ${sent}`);
  if (error) throw error;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
