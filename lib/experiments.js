// Experiment som mäts framåt. Båda höll i känslighetstester 2015–2026 (träning 2015–2020,
// test 2021–2026), men bygger på få affärer och kan sluta fungera. Liten insats.
//
// 1. NFP-guld: om guldet stiger mer än 0,5 % på NFP-fredagen (första fredagen i månaden,
//    räknat till stängningskursen 13.30 i New York) köps guld. Stopp 1 ATR, mål 2 ATR,
//    annars stängs affären onsdagen efter. Bara köp. Plus i 11 av 12 år.
// 2. Fed-vändning: på dagen för Feds räntebesked tas en position MOT dagens rörelse i silver
//    och Brentolja, som hålls i tre dagar. Stopp 2 ATR (skyddar inte mot gap). Halv insats,
//    eftersom en enskild affär i testet gav −21 % (oljekraschen 2020).

const day = t => new Date(t * 1000).toISOString().slice(0, 10);
const round = x => Math.round(x * 100) / 100;
export const EXP_COST = 0.0006;

export const EXPERIMENTS = {
  'nfp-gold': { id: 'nfp-gold', title: 'NFP-guld', symbol: 'GC=F', asset: 'Guld', event: 'nfp', fade: false, longOnly: true, thr: 0.005, stop: 1, tp: 2, hold: 5, size: 1, settle: 13 * 60 + 30 },
  'fed-silver': { id: 'fed-silver', title: 'Fed-vändning silver', symbol: 'SI=F', asset: 'Silver', event: 'fed', fade: true, longOnly: false, thr: 0, stop: 2, tp: null, hold: 3, size: 0.5, settle: 13 * 60 + 30 },
  'fed-brent': { id: 'fed-brent', title: 'Fed-vändning Brent', symbol: 'BZ=F', asset: 'Olja (Brent)', event: 'fed', fade: true, longOnly: false, thr: 0, stop: 2, tp: null, hold: 3, size: 0.5, settle: 14 * 60 + 30 },
};

const wd = d => new Date(d + 'T12:00:00Z').getUTCDay();
export const isNfpDay = d => wd(d) === 5 && +d.slice(8) <= 7;
const addDays = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
// Säljdag: första vardagen på eller efter signaldagen + hold kalenderdagar.
export function exitDateFor(d, hold) { let x = addDays(d, hold); while (wd(x) === 0 || wd(x) === 6) x = addDays(x, 1); return x; }

function atr14(bars) {
  let a = null;
  for (let i = 1; i < bars.length; i++) { const b = bars[i], p = bars[i - 1]; const tr = Math.max(b.h - b.l, Math.abs(b.h - p.c), Math.abs(b.l - p.c)); a = a == null ? tr : (a * 13 + tr) / 14; }
  return a;
}

// Signal för ett experiment på dagens datum (New York), räknat när stängningskursen är satt.
// bars: dagsstaplar till och med idag. Returnerar en post för signalloggen eller null.
export function experimentSignal(x, bars, { date, nyMin, fomc }) {
  const isEvent = x.event === 'nfp' ? isNfpDay(date) : fomc.has(date);
  if (!isEvent || nyMin < x.settle + 10) return null;
  const i = bars.findIndex(b => day(b.t) === date);
  if (i < 15) return null;
  const c = bars[i].c, prev = bars[i - 1].c, move = c / prev - 1;
  if (!move || Math.abs(move) < x.thr) return null;
  const dir = x.fade ? -Math.sign(move) : Math.sign(move);
  if (x.longOnly && dir < 0) return null;
  const a = atr14(bars.slice(0, i + 1));
  return {
    kind: 'exp', exp: x.id, date, symbol: x.symbol, name: x.asset, side: dir > 0 ? 'lång' : 'kort', dir,
    close: round(c), move: round(move * 100), stop: round(c - dir * x.stop * a), tp: x.tp ? round(c + dir * x.tp * a) : null,
    exitDate: exitDateFor(date, x.hold), size: x.size, title: x.title, loggedAt: new Date().toISOString(),
  };
}

