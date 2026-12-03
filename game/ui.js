/*
 * Dumpster Baby Death Match: table, overlays and input. Reads G from engine.js.
 */
const ART = D.art;
const $ = id => document.getElementById(id);
const art = (sec, id) => (ART[sec] && ART[sec][id]) || null;
const first = p => p.f ? p.f.name.split(' ')[0] : p.label;
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
let focus = null, lastRowKey = '', lastDiceKey = '', logOpen = false;

speed = 700;
try { const v = localStorage.getItem('dbdm-speed2'); if (['1300', '700', '250'].includes(v)) speed = +v; } catch (e) {}
$('speed').value = String(speed);

/* ---------- Small pieces ---------- */
function dieHtml(v, attrs = '', cls = '') {
  return `<button class="die ${cls}" type="button" ${attrs} aria-label="Die showing ${v}">${Array.from({ length: 9 }, (_, i) => `<i class="${PIPS[v].includes(i) ? 'on' : ''}"></i>`).join('')}</button>`;
}
function smallDie(v) { return `<span class="die small" aria-label="Boost die ${v}">${Array.from({ length: 9 }, (_, i) => `<i class="${PIPS[v].includes(i) ? 'on' : ''}"></i>`).join('')}</span>`; }
const cssType = t => `var(--${t.toLowerCase()})`;
function gearCard(c, { attrs = 'disabled', cls = '', i = 0 } = {}) {
  const src = art('gear', c.id), tag = attrs === 'disabled' ? 'div' : 'button';
  return `<${tag} class="gcard ${cls}" ${tag === 'button' ? 'type="button"' : ''} style="--t:${cssType(c.type)};--i:${i}" ${tag === 'button' ? attrs : ''}>
    ${src ? `<img src="${src}" alt="" loading="lazy">` : `<span class="ph">${esc(c.type)}</span>`}
    <span class="cap" title="Sells for ${c.sell} Caps">${c.sell}</span><span class="type">${esc(c.type)}</span>
    <span class="ribbon"><b>${esc(c.name)}</b><span class="stats">${c.type === 'Head' ? '' : `<span class="stat h">H${c.h}</span>`}<span class="stat d">D${c.d}</span></span></span></${tag}>`;
}
function salCard(w, cls = '') {
  const src = art('sal', w.id);
  return `<div class="gcard ${cls}" style="--t:#b9d33a">${src ? `<img src="${src}" alt="">` : `<span class="ph">Sal</span>`}
    <span class="cap" title="Worth ${w.caps} Caps">${w.caps}</span>
    <span class="ribbon"><b>${esc(w.name)}</b><span class="stats"><span class="stat d">D${w.d}</span>${w.beaten ? '<span class="stat">beaten</span>' : ''}</span></span></div>`;
}
function portrait(f, cls = 'portrait') {
  const src = art('fighters', f.id);
  return `<div class="${cls}" style="--div:${DIVC[f.div]};--back:url('${art('backs', 'fighter')}')">${src ? `<img src="${src}" alt="${esc(f.name)}">` : `<span class="ph"><span>${esc(f.name)}</span></span>`}</div>`;
}
const pic = f => art('fighters', f.id) || art('backs', 'fighter');
const skills = f => `<div class="skills"><div class="skill"><b>${f.atk}</b><span>Atk</span></div><div class="skill"><b>${f.def}</b><span>Def</span></div><div class="skill"><b>${f.tac}</b><span>Tac</span></div><div class="skill"><b>${f.cc}</b><span>Cord</span></div></div>`;

