/*
 * Dumpster Baby Death Match: rules engine (rulebook v4).
 * Game state lives in G. The engine calls render(), ask() and the UI.* hooks defined in ui.js,
 * and waits on them, so the same rules run for humans (pass-and-play) and bots.
 * Ported from the browser prototype in SITECRAFT-PRODUCT (tools/dbdm-game.template.html).
 */
const D = window.DBDM;
const PARTS = ['head', 'torso', 'arm', 'leg'];
const PL = { head: 'Head', torso: 'Torso', arm: 'Arm', leg: 'Leg' };
const TYPE_PART = { Arm: 'arm', Leg: 'leg', Torso: 'torso', Head: 'head' };
const CHEAP = { Bottleweight: ['arm'], 'Heavy Load': ['torso', 'head'], Diaperweight: ['leg'] };
const TRIM = { Arm: '#ff8a1f', Leg: '#7ee03a', Torso: '#b8672f', Head: '#5b86b5' };
const DIVC = { Bottleweight: '#ff5a2a', 'Heavy Load': '#2e9e86', Diaperweight: '#9b5cff' };
const ROUNDS = ['Dirty Diaper Fighting', 'Dirty Diaper Fighting', 'Here Comes the Trash-Man!', 'The Lid Comes Down', 'The Lid Comes Down', 'Garbage Day'];
const ABORT = { abort: true };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const rnd = n => Math.floor(Math.random() * n) + 1;
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

let G = null, pending = null, token = 0;
let speed = 650;
try { const v = localStorage.getItem('dbdm-speed'); if (['1300', '650', '200'].includes(v)) speed = +v; } catch (e) {}

/* ---------- Flow helpers: every wait checks the game wasn't replaced ---------- */
async function wait(ms) { const t = token; await new Promise(r => setTimeout(r, ms)); if (t !== token) throw ABORT; }
function ask(kind, data) {
  return new Promise((res, rej) => { pending = { res, rej }; G.prompt = Object.assign({ kind }, data); render(); });
}
function answer(v) { if (!pending) return; const p = pending; pending = null; G.prompt = null; p.res(v); }
function log(html) { G.log.unshift(html); if (G.log.length > 200) G.log.pop(); }

/* ---------- State helpers ---------- */
const alive = () => G.players.filter(p => !p.out);
const rats = () => G.players.filter(p => p.out);
const hasCards = p => PARTS.some(k => p.cards[k]);
const isDD = p => !p.out && !hasCards(p);
const nm = p => `<b>${esc(p.f ? p.f.name.split(' ')[0] : p.label)}</b>`;
const who = p => p.human ? `${esc(p.label)} (${esc(p.f.name.split(' ')[0])})` : esc(p.f.name.split(' ')[0]);
const cv = c => c ? (c.h || 0) + c.d : 0;
const ev = id => G.event && G.event.id === id;
const pw = (p, id) => p && !p.out && p.f.id === id;
function orderFrom(start) { const n = G.players.length, out = []; for (let k = 0; k < n; k++) { const p = G.players[(start + k) % n]; if (!p.out) out.push(p); } return out; }
function drawCard() {
  if (!G.deck.length) { if (!G.discard.length) return null; G.deck = shuffle(G.discard); G.discard = []; log('The deck ran out, so the discard pile was shuffled into a new one.'); }
  return G.deck.pop();
}
const sellVal = c => c.sell * (ev('recycling-day') ? 2 : 1);
function sell(p, c) { const v = sellVal(c); p.caps += v; G.discard.push(c); return v; }
function place(p, c) { const k = TYPE_PART[c.type], old = p.cards[k]; let got = 0; if (old) got = sell(p, old); p.cards[k] = c; return { old, got }; }
function autoTake(p, c) {
  const k = TYPE_PART[c.type], old = p.cards[k];
  if (!old || cv(c) > cv(old) || (cv(c) === cv(old) && c.sell > old.sell)) { place(p, c); return old ? `swaps it in for ${esc(old.name)}` : 'straps it on'; }
  return `sells it for ${sell(p, c)} Caps`;
}
function score(p) { return PARTS.reduce((s, k) => s + (p.cards[k] ? p.lv[k] : 0), 0) + 3 * p.trophies; }
function winP(a, d, attTies) { let w = 0; for (let x = 1; x <= 20; x++) for (let y = 1; y <= 20; y++) { const A = x + a, B = y + d; if (A > B || (attTies && A === B)) w++; } return w / 400; }
const boostOn = (p, k) => p.boost && p.boost.part === k ? p.boost.val : 0;
const powersOn = def => !(def && pw(def, 'awa-diop'));