// Utfall: inträde på signaldagens stängningskurs, ut vid stopp, mål eller stängningen säljdagen.
export function expOutcome(e, bars) {
  const i = bars.findIndex(b => day(b.t) === e.date);
  if (i < 0) return { state: 'okänd' };
  const dir = e.dir || (e.side === 'kort' ? -1 : 1), entry = e.close;
  let exit = null, why = null, k = i + 1;
  for (; k < bars.length; k++) {
    const b = bars[k];
    if (dir > 0 ? b.l <= e.stop : b.h >= e.stop) { exit = dir > 0 ? Math.min(e.stop, b.o) : Math.max(e.stop, b.o); why = 'stopp'; break; }
    if (e.tp != null && (dir > 0 ? b.h >= e.tp : b.l <= e.tp)) { exit = e.tp; why = 'mål'; break; }
    if (day(b.t) >= e.exitDate) { exit = b.c; why = 'säljdag'; break; }
  }
  const last = bars.at(-1).c;
  if (exit == null) return { state: 'öppen', entry, last, pct: round((dir * (last / entry - 1) - EXP_COST) * 100) };
  return { state: 'stängd', entry, last, why, exitDate: day(bars[k].t), pct: round((dir * (exit / entry - 1) - EXP_COST) * 100) };
}

// 3. Asien-guld (daglig): guldets rörelse under asiatiska sessionen (19.00 → 02.00 New York)
//    följs fram till 15.45 New York (08.00 → 21.45 svensk tid, strax före USA:s stängning). Båda riktningarna,
//    stopp 1 %, inget vinstmål. Test 2024–2026: att hålla genom USA-sessionen gav +0,069 % per affär mot
//    +0,039 % med stängning 09.30, bättre i båda halvorna; vinstmål (+0,5–3 %) gjorde det sämre eller gav inget.
//    Testat bara 2024–2026 (timdata): +20 500 USD för 0,1 lot, t ≥ 2 i båda halvorna. Enligt
//    andras test förlorade regeln 2015–2023 – därför pausas den om de senaste 40 affärerna gått minus.
export const ASIA = { id: 'asia-gold', title: 'Asien-guld', symbol: 'GC=F', asset: 'Guld', entry: 2 * 60, look: 7, exit: 15 * 60 + 45, stopPct: 0.01, size: 0.5, pauseAfter: 40 };

// hours: timstaplar { t, d (New York-datum), hm (minut i New York), o, h, l, c } i tidsordning.
export function asiaSignal(hours, { date, nyMin }) {
  const wdNum = new Date(date + 'T12:00:00Z').getUTCDay();
  if (wdNum === 0 || wdNum === 6 || nyMin < ASIA.entry + 5 || nyMin > ASIA.entry + 120) return null;
  const b = hours.find(x => x.d === date && x.hm === ASIA.entry);
  if (!b) return null;
  let a0 = null; for (const x of hours) { if (x.t <= b.t - ASIA.look * 3600) a0 = x; else break; }
  if (!a0) return null;
  const move = b.o / a0.o - 1;
  if (!move) return null;
  const dir = Math.sign(move);
  return { kind: 'exp', exp: ASIA.id, date, symbol: ASIA.symbol, name: ASIA.asset, side: dir > 0 ? 'lång' : 'kort', dir,
    close: round(b.o), move: round(move * 100), stop: round(b.o * (1 - dir * ASIA.stopPct)), tp: null, exitDate: date, exitAt: '21.45',
    size: ASIA.size, title: ASIA.title, loggedAt: new Date().toISOString() };
}