/* ---------- Title ---------- */
function showTitle() {
  $('table').hidden = true; $('title').hidden = false; $('overlay').hidden = true;
  document.querySelector('.title-bg').style.setProperty('--bg', `url('${ART.boards.table}')`);
  const ids = ['dolores-delgado', 'rommel-santos', 'mei-lin', 'manny-mancuso', 'min-ji-park', 'delroy-campbell', 'rohan-chowdhury'];
  $('lineup').innerHTML = ids.map((id, i) => `<img src="${art('fighters', id)}" alt="" style="--rot:${(i - 3) * 5}deg;--y:${Math.abs(i - 3) * 8}px">`).join('');
  let cfg = { count: 4, seats: ['human', 'bot', 'bot', 'bot', 'bot', 'bot'] };
  try { cfg = Object.assign(cfg, JSON.parse(localStorage.getItem('dbdm-setup') || '{}')); } catch (e) {}
  $('count').value = String(cfg.count);
  drawSeats(cfg);
}
function drawSeats(cfg) {
  $('seats').innerHTML = Array.from({ length: cfg.count }, (_, i) => `<div class="seatrow"><span>Seat ${i + 1}</span>
    <select data-seat="${i}" aria-label="Seat ${i + 1}"><option value="human" ${cfg.seats[i] === 'human' ? 'selected' : ''}>Human</option><option value="bot" ${cfg.seats[i] !== 'human' ? 'selected' : ''}>Bot</option></select></div>`).join('');
}
function readSetup() {
  const count = +$('count').value;
  const seats = Array.from({ length: 6 }, (_, i) => { const s = document.querySelector(`[data-seat="${i}"]`); return s ? s.value : 'bot'; });
  return { count, seats };
}
$('count').addEventListener('change', () => { const c = readSetup(); drawSeats(c); save(c); });
$('seats').addEventListener('change', () => save(readSetup()));
$('speed').addEventListener('change', e => { speed = +e.target.value; try { localStorage.setItem('dbdm-speed2', String(speed)); } catch (x) {} });
function save(c) { try { localStorage.setItem('dbdm-setup', JSON.stringify(c)); } catch (e) {} }
$('setup').addEventListener('submit', e => {
  e.preventDefault();
  const c = readSetup();
  $('title').hidden = true; $('table').hidden = false;
  focus = null; lastRowKey = ''; lastDiceKey = '';
  newGame({ count: c.count, seats: c.seats.slice(0, c.count) });
});