/* ---------- Combat numbers ---------- */
function attackParts(att, ak, def) {
  const c = att.cards[ak], rows = [['Card H', c.h || 0], ['Level', att.lv[ak]], ['Attack skill', att.f.atk]];
  if (boostOn(att, ak)) rows.push(['Boost die', boostOn(att, ak)]);
  if (ev('rat-king')) rows.push(['Rat King', 1]);
  if (powersOn(def) && pw(att, 'dolores-delgado') && c.type === 'Arm') rows.push(['Extra Cheese', 1]);
  if (def && pw(def, 'chidi-okafor') && !isDD(def) && def._dk === 'torso') rows.push(['Pine Needles', -1]);
  return rows;
}
function defenseParts(def, dk) {
  if (isDD(def)) {
    const rows = [['3 × Cord Cutter', 3 * def.f.cc], ['Head level', def.lv.head]];
    if (boostOn(def, 'head')) rows.push(['Boost die', boostOn(def, 'head')]);
    if (ev('acid-rain')) rows.push(['Acid Rain', 1]);
    return rows;
  }
  const c = def.cards[dk], rows = [['Card D', c.d], ['Level', def.lv[dk]], ['Defense skill', def.f.def]];
  if (boostOn(def, dk)) rows.push(['Boost die', boostOn(def, dk)]);
  if (ev('acid-rain')) rows.push(['Acid Rain', 1]);
  if (pw(def, 'jean-luc-pierre') && c.type === 'Leg') rows.push(['Packed Ice', 1]);
  return rows;
}
const sum = rows => rows.reduce((s, r) => s + r[1], 0);
function odds(att, ak, def, dk) {
  def._dk = dk;
  const A = sum(attackParts(att, ak, def)), Dv = sum(defenseParts(def, dk));
  return winP(A, Dv, powersOn(def) && pw(att, 'nikos-papadakis'));
}
function canBeAttacked(att, def) { if (def === att || def.out) return false; if (G.round === 6 || !def.attacked) return true; return pw(att, 'valeria-hernandez'); }
function targetParts(def) {
  if (isDD(def)) return ['head'];
  const body = ['arm', 'leg', 'torso'].filter(k => def.cards[k]);
  return body.length ? body : (def.cards.head ? ['head'] : []);
}
const attackCards = att => ['arm', 'leg', 'torso'].filter(k => att.cards[k]);
function lvCost(p, k) { let c = p.lv[k] === 1 ? 3 : 6; if (CHEAP[p.f.div].includes(k)) c -= 1; if (ev('construction-noise')) c += 1; return c; }
function canLevel(p, k) { return p.lv[k] < 3 && !(p.lv[k] === 2 && G.round < 4) && p.caps >= lvCost(p, k); }