export function asiaOutcome(e, hours) {
  const start = hours.findIndex(x => x.d === e.date && x.hm === ASIA.entry);
  if (start < 0) return { state: 'okänd' };
  const dir = e.dir || (e.side === 'kort' ? -1 : 1), entry = e.close;
  const exitBar = hours.find(x => x.d === e.date && x.hm === Math.floor(ASIA.exit / 60) * 60);
  for (let k = start; k < hours.length; k++) {
    const x = hours[k];
    if (x.d !== e.date || x.hm > ASIA.exit) break;
    if (dir > 0 ? x.l <= e.stop : x.h >= e.stop) return { state: 'stängd', entry, last: x.c, why: 'stopp', exitDate: e.date, pct: round((dir * (e.stop / entry - 1) - EXP_COST) * 100) };
  }
  const last = hours.at(-1);
  if (!exitBar || (last.d === e.date && last.hm < ASIA.exit)) return { state: 'öppen', entry, last: last.c, pct: round((dir * (last.c / entry - 1) - EXP_COST) * 100) };
  const px = (exitBar.o + exitBar.c) / 2; // mitt i sista timmen före stängningstiden
  return { state: 'stängd', entry, last: px, why: 'säljdag', exitDate: e.date, pct: round((dir * (px / entry - 1) - EXP_COST) * 100) };
}

// 4. Fed-natten: Nasdaq har stigit natten före Feds räntebesked (stängning dagen före → öppning
//    beslutsdagen): +0,27 % mot +0,05 % en vanlig natt, t 4,2, upp 71 % av gångerna. Lika i
//    2015–2020 och 2021–2026 (Lucca & Moench 2015 visade effekten fram till 2011). Själva
//    beslutsdagen ger inget extra, så affären stängs när USA öppnar. Med en Nasdaq-mini på
//    cirka 3x gav det +0,52 % per affär efter spread (sämsta affär −3,4 %).
export const FED_NIGHT = { id: 'fed-night', title: 'Fed-natten', symbol: 'QQQ', asset: 'Nasdaq 100', lev: 3, size: 0.5, from: 15 * 60 + 20, to: 15 * 60 + 58, exitMin: 9 * 60 + 30 };

// date: New York-datum idag, fedDay: nästa handelsdag om den är ett Fed-beslut (annars null).
export function fedNightSignal(bars, { date, nyMin, fedDay }) {
  if (!fedDay || nyMin < FED_NIGHT.from || nyMin > FED_NIGHT.to) return null;
  const b = bars.find(x => day(x.t) === date);
  if (!b) return null;
  return { kind: 'exp', exp: FED_NIGHT.id, date, symbol: FED_NIGHT.symbol, name: FED_NIGHT.asset, side: 'lång', dir: 1, close: round(b.c), move: 0, stop: null, tp: null,
    exitDate: fedDay, exitAt: '15.30', lev: FED_NIGHT.lev, size: FED_NIGHT.size, title: FED_NIGHT.title, loggedAt: new Date().toISOString() };
}

// Utfall: köp på stängningen signaldagen, sälj på öppningen beslutsdagen (procent i Nasdaq, utan hävstång).
export function fedNightOutcome(e, bars) {
  const i = bars.findIndex(b => day(b.t) === e.date);
  if (i < 0) return { state: 'okänd' };
  const entry = bars[i].c, j = bars.findIndex(b => day(b.t) === e.exitDate);
  if (j < 0) { const last = bars.at(-1).c; return { state: 'öppen', entry, last, pct: round((last / entry - 1 - EXP_COST) * 100) }; }
  return { state: 'stängd', entry, last: bars[j].o, why: 'säljdag', exitDate: e.exitDate, pct: round((bars[j].o / entry - 1 - EXP_COST) * 100) };
}