/* ---------- Table ---------- */
function render() {
  if (!G) return;
  if (G.prompt && G.prompt.kind === 'fighter') return drawPicker();
  if (G.over) return drawEnd();
  if (!$('overlay').dataset.busy) $('overlay').hidden = true;
  const humanNow = G.prompt && G.prompt.p && G.prompt.p.human ? G.prompt.p : null;
  if (humanNow) focus = humanNow;
  if (!focus || !focus.f) focus = G.players.find(p => p.human && p.f) || G.active || G.players[0];
  if (!focus.f) focus = G.players.find(p => p.f) || focus;
  drawTrack(); drawOpps(); drawDumpster(); drawMe(); drawLog();
}
function drawTrack() {
  $('track').innerHTML = ROUNDS.map((r, i) => `<li class="${G.round === i + 1 ? 'now' : G.round > i + 1 ? 'done' : ''}"><b>${i + 1}</b><span>${esc(r)}</span></li>`).join('');
}
function targetable(q, k) {
  const pr = G.prompt;
  if (!pr || pr.kind !== 'turn' || !['menu', 'target', 'part'].includes(pr.step) || G.round === 3) return false;
  const p = pr.p;
  if (pr.step === 'part' && G.players[pr.def] !== q) return false;
  return attackCards(p).length && canBeAttacked(p, q) && targetParts(q).includes(k);
}
function drawOpps() {
  $('opps').innerHTML = G.players.filter(p => p !== focus && p.f).map(p => {
    const slots = PARTS.map(k => {
      const c = p.cards[k], tgt = targetable(p, k);
      const src = c && art('gear', c.id);
      return `<div class="mini ${tgt ? 'target' : ''}" style="--t:${c ? cssType(c.type) : 'var(--line)'}" ${tgt ? `data-hit="${p.i}:${k}" role="button" tabindex="0" aria-label="Attack ${esc(first(p))}'s ${PL[k]}"` : ''}>
        ${c ? (src ? `<img src="${src}" alt="">` : `<span class="noart">${esc(c.type)}</span>`) + `<span class="lab"><span>${c.type === 'Head' ? '' : 'H' + c.h}</span><span>D${c.d}</span></span>` : `<span class="empty">${PL[k]}</span>`}
        <span class="lv">${'●'.repeat(p.lv[k])}</span>${p.boost && p.boost.part === k ? `<span class="bd">${smallDie(p.boost.val)}</span>` : ''}</div>`;
    }).join('');
    return `<article class="opp ${G.active === p ? 'active' : ''} ${p.out ? 'out' : ''}" style="--div:${DIVC[p.f.div]}">
      <img class="pic" src="${pic(p.f)}" alt="">
      <div class="who"><small>${esc(p.label)}</small><b>${esc(p.f.name)}</b></div>
      <div class="nums"><span>Caps <b>${p.caps}</b></span><span>Score <b>${p.out ? '–' : score(p)}</b></span>${p.trophies ? `<span>KOs <b>${p.trophies}</b></span>` : ''}</div>
      <div class="badges">${badges(p)}</div>
      <div class="mini-slots">${slots}</div></article>`;
  }).join('');
}
function badges(p) {
  return [G.players[G.start] === p && G.round ? '<span class="badge start">Start</span>' : '',
    p.attacked && !p.out && G.round !== 6 ? '<span class="badge hit">Hit</span>' : '',
    isDD(p) ? '<span class="badge dd">Diaper Down</span>' : '', p.out ? '<span class="badge rat">Rat</span>' : ''].join('');
}
function drawDumpster() {
  const sal = G.round === 3 && G.phase === 'turns';
  const box = $('dumpster');
  box.classList.toggle('sal', sal);
  box.style.setProperty('--bg', `url('${sal ? ART.boards['trash-man'] : ART.boards.dumpster}')`);
  const names = { fighters: 'Pick fighters', start: `Round ${G.round}`, cards: 'Card draft', dice: 'Dice draft', turns: sal ? 'Here comes the Trash-Man' : 'Fight!' };
  $('phase').textContent = names[G.phase] || '';
  const chip = $('event-chip');
  chip.hidden = !G.event;
  if (G.event) chip.innerHTML = `<b>${esc(G.event.name)}:</b> ${esc(G.event.effect)}`;

  const pr = G.prompt;
  let html = '';
  if (G.phase === 'cards' || (pr && pr.kind === 'card')) {
    const human = pr && pr.kind === 'card';
    const key = G.row.map(c => c.id).join();
    const fresh = key !== lastRowKey && G.row.length >= alive().length; lastRowKey = key;
    html += `<div class="row">${G.row.map((c, i) => gearCard(c, { attrs: human ? `data-rowcard="${i}" aria-label="${esc(c.name)}"` : 'disabled', cls: (human && pr.sel && pr.sel.i === i ? 'picked ' : '') + (fresh ? 'dealt' : ''), i })).join('') || '<p class="thinking">Row is empty</p>'}</div>`;
    if (human && pr.mei && !pr.sel) html += `<p class="say">Rainy Day: the top 3 cards of the deck</p><div class="row">${G.deck.slice(-3).map((c, j) => gearCard(c, { attrs: `data-deckcard="${G.deck.length - 3 + j}"`, cls: 'dealt', i: j })).join('')}</div>`;
  }
  if (G.phase === 'dice') {
    const human = pr && pr.kind === 'die';
    const key = G.dice.length + ':' + G.round;
    const fresh = G.dice.length === alive().length + 1 && key !== lastDiceKey; if (fresh) lastDiceKey = key;
    html += `<div class="tray">${G.dice.map((v, i) => dieHtml(v, human ? `data-die="${i}"` : 'disabled', (human && pr.sel === i ? 'picked ' : '') + (fresh ? 'roll' : '')).replace('class="die', `style="--i:${i}" class="die`)).join('')}</div>`;
  }
  if (sal) {
    const next = G.sal.filter(x => !x.beaten).sort((x, y) => y.d - x.d)[0];
    html += `<div class="sal-weapons">${G.sal.map(w => salCard(w, (w.beaten ? 'beaten ' : '') + (w === next ? 'next' : ''))).join('')}</div>`;
  }
  if (G.phase === 'turns' && !sal && !html) {
    html = `<p class="say" style="text-align:center;max-width:420px">${G.active ? `<b>${esc(first(G.active))}</b> is up. One action each: attack another baby for a card, or level up a body part.` : ''}</p>`;
  }
  $('play-area').innerHTML = html;
  $('prompt').innerHTML = promptHtml();
}
function drawMe() {
  const p = focus, el = $('me');
  if (!p || !p.f) { el.innerHTML = ''; return; }
  el.style.setProperty('--div', DIVC[p.f.div]);
  el.style.setProperty('--bg', `url('${ART.boards.baby}')`);
  const pr = G.prompt, pickPart = pr && pr.p === p && pr.kind === 'die' && pr.sel !== undefined;
  const lvPick = pr && pr.p === p && pr.kind === 'turn' && pr.step === 'level';
  const slots = ['head', 'torso', 'arm', 'leg'].map(k => {
    const c = p.cards[k], can = pickPart || (lvPick && canLevel(p, k));
    const attr = pickPart ? `data-diepart="${k}"` : lvPick && can ? `data-level="${k}"` : '';
    return `<div class="slot ${can ? 'pick' : ''}" ${attr ? `${attr} role="button" tabindex="0" aria-label="${pickPart ? 'Boost' : 'Level up'} ${PL[k]}"` : ''}>
      ${c ? gearCard(c) : `<div class="emptyslot">${PL[k]}</div>`}
      <div class="meta"><span>${PL[k]}</span><span class="pips" aria-label="Level ${p.lv[k]}">${'●'.repeat(p.lv[k])}${'○'.repeat(3 - p.lv[k])}</span>${p.boost && p.boost.part === k ? smallDie(p.boost.val) : ''}</div></div>`;
  }).join('');
  el.innerHTML = `<div class="me-inner">
    <div class="me-head"><span class="seat">${esc(p.label)}${p.human ? '' : ' · watching'}</span>${badges(p)}</div>
    <div class="me-top">${portrait(p.f)}
      <div><h2>${esc(p.f.name)}</h2><div class="nick">“${esc(p.f.nick)}” · ${esc(p.f.div)}</div>${skills(p.f)}
        <div class="wallet"><span>Caps <b>${p.caps}</b></span><span>Score <b>${p.out ? '–' : score(p)}</b></span><span>KOs <b>${p.trophies}</b></span></div></div></div>
    <p class="power"><b>${esc(p.f.power)}:</b> ${esc(p.f.powerText)}</p>
    <div class="slots">${slots}</div></div>`;
}
function drawLog() {
  $('log').hidden = !logOpen;
  $('log-toggle').setAttribute('aria-expanded', String(logOpen));
  if (logOpen) $('log-list').innerHTML = G.log.map(l => `<p>${l}</p>`).join('');
}

