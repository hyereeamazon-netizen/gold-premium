// 계산만 담당하는 순수 함수 모음 (네트워크 없음)
export const GRAMS_PER_TROY_OZ = 31.1034768;

/** 국제 금 시세(USD/트로이온스)를 원/g으로 환산 */
export function fairKrwPerGram(usdPerOz, krwPerUsd) {
  return (usdPerOz * krwPerUsd) / GRAMS_PER_TROY_OZ;
}

/** 프리미엄: 양수면 국내가 비쌈, 음수면 국내가 쌈 */
export function premium({ krxKrwPerGram, usdPerOz, krwPerUsd }) {
  for (const [k, v] of Object.entries({ krxKrwPerGram, usdPerOz, krwPerUsd })) {
    if (!Number.isFinite(v) || v <= 0) throw new Error(`잘못된 시세 값: ${k}=${v}`);
  }
  const fair = fairKrwPerGram(usdPerOz, krwPerUsd);
  return { fair, diff: krxKrwPerGram - fair, pct: (krxKrwPerGram / fair - 1) * 100 };
}

/**
 * 일별 프리미엄. KRX 마감 시각(15:30 KST)에 가장 가까운 직전 해외 시세와 비교한다.
 * krx: [{date, value}], gold/fx: [{t(ms), value}]. 해외 시세가 5일 넘게 비면 제외.
 */
export function premiumHistory(krx, gold, fx) {
  const lookup = (rows) => {
    const sorted = [...rows].sort((a, b) => a.t - b.t);
    return (t) => {
      const hit = sorted.findLast((r) => r.t <= t);
      return hit && t - hit.t <= 5 * 864e5 ? hit.value : null;
    };
  };
  const g = lookup(gold), f = lookup(fx);
  return [...krx].sort((a, b) => a.date.localeCompare(b.date)).flatMap(({ date, value }) => {
    const t = Date.parse(`${date}T15:30:00+09:00`);
    const usdPerOz = g(t), krwPerUsd = f(t);
    if (usdPerOz == null || krwPerUsd == null) return [];
    const p = premium({ krxKrwPerGram: value, usdPerOz, krwPerUsd });
    return [{ date, krx: value, fair: p.fair, pct: p.pct }];
  });
}