// 5. Indexstudsen: köp S&P 500 eller Nasdaq 100 när index ligger över sitt 200-dagars snitt men
//    har fallit kraftigt två dagar (RSI(2) under 15). Sälj vid första stängning över 5-dagars
//    snittet eller efter högst 10 dagar, stopp 3 %. Signallabbet 2005–2026 (dagsdata): 537
//    affärer, vinstandel 73 % på avgjorda, +0,26 % per affär efter avgift, båda halvorna plus.
//    Kontroll på minutdata 2016–2026 med köp 15.40 New York (21.40 svensk tid): Nasdaq 69 %
//    och +0,17 %, S&P 500 68 % och +0,06 % (svagare). Förlusterna är större än vinsterna, så
//    vinstandelen måste hålla sig över cirka 64 %.
export const INDEX_BOUNCE = { id: 'index-bounce', title: 'Indexstudsen', rsiMax: 15, stop: 0.03, maxDays: 10, lev: 2, size: 1,
  from: 15 * 60 + 25, to: 15 * 60 + 40, exitAt: '21.40',
  markets: [{ symbol: '^NDX', asset: 'Nasdaq 100' }, { symbol: '^GSPC', asset: 'S&P 500' }] };

// RSI(2) som i testet: snittuppgång mot snittnedgång de två senaste dagarna.
export function rsi2(c) {
  if (c.length < 3) return null;
  const a = c.at(-3), b = c.at(-2), x = c.at(-1);
  const g = Math.max(0, b - a) + Math.max(0, x - b), l = Math.max(0, a - b) + Math.max(0, b - x);
  return l === 0 ? 100 : 100 - 100 / (1 + g / l);
}
const smaOf = (c, n) => c.length >= n ? c.slice(-n).reduce((s, v) => s + v, 0) / n : null;

// bars: dagsstaplar där dagens stapel har kursen just nu. date: New York-datum, nyMin: minuter.
export function indexBounceSignal(bars, { date, nyMin, symbol, asset }) {
  if (nyMin < INDEX_BOUNCE.from || nyMin > INDEX_BOUNCE.to) return null;
  const i = bars.findIndex(b => day(b.t) === date);
  if (i < 200) return null;
  const c = bars.slice(0, i + 1).map(b => b.c), p = c.at(-1), r = rsi2(c), sma200 = smaOf(c, 200);
  if (r == null || sma200 == null || p <= sma200 || r >= INDEX_BOUNCE.rsiMax) return null;
  return { kind: 'exp', exp: INDEX_BOUNCE.id, date, symbol, name: asset, side: 'lång', dir: 1, close: round(p), move: round(r),
    stop: round(p * (1 - INDEX_BOUNCE.stop)), tp: null, exitDate: null, exitAt: INDEX_BOUNCE.exitAt, lev: INDEX_BOUNCE.lev, size: INDEX_BOUNCE.size,
    title: INDEX_BOUNCE.title, loggedAt: new Date().toISOString() };
}

// Utfall: från kursen vid signalen. Stopp under dagarna efter, annars sälj vid första stängning
// över 5-dagars snittet eller den 10:e dagen. sellNow = säljregeln är uppfylld med kursen just nu
// (dagens stapel är inte stängd), då skickas en säljnotis före 21.40.
export function indexBounceOutcome(e, bars, { today = null } = {}) {
  const i = bars.findIndex(b => day(b.t) === e.date);
  if (i < 0) return { state: 'okänd' };
  const entry = e.close, pct = px => round((px / entry - 1 - EXP_COST) * 100);
  for (let j = i + 1, n = 1; j < bars.length; j++, n++) {
    const b = bars[j], live = today != null && day(b.t) === today && j === bars.length - 1;
    if (b.l <= e.stop) return { state: 'stängd', entry, last: e.stop, why: 'stopp', exitDate: day(b.t), pct: pct(e.stop) };
    const sma5 = smaOf(bars.slice(0, j + 1).map(x => x.c), 5), sell = b.c > sma5 || n >= INDEX_BOUNCE.maxDays;
    if (live) return { state: 'öppen', entry, last: b.c, pct: pct(b.c), sellNow: sell, days: n };
    if (sell) return { state: 'stängd', entry, last: b.c, why: 'säljdag', exitDate: day(b.t), pct: pct(b.c) };
  }
  const last = bars.at(-1).c;
  return { state: 'öppen', entry, last, pct: pct(last), sellNow: false, days: bars.length - 1 - i };
}
