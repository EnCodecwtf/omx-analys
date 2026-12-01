// Nya signaler från signallabbet (december 2026), alla långa i USA och köpta 21.25–21.40
// svensk tid (15.25–15.40 i New York) så att det hinns före stängningen. Granskade med
// vinstandel på avgjorda affärer, resultat efter avgift i båda halvorna och korrelation mot
// Indexstudsen. Alla förlorar samtidigt i krascher, eftersom alla köper USA.
//
// 1. Månadsskiftet: köp S&P 500 den 5:e sista handelsdagen, sälj den 3:e handelsdagen i nya
//    månaden. 2005–2026 (S&P och Nasdaq): 67 % vinstandel, +0,60 % per affär, lika i båda
//    halvorna, och 60–64 % även 1960–2004. Med stopp 3 %: 62 % och +0,52 %. En affär i månaden.
// 2. Storbolagsstudsen: ett av de 20 största S&P-bolagen med ConnorsRSI under 10 och över
//    200-dagars snitt. Sälj när ConnorsRSI går över 70 eller efter 10 dagar, stopp 8 %.
//    2005–2026 med årets 20 största: 69 % vinstandel, +0,49 % per affär, cirka 3,5 affärer i
//    månaden. Enskilda aktier kan gapa förbi stoppet (sämsta −12 till −25 %). Högst 4 åt gången.
// 3. Tisdagsvändningen (experiment): S&P 500 ned mer än 1 % på måndagen, köp och sälj på
//    tisdagen. 67 % och +0,66 %, men få affärer och 59 % före 2005.

import { isNyseDay, nextNyseDay } from './monthly.js';

const day = t => new Date(t * 1000).toISOString().slice(0, 10);
const round = x => Math.round(x * 100) / 100;
export const COST_INDEX = 0.0005, COST_STOCK = 0.0015;
const WINDOW = { from: 15 * 60 + 25, to: 15 * 60 + 40 };

// Wilder-RSI som serie (samma som i labbet).
export function rsiSeries(c, n) {
  const r = Array(c.length).fill(NaN); let g = 0, l = 0;
  for (let i = 1; i < c.length; i++) {
    const d = c[i] - c[i - 1], G = Math.max(d, 0), L = Math.max(-d, 0);
    if (i <= n) { g += G / n; l += L / n; if (i === n) r[i] = 100 - 100 / (1 + g / (l || 1e-9)); }
    else { g = (g * (n - 1) + G) / n; l = (l * (n - 1) + L) / n; r[i] = 100 - 100 / (1 + g / (l || 1e-9)); }
  }
  return r;
}
// ConnorsRSI = (RSI(3) + RSI(2) på antal dagar i rad upp/ned + procentrang för dagens rörelse över 100 dagar) / 3.
export function connorsRsi(c) {
  const r3 = rsiSeries(c, 3), st = [0];
  for (let i = 1; i < c.length; i++) { const p = st[i - 1]; st.push(c[i] > c[i - 1] ? (p > 0 ? p + 1 : 1) : c[i] < c[i - 1] ? (p < 0 ? p - 1 : -1) : 0); }
  const rs = rsiSeries(st, 2), roc = c.map((x, i) => i ? x / c[i - 1] - 1 : 0);
  return c.map((_, i) => { if (i < 101) return NaN; let k = 0; for (let j = i - 100; j < i; j++) if (roc[j] < roc[i]) k++; return (r3[i] + rs[i] + k) / 3; });
}
const sma = (c, n) => c.length >= n ? c.slice(-n).reduce((s, v) => s + v, 0) / n : null;

// Handelsdagar i New York.
export function nyseDaysLeftInMonth(date) { let n = 0, d = date; for (;;) { d = nextNyseDay(d); if (d.slice(0, 7) !== date.slice(0, 7)) return n; n++; } }
export function nthNyseDayNextMonth(date, n) { let d = date; while (d.slice(0, 7) === date.slice(0, 7)) d = nextNyseDay(d); for (let k = 1; k < n; k++) d = nextNyseDay(d); return d; }

export const TURN_MONTH = { id: 'turn-month', title: 'Månadsskiftet', symbol: '^GSPC', asset: 'S&P 500', stop: 0.03, lev: 2, size: 1, ...WINDOW, exitAt: '21.40' };
export const BIG_BOUNCE = { id: 'big-bounce', title: 'Storbolagsstudsen', crsiMax: 10, crsiExit: 70, stop: 0.08, maxDays: 10, maxOpen: 4, size: 0.1, ...WINDOW, exitAt: '21.40',
  // De 20 största S&P 500-bolagen efter börsvärde vid årets början. Uppdateras varje januari.
  list: { 2026: ['NVDA', 'AAPL', 'GOOGL', 'MSFT', 'AMZN', 'AVGO', 'META', 'TSLA', 'BRK-B', 'LLY', 'WMT', 'JPM', 'V', 'ORCL', 'XOM', 'MA', 'JNJ', 'NFLX', 'COST', 'ABBV'] } };