/* ---------- Prompts ---------- */
const back = () => `<button class="choice" type="button" data-back="1"><b>Back</b><span>Choose again</span></button>`;
function promptHtml() {
  const pr = G.prompt;
  if (!pr) {
    if (G.active && !G.active.human && G.phase !== 'start') return `<p class="thinking">${esc(first(G.active))} is thinking</p>`;
    return '<p class="thinking">Shuffling</p>';
  }
  const p = pr.p;
  if (pr.kind === 'card') {
    if (pr.sel !== undefined) {
      const c = pr.sel.deck !== undefined ? G.deck[pr.sel.deck] : G.row[pr.sel.i], k = TYPE_PART[c.type], old = p.cards[k];
      return `<p class="say"><b>${esc(c.name)}</b> (${c.type === 'Head' ? '' : `H${c.h} `}D${c.d})</p><div class="choices">
        <button class="choice primary" type="button" data-cardmode="place"><b>Strap it on your ${PL[k]}</b><span>${old ? `Sells ${esc(old.name)} (H${old.h ?? '–'} D${old.d}) for ${sellVal(old)}` : 'Fills an empty slot'}</span></button>
        <button class="choice" type="button" data-cardmode="sell"><b>Sell it for ${sellVal(c)} Caps</b><span>Straight to the discard pile</span></button>${back()}</div>`;
    }
    return `<p class="say"><b>${esc(who(p))}</b>, draft a card from the Dumpster. Taking a card early means taking your die late.</p>
      ${pw(p, 'mei-lin') && G.deck.length >= 3 && !pr.mei ? `<div class="choices"><button class="choice" type="button" data-mei="1"><b>Rainy Day</b><span>Look at the top 3 cards of the deck instead</span></button></div>` : ''}`;
  }
  if (pr.kind === 'die') {
    if (pr.sel === undefined) return `<p class="say"><b>${esc(who(p))}</b>, take a die. It boosts one body part in every fight this round.</p>`;
    return `<p class="say">Put your <b>${G.dice[pr.sel]}</b> on which body part? Tap a slot on your board.</p><div class="choices">${PARTS.map(k => `<button class="choice" type="button" data-diepart="${k}"><b>${PL[k]}</b><span>${p.cards[k] ? esc(p.cards[k].name) : 'empty'}</span></button>`).join('')}</div>`;
  }
  if (pr.kind === 'turn') {
    const st = pr.step;
    if (st === 'menu') {
      const canAtt = G.round === 3 ? attackCards(p).length && G.sal.some(w => !w.beaten) : attackCards(p).length && alive().some(q => canBeAttacked(p, q) && targetParts(q).length);
      const canLv = PARTS.some(k => canLevel(p, k));
      return `<p class="say"><b>${esc(who(p))}</b>, your move.${G.round !== 3 && canAtt ? ' Tap a glowing card on another baby to attack it.' : ''}</p><div class="choices">
        <button class="choice primary" type="button" data-turn="${G.round === 3 ? 'sal' : 'attack'}" ${canAtt ? '' : 'disabled'}><b>${G.round === 3 ? 'Swing at Sal' : 'Attack'}</b><span>${canAtt ? (G.round === 3 ? 'Beat his weapon for its Caps' : 'Take a card off another baby') : G.round === 3 && !G.sal.some(w => !w.beaten) ? 'Every weapon is beaten' : attackCards(p).length ? 'No one left to attack' : 'No Arm, Leg or Torso card'}</span></button>
        <button class="choice" type="button" data-turn="level" ${canLv ? '' : 'disabled'}><b>Level Up</b><span>${canLv ? 'Make a body part stronger for good' : 'Not enough Caps'}</span></button>
        <button class="choice" type="button" data-turn="pass"><b>Pass</b><span>Sit this one out</span></button></div>`;
    }
    if (st === 'target') return `<p class="say">Attack which baby? Or tap a glowing card.</p><div class="choices">${alive().filter(q => canBeAttacked(p, q) && targetParts(q).length).map(q => `<button class="choice" type="button" data-target="${q.i}"><b>${esc(q.f.name)}</b><span>${isDD(q) ? 'Diaper Down: Cord Cutter fight for a knockout' : `${PARTS.filter(k => q.cards[k]).length} cards · score ${score(q)}`}</span></button>`).join('')}${back()}</div>`;
    if (st === 'part') { const q = G.players[pr.def]; return `<p class="say">Which of ${esc(first(q))}'s body parts?</p><div class="choices">${targetParts(q).map(k => `<button class="choice" type="button" data-part="${k}"><b>${PL[k]}</b><span>${isDD(q) ? 'Bare head' : `${esc(q.cards[k].name)} · D${q.cards[k].d}`}</span></button>`).join('')}${back()}</div>`; }
    if (st === 'card') { const q = G.players[pr.def]; return `<p class="say">Hit ${esc(first(q))}'s ${isDD(q) ? 'bare head' : PL[pr.dk]} with which card?</p><div class="choices">${attackCards(p).map(k => `<button class="choice" type="button" data-with="${k}"><b>${esc(p.cards[k].name)}</b><span>${PL[k]} · H${p.cards[k].h} · level ${p.lv[k]}${boostOn(p, k) ? ` · +${boostOn(p, k)} die` : ''}</span><span class="odds">${Math.round(odds(p, k, q, pr.dk) * 100)}% to win</span></button>`).join('')}${back()}</div>`; }
    if (st === 'sal') { const w = G.sal.filter(x => !x.beaten).sort((x, y) => y.d - x.d)[0]; return `<p class="say">Sal blocks with his <b>${esc(w.name)}</b> (D${w.d}, worth ${w.caps} Caps). Swing with which card?</p><div class="choices">${attackCards(p).map(k => `<button class="choice" type="button" data-salwith="${k}"><b>${esc(p.cards[k].name)}</b><span>${PL[k]} · H${p.cards[k].h}</span><span class="odds">${Math.round(winP(sum(attackParts(p, k, null)), w.d, false) * 100)}% to win</span></button>`).join('')}${back()}</div>`; }
    if (st === 'level') return `<p class="say">Level up which body part? Tap a slot, or pick here. Level 3 unlocks in Round 4.</p><div class="choices">${PARTS.map(k => `<button class="choice" type="button" data-level="${k}" ${canLevel(p, k) ? '' : 'disabled'}><b>${PL[k]} to ${Math.min(3, p.lv[k] + 1)}</b><span>${p.lv[k] === 3 ? 'Maxed' : `${lvCost(p, k)} Caps${p.lv[k] === 2 && G.round < 4 ? ' · locked until Round 4' : ''}`}</span></button>`).join('')}${back()}</div>`;
  }
  return '';
}

