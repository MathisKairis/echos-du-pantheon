'use strict';
/* Échos du Panthéon — moteur du jeu. Rendu DOM, sprites pixel art dans assets/sprites/. */
(() => {
  const app = document.getElementById('app');
  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const shuffle = arr => { for (let i = arr.length - 1; i > 0; i--) { const j = rnd(0, i); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------------------------------------------------------------- Sprites (fallback si le PNG manque)
  const spr = (id, cls = '') =>
    `<img class="spr ${cls}" src="assets/sprites/${id}.png" alt="" data-id="${id}" onerror="window.sprFail(this)">`;
  window.sprFail = img => {
    const id = img.dataset.id, d = document.createElement('div');
    let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 360;
    d.className = img.className + ' spr-ph';
    d.style.setProperty('--h', h);
    d.textContent = id[0].toUpperCase();
    img.replaceWith(d);
  };

  // ---------------------------------------------------------------- Méta-progression (localStorage)
  const META_KEY = 'edp-meta-v1';
  const loadMeta = () => {
    try { return Object.assign({ shards: 0, earned: 0, runs: 0, wins: 0, bless: {} }, JSON.parse(localStorage.getItem(META_KEY))); }
    catch { return { shards: 0, earned: 0, runs: 0, wins: 0, bless: {} }; }
  };
  let meta = loadMeta();
  const saveMeta = () => { try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch { /* stockage indisponible */ } };
  const unlocked = id => meta.earned >= CHARACTERS[id].unlock;

  // ---------------------------------------------------------------- Cartes
  let uidSeq = 1;
  const mkCard = (id, up = false) => ({ id, up, uid: uidSeq++ });
  const cdef = c => CARDS[c.id];
  const cval = c => (c.up ? cdef(c).vu : cdef(c).v);
  const ccost = c => (c.up && cdef(c).costU != null ? cdef(c).costU : cdef(c).cost);
  const cname = c => cdef(c).name + (c.up ? '+' : '');
  const cardHtml = (c, extra = '') => {
    const d = cdef(c);
    return `<div class="card ${d.type} r-${d.rarity} ${c.up ? 'up' : ''} ${extra}" data-uid="${c.uid}">
      <div class="cost">${ccost(c)}</div>
      <div class="cname">${esc(cname(c))}</div>
      <div class="cart">${spr('card_' + c.id, 'cardart')}</div>
      <div class="ctype">${d.type}</div>
      <div class="cdesc">${esc(d.desc(cval(c)))}</div>
    </div>`;
  };
  const poolFor = (charId, rarity) => Object.keys(CARDS).filter(k => CARDS[k].pool === charId && CARDS[k].rarity !== 'base' && (!rarity || CARDS[k].rarity === rarity));
  const rollCards = (n, rareChance) => {
    const out = new Set();
    let guard = 0;
    while (out.size < n && guard++ < 100) {
      const pool = poolFor(run.char, Math.random() < rareChance ? 'rare' : 'commune');
      out.add(pick(pool));
    }
    return [...out].map(id => mkCard(id));
  };

  // ---------------------------------------------------------------- Run
  let run = null;
  const hasRelic = id => run.relics.includes(id);
  const addRelic = id => { run.relics.push(id); RELICS[id].onPick?.(run); };
  const randomRelic = () => {
    const pool = Object.keys(RELICS).filter(k => !RELICS[k].starter && !run.relics.includes(k));
    return pool.length ? pick(pool) : null;
  };

  function newRun(charId) {
    const ch = CHARACTERS[charId];
    const maxHp = ch.hp + 4 * (meta.bless.vigueur || 0);
    run = { char: charId, maxHp, hp: maxHp, gold: 99 + 25 * (meta.bless.tresor || 0), deck: ch.deck.map(id => mkCard(id)),
      relics: [], floor: -1, node: null, map: genMap(), elites: 0, kills: 0 };
    addRelic(ch.relic);
    if (meta.bless.faveur) addRelic(randomRelic());
    meta.runs++; saveMeta();
    showMap();
  }

  // ---------------------------------------------------------------- Carte à embranchements
  const FLOORS = 8; // + boss
  function genMap() {
    const floors = [];
    for (let f = 0; f < FLOORS; f++) {
      const n = f === 0 ? 3 : rnd(3, 4);
      floors.push(Array.from({ length: n }, (_, i) => ({ f, i, n, type: nodeType(f), next: [] })));
    }
    floors.push([{ f: FLOORS, i: 0, n: 1, type: 'boss', next: [] }]);
    for (let f = 0; f < FLOORS; f++) {
      const cur = floors[f], nxt = floors[f + 1];
      cur.forEach((node, i) => {
        const j = nxt.length === 1 ? 0 : Math.round(i * (nxt.length - 1) / (cur.length - 1));
        node.next.push(j);
        if (Math.random() < 0.4 && nxt.length > 1) {
          const k = Math.min(nxt.length - 1, Math.max(0, j + (Math.random() < 0.5 ? -1 : 1)));
          if (!node.next.includes(k)) node.next.push(k);
        }
      });
      nxt.forEach((_, j) => {
        if (!cur.some(n => n.next.includes(j))) {
          const near = cur.reduce((b, n) => Math.abs(n.i / Math.max(1, cur.length - 1) - j / Math.max(1, nxt.length - 1)) <
            Math.abs(b.i / Math.max(1, cur.length - 1) - j / Math.max(1, nxt.length - 1)) ? n : b);
          near.next.push(j);
        }
      });
    }
    return floors;
  }
  function nodeType(f) {
    if (f === 0) return 'combat';
    if (f === 4) return 'tresor';
    if (f === FLOORS - 1) return 'repos';
    const w = [['combat', 45], ['event', 22], ['shop', 11], ...(f >= 2 ? [['elite', 13], ['repos', 9]] : [])];
    let r = Math.random() * w.reduce((s, x) => s + x[1], 0);
    for (const [t, p] of w) { if ((r -= p) < 0) return t; }
    return 'combat';
  }
  const NODE = {
    combat: { icon: '⚔', label: 'Combat' }, elite: { icon: '☠', label: 'Élite' }, repos: { icon: '🔥', label: 'Autel (repos)' },
    shop: { icon: '⚖', label: 'Marchand' }, event: { icon: '?', label: 'Oracle' }, tresor: { icon: '◈', label: 'Trésor' }, boss: { icon: '♛', label: 'Boss' },
  };

  function hud() {
    return `<div class="hud">
      <span class="hud-char">${spr('hero_' + run.char, 'hud-face')} ${esc(CHARACTERS[run.char].name)}</span>
      <span class="hp">♥ ${run.hp}/${run.maxHp}</span>
      <span class="gold">● ${run.gold}</span>
      <span class="floor">Étage ${Math.max(0, run.floor + 1)}/${FLOORS + 1}</span>
      <span class="relics">${run.relics.map(r => `<span class="relic" title="${esc(RELICS[r].name + ' — ' + RELICS[r].desc)}">${spr('relic_' + r, 'relic-ico')}</span>`).join('')}</span>
      <button class="btn small" id="btn-deck">Deck (${run.deck.length})</button>
    </div>`;
  }
  function bindHud() {
    document.getElementById('btn-deck')?.addEventListener('click', () => deckModal('Votre deck', run.deck, null));
  }

  function showMap() {
    const reachable = run.floor < 0 ? run.map[0].map((_, i) => i) : run.node.next;
    const rows = run.map.map((floor, f) => {
      const nodes = floor.map((n, i) => {
        const can = f === run.floor + 1 && reachable.includes(i);
        const done = f < run.floor + 1 && n.visited;
        const cur = run.node === n;
        return `<button class="mnode t-${n.type} ${can ? 'can' : ''} ${done ? 'done' : ''} ${cur ? 'cur' : ''}"
          style="left:${(i + 1) / (floor.length + 1) * 100}%" data-f="${f}" data-i="${i}" ${can ? '' : 'disabled'}
          title="${NODE[n.type].label}">${NODE[n.type].icon}</button>`;
      }).join('');
      return `<div class="mrow" style="bottom:${f / FLOORS * 92 + 2}%">${nodes}</div>`;
    }).join('');
    let lines = '';
    run.map.forEach((floor, f) => floor.forEach((n, i) => n.next.forEach(j => {
      const nxt = run.map[f + 1];
      const x1 = (i + 1) / (floor.length + 1) * 100, y1 = 100 - (f / FLOORS * 92 + 2) - 2.5;
      const x2 = (j + 1) / (nxt.length + 1) * 100, y2 = 100 - ((f + 1) / FLOORS * 92 + 2) - 2.5;
      const walked = n.visited && nxt[j].visited;
      lines += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${walked ? 'walked' : ''}"/>`;
    })));
    app.innerHTML = `${hud()}
      <div class="screen map-screen">
        <h2>Choisissez votre chemin</h2>
        <div class="map"><svg viewBox="0 0 100 100" preserveAspectRatio="none">${lines}</svg>${rows}</div>
        <div class="legend">${Object.values(NODE).map(n => `<span>${n.icon} ${n.label}</span>`).join('')}</div>
      </div>`;
    bindHud();
    app.querySelectorAll('.mnode.can').forEach(b => b.addEventListener('click', () => {
      const n = run.map[+b.dataset.f][+b.dataset.i];
      run.floor = n.f; run.node = n; n.visited = true;
      enterNode(n);
    }));
  }

  function enterNode(n) {
    switch (n.type) {
      case 'combat': return startCombat(pick(run.floor < 3 ? ENCOUNTERS.easy : ENCOUNTERS.hard), 'combat');
      case 'elite': return startCombat(pick(ENCOUNTERS.elite), 'elite');
      case 'boss': return startCombat(pick(ENCOUNTERS.boss), 'boss');
      case 'repos': return showRest();
      case 'shop': return showShop();
      case 'event': return showEvent(pick(EVENTS));
      case 'tresor': { const r = randomRelic(); if (r) addRelic(r);
        return message('Trésor', r ? `Un coffre scellé du sceau des dieux. Vous obtenez : <b>${esc(RELICS[r].name)}</b> — ${esc(RELICS[r].desc)}` : 'Le coffre est vide.', showMap, r && spr('relic_' + r, 'big-relic')); }
    }
  }

  // ---------------------------------------------------------------- Combat
  let C = null; // état du combat
  let busy = false;
  const floaters = [];

  function startCombat(ids, kind) {
    const scale = 1 + Math.max(0, run.floor - 3) * 0.06;
    const enemies = ids.map((id, k) => {
      const d = ENEMIES[id];
      const hp = Math.round(rnd(d.hp[0], d.hp[1]) * (d.boss ? 1 : scale));
      return { uid: 'e' + k, id, name: d.name, hp, maxHp: hp, block: 0, st: {}, mi: d.elite || d.boss ? 0 : rnd(0, d.moves.length - 1), intent: null };
    });
    const P = { uid: 'p', isPlayer: true, name: CHARACTERS[run.char].name, block: 0, st: {}, get hp() { return run.hp; }, set hp(v) { run.hp = v; }, get maxHp() { return run.maxHp; } };
    C = { kind, enemies, P, draw: shuffle(run.deck.map(c => ({ ...c }))), hand: [], discard: [], exhaust: [], energy: 0, turn: 0, sel: null, log: [] };
    if (hasRelic('egide')) P.block += 6;
    if (hasRelic('mala')) P.st.serenity = 2;
    if (hasRelic('trident')) P.st.str = 1;
    enemies.forEach(e => {
      if (hasRelic('canope')) e.st.poison = 2;
      if (hasRelic('lyre')) e.st.weak = 1;
      chooseIntent(e);
    });
    startTurn();
  }

  const alive = () => C.enemies.filter(e => e.hp > 0);
  function chooseIntent(e) { const m = ENEMIES[e.id].moves; e.intent = m[e.mi % m.length]; e.mi++; }

  function calcDmg(src, tgt, base) {
    let d = base + (src.st.str || 0);
    if (src.st.weak) d *= 0.75;
    if (tgt.st.vuln) d *= 1.5;
    return Math.max(0, Math.floor(d));
  }
  function damage(tgt, amount, src) {
    let dmg = amount;
    const absorbed = Math.min(tgt.block, dmg);
    tgt.block -= absorbed; dmg -= absorbed;
    tgt.hp = Math.max(0, tgt.hp - dmg);
    floaters.push({ uid: tgt.uid, text: dmg > 0 ? `-${dmg}` : 'Bloqué', cls: dmg > 0 ? 'dmg' : 'blk' });
    if (src && tgt.st.thorns && src.hp > 0) damage(src, tgt.st.thorns, null);
    if (tgt.isPlayer && tgt.hp <= 0 && hasRelic('ankh') && !run.ankhUsed) {
      run.ankhUsed = true; run.hp = Math.floor(run.maxHp * 0.3);
      floaters.push({ uid: 'p', text: 'Ankh !', cls: 'heal' });
    }
    if (!tgt.isPlayer && tgt.hp <= 0) { tgt.block = 0; run.kills++; }
  }

  // API exposée aux cartes
  let curCard = null;
  const G = {
    player: () => C.P,
    enemies: () => alive(),
    hit(t, base) {
      if (!t || t.hp <= 0) return;
      damage(t, calcDmg(C.P, t, base), C.P);
      if (curCard && cdef(curCard).type === 'attaque' && C.P.st.venom && t.hp > 0) G.apply(t, 'poison', C.P.st.venom);
    },
    block(n) { C.P.block += n; if (n > 0) floaters.push({ uid: 'p', text: `+${n}🛡`, cls: 'blk' }); },
    apply(t, st, n) { if (n > 0 && t.hp > 0) t.st[st] = (t.st[st] || 0) + n; },
    draw(n) { drawCards(n); },
    energy(n) { C.energy += n; },
    heal(n) { run.hp = Math.min(run.maxHp, run.hp + n); floaters.push({ uid: 'p', text: `+${n}`, cls: 'heal' }); },
    loseHp(n) { run.hp = Math.max(0, run.hp - n); floaters.push({ uid: 'p', text: `-${n}`, cls: 'dmg' }); },
  };

  function drawCards(n) {
    for (let i = 0; i < n; i++) {
      if (C.hand.length >= 10) break;
      if (!C.draw.length) { if (!C.discard.length) break; C.draw = shuffle(C.discard); C.discard = []; }
      C.hand.push(C.draw.pop());
    }
  }

  function tickPoison(ent) {
    if (ent.st.poison > 0 && ent.hp > 0) {
      const p = ent.st.poison;
      ent.hp = Math.max(0, ent.hp - p);
      floaters.push({ uid: ent.uid, text: `-${p}☥`, cls: 'poi' });
      ent.st.poison = p - 1;
      if (!ent.isPlayer && ent.hp <= 0) { ent.block = 0; run.kills++; }
      if (ent.isPlayer && ent.hp <= 0 && hasRelic('ankh') && !run.ankhUsed) { run.ankhUsed = true; run.hp = Math.floor(run.maxHp * 0.3); }
    }
  }
  const decay = ent => ['weak', 'vuln'].forEach(s => { if (ent.st[s]) ent.st[s]--; });

  function startTurn() {
    C.turn++;
    if (C.turn > 1) C.P.block = 0;
    tickPoison(C.P);
    if (checkEnd()) return;
    C.energy = 3 + (C.P.st.awaken || 0) + (C.turn === 1 && hasRelic('hermes') ? 1 : 0) + (hasRelic('dharma') && C.turn % 3 === 0 ? 1 : 0);
    drawCards(5 + (C.turn === 1 && hasRelic('horus') ? 2 : 0));
    renderCombat();
  }

  function playCard(c, target) {
    const d = cdef(c), cost = ccost(c);
    if (cost > C.energy || busy) return;
    C.energy -= cost;
    C.hand = C.hand.filter(x => x.uid !== c.uid);
    curCard = c;
    d.play(G, cval(c), target);
    curCard = null;
    if (d.type === 'pouvoir' || d.exhaust) C.exhaust.push(c); else C.discard.push(c);
    C.sel = null;
    if (!checkEnd()) renderCombat();
  }

  async function endTurn() {
    if (busy) return;
    busy = true;
    C.sel = null;
    C.discard.push(...C.hand); C.hand = [];
    if (C.P.st.serenity) G.block(C.P.st.serenity);
    if (hasRelic('lotus')) G.block(2);
    decay(C.P);
    renderCombat();
    for (const e of alive()) {
      await sleep(380);
      e.block = 0;
      tickPoison(e);
      if (e.hp <= 0) { renderCombat(); if (checkEnd()) { busy = false; return; } continue; }
      const m = e.intent;
      if (m.b) e.block += m.b;
      if (m.s) e.st.str = (e.st.str || 0) + m.s;
      if (m.heal) e.hp = Math.min(e.maxHp, e.hp + m.heal);
      if (m.a) for (let k = 0; k < (m.h || 1); k++) { damage(C.P, calcDmg(e, C.P, m.a), e); if (C.P.hp <= 0) break; }
      if (m.weak) G.apply(C.P, 'weak', m.weak);
      if (m.vuln) G.apply(C.P, 'vuln', m.vuln);
      if (m.poison) G.apply(C.P, 'poison', m.poison);
      decay(e);
      e.anim = true;
      renderCombat();
      e.anim = false;
      if (checkEnd()) { busy = false; return; }
    }
    alive().forEach(chooseIntent);
    await sleep(250);
    busy = false;
    startTurn();
  }

  function checkEnd() {
    if (run.hp <= 0) { renderCombat(); setTimeout(() => endRun(false), 700); return true; }
    if (!alive().length) { renderCombat(); setTimeout(winCombat, 600); return true; }
    return false;
  }

  function intentHtml(e) {
    const m = e.intent, parts = [];
    if (m.a) { const d = calcDmg(e, C.P, m.a); parts.push(`<span class="i-atk">⚔ ${d}${m.h > 1 ? '×' + m.h : ''}</span>`); }
    if (m.b) parts.push(`<span class="i-def">🛡 ${m.b}</span>`);
    if (m.s) parts.push(`<span class="i-buf">▲</span>`);
    if (m.weak || m.vuln || m.poison) parts.push(`<span class="i-deb">✖</span>`);
    if (m.heal) parts.push(`<span class="i-heal">♥</span>`);
    return `<div class="intent" title="${esc(m.n)}">${parts.join(' ')}<small>${esc(m.n)}</small></div>`;
  }
  const statusHtml = ent => `<div class="statuses">${Object.entries(ent.st).filter(([, n]) => n > 0).map(([k, n]) =>
    `<span class="st ${STATUS[k].good ? 'good' : 'bad'}" title="${esc(STATUS[k].name + ' : ' + STATUS[k].desc(n))}">${STATUS[k].icon}${n}</span>`).join('')}</div>`;
  const barHtml = ent => `<div class="bar"><div class="fill" style="width:${ent.hp / ent.maxHp * 100}%"></div>
    <span>${ent.hp}/${ent.maxHp}</span>${ent.block ? `<em class="blockb">🛡${ent.block}</em>` : ''}</div>`;

  function renderCombat() {
    const P = C.P;
    const bg = C.kind === 'boss' ? 'bg_boss' : C.kind === 'elite' ? 'bg_elite' : 'bg_temple';
    app.innerHTML = `${hud()}
      <div class="screen combat ${C.kind}" style="--scene:url('assets/sprites/${bg}.png')">
        <div class="arena">
          <div class="ent player" data-uid="p">
            ${spr('hero_' + run.char, 'unit')}
            ${barHtml(P)}${statusHtml(P)}
          </div>
          <div class="foes">${C.enemies.map(e => `
            <div class="ent foe ${e.hp <= 0 ? 'dead' : ''} ${C.sel ? 'targetable' : ''} ${e.anim ? 'lunge' : ''} ${ENEMIES[e.id].boss ? 'boss' : ''}" data-uid="${e.uid}">
              ${e.hp > 0 ? intentHtml(e) : ''}
              ${spr('enemy_' + e.id, 'unit')}
              <div class="ename">${esc(e.name)}</div>
              ${barHtml(e)}${statusHtml(e)}
            </div>`).join('')}</div>
        </div>
        <div class="bottom">
          <div class="pile" id="pile-draw" title="Pioche">🂠 ${C.draw.length}</div>
          <div class="energy">${C.energy}<small>énergie</small></div>
          <div class="hand">${C.hand.map((c, i) => cardHtml(c, `${ccost(c) > C.energy ? 'nope' : ''} ${C.sel?.uid === c.uid ? 'sel' : ''}`)
            .replace('class="card', `style="--i:${i - (C.hand.length - 1) / 2}" class="card`)).join('')}</div>
          <button class="btn end" id="btn-end" ${busy ? 'disabled' : ''}>Fin du tour</button>
          <div class="pile" id="pile-disc" title="Défausse">♻ ${C.discard.length}</div>
        </div>
        ${C.sel ? '<div class="hint">Choisissez une cible (clic droit pour annuler)</div>' : ''}
      </div>`;
    bindHud();
    document.getElementById('btn-end').addEventListener('click', endTurn);
    document.getElementById('pile-draw').addEventListener('click', () => deckModal('Pioche (ordre aléatoire)', shuffle([...C.draw]), null));
    document.getElementById('pile-disc').addEventListener('click', () => deckModal('Défausse', C.discard, null));
    app.querySelectorAll('.hand .card').forEach(el => el.addEventListener('click', ev => {
      ev.stopPropagation();
      const c = C.hand.find(x => x.uid === +el.dataset.uid);
      if (!c || busy || ccost(c) > C.energy) return;
      const d = cdef(c);
      if (d.target === 'enemy') {
        const al = alive();
        if (al.length === 1) return playCard(c, al[0]);
        C.sel = C.sel?.uid === c.uid ? null : c; renderCombat();
      } else playCard(c, null);
    }));
    app.querySelectorAll('.foe').forEach(el => el.addEventListener('click', () => {
      const e = C.enemies.find(x => x.uid === el.dataset.uid);
      if (C.sel && e.hp > 0) playCard(C.sel, e);
    }));
    app.querySelector('.combat').addEventListener('contextmenu', ev => { ev.preventDefault(); if (C.sel) { C.sel = null; renderCombat(); } });
    flushFloaters();
  }
  function flushFloaters() {
    const list = floaters.splice(0);
    list.forEach((f, k) => {
      const host = app.querySelector(`.ent[data-uid="${f.uid}"]`);
      if (!host) return;
      const s = document.createElement('div');
      s.className = 'floater ' + f.cls; s.textContent = f.text;
      s.style.animationDelay = (k * 0.08) + 's';
      host.appendChild(s);
      host.classList.add(f.cls === 'dmg' || f.cls === 'poi' ? 'hurt' : 'none');
      setTimeout(() => s.remove(), 1100);
    });
  }

  function winCombat() {
    if (C.kind === 'boss') return endRun(true);
    if (hasRelic('plume')) run.hp = Math.min(run.maxHp, run.hp + 6);
    if (C.kind === 'elite') run.elites++;
    let gold = C.kind === 'elite' ? rnd(28, 38) : rnd(12, 20);
    if (hasRelic('scarab')) gold = Math.floor(gold * 1.5);
    run.gold += gold;
    const relic = C.kind === 'elite' ? randomRelic() : null;
    if (relic) addRelic(relic);
    const choices = rollCards(3, C.kind === 'elite' ? 0.35 : 0.15);
    app.innerHTML = `${hud()}<div class="screen reward">
      <h2>Victoire !</h2>
      <p class="loot">+${gold} or${relic ? ` · Relique : <b>${esc(RELICS[relic].name)}</b> — ${esc(RELICS[relic].desc)}` : ''}</p>
      <h3>Choisissez une carte à ajouter à votre deck</h3>
      <div class="choices">${choices.map(c => cardHtml(c)).join('')}</div>
      <button class="btn" id="skip">Passer</button></div>`;
    bindHud();
    app.querySelectorAll('.choices .card').forEach(el => el.addEventListener('click', () => {
      run.deck.push(choices.find(c => c.uid === +el.dataset.uid)); showMap();
    }));
    document.getElementById('skip').addEventListener('click', showMap);
  }

  // ---------------------------------------------------------------- Repos / boutique / événements
  function showRest() {
    const heal = Math.floor(run.maxHp * 0.3);
    app.innerHTML = `${hud()}<div class="screen rest">
      ${spr('scene_autel', 'scene')}
      <h2>Autel sacré</h2><p>Une flamme éternelle brûle devant les statues de dieux oubliés.</p>
      <div class="row">
        <button class="btn big" id="r-heal">Prier<small>Récupérer ${heal} PV</small></button>
        <button class="btn big" id="r-up">Forger<small>Améliorer une carte</small></button>
      </div></div>`;
    bindHud();
    document.getElementById('r-heal').addEventListener('click', () => { run.hp = Math.min(run.maxHp, run.hp + heal); showMap(); });
    document.getElementById('r-up').addEventListener('click', () => upgradeFlow(showMap, showRest));
  }
  function upgradeFlow(done, cancel) {
    const ok = run.deck.filter(c => !c.up);
    if (!ok.length) return message('Rien à améliorer', 'Toutes vos cartes sont déjà améliorées.', done);
    deckModal('Améliorer une carte', ok, c => { c.up = true; done(); }, cancel, true);
  }
  function removeFlow(done, cancel) {
    deckModal('Retirer une carte', run.deck, c => { run.deck = run.deck.filter(x => x.uid !== c.uid); done(); }, cancel);
  }

  function showShop() {
    const cards = rollCards(5, 0.25).map(c => ({ c, price: cdef(c).rarity === 'rare' ? rnd(130, 160) : rnd(50, 75) }));
    const relics = [randomRelic(), randomRelic()].filter((r, i, a) => r && a.indexOf(r) === i).map(r => ({ r, price: rnd(140, 170) }));
    let removePrice = 75;
    const render = () => {
      app.innerHTML = `${hud()}<div class="screen shop">
        <div class="merchant">${spr('npc_marchand', 'npc')}<p>« Des reliques de tous les panthéons, voyageur. Tout a un prix. »</p></div>
        <div class="choices">${cards.map((s, k) => `<div class="shop-item ${s.sold ? 'sold' : ''}" data-k="${k}">${cardHtml(s.c)}<div class="price ${run.gold < s.price ? 'poor' : ''}">● ${s.price}</div></div>`).join('')}</div>
        <div class="row">${relics.map((s, k) => `<button class="btn relic-buy ${s.sold ? 'sold' : ''}" data-k="${k}" ${s.sold || run.gold < s.price ? 'disabled' : ''}>
            ${spr('relic_' + s.r, 'relic-ico')} ${esc(RELICS[s.r].name)}<small>${esc(RELICS[s.r].desc)}</small><b>● ${s.price}</b></button>`).join('')}
          <button class="btn" id="s-rem" ${run.gold < removePrice || removePrice < 0 ? 'disabled' : ''}>Retirer une carte<small>● ${Math.max(0, removePrice)}</small></button>
        </div>
        <button class="btn" id="s-leave">Partir</button></div>`;
      bindHud();
      app.querySelectorAll('.shop-item:not(.sold)').forEach(el => el.addEventListener('click', () => {
        const s = cards[+el.dataset.k]; if (run.gold < s.price) return;
        run.gold -= s.price; s.sold = true; run.deck.push(s.c); render();
      }));
      app.querySelectorAll('.relic-buy').forEach(el => el.addEventListener('click', () => {
        const s = relics[+el.dataset.k]; run.gold -= s.price; s.sold = true; addRelic(s.r); render();
      }));
      document.getElementById('s-rem').addEventListener('click', () => removeFlow(() => { run.gold -= removePrice; removePrice = -1; render(); }, render));
      document.getElementById('s-leave').addEventListener('click', showMap);
    };
    render();
  }

  function showEvent(ev) {
    let after = showMap;
    const api = {
      run,
      heal: n => { run.hp = Math.min(run.maxHp, run.hp + n); },
      damage: n => { run.hp = Math.max(1, run.hp - n); },
      gold: n => { run.gold += n; },
      relic: () => { const r = randomRelic(); if (r) { addRelic(r); after = () => message('Relique obtenue', `<b>${esc(RELICS[r].name)}</b> — ${esc(RELICS[r].desc)}`, showMap, spr('relic_' + r, 'big-relic')); } },
      pickCard: rarity => { const ch = rollCards(3, rarity === 'rare' ? 1 : 0.15); after = () => cardChoice('Choisissez une carte', ch, showMap); },
      removeCard: () => { after = () => removeFlow(showMap, showMap); },
      upgradeCard: () => { after = () => upgradeFlow(showMap, showMap); },
    };
    app.innerHTML = `${hud()}<div class="screen event">
      ${spr('event_' + ev.id, 'scene')}
      <h2>${esc(ev.title)}</h2><p>${esc(ev.text)}</p>
      <div class="col">${ev.choices.map((c, k) => `<button class="btn" data-k="${k}" ${c.cond && !c.cond(api) ? 'disabled' : ''}>${esc(c.label)}</button>`).join('')}</div></div>`;
    bindHud();
    app.querySelectorAll('.event .btn').forEach(b => b.addEventListener('click', () => { ev.choices[+b.dataset.k].do(api); after(); }));
  }

  function cardChoice(title, choices, done) {
    app.innerHTML = `${hud()}<div class="screen reward"><h2>${esc(title)}</h2>
      <div class="choices">${choices.map(c => cardHtml(c)).join('')}</div><button class="btn" id="skip">Passer</button></div>`;
    bindHud();
    app.querySelectorAll('.choices .card').forEach(el => el.addEventListener('click', () => { run.deck.push(choices.find(c => c.uid === +el.dataset.uid)); done(); }));
    document.getElementById('skip').addEventListener('click', done);
  }

  function message(title, html, done, art = '') {
    app.innerHTML = `${run ? hud() : ''}<div class="screen msg">${art}<h2>${esc(title)}</h2><p>${html}</p><button class="btn" id="ok">Continuer</button></div>`;
    if (run) bindHud();
    document.getElementById('ok').addEventListener('click', done);
  }

  // Modale de deck : sans onPick = consultation ; preview = montre la version améliorée
  function deckModal(title, cards, onPick, onCancel, preview = false) {
    const m = document.createElement('div');
    m.className = 'modal';
    const sorted = [...cards].sort((a, b) => cname(a).localeCompare(cname(b)));
    m.innerHTML = `<div class="modal-box"><h2>${esc(title)}</h2>
      <div class="choices grid">${sorted.length ? sorted.map(c => cardHtml(preview ? { ...c, up: true } : c, onPick ? 'pickable' : '')).join('') : '<p>Aucune carte.</p>'}</div>
      <button class="btn" id="m-close">${onPick ? 'Annuler' : 'Fermer'}</button></div>`;
    document.body.appendChild(m);
    const close = () => m.remove();
    m.querySelector('#m-close').addEventListener('click', () => { close(); onCancel?.(); });
    if (onPick) m.querySelectorAll('.card').forEach(el => el.addEventListener('click', () => {
      close(); onPick(cards.find(c => c.uid === +el.dataset.uid));
    }));
  }

  // ---------------------------------------------------------------- Fin de run & méta
  function endRun(won) {
    const shards = (run.floor + 1) + run.elites * 2 + (won ? 10 : 0);
    meta.shards += shards; meta.earned += shards;
    if (won) meta.wins++;
    saveMeta();
    const newly = Object.keys(CHARACTERS).filter(k => meta.earned >= CHARACTERS[k].unlock && meta.earned - shards < CHARACTERS[k].unlock);
    app.innerHTML = `<div class="screen end ${won ? 'won' : 'lost'}">
      ${won ? spr('enemy_apophis', 'scene dim') : spr('hero_' + run.char, 'scene dim')}
      <h1>${won ? 'Le Chaos est vaincu !' : 'Votre écho s\'éteint...'}</h1>
      <p>${won ? 'Apophis retourne aux ténèbres. Les dieux de tous les panthéons chantent votre nom.' : `Tombé à l'étage ${run.floor + 1}.`}</p>
      <p class="loot">+${shards} Éclats divins ✧ (ennemis vaincus : ${run.kills})</p>
      ${newly.map(k => `<p class="unlock">Nouveau héros débloqué : <b>${esc(CHARACTERS[k].name)}</b> !</p>`).join('')}
      <button class="btn big" id="again">Retour au temple</button></div>`;
    run = null;
    document.getElementById('again').addEventListener('click', showTitle);
  }

  function showTitle() {
    app.innerHTML = `<div class="screen title">
      <h1 class="logo">Échos du Panthéon</h1>
      <p class="tag">Un deckbuilder rogue-like où s'affrontent les mythes du monde entier.</p>
      <div class="chars">${Object.entries(CHARACTERS).map(([id, ch]) => {
        const ok = unlocked(id);
        return `<button class="char ${ok ? '' : 'locked'}" data-id="${id}" ${ok ? '' : 'disabled'} style="--c:${ch.color}">
          ${spr('hero_' + id, 'portrait')}
          <b>${esc(ch.name)}</b><em>${esc(ch.origin)} · ♥ ${ch.hp}</em>
          <span>${ok ? esc(ch.blurb) : `🔒 ${ch.unlock} Éclats gagnés au total (${meta.earned}/${ch.unlock})`}</span>
          ${ok ? `<small>Relique : ${esc(RELICS[ch.relic].name)}</small>` : ''}
        </button>`;
      }).join('')}</div>
      <div class="meta-bar">✧ ${meta.shards} Éclats divins · ${meta.runs} parties · ${meta.wins} victoires
        <button class="btn small" id="btn-bless">Bénédictions</button></div>
      <p class="help">Clic sur une carte pour la jouer · clic droit pour annuler la cible · survolez les icônes pour les détails</p>
    </div>`;
    app.querySelectorAll('.char:not(.locked)').forEach(b => b.addEventListener('click', () => newRun(b.dataset.id)));
    document.getElementById('btn-bless').addEventListener('click', showBlessings);
  }

  function showBlessings() {
    app.innerHTML = `<div class="screen bless"><h2>Bénédictions divines</h2>
      <p>Dépensez vos Éclats pour renforcer vos futures parties. ✧ ${meta.shards}</p>
      <div class="col">${BLESSINGS.map(b => {
        const lvl = meta.bless[b.id] || 0, max = lvl >= b.max, cost = b.cost(lvl);
        return `<button class="btn bl" data-id="${b.id}" ${max || meta.shards < cost ? 'disabled' : ''}>
          <b>${esc(b.name)}</b> (${lvl}/${b.max})<small>${esc(b.desc)}</small>${max ? '<em>MAX</em>' : `<em>✧ ${cost}</em>`}</button>`;
      }).join('')}</div>
      <button class="btn" id="back">Retour</button></div>`;
    app.querySelectorAll('.bl').forEach(el => el.addEventListener('click', () => {
      const b = BLESSINGS.find(x => x.id === el.dataset.id), lvl = meta.bless[b.id] || 0;
      meta.shards -= b.cost(lvl); meta.bless[b.id] = lvl + 1; saveMeta(); showBlessings();
    }));
    document.getElementById('back').addEventListener('click', showTitle);
  }

  showTitle();
})();