/* ---------- Setup ---------- */
function newGame(cfg) {
  token++;
  if (pending) { const p = pending; pending = null; p.rej(ABORT); }
  const humans = cfg.seats.filter(s => s === 'human').length;
  G = {
    cfg, round: 0, start: 0, phase: 'setup', players: cfg.seats.map((s, i) => ({
      i, human: s === 'human', label: s === 'human' ? (humans > 1 ? `Player ${i + 1}` : 'You') : `Bot ${i + 1}`,
      f: null, caps: 0, lv: { head: 1, torso: 1, arm: 1, leg: 1 }, cards: { head: null, torso: null, arm: null, leg: null },
      boost: null, attacked: false, out: false, trophies: 0, once: {}, rnd: {} })),
    deck: shuffle(D.gear.map(c => Object.assign({}, c))), discard: [], events: shuffle(D.events.slice()), event: null,
    sal: shuffle(D.sal.map(w => Object.assign({ beaten: false }, w))).slice(0, 3),
    row: [], dice: [], active: null, fight: null, log: [], prompt: null, over: false,
  };
  play().catch(e => { if (e !== ABORT) { console.error(e); log('Something went wrong. Start a new game.'); render(); } });
}

async function play() {
  const t = token;
  G.phase = 'fighters';
  const pool = shuffle(D.fighters.slice());
  for (const p of G.players) {
    const offer = [pool.pop(), pool.pop()];
    G.active = p;
    let pick;
    if (p.human) pick = await ask('fighter', { p, offer });
    else { pick = offer.sort((a, b) => (b.atk + b.def) - (a.atk + a.def) + (Math.random() - .5))[0]; }
    p.f = pick; p.caps = pick.caps;
    log(`${esc(p.label)} picks ${nm(p)} “${esc(pick.nick)}”.`);
  }
  for (const p of G.players) {
    const dealt = [drawCard(), drawCard(), drawCard()];
    dealt.forEach(c => { const k = TYPE_PART[c.type]; if (!p.cards[k]) p.cards[k] = c; else if (cv(c) > cv(p.cards[k])) { sell(p, p.cards[k]); p.cards[k] = c; } else sell(p, c); });
  }
  G.start = Math.floor(Math.random() * G.players.length);
  log(`${nm(G.players[G.start])} wins the green die roll and starts.`);
  for (G.round = 1; G.round <= 6; G.round++) {
    if (alive().length <= 1) break;
    await startRound();
    if (G.round !== 3) await cardDraft();
    await diceDraft();
    await turns();
    G.players.forEach(p => { p.boost = null; });
    G.event = null; G.row = []; G.dice = [];
    if (t !== token) return;
  }
  finish();
}

async function startRound() {
  G.phase = 'start';
  if (G.round > 1) { do { G.start = (G.start + 1) % G.players.length; } while (G.players[G.start].out); }
  G.players.forEach(p => { p.attacked = false; p.rnd = {}; });
  log(`<b>Round ${G.round}: ${esc(ROUNDS[G.round - 1])}.</b> ${nm(G.players[G.start])} starts.`);
  if ([2, 4, 5].includes(G.round) && G.events.length) {
    G.event = G.events.pop();
    log(`Event: <b>${esc(G.event.name)}</b>. ${esc(G.event.effect)}.`);
    const a = alive();
    if (ev('raccoon-raid')) a.forEach(p => { p.caps = Math.max(0, p.caps - 1); });
    if (ev('block-party')) a.forEach(p => { p.caps += 2; });
    if (ev('rent-day')) a.forEach(p => { p.caps = Math.max(0, p.caps - 2); });
    if (ev('stray-cat')) { const n = p => PARTS.filter(k => p.cards[k]).length, min = Math.min(...a.map(n)); a.filter(p => n(p) === min).forEach(p => { p.caps += 3; log(`${nm(p)} gets 3 Caps from the stray cat.`); }); }
  }
  if (G.round > 1 && !ev('garbage-strike')) alive().forEach(p => { p.caps += p.f.tac; });
  render();
  await UI.round(G.round);
  if (G.event) await UI.event(G.event);
}

