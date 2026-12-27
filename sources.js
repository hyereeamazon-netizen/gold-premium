// 외부 시세 수집. 제공처를 바꾸려면 이 파일만 고치면 된다.
const UA = { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' };

async function getJson(url) {
  const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`${new URL(url).host} 응답 ${res.status}`);
  return res.json();
}

const num = (s) => Number(String(s).replaceAll(',', ''));

export function parseNaver(json) {
  const rows = Array.isArray(json?.result) ? json.result : [];
  const out = rows
    .map((r) => ({ date: String(r.localTradedAt).slice(0, 10), value: num(r.closePrice) }))
    .filter((r) => /^\d{4}-\d\d-\d\d$/.test(r.date) && r.value > 0);
  if (!out.length) throw new Error('네이버 금시세 형식이 예상과 다릅니다');
  return out;
}

export function parseYahoo(json) {
  const r = json?.chart?.result?.[0];
  const price = r?.meta?.regularMarketPrice;
  if (!(price > 0)) throw new Error('Yahoo 시세 형식이 예상과 다릅니다');
  const closes = r.indicators?.quote?.[0]?.close ?? [];
  // 1시간 봉의 timestamp는 시작 시각이므로 종가 시각은 +1시간
  const history = (r.timestamp ?? [])
    .map((t, i) => ({ t: t * 1000 + 36e5, value: closes[i] }))
    .filter((x) => x.value > 0);
  return { price, time: r.meta.regularMarketTime * 1000, history };
}

// KRX 금시장 금 99.99 (원/g)
export async function fetchKrx(pages = 5) {
  const url = (p) => 'https://m.stock.naver.com/front-api/marketIndex/prices' +
    `?category=metals&reutersCode=M04020000&page=${p}&pageSize=60`;
  const first = parseNaver(await getJson(url(1)));
  const rest = await Promise.all(Array.from({ length: pages - 1 }, (_, i) =>
    getJson(url(i + 2)).then(parseNaver).catch(() => [])));
  const byDate = new Map([...rest.flat(), ...first].map((r) => [r.date, r]));
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

const yahoo = async (symbol, range) => parseYahoo(await getJson(
  `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1h&range=${range}`));

export const fetchGold = (range = '1d') => yahoo('GC=F', range); // COMEX 금 선물 (USD/oz)
export const fetchFx = (range = '1d') => yahoo('KRW=X', range);  // 원/달러
