const REARM = 0.1; // 기준선 근처에서 반복해서 울리지 않도록 0.1%p 되돌아와야 다시 대기

/** 저장소 변수(문자열)를 숫자 기준으로 바꾼다. 비어 있으면 null. */
export function parseLimits(low, high) {
  const n = (v) => {
    const t = String(v ?? '').trim().replace(/%$/, '');
    if (t === '') return null;
    if (!Number.isFinite(Number(t))) throw new Error(`알람 기준이 숫자가 아닙니다: ${v}`);
    return Number(t);
  };
  const lo = n(low), hi = n(high);
  if (lo !== null && hi !== null && lo >= hi) throw new Error('ALERT_LOW는 ALERT_HIGH보다 작아야 합니다');
  return { lo, hi };
}

/** 오늘 KRX 시세가 있고 정규장 시간일 때만 true. 장외에는 해외 시세만 움직여 값이 왜곡된다. */
export function marketOpen(krxDate, now) {
  const kst = new Date(now + 9 * 36e5).toISOString(), hm = kst.slice(11, 16);
  return krxDate === kst.slice(0, 10) && hm >= '09:00' && hm <= '15:30';
}

/** 다음 상태와, 보내야 할 알람(없으면 null)을 돌려준다. */
export function evaluate({ limits, prev, premium: { pct, diff }, open }) {
  const { lo, hi } = limits;
  const was = prev && prev.lo === lo && prev.hi === hi ? prev.zone : 'in'; // 기준이 바뀌면 처음부터
  const next = (zone) => ({ lo, hi, zone });
  if (!open) return { state: next(was), message: null };
  const zone = lo !== null && pct <= lo ? 'lo' : hi !== null && pct >= hi ? 'hi' : 'in';
  if (zone === 'in' && ((was === 'lo' && pct < lo + REARM) || (was === 'hi' && pct > hi - REARM)))
    return { state: next(was), message: null };
  if (zone === 'in' || zone === was) return { state: next(zone), message: null };
  return {
    state: next(zone),
    message: {
      title: `금 프리미엄 ${pct > 0 ? '+' : ''}${pct.toFixed(2)}%`,
      message: `설정한 ${zone === 'lo' ? `${lo}% 이하` : `${hi}% 이상`}에 도달했습니다. 국내 금이 1g당 ${Math.round(Math.abs(diff)).toLocaleString('ko-KR')}원 ${diff >= 0 ? '비쌉니다' : '쌉니다'}.`,
    },
  };
}