/* ---------- The draft ---------- */
function cardValueFor(p, c) {
  const k = TYPE_PART[c.type], old = p.cards[k];
  const keep = cv(c) - cv(old) + (old ? sellVal(old) * 0.3 : 2.5);
  return { place: keep, sell: sellVal(c) * 0.6 };
}
async function cardDraft() {
  G.phase = 'cards';
  const n = alive().length + 1 + (ev('early-pickup') ? 3 : 0);
  G.row = []; for (let i = 0; i < n; i++) { const c = drawCard(); if (c) G.row.push(c); }
  for (const p of orderFrom(G.start)) {
    if (!G.row.length) break;
    G.active = p; render();
    let choice;
    if (p.human) choice = await ask('card', { p });
    else {
      await wait(speed);
      let best = null;
      G.row.forEach((c, i) => { const v = cardValueFor(p, c); const s = Math.max(v.place, v.sell); if (!best || s > best.s) best = { i, s, mode: v.place >= v.sell && v.place > 0 ? 'place' : 'sell' }; });
      if (pw(p, 'mei-lin') && G.deck.length >= 3) {
        const top = G.deck.slice(-3);
        top.forEach((c, j) => { const v = cardValueFor(p, c); const s = Math.max(v.place, v.sell); if (s > best.s + 0.5) best = { deck: G.deck.length - 3 + j, s, mode: v.place >= v.sell && v.place > 0 ? 'place' : 'sell' }; });
      }
      choice = best;
    }
    let c;
    if (choice.deck !== undefined) { c = G.deck.splice(choice.deck, 1)[0]; log(`${nm(p)} uses <b>Rainy Day</b> and digs ${esc(c.name)} out of the deck.`); }
    else c = G.row.splice(choice.i, 1)[0];
    if (choice.mode === 'place') { const r = place(p, c); log(`${nm(p)} drafts ${esc(c.name)} (${c.type}, H${c.h ?? '–'} D${c.d})${r.old ? ` and sells ${esc(r.old.name)} for ${r.got}` : ''}.`); }
    else log(`${nm(p)} drafts ${esc(c.name)} and sells it for ${sell(p, c)} Caps.`);
    render();
  }
  G.discard.push(...G.row); G.row = [];
}
function botDiePart(p) {
  if (isDD(p)) return 'head';
  const atk = attackCards(p).sort((a, b) => ((p.cards[b].h || 0) + p.lv[b]) - ((p.cards[a].h || 0) + p.lv[a]))[0];
  const defs = targetParts(p).sort((a, b) => cv(p.cards[b]) - cv(p.cards[a]));
  if (G.round === 3) return atk || 'head';
  return p.f.atk >= p.f.def && atk ? atk : (defs[0] || atk || 'head');
}
async function diceDraft() {
  G.phase = 'dice';
  const n = alive().length + 1;
  G.dice = Array.from({ length: n }, () => rnd(6));
  if (ev('heat-wave')) { G.dice = G.dice.map(v => v === 1 ? rnd(6) : v); log('Heat Wave: every 1 in the dice draft is re-rolled.'); }
  log(`Dice draft: ${G.dice.join(', ')}.`);
  render();
  for (const p of orderFrom(G.start).reverse()) {
    if (!G.dice.length) break;
    G.active = p; render();
    let choice;
    if (p.human) choice = await ask('die', { p });
    else { await wait(speed); const i = G.dice.indexOf(Math.max(...G.dice)); choice = { i, part: botDiePart(p) }; }
    const val = G.dice.splice(choice.i, 1)[0];
    p.boost = { part: choice.part, val };
    log(`${nm(p)} takes a ${val} and boosts their ${PL[choice.part]}.`);
    render();
  }
  G.dice = [];
}