export const TUESDAY = { id: 'tuesday', title: 'Tisdagsvändningen', symbol: '^GSPC', asset: 'S&P 500', drop: -0.01, lev: 2, size: 0.5, ...WINDOW, exitAt: '21.40' };
export const bigList = date => BIG_BOUNCE.list[date.slice(0, 4)] || BIG_BOUNCE.list[Math.max(...Object.keys(BIG_BOUNCE.list).map(Number))];

const inWindow = m => m >= WINDOW.from && m <= WINDOW.to;
const base = (x, e) => ({ kind: 'exp', exp: x.id, title: x.title, side: 'lång', dir: 1, tp: null, exitAt: x.exitAt, size: x.size, loggedAt: new Date().toISOString(), ...e });

export function turnMonthSignal(bars, { date, nyMin }) {
  if (!inWindow(nyMin) || !isNyseDay(date) || nyseDaysLeftInMonth(date) !== 4) return null;
  const b = bars.find(x => day(x.t) === date); if (!b) return null;
  return base(TURN_MONTH, { date, symbol: TURN_MONTH.symbol, name: TURN_MONTH.asset, close: round(b.c), move: 0, stop: round(b.c * (1 - TURN_MONTH.stop)), lev: TURN_MONTH.lev, exitDate: nthNyseDayNextMonth(date, 3) });
}
export function bigBounceSignal(bars, { date, nyMin, symbol, name }) {
  if (!inWindow(nyMin)) return null;
  const i = bars.findIndex(x => day(x.t) === date); if (i < 200) return null;
  const c = bars.slice(0, i + 1).map(x => x.c), cr = connorsRsi(c).at(-1), s200 = sma(c, 200), p = c.at(-1);
  if (!(cr < BIG_BOUNCE.crsiMax) || p <= s200) return null;
  return base(BIG_BOUNCE, { date, symbol, name, close: round(p), move: round(cr), stop: round(p * (1 - BIG_BOUNCE.stop)), exitDate: null });
}
export function tuesdaySignal(bars, { date, nyMin }) {
  if (!inWindow(nyMin) || new Date(date + 'T12:00:00Z').getUTCDay() !== 1) return null;
  const i = bars.findIndex(x => day(x.t) === date); if (i < 1) return null;
  const chg = bars[i].c / bars[i - 1].c - 1;
  if (chg > TUESDAY.drop) return null;
  return base(TUESDAY, { date, symbol: TUESDAY.symbol, name: TUESDAY.asset, close: round(bars[i].c), move: round(chg * 100), stop: null, lev: TUESDAY.lev, exitDate: nextNyseDay(date) });
}

// Gemensamt utfall: köp på kursen vid signalen; stopp under dagarna efter; säljregel vid stängning.
// Dagens stapel (today) är inte stängd: då är affären öppen och sellNow säger om säljregeln gäller nu.
function holdOutcome(e, bars, { today, cost, sellAt }) {
  const i = bars.findIndex(x => day(x.t) === e.date);
  if (i < 0) return { state: 'okänd' };
  const entry = e.close, pct = px => round((px / entry - 1 - cost) * 100);
  for (let j = i + 1, n = 1; j < bars.length; j++, n++) {
    const b = bars[j], live = today != null && day(b.t) === today && j === bars.length - 1;
    if (e.stop != null && b.l <= e.stop) { const px = Math.min(b.o, e.stop); return { state: 'stängd', entry, last: px, why: 'stopp', exitDate: day(b.t), pct: pct(px) }; }
    const sell = sellAt(j, n);
    if (live) return { state: 'öppen', entry, last: b.c, pct: pct(b.c), sellNow: sell, days: n };
    if (sell) return { state: 'stängd', entry, last: b.c, why: 'säljdag', exitDate: day(b.t), pct: pct(b.c) };
  }
  const last = bars.at(-1).c;
  return { state: 'öppen', entry, last, pct: pct(last), sellNow: false };
}
export const turnMonthOutcome = (e, bars, o = {}) => holdOutcome(e, bars, { ...o, cost: COST_INDEX, sellAt: j => day(bars[j].t) >= e.exitDate });
export const tuesdayOutcome = (e, bars, o = {}) => holdOutcome(e, bars, { ...o, cost: COST_INDEX, sellAt: j => day(bars[j].t) >= e.exitDate });
export function bigBounceOutcome(e, bars, o = {}) {
  const cr = connorsRsi(bars.map(x => x.c));
  return holdOutcome(e, bars, { ...o, cost: COST_STOCK, sellAt: (j, n) => cr[j] > BIG_BOUNCE.crsiExit || n >= BIG_BOUNCE.maxDays });
}
export const SIGNALS2 = [TURN_MONTH.id, BIG_BOUNCE.id, TUESDAY.id];
