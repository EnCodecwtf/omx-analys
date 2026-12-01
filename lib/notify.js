// Aviseringar på två sätt: webbnotiser direkt i webbläsaren (ingen extra app,
// se lib/push.js) och ntfy.sh om NTFY_TOPIC är satt. APP_URL används för länken
// i ntfy-notisen.

import { pushAll } from './push.js';

const fmt = v => (v >= 1000 ? Math.round(v).toLocaleString('sv-SE') : v.toLocaleString('sv-SE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

export async function notifySignal(e, { topic = process.env.NTFY_TOPIC, server = process.env.NTFY_URL || 'https://ntfy.sh', appUrl = process.env.APP_URL } = {}) {
  if (e.kind === 'crypto') return send({
    topic, server, appUrl, e,
    title: `Krypto-utbrott: ${e.name}`,
    body: [
      `Ny 20-dagarstopp över EMA 200, stängde ${fmt(e.close)}.`,
      `Köp nu och sälj efter ${e.days} dagar (${e.exitDate}). Inget stopp i strategin.`,
      `${Math.round(e.size * 100)} % av kontot, utan hävstång. Handlas på kryptobörs (alla dagar) eller ETP på Avanza (vardagar).`,
    ].join('\n'),
  });
  if (e.kind === 'panic') return send({
    topic, server, appUrl, e,
    title: `Panikvecka: ${e.name}`,
    body: [
      `VIX ${String(e.vix).replace('.', ',')} och ${e.name} har fallit ${String(Math.abs(e.ret5)).replace('.', ',')} % på 5 dagar.`,
      `Köp på öppningen och sälj efter ${e.days} handelsdagar (cirka ${e.exitDate}). Inget stopp.`,
      `${Math.round(e.size * 100)} % av kontot, utan hävstång.`,
    ].join('\n'),
    actions: e.avanzaUrl ? `view, Avanza, ${e.avanzaUrl}` : null,
  });
  if (e.kind === 'exp' && e.exp === 'fed-night') return send({
    topic, server, appUrl, e,
    title: 'Experiment: Fed-natten',
    body: [
      `Feds räntebesked i morgon (${e.exitDate}). Köp en Nasdaq-mini med cirka ${e.lev || 3}x hävstång före 22.00 (AVA, låg spread). Nasdaq nu ${fmt(e.close)}.`,
      'Sälj i morgon när USA öppnar, 15.30 svensk tid – du får en påminnelse.',
      'Natten före Fed har Nasdaq stigit +0,27 % i snitt mot +0,05 % en vanlig natt (2015–2026, 7 av 10 gånger). Experiment som mäts framåt – liten insats, inget stopp.',
    ].join('\n'),
    tags: 'test_tube',
  });
  if (e.kind === 'exp' && e.exp === 'turn-month') return send({
    topic, server, appUrl, e,
    title: 'Månadsskiftet: köp S&P 500',
    body: [
      `Femte sista handelsdagen i månaden. Köp en mini på S&P 500 med cirka ${e.lev || 2}x hävstång nu, före 22.00. S&P 500 nu ${fmt(e.close)}.`,
      `Stopp ${fmt(e.stop)} (3 % i index). Sälj ${e.exitDate} runt 21.40, den tredje handelsdagen i nya månaden. Du får en påminnelse.`,
      'Testad 1960–2026: vinst i cirka 2 av 3 avgjorda affärer.',
    ].join('\n'),
    tags: 'calendar',
  });
  if (e.kind === 'exp' && e.exp === 'big-bounce') return send({
    topic, server, appUrl, e,
    title: `Storbolagsstudsen: köp ${e.name}`,
    body: [
      `${e.name} har fallit kraftigt (ConnorsRSI ${String(e.move).replace('.', ',')}) men ligger över sitt 200-dagars snitt. Köp aktien nu, före 22.00, runt ${fmt(e.close)}.`,
      `Lägg cirka 10 % av kontot, utan hävstång. Stopp ${fmt(e.stop)} (8 %). Sälj vid studsen (säljnotis runt 21.40), senast efter 10 dagar.`,
      'Testad 2005–2026 på årets 20 största bolag: vinst i cirka 7 av 10. En enskild aktie kan gapa förbi stoppet.',
    ].join('\n'),
    tags: 'chart_with_upwards_trend',
  });
  if (e.kind === 'exp' && e.exp === 'tuesday') return send({
    topic, server, appUrl, e,
    title: 'Experiment: Tisdagsvändningen',
    body: [
      `S&P 500 har fallit ${String(Math.abs(e.move)).replace('.', ',')} % i dag (måndag). Köp en mini på S&P 500 med cirka ${e.lev || 2}x nu, före 22.00. S&P 500 nu ${fmt(e.close)}.`,
      'Sälj i morgon (tisdag) runt 21.40, du får en påminnelse. Inget stopp, halv insats.',
      'Experiment: vinst i cirka 2 av 3 gånger 2005–2026, men få affärer.',
    ].join('\n'),
    tags: 'test_tube',
  });
  if (e.kind === 'exp' && e.exp === 'index-bounce') return send({
    topic, server, appUrl, e,
    title: `Indexstudsen: köp ${e.name}`,
    body: [
      `${e.name} har fallit två dagar i en upptrend (RSI(2) ${String(e.move).replace('.', ',')}). Köp en mini med cirka ${e.lev || 2}x hävstång nu, före 22.00. ${e.name} nu ${fmt(e.close)}.`,
      `Stopp ${fmt(e.stop)} (3 % i index). Sälj när ${e.name} stänger över sitt 5-dagars snitt, senast efter 10 dagar. Du får en säljnotis runt 21.40.`,
      'Testad 2005–2026: vinst i cirka 7 av 10 avgjorda affärer, men förlusterna är större än vinsterna.',
    ].join('\n'),
    tags: 'chart_with_upwards_trend',
  });
  if (e.kind === 'exp') return send({
    topic, server, appUrl, e,
    title: `Experiment: ${e.title}`,
    body: [
      `${e.side === 'lång' ? 'Köp' : 'Blanka'} ${e.name.toLowerCase()} nu, runt ${fmt(e.close)} (dagens rörelse ${e.move > 0 ? '+' : ''}${String(e.move).replace('.', ',')} %).`,
      e.exitAt ? `Stopp ${fmt(e.stop)} (1 %) · stäng i dag kl ${e.exitAt} svensk tid. Asien ${e.move > 0 ? '+' : ''}${String(e.move).replace('.', ',')} % under natten.` : `Stopp ${fmt(e.stop)}${e.tp ? ` · mål ${fmt(e.tp)}` : ''} · stäng senast ${e.exitDate} vid samma tid.`,
      `${e.size < 1 ? 'Halv insats. ' : ''}Minifuture med låg hävstång (2–3x), gärna AVA. Experiment som mäts framåt – liten insats.`,
    ].join('\n'),
    tags: 'test_tube',
  });
  if (e.kind === 'short') return send({
    topic, server, appUrl, e,
    title: `Blankning (AI): ${e.name}`,
    body: [
      `Blanka runt ${fmt(e.close)} (på öppningen), poäng ${e.score}.`,
      `Stopp ${fmt(e.stop)} · TP1 ${fmt(e.tps[0])} · TP2 ${fmt(e.tps[1])} · TP3 ${fmt(e.tps[2])}.`,
      'Halv position. Experimentell: metoden går inte att backtesta och mäts framåt.',
    ].join('\n'),
    actions: e.avanzaUrl ? `view, Avanza, ${e.avanzaUrl}` : null, tags: 'chart_with_downwards_trend',
  });
  const size = e.size == null ? '' : e.size === 1 ? 'Hel position.' : e.size === 0.5 ? 'Halv position.' : `Positionen × ${String(e.size).replace('.', ',')}.`;
  const body = [
    `Köp runt ${fmt(e.close)} (köp på öppningen).`,
    `Stopp ${fmt(e.stop)} · TP1 ${fmt(e.tps[0])} · TP2 ${fmt(e.tps[1])} · TP3 ${fmt(e.tps[2])}.`,
    size,
    'Kontrollera nyheter och köp- och säljkurs innan du handlar.',
  ].filter(Boolean).join('\n');
  return send({ topic, server, appUrl, e, title: `Stark köpsignal: ${e.name}${e.market ? ` (${e.market})` : ''}`, body, actions: e.avanzaUrl ? `view, Avanza, ${e.avanzaUrl}` : null });
}

// Skickar som webbnotis till alla som slagit på notiser i appen, och via ntfy
// om ett ämne är satt. Sant om minst en notis kom fram.
async function send({ topic, server, appUrl, e, title, body, actions, priority = 'high', tags = 'chart_with_upwards_trend' }) {
  let ok = false;
  try { ok = (await pushAll({ title, body, url: `/#${encodeURIComponent(e.symbol)}`, tag: `${e.symbol}-${title.split(':')[0]}` })) > 0; } catch (err) { console.error('Webbnotisen kunde inte skickas:', err.message); }
  if (!topic) return ok;
  const headers = { Title: title, Priority: priority, Tags: tags };
  if (actions) headers.Actions = actions;
  if (appUrl) headers.Click = `${appUrl.replace(/\/$/, '')}/#${encodeURIComponent(e.symbol)}`;
  try {
    const res = await fetch(`${server.replace(/\/$/, '')}/${encodeURIComponent(topic)}`, { method: 'POST', headers, body });
    return res.ok || ok;
  } catch (err) {
    console.error('Aviseringen kunde inte skickas:', err.message);
    return ok;
  }
}

// Live-aviseringar under dagen: mål och stopp för öppna affärer, säljdag för
// krypto och förvarning när en köpsignal är på väg inför stängningen.
export async function notifyEvent(e, kind, o = {}, { topic = process.env.NTFY_TOPIC, server = process.env.NTFY_URL || 'https://ntfy.sh', appUrl = process.env.APP_URL } = {}) {
  const r = o.r == null ? '' : ` Resultat ${o.r > 0 ? '+' : ''}${String(o.r).replace('.', ',')} R.`;
  const short = e.kind === 'short';
  if (e.kind === 'exp') {
    const res = o.pct != null ? ` Resultat ${o.pct > 0 ? '+' : ''}${String(o.pct).replace('.', ',')} % i ${e.name.toLowerCase()}.` : '';
    const m = { tp: [`Mål nått: ${e.title}`, `Målet (${fmt(e.tp)}) är nått. Stäng affären.${res}`], stop: [`Stopp: ${e.title}`, `Stoppet (${fmt(e.stop)}) är nått. Stäng affären.${res}`],
      exit: e.exp === 'turn-month' ? [`Sälj nu: ${e.title}`, `Tredje handelsdagen i månaden: sälj S&P 500-minin nu, före 22.00.${res}`] : e.exp === 'big-bounce' ? [`Sälj nu: ${e.title}`, `${e.name} har studsat (eller 10 dagar har gått). Sälj aktien nu, före 22.00.${res}`] : e.exp === 'tuesday' ? [`Sälj nu: ${e.title}`, `Tisdag: sälj S&P 500-minin nu, före 22.00.${res}`] : e.exp === 'index-bounce' ? [`Sälj nu: ${e.title}`, `${e.name} är över sitt 5-dagars snitt (eller 10 dagar har gått). Sälj minin nu, före 22.00.${res}`] : e.exp === 'fed-night' ? [`Sälj nu: ${e.title}`, `USA öppnar – sälj Nasdaq-minin nu (15.30 svensk tid), före Feds besked i kväll.${res}`] : e.exp === 'asia-gold' ? [`Stäng nu: ${e.title}`, `Stäng guldaffären nu, före 22.00 svensk tid.${res}`] : [`Stäng idag: ${e.title}`, `Säljdag ${e.exitDate}: stäng affären i ${e.name.toLowerCase()} runt ${e.exp === 'fed-brent' ? '20.30' : '19.30'} svensk tid.${res}`] }[kind];
    if (!m) return false;
    return send({ topic, server, appUrl, e, title: m[0], body: m[1], tags: kind === 'stop' ? 'warning' : 'test_tube' });
  }
  const msg = short ? {
    tp1: [`TP1 nådd (blankning): ${e.name}`, `Kursen har fallit till TP1 (${fmt(e.tps[0])}). Stäng en tredjedel.`],
    tp2: [`TP2 nådd (blankning): ${e.name}`, `Kursen har fallit till TP2 (${fmt(e.tps[1])}). Stäng en tredjedel och flytta stoppet till ingången (${fmt(o.entry ?? e.close)}).`],
    tp3: [`TP3 nådd (blankning): ${e.name}`, `Kursen har fallit till TP3 (${fmt(e.tps[2])}). Stäng resten, affären är klar.${r}`],
    stop: [`Stopp (blankning): ${e.name}`, o.hit >= 2 ? `Kursen är tillbaka på ingången efter TP2. Stäng resten.${r}` : `Stoppet (${fmt(e.stop)}) är nått. Stäng det som är kvar.${r}`],
  }[kind] : {
    tp1: [`TP1 nådd: ${e.name}`, `Kursen har nått TP1 (${fmt(e.tps[0])}). Sälj en tredjedel.`],
    tp2: [`TP2 nådd: ${e.name}`, `Kursen har nått TP2 (${fmt(e.tps[1])}). Sälj en tredjedel och flytta stoppet till köpkursen (${fmt(o.entry ?? e.close)}).`],
    tp3: [`TP3 nådd: ${e.name}`, `Kursen har nått TP3 (${fmt(e.tps[2])}). Sälj resten, affären är klar.${r}`],
    stop: [`Stopp: ${e.name}`, o.hit >= 2 ? `Kursen är tillbaka på köpkursen efter TP2. Sälj resten.${r}` : `Stoppet (${fmt(e.stop)}) är nått. Sälj det som är kvar.${r}`],
    exit: [e.kind === 'panic' ? `Säljdag: ${e.name}` : `Sälj idag: ${e.name}`, e.kind === 'panic' ? `Panikveckan från ${e.date}: säljdag ${e.exitDate}. Sälj på stängningen (före 17.30).` : `Krypto-utbrottet från ${e.date} har gått ${e.days} dagar. Sälj enligt planen.`],
    warn: [`Trolig köpsignal: ${e.name}`, `Alla krav är uppfyllda med kursen just nu (${fmt(e.close)}). Bekräftas vid stängningen 17:30, köp i så fall på öppningen imorgon.`],
  }[kind];
  if (!msg) return false;
  // Coachen: läget i strukturen (stöd, bottnar, vägen mot nästa mål), inte första raden som upprepar målet.
  // Coachen vid nått mål: synen på nästa mål och hindren (första raden upprepar bara målet).
  if (o.coach?.lines?.length > 1 && /^tp\d$/.test(kind)) msg[1] += '\n🧭 ' + o.coach.lines.slice(1).join(' ');
  return send({ topic, server, appUrl, e, title: msg[0], body: msg[1], priority: kind === 'warn' ? 'default' : 'high', tags: kind === 'stop' ? 'warning' : 'chart_with_upwards_trend' });
}

// Fritt meddelande (t.ex. månadsbytet för Månadens aktier).
export async function notifyText(title, body, { symbol = 'manadens-aktier', topic = process.env.NTFY_TOPIC, server = process.env.NTFY_URL || 'https://ntfy.sh', appUrl = process.env.APP_URL } = {}) {
  return send({ topic, server, appUrl, e: { symbol }, title, body, tags: 'calendar' });
}