/* ---------- Overlays (engine hooks) ---------- */
function overlay(html) { const o = $('overlay'); o.innerHTML = html; o.hidden = false; o.dataset.busy = '1'; }
function closeOverlay() { const o = $('overlay'); o.hidden = true; delete o.dataset.busy; o.innerHTML = ''; }
const anyHuman = () => G.players.some(p => p.human && !p.out);
function hold(ms, needClick) {
  const t = token;
  return new Promise((res, rej) => {
    let done = false;
    const finish = () => { if (done) return; done = true; document.removeEventListener('click', onClick, true); document.removeEventListener('keydown', onKey, true); t === token ? res() : rej(ABORT); };
    const onClick = e => { if (e.target.closest('#overlay [data-go]') || (!needClick && e.target.closest('#overlay'))) finish(); };
    const onKey = e => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') { e.preventDefault(); finish(); } };
    document.addEventListener('click', onClick, true); document.addEventListener('keydown', onKey, true);
    if (!needClick) setTimeout(finish, ms);
  });
}
const UI = {
  async round(n) {
    overlay(`<div class="banner"><span class="num">Round ${n} of 6</span><h2>${esc(ROUNDS[n - 1])}</h2><p>${esc({ 1: 'Draft gear, draft dice, start swinging.', 2: 'Watch for the Event.', 3: 'No draft this round. Everyone fights Sal for Caps.', 4: 'Level 3 unlocks.', 5: 'Level 3 unlocked. Two rounds left.', 6: 'No attack limit. Last chance.' }[n])}</p></div>`);
    await hold(Math.max(900, speed * 1.8), false); closeOverlay(); render();
  },
  async event(e) {
    const scene = art('events', e.id);
    overlay(`<div class="event-card"><div class="scene ${scene ? '' : 'noart'}" style="--bg:url('${scene || ART.backs.event}')"></div>
      <div class="txt"><small>Event · this round only</small><h2>${esc(e.name)}</h2><p>${esc(e.effect)}.</p>
      <div><button class="btn" type="button" data-go="1">Got it</button></div></div></div>`);
    await hold(speed * 3.2, anyHuman()); closeOverlay(); render();
  },
  async fight(f, needAck) {
    const t = token;
    if (f.cancelled) {
      overlay(`<div class="banner"><span class="num">Coo-dini</span><h2>Attack cancelled</h2><p>${esc(first(f.def))} slips away from ${esc(first(f.att))}.</p></div>`);
      await hold(speed * 2, false); closeOverlay(); render(); return;
    }
    const side = (p, cls, rows, die, extra, title, sub, imgSrc) => `<div class="fighter-side ${cls}" style="--div:${p ? DIVC[p.f.div] : '#b9d33a'};--back:url('${ART.backs.fighter}')">
      <div class="hero">${imgSrc ? `<img src="${imgSrc}" alt="">` : ''}<div class="label"><b>${esc(title)}</b><span>${esc(sub)}</span></div></div>
      <div class="breakdown"><div><span>Green d20</span><span class="dv">?</span></div>${rows.map(r => `<div class="${r[1] > 0 && /Boost|King|Rain|Cheese|Ice|Help/.test(r[0]) ? 'bonus' : ''}"><span>${esc(r[0])}</span><span>${r[1] > 0 ? '+' : ''}${r[1]}</span></div>`).join('')}
        ${extra ? `<div class="bonus"><span>Help</span><span>+${extra}</span></div>` : ''}<div class="tot"><span>Total</span><span class="tv">?</span></div></div></div>`;
    const attSub = `${PL[f.ak]} · ${f.aCard ? f.aCard.name : ''}`;
    const key = p => p && p.f.id.split('-').slice(0, p.f.id.startsWith('min-ji') ? 2 : 1).join('-');
    const brawl = f.def && (art('action', `${key(f.att)}-vs-${key(f.def)}`) || art('action', `${key(f.def)}-vs-${key(f.att)}`));
    const L = side(f.att, 'att', f.aRows, f.a, f.xa, f.att.f.name, attSub, art('action', key(f.att)) || pic(f.att.f));
    const R = f.sal ? side(null, 'def', f.dRows, f.d, 0, 'Sal “The Compactor” Rivera', f.sal.name, art('sal', f.sal.id))
      : side(f.def, 'def', f.dRows, f.d, f.xd, f.def.f.name, f.cc ? 'Cord Cutter Defense · bare head' : `${PL[f.dk]} · ${f.dCard ? f.dCard.name : ''}`, pic(f.def.f));
    overlay(`<div class="fight">${brawl ? `<div class="brawl" style="--bg:url('${brawl}')"><span>Dumpster brawl</span></div>` : ''}<div class="versus">${L}<div class="vs"><div class="d20 rolling" id="da">?</div><span class="x">VS</span><div class="d20 rolling" id="dd">?</div></div>${R}</div>
      <div class="verdict" id="verdict" hidden></div><div class="fight-actions" id="fa"></div></div>`);
    const spinUntil = Date.now() + Math.max(500, Math.min(1100, speed * 1.2));
    while (Date.now() < spinUntil) { $('da').textContent = rnd(20); $('dd').textContent = rnd(20); await new Promise(r => setTimeout(r, 60)); if (t !== token) throw ABORT; }
    const sides = document.querySelectorAll('.fighter-side');
    [[$('da'), f.a, sides[0]], [$('dd'), f.d, sides[1]]].forEach(([el, v, s]) => { el.classList.remove('rolling'); el.textContent = v; if (v === 20) el.classList.add('nat20'); if (v === 1) el.classList.add('nat1'); s.querySelector('.dv').textContent = v; });
    sides[0].querySelector('.tv').textContent = f.A; sides[1].querySelector('.tv').textContent = f.D;
    const attWon = f.won;
    sides[0].classList.add(attWon ? 'win' : 'lose'); sides[1].classList.add(attWon ? 'lose' : 'win');
    const v = $('verdict'); v.hidden = false;
    v.innerHTML = `<div>${f.result}</div>${f.notes.length ? `<div class="notes">${f.notes.map(esc).join(' · ')}</div>` : ''}`;
    if (needAck) $('fa').innerHTML = '<button class="btn" type="button" data-go="1">Continue</button>';
    await hold(speed * 2.2, needAck); closeOverlay(); render();
  },
};