/* ---------- Turns ---------- */
function bestLevel(p) {
  let best = null;
  PARTS.forEach(k => { if (!canLevel(p, k)) return; const v = (p.cards[k] ? 2.4 + cv(p.cards[k]) / 6 : 1) + p.caps / 14 + (G.round >= 5 && p.cards[k] ? 1 : 0); if (!best || v > best.v) best = { type: 'level', k, v }; });
  return best;
}
function leading(p) { const s = score(p); return alive().every(q => q === p || score(q) <= s); }
function botTurn(p) {
  if (G.round === 3) {
    const w = G.sal.filter(x => !x.beaten).sort((x, y) => y.d - x.d)[0];
    const ak = attackCards(p).sort((a, b) => sum(attackParts(p, b, null)) - sum(attackParts(p, a, null)))[0];
    if (w && ak) { const pr = winP(sum(attackParts(p, ak, null)), w.d, false); if (pr * w.caps - (1 - pr) > 0.3) return { type: 'sal', ak }; }
    return bestLevel(p) || { type: 'pass' };
  }
  let best = null;
  alive().forEach(def => {
    if (!canBeAttacked(p, def)) return;
    if (pw(def, 'rohan-chowdhury') && !def.once.coo && isDD(def)) return;
    targetParts(def).forEach(dk => attackCards(p).forEach(ak => {
      const pr = odds(p, ak, def, dk);
      const gain = isDD(def) ? 9 : cv(def.cards[dk]) + 1.5 + (leading(def) ? 1 : 0);
      const e = pr * gain - (1 - pr) * 1.2;
      if (!best || e > best.ev) best = { type: 'attack', ak, def, dk, ev: e, pr };
    }));
  });
  const lv = bestLevel(p);
  if (best && best.ev >= Math.max(1.2, lv ? lv.v * 0.75 : 0)) return best;
  if (lv) return lv;
  if (best && best.pr >= 0.3) return best;
  return { type: 'pass' };
}
async function spinCycle(p) {
  if (!pw(p, 'luis-ortiz') || p.once.spin) return;
  let best = null;
  PARTS.forEach(k => { const mine = p.cards[k]; if (!mine) return; alive().forEach(q => { if (q === p || !q.cards[k]) return; const g = cv(q.cards[k]) - cv(mine); if (g >= 3 && (!best || g > best.g)) best = { k, q, g }; }); });
  if (!best) return;
  p.once.spin = true;
  const mine = p.cards[best.k]; p.cards[best.k] = best.q.cards[best.k]; best.q.cards[best.k] = mine;
  log(`${nm(p)} uses <b>Spin Cycle</b>: swaps ${esc(mine.name)} for ${nm(best.q)}'s ${esc(p.cards[best.k].name)}.`);
  render(); await wait(speed);
}
async function turns() {
  G.phase = 'turns';
  for (const p of orderFrom(G.start)) {
    if (p.out) continue;
    if (alive().length <= 1) return;
    G.active = p; render();
    await spinCycle(p);
    let act;
    if (p.human) act = await ask('turn', { p, step: 'menu' });
    else { await wait(speed); act = botTurn(p); }
    if (act.type === 'level') { const c = lvCost(p, act.k); p.caps -= c; p.lv[act.k]++; log(`${nm(p)} pays ${c} Caps and levels their ${PL[act.k]} to ${p.lv[act.k]}.`); render(); }
    else if (act.type === 'attack') await fight(p, act.ak, act.def, act.dk);
    else if (act.type === 'sal') await fightSal(p, act.ak);
    else { log(`${nm(p)} passes.`); render(); }
  }
}

/* ---------- Fights ---------- */
async function showFight(f) {
  const t0 = token;
  G.fight = f; render();
  await UI.fight(f, !!(f.att.human || (f.def && f.def.human)));
  if (t0 !== token) throw ABORT;
}
function bestDefPart(def, not) {
  return ['arm', 'leg', 'torso'].filter(k => def.cards[k] && k !== not).sort((a, b) => sum(defenseParts(def, b)) - sum(defenseParts(def, a)))[0];
}
async function fight(att, ak, def, dk) {
  def.attacked = true;
  if (pw(def, 'rohan-chowdhury') && !def.once.coo && (isDD(def) || cv(def.cards[dk]) >= Math.max(...PARTS.map(k => cv(def.cards[k]))))) {
    def.once.coo = true;
    log(`${nm(att)} goes for ${nm(def)}, but <b>Coo-dini</b>: the attack is cancelled.`);
    return showFight({ att, def, cancelled: true });
  }
  if (!isDD(def) && pw(def, 'oksana-shevchenko') && !def.rnd.stoop) {
    const alt = bestDefPart(def, dk);
    if (alt && sum(defenseParts(def, alt)) > sum(defenseParts(def, dk))) { def.rnd.stoop = true; log(`${nm(def)} uses <b>Left on the Stoop</b> and moves the attack to her ${PL[alt]}.`); dk = alt; }
  }
  const cc = isDD(def);
  def._dk = dk;
  const aRows = attackParts(att, ak, def), dRows = defenseParts(def, dk);
  const A = sum(aRows), Dv = sum(dRows);
  const apOn = powersOn(def), ties = apOn && pw(att, 'nikos-papadakis');
  let a = rnd(20), d = rnd(20), xa = 0, xd = 0;
  const notes = [];
  const attWins = () => (a + A + xa) > (d + Dv + xd) || (ties && (a + A + xa) === (d + Dv + xd));
  if (!attWins() && apOn && pw(att, 'bertha-kowalski') && !att.rnd.bertha && a <= 10) { att.rnd.bertha = true; const o = a; a = rnd(20); notes.push(`Bertha re-rolls her ${o} into a ${a} (Everything On It)`); }
  if (attWins() && pw(def, 'bertha-kowalski') && !def.rnd.bertha && d <= 10) { def.rnd.bertha = true; const o = d; d = rnd(20); notes.push(`Bertha re-rolls her ${o} into a ${d} (Everything On It)`); }
  if (!attWins() && apOn && pw(att, 'rommel-santos') && !att.rnd.rommel && d >= 11) { att.rnd.rommel = true; const o = d; d = rnd(20); notes.push(`Rommel makes the defender re-roll their ${o}: ${d} (Bad Reception)`); }
  if (attWins() && pw(def, 'rommel-santos') && !def.rnd.rommel && a >= 11) { def.rnd.rommel = true; const o = a; a = rnd(20); notes.push(`Rommel makes the attacker re-roll their ${o}: ${a} (Bad Reception)`); }
  if (!attWins() && apOn && pw(att, 'delroy-campbell') && !att.once.blast) { xa += 4; if (attWins()) { att.once.blast = true; notes.push('Delroy lets off Full Blast: +4'); } else xa -= 4; }
  if (attWins() && !cc && pw(def, 'manny-mancuso') && !def.rnd.vent) { xd += 2; if (!attWins()) { def.rnd.vent = true; notes.push('Manny uses Steam Vent: +2'); } else xd -= 2; }
  if (G.round !== 3 && !ev('rat-nap')) {
    for (const r of rats()) {
      if (r.rnd.rat) continue;
      const helpAtt = !attWins();
      if (helpAtt && pw(def, 'dmitri-volkov')) continue;
      if (!helpAtt && pw(att, 'dmitri-volkov')) continue;
      if (helpAtt) xa += 2; else xd += 2;
      if (attWins() === helpAtt) { r.rnd.rat = true; notes.push(`${r.f.name.split(' ')[0]} the Dumpster Rat adds +2 for the ${helpAtt ? 'attacker' : 'defender'}`); break; }
      if (helpAtt) xa -= 2; else xd -= 2;
    }
  }
  let won = attWins();
  if (cc && won && pw(def, 'min-ji-park') && !def.once.nine) { def.once.nine = true; won = false; notes.push('Min-ji uses Nine Lives and wins the Cord Cutter Defense anyway'); }
  const margin = (a + A + xa) - (d + Dv + xd);
  const f = { aCard: att.cards[ak], dCard: cc ? null : def.cards[dk], att, def, ak, dk, cc, a, d, aRows, dRows, xa, xd, A: a + A + xa, D: d + Dv + xd, won, notes };
  let result;
  if (cc) {
    if (won) {
      PARTS.forEach(k => { if (def.cards[k]) { G.discard.push(def.cards[k]); def.cards[k] = null; } });
      def.caps = 0; def.out = true; def.boost = null; att.trophies++;
      result = `${nm(att)} knocks out ${nm(def)}! “${esc(att.f.ko)}” ${nm(def)} becomes a Dumpster Rat.`;
    } else {
      const c = drawCard();
      if (c) place(def, c);
      result = `${nm(def)} survives the Cord Cutter Defense${c ? ` and takes ${esc(c.name)} off the deck` : ''}.`;
    }
  } else if (won) {
    const c = def.cards[dk];
    if (pw(def, 'yasmin-al-haddad') && !def.once.patch && cv(c) >= 3) { def.once.patch = true; result = `${nm(att)} wins, but ${nm(def)} uses <b>Patch Job</b> and keeps ${esc(c.name)}.`; }
    else if (pw(def, 'ravi-persaud') && margin <= 2) { result = `${nm(att)} wins by ${margin}, but ${nm(def)} is <b>Slippery</b> and keeps ${esc(c.name)}.`; }
    else {
      def.cards[dk] = null;
      result = `${nm(att)} takes ${esc(c.name)} from ${nm(def)} and ${autoTake(att, c)}.`;
      if (apOn && pw(att, 'kwame-mensah') && def.caps > 0) { def.caps--; att.caps++; result += ' Pipe Down: +1 Cap.'; }
    }
  } else {
    let pay = Math.min(att.caps, 1); att.caps -= pay; def.caps += pay;
    if (pw(def, 'seamus-byrne') && att.caps > 0) { att.caps--; def.caps++; pay++; }
    result = `${nm(def)} holds off ${nm(att)}${pay ? ` and collects ${pay} Cap${pay > 1 ? 's' : ''}` : ''}.`;
  }
  f.result = result;
  log(`${nm(att)} attacks ${nm(def)}'s ${cc ? 'bare head (Cord Cutter)' : PL[dk]}: ${f.A} vs ${f.D}. ${result}`);
  await showFight(f);
}
async function fightSal(att, ak) {
  const w = G.sal.filter(x => !x.beaten).sort((x, y) => y.d - x.d)[0];
  const aRows = attackParts(att, ak, null), A = sum(aRows);
  let a = rnd(20), s = rnd(20), xa = 0; const notes = [];
  const wins = () => a + A + xa > s + w.d;
  if (!wins() && pw(att, 'bertha-kowalski') && !att.rnd.bertha && a <= 10) { att.rnd.bertha = true; const o = a; a = rnd(20); notes.push(`Bertha re-rolls her ${o} into a ${a}`); }
  if (!wins() && pw(att, 'rommel-santos') && !att.rnd.rommel && s >= 11) { att.rnd.rommel = true; const o = s; s = rnd(20); notes.push(`Rommel makes Sal re-roll his ${o}: ${s}`); }
  if (!wins() && pw(att, 'delroy-campbell') && !att.once.blast) { xa += 4; if (wins()) { att.once.blast = true; notes.push('Delroy lets off Full Blast: +4'); } else xa -= 4; }
  const won = wins();
  let result;
  if (won) { w.beaten = true; att.caps += w.caps; result = `${nm(att)} beats Sal's ${esc(w.name)} and collects ${w.caps} Caps.`; }
  else { const pay = Math.min(1, att.caps); att.caps -= pay; result = `Sal's ${esc(w.name)} sends ${nm(att)} flying${pay ? ': 1 Cap to the bank' : ''}.`; }
  log(`${nm(att)} swings at Sal: ${a + A + xa} vs ${s + w.d}. ${result}`);
  await showFight({ aCard: att.cards[ak], att, def: null, sal: w, ak, a, d: s, aRows, dRows: [['Weapon D', w.d]], xa, xd: 0, A: a + A + xa, D: s + w.d, won, notes, result });
}

function finish() {
  G.phase = 'over'; G.over = true; G.active = null;
  const ranked = G.players.slice().sort((p, q) => (p.out - q.out) || (score(q) - score(p)) || (q.caps - p.caps));
  G.ranked = ranked;
  const w = ranked[0];
  log(`<b>Game over.</b> ${nm(w)} climbs over the rim and reaches Firehouse No. 9.`);
  render();
}