function drawPicker() {
  const pr = G.prompt;
  $('table').hidden = false;
  overlay(`<div class="picker"><h2>${esc(pr.p.label)}: pick your baby</h2><p class="say">Keep one. The other goes back in the box.</p>
    <div class="fcards">${pr.offer.map((f, i) => `<button class="fcard" type="button" data-fighter="${i}" style="--div:${DIVC[f.div]};--i:${i};--back:url('${ART.backs.fighter}')">
      <div class="pic">${art('fighters', f.id) ? `<img src="${art('fighters', f.id)}" alt="">` : ''}<span class="div">${esc(f.div)}</span></div>
      <div class="info"><h3>${esc(f.name)}</h3><span class="nick">“${esc(f.nick)}” · ${esc(f.home)}</span>${skills(f)}
      <p><b>${esc(f.power)}:</b> ${esc(f.powerText)}</p><p>Starts with ${f.caps} Caps</p></div></button>`).join('')}</div></div>`);
}
function drawEnd() {
  const w = G.ranked[0];
  overlay(`<div class="end"><h2>${esc(w.f.name)} climbs out of the dumpster</h2>
    <div class="winner" style="--back:url('${ART.backs.fighter}')">${art('fighters', w.f.id) ? `<img src="${art('fighters', w.f.id)}" alt="">` : ''}</div>
    <table class="scores"><thead><tr><th>Baby</th><th>Seat</th><th class="n">Score</th><th class="n">KOs</th><th class="n">Caps</th></tr></thead><tbody>
    ${G.ranked.map((p, i) => `<tr class="${i === 0 ? 'win' : ''}"><td><img src="${pic(p.f)}" alt="">${esc(p.f.name)}</td><td>${esc(p.label)}</td><td class="n">${p.out ? 'KO' : score(p)}</td><td class="n">${p.trophies}</td><td class="n">${p.caps}</td></tr>`).join('')}</tbody></table>
    <p class="fine">Score: the level of every body part that holds a card, plus 3 per knockout. Ties go to the most Caps.</p>
    <button class="btn big" type="button" id="again">Play again</button></div>`);
  drawTrack(); drawOpps(); drawMe();
}

/* ---------- Input ---------- */
function onPick(t) {
  if (t.id === 'again') { token++; G = null; closeOverlay(); showTitle(); return; }
  if (!G || !G.prompt) return;
  const pr = G.prompt, d = t.dataset;
  if (d.fighter !== undefined) { closeOverlay(); return answer(pr.offer[+d.fighter]); }
  if (pr.kind === 'card') {
    if (d.rowcard !== undefined) { pr.sel = { i: +d.rowcard }; return render(); }
    if (d.deckcard !== undefined) { pr.sel = { deck: +d.deckcard }; return render(); }
    if (d.mei) { pr.mei = true; return render(); }
    if (d.back) { pr.sel = undefined; return render(); }
    if (d.cardmode) return answer(Object.assign({}, pr.sel, { mode: d.cardmode }));
  }
  if (pr.kind === 'die') {
    if (d.die !== undefined) { pr.sel = +d.die; return render(); }
    if (d.diepart && pr.sel !== undefined) return answer({ i: pr.sel, part: d.diepart });
  }
  if (pr.kind === 'turn') {
    if (d.back) { pr.step = 'menu'; return render(); }
    if (d.turn === 'pass') return answer({ type: 'pass' });
    if (d.turn === 'level') { pr.step = 'level'; return render(); }
    if (d.turn === 'attack') { pr.step = 'target'; return render(); }
    if (d.turn === 'sal') { pr.step = 'sal'; return render(); }
    if (d.hit) { const [i, k] = d.hit.split(':'); pr.def = +i; pr.dk = k; pr.step = 'card'; return render(); }
    if (d.target !== undefined) { pr.def = +d.target; const parts = targetParts(G.players[pr.def]); if (parts.length === 1) { pr.dk = parts[0]; pr.step = 'card'; } else pr.step = 'part'; return render(); }
    if (d.part) { pr.dk = d.part; pr.step = 'card'; return render(); }
    if (d.with) return answer({ type: 'attack', ak: d.with, def: G.players[pr.def], dk: pr.dk });
    if (d.salwith) return answer({ type: 'sal', ak: d.salwith });
    if (d.level && canLevel(pr.p, d.level)) return answer({ type: 'level', k: d.level });
  }
}
document.addEventListener('click', e => {
  const t = e.target.closest('[data-hit], [data-diepart], [data-level], [data-fighter]') || e.target.closest('button');
  if (!t || t.disabled) return;
  if (t.id === 'log-toggle') { logOpen = !logOpen; return drawLog(); }
  if (t.id === 'quit') { if (confirm('Quit this game?')) { token++; if (pending) { const p = pending; pending = null; p.rej(ABORT); } G = null; closeOverlay(); showTitle(); } return; }
  onPick(t);
});
document.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role="button"]')) { e.preventDefault(); onPick(e.target); }
});

showTitle();
