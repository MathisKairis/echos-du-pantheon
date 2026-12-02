'use strict';
/* Échos du Panthéon — moteur du jeu. Rendu DOM, sprites pixel art dans assets/sprites/. */
(() => {
  const app = document.getElementById('app');
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches; // pas de vol ni de secousse
  const FLY_MS = 250;
  // Fondu d'entrée seulement quand le type d'écran change (pas à chaque action de combat ni achat)
  let lastScreen = '';
  new MutationObserver(() => {
    const s = app.querySelector(':scope > .screen');
    if (!s) return;
    if (s.classList[1] !== lastScreen) s.classList.add('enter');
    lastScreen = s.classList[1];
  }).observe(app, { childList: true });
  app.addEventListener('animationend', e => { if (e.target === app) app.classList.remove('shake'); });
  // Petit son sur tous les boutons
  document.addEventListener('click', e => { if (e.target.closest?.('button:not(:disabled), .mnode, .char')) SFX.play('click'); }, true);
  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const shuffle = arr => { for (let i = arr.length - 1; i > 0; i--) { const j = rnd(0, i); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const tipAttr = html => `data-tip="${esc(html)}"`;

  // ---------------------------------------------------------------- Sprites (fallback si le PNG manque)
  const spr = (id, cls = '') =>
    `<img class="spr ${cls}" src="assets/sprites/${id}.png" alt="" data-id="${id}" onerror="window.sprFail(this)">`;
  window.sprFail = img => {
    const id = img.dataset.id, d = document.createElement('div');
    let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 360;
    d.className = img.className + ' spr-ph';
    d.style.setProperty('--h', h);
    d.textContent = id.split('_').pop()[0].toUpperCase();
    img.replaceWith(d);
  };

  // ---------------------------------------------------------------- Infobulles, bannières, toasts
  const tip = document.createElement('div');
  tip.id = 'tip';
  document.body.appendChild(tip);
  function showTip(el) {
    if (!el) { tip.classList.remove('on'); return; }
    tip.innerHTML = el.dataset.tip;
    tip.classList.add('on');
    const r = el.getBoundingClientRect(), t = tip.getBoundingClientRect();
    let x = r.left + r.width / 2 - t.width / 2, y = r.top - t.height - 10;
    if (y < 6) y = r.bottom + 10;
    x = Math.max(6, Math.min(window.innerWidth - t.width - 6, x));
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  }
  // Écran tactile : un appui montre l'infobulle quelques secondes (pas de survol au doigt).
  // Les faux événements souris qui suivent un appui sont ignorés, sinon ils la referment.
  let tipTimer = 0, lastTouch = 0;
  document.addEventListener('mouseover', e => { if (Date.now() - lastTouch > 1000) showTip(e.target.closest?.('[data-tip]')); });
  document.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch') return;
    lastTouch = Date.now();
    showTip(e.target.closest?.('[data-tip]'));
    clearTimeout(tipTimer); tipTimer = setTimeout(hideTip, 2500);
  });
  const hideTip = () => tip.classList.remove('on');

  function banner(text, cls = '') {
    if (book && !book.toc) { book.thens.push(() => banner(text, cls)); return; } // jamais par-dessus une page guidée
    document.querySelectorAll('.banner').forEach(o => o.remove()); // une seule bannière à l'écran
    const b = document.createElement('div');
    b.className = 'banner ' + cls; b.textContent = text;
    document.body.appendChild(b);
    setTimeout(() => b.remove(), 1100);
  }
  function toast(text) {
    const t = document.createElement('div');
    t.className = 'toast'; t.innerHTML = text;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2200);
  }

  // Mots-clés colorés + définitions
  const KEYWORDS = [
    ['Malédiction', 'poison', STATUS.poison.desc('X')], ['Faiblesse', 'weak', STATUS.weak.desc('X')],
    ['Vulnérable', 'vuln', STATUS.vuln.desc('X')], ['Force', 'str', STATUS.str.desc('X')],
    ['Sérénité', 'serenity', STATUS.serenity.desc('X')], ['Épines', 'thorns', STATUS.thorns.desc('X')],
    ['Épuisée', 'exhaust', 'Retirée du combat une fois jouée.'], ['armure', 'block', "Absorbe les dégâts. Disparaît au début de votre tour."],
    ['énergie', 'energy', 'Nécessaire pour jouer des cartes. Rechargée à chaque tour.'],
  ];
  const kw = html => KEYWORDS.reduce((s, [w, k]) => s.replace(new RegExp(`(^|[^\\wÀ-ÿ])(${w})(?![\\wÀ-ÿ])`, 'g'), `$1<b class="kw k-${k}">$2</b>`), html);
  const kwTips = text => KEYWORDS.filter(([w]) => text.includes(w)).map(([w, k, d]) => `<b class="kw k-${k}">${w}</b> : ${esc(d)}`).join('<br>');

  // ---------------------------------------------------------------- Méta-progression (localStorage)
  const META_KEY = 'edp-meta-v1';
  // Entier >= 0 fini, sinon 0 (la méta vient du disque : on ne lui fait pas confiance)
  const num = v => { v = Math.floor(Number(v)); return Number.isFinite(v) && v > 0 ? v : 0; };
  function loadMeta() {
    let m = null;
    try { m = JSON.parse(localStorage.getItem(META_KEY)); } catch { /* stockage indisponible ou corrompu */ }
    if (!m || typeof m !== 'object' || Array.isArray(m)) m = {};
    const bless = {}, mb = m.bless && typeof m.bless === 'object' ? m.bless : {};
    BLESSINGS.forEach(b => { const l = Math.min(b.max, num(mb[b.id])); if (l) bless[b.id] = l; });
    const book = Array.isArray(m.book) ? BOOK.map(p => p.id).filter(id => m.book.includes(id)) : [];
    return { shards: num(m.shards), earned: num(m.earned), runs: num(m.runs), wins: num(m.wins), bless, book, mute: m.mute === true };
  }
  let meta = loadMeta();
  SFX.muted = meta.mute;
  const saveMeta = () => { try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch { /* stockage indisponible */ } };
  const unlocked = id => meta.earned >= CHARACTERS[id].unlock;

  // ---------------------------------------------------------------- Cartes
  let uidSeq = 1;
  const mkCard = (id, up = false) => ({ id, up, uid: uidSeq++ });
  const cdef = c => CARDS[c.id];
  const cval = c => (c.up ? cdef(c).vu : cdef(c).v);
  const ccost = c => (c.up && cdef(c).costU != null ? cdef(c).costU : cdef(c).cost);
  const cname = c => cdef(c).name + (c.up ? '+' : '');
  const TYPE_LABEL = { attaque: 'Attaque', 'compétence': 'Compétence', pouvoir: 'Pouvoir' };

  // Description avec les dégâts réels en combat (Force, Faiblesse, Vulnérable de la cible)
  function cardDesc(c, target) {
    const d = cdef(c), v = { ...cval(c) };
    let html = esc(d.desc(v));
    if (C && C.P && d.type === 'attaque' && v.d != null) {
      const eff = calcDmg(C.P, target || { st: {} }, v.d);
      if (eff !== v.d) {
        html = esc(d.desc({ ...v, d: eff })).replace(`${eff} dégâts`, `<span class="${eff > v.d ? 'buff' : 'nerf'}">${eff}</span> dégâts`);
      }
    }
    return kw(html);
  }
  const cardHtml = (c, extra = '', target = null) => {
    const d = cdef(c), plain = d.desc(cval(c)), tips = kwTips(plain);
    return `<div class="card ${d.type} r-${d.rarity} ${c.up ? 'up' : ''} ${extra}" data-uid="${c.uid}" ${tips ? tipAttr(tips) : ''}>
      <div class="cost">${ccost(c)}</div>
      <div class="cname">${esc(cname(c))}</div>
      <div class="cart">${spr('card_' + c.id, 'cardart')}</div>
      <div class="ctype">${TYPE_LABEL[d.type]}${d.rarity === 'rare' ? ' · rare' : ''}</div>
      <div class="cdesc">${cardDesc(c, target)}</div>
    </div>`;
  };
  const poolFor = (charId, rarity) => Object.keys(CARDS).filter(k => CARDS[k].pool === charId && CARDS[k].rarity !== 'base' && (!rarity || CARDS[k].rarity === rarity));
  const rollCards = (n, rareChance) => {
    const out = new Set();
    let guard = 0;
    while (out.size < n && guard++ < 100) out.add(pick(poolFor(run.char, Math.random() < rareChance ? 'rare' : 'commune')));
    return [...out].map(id => mkCard(id));
  };

  // ---------------------------------------------------------------- Run
  let run = null;
  const hasRelic = id => run.relics.includes(id);
  // floor < 0 : reliques de départ, pas de page « loot »
  const addRelic = id => { run.relics.push(id); RELICS[id].onPick?.(run); if (run.floor >= 0) bookTrigger('loot'); };
  const randomRelic = () => {
    const pool = Object.keys(RELICS).filter(k => !RELICS[k].starter && !run.relics.includes(k));
    return pool.length ? pick(pool) : null;
  };
  const potionSlots = () => 3 + (hasRelic('sistre') ? 1 : 0);
  const givePotion = id => {
    if (run.potions.length >= potionSlots()) { toast('Ceinture de potions pleine !'); return null; }
    id = id || pick(Object.keys(POTIONS));
    run.potions.push(id);
    if (run.floor >= 0) bookTrigger('loot');
    return id;
  };

  function newRun(charId) {
    const ch = CHARACTERS[charId];
    const maxHp = ch.hp + 4 * (meta.bless.vigueur || 0);
    run = { char: charId, maxHp, hp: maxHp, gold: 99 + 25 * (meta.bless.tresor || 0), deck: ch.deck.map(id => mkCard(id)),
      relics: [], potions: ['nectar'], floor: -1, node: null, map: genMap(), elites: 0, kills: 0, combats: 0 };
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
    const rel = (i, len) => i / Math.max(1, len - 1);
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
          const near = cur.reduce((b, n) => Math.abs(rel(n.i, cur.length) - rel(j, nxt.length)) < Math.abs(rel(b.i, cur.length) - rel(j, nxt.length)) ? n : b);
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
    combat: { icon: '⚔', label: 'Combat', desc: 'Un combat ordinaire. Récompense : or + choix de carte.' },
    elite:  { icon: '☠', label: 'Élite', desc: 'Un ennemi redoutable. Récompense : relique garantie.' },
    repos:  { icon: '🔥', label: 'Autel', desc: 'Se soigner (30% PV) ou améliorer une carte.' },
    shop:   { icon: '⚖', label: 'Marchand', desc: 'Acheter cartes, reliques, potions ; retirer une carte.' },
    event:  { icon: '?', label: 'Oracle', desc: 'Une rencontre mystérieuse avec des choix.' },
    tresor: { icon: '◈', label: 'Trésor', desc: 'Une relique gratuite.' },
    boss:   { icon: '♛', label: 'Boss', desc: 'Apophis, le Serpent du Chaos.' },
  };

  // ---------------------------------------------------------------- HUD
  function hud() {
    const pots = Array.from({ length: potionSlots() }, (_, k) => {
      const id = run.potions[k];
      if (!id) return `<span class="pslot empty" ${tipAttr('Emplacement de potion vide')}></span>`;
      const p = POTIONS[id];
      return `<button class="pslot" data-k="${k}" ${tipAttr(`<b>${esc(p.name)}</b><br>${esc(p.desc)}<br><i>Clic : utiliser</i>`)}>${spr('potion_' + id, 'pot-ico')}</button>`;
    }).join('');
    return `<div class="hud">
      <div class="hud-l">
        ${spr('hero_' + run.char, 'hud-face')}
        <div class="hud-stats">
          <div class="hud-hp" ${tipAttr('Points de vie')}><div class="fill" style="width:${run.hp / run.maxHp * 100}%"></div><span>♥ ${run.hp} / ${run.maxHp}</span></div>
          <div class="hud-gold" ${tipAttr('Or : dépensez-le chez le Marchand')}>● ${run.gold} or</div>
        </div>
      </div>
      <div class="hud-c">Étage <b>${Math.max(0, run.floor + 1)}</b> / ${FLOORS + 1}</div>
      <div class="hud-r">
        <div class="relics">${run.relics.map(r => `<span class="relic" ${tipAttr(`<b>${esc(RELICS[r].name)}</b><br>${esc(RELICS[r].desc)}`)}>${spr('relic_' + r, 'relic-ico')}</span>`).join('')}</div>
        <div class="pots">${pots}</div>
        <button class="btn small" id="btn-deck" ${tipAttr('Voir toutes vos cartes')}>🂠 Deck ${run.deck.length}</button>
        ${bookBtn}${muteBtn()}
      </div>
    </div>`;
  }
  function bindHud() {
    document.getElementById('btn-deck')?.addEventListener('click', () => deckModal('Votre deck', run.deck, null));
    app.querySelectorAll('.pslot[data-k]').forEach(b => b.addEventListener('click', () => usePotion(+b.dataset.k)));
    bindBookBtn();
  }
  function refreshHud() {
    const h = app.querySelector('.hud');
    if (!h || !run) return;
    h.outerHTML = hud();
    bindHud();
  }

  function usePotion(k) {
    if (C?.over) return; // combat terminé : on attend l'écran suivant
    const id = run.potions[k], p = POTIONS[id];
    const inCombat = C && !C.over && app.querySelector('.combat');
    if (!inCombat && !p.any) return toast('Cette potion ne s\'utilise qu\'en combat.');
    if (inCombat && busy) return;
    hideTip();
    run.potions.splice(k, 1);
    if (inCombat) { p.use(G); if (!checkEnd()) renderCombat(); }
    else { p.use({ heal: n => { run.hp = Math.min(run.maxHp, run.hp + n); } }); toast(`${esc(p.name)} utilisé.`); refreshHud(); }
  }

  // ---------------------------------------------------------------- Écran carte
  function showMap() {
    C = null;
    const reachable = run.floor < 0 ? run.map[0].map((_, i) => i) : run.node.next;
    const yOf = f => f / FLOORS * 84 + 8; // marge pour que les nœuds ne débordent pas du cadre
    const rows = run.map.map((floor, f) => {
      const nodes = floor.map((n, i) => {
        const can = f === run.floor + 1 && reachable.includes(i);
        const cls = [`t-${n.type}`, can && 'can', n.visited && 'done', run.node === n && 'cur', !can && !n.visited && 'far'].filter(Boolean).join(' ');
        return `<button class="mnode ${cls}" style="left:${(i + 1) / (floor.length + 1) * 100}%" data-f="${f}" data-i="${i}" ${can ? '' : 'disabled'}
          ${tipAttr(`<b>${NODE[n.type].label}</b><br>${NODE[n.type].desc}`)}>${NODE[n.type].icon}</button>`;
      }).join('');
      return `<div class="mrow" style="bottom:${yOf(f)}%">${nodes}</div>`;
    }).join('');
    let lines = '';
    run.map.forEach((floor, f) => floor.forEach((n, i) => n.next.forEach(j => {
      const nxt = run.map[f + 1];
      const walked = n.visited && nxt[j].visited;
      const open = run.node === n || (run.floor < 0 && f === 0);
      lines += `<line x1="${(i + 1) / (floor.length + 1) * 100}" y1="${100 - yOf(f)}" x2="${(j + 1) / (nxt.length + 1) * 100}" y2="${100 - yOf(f + 1)}"
        class="${walked ? 'walked' : open ? 'open' : ''}"/>`;
    })));
    app.innerHTML = `${hud()}
      <div class="screen map-screen">
        <h2>${run.floor < 0 ? 'Choisissez votre point de départ' : 'Choisissez votre prochaine étape'}</h2>
        <div class="map"><svg viewBox="0 0 100 100" preserveAspectRatio="none">${lines}</svg>${rows}</div>
        <div class="legend">${Object.values(NODE).map(n => `<span ${tipAttr(n.desc)}><i>${n.icon}</i> ${n.label}</span>`).join('')}</div>
      </div>`;
    bindHud();
    app.querySelectorAll('.mnode.can').forEach(b => b.addEventListener('click', () => {
      hideTip();
      const n = run.map[+b.dataset.f][+b.dataset.i];
      run.floor = n.f; run.node = n; n.visited = true;
      enterNode(n);
    }));
    bookTrigger('map');
  }

  function enterNode(n) {
    switch (n.type) {
      case 'combat': return startCombat(pick(run.floor < 3 ? ENCOUNTERS.easy : ENCOUNTERS.hard), 'combat');
      case 'elite': return startCombat(pick(ENCOUNTERS.elite), 'elite');
      case 'boss': return startCombat(pick(ENCOUNTERS.boss), 'boss');
      case 'repos': return showRest();
      case 'shop': return showShop();
      case 'event': return showEvent(pick(EVENTS));
      case 'tresor': {
        const r = randomRelic(); if (r) addRelic(r);
        return message('Trésor', r ? `Un coffre scellé du sceau des dieux.<br>Vous obtenez <b>${esc(RELICS[r].name)}</b> : ${esc(RELICS[r].desc)}` : 'Le coffre est vide.',
          showMap, spr(r ? 'relic_' + r : 'scene_tresor', 'big-relic'));
      }
    }
  }

  // ---------------------------------------------------------------- Combat
  let C = null; // état du combat
  let busy = false;
  const floaters = [];

  function startCombat(ids, kind) {
    floaters.length = 0;
    const scale = 1 + Math.max(0, run.floor - 3) * 0.06;
    const enemies = ids.map((id, k) => {
      const d = ENEMIES[id];
      const hp = Math.round(rnd(d.hp[0], d.hp[1]) * (d.boss ? 1 : scale));
      return { uid: 'e' + k, id, name: d.name, hp, maxHp: hp, block: 0, st: {}, mi: d.elite || d.boss ? 0 : rnd(0, d.moves.length - 1), intent: null };
    });
    const P = { uid: 'p', isPlayer: true, name: CHARACTERS[run.char].name, block: 0, st: {}, get hp() { return run.hp; }, set hp(v) { run.hp = v; }, get maxHp() { return run.maxHp; } };
    C = { kind, enemies, P, draw: shuffle(run.deck.map(c => ({ ...c }))), hand: [], discard: [], exhaust: [], energy: 0, maxEnergy: 3, turn: 0, sel: null, over: false,
      // Animations : on ne rejoue que ce qui change d'un rendu à l'autre
      shown: new Set(), hpShown: {}, died: {}, shake: false };
    if (hasRelic('egide')) P.block += 6;
    if (hasRelic('mala')) P.st.serenity = 2;
    if (hasRelic('trident')) P.st.str = 1;
    if (hasRelic('toison')) run.hp = Math.min(run.maxHp, run.hp + 3);
    enemies.forEach(e => {
      if (hasRelic('canope')) e.st.poison = 2;
      if (hasRelic('lyre')) e.st.weak = 1;
      if (hasRelic('vajra')) damage(e, 6, null);
      chooseIntent(e);
    });
    bookTrigger('combat');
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
  function reviveCheck() {
    if (run.hp <= 0 && hasRelic('ankh') && !run.ankhUsed) {
      run.ankhUsed = true; run.hp = Math.floor(run.maxHp * 0.3);
      floaters.push({ uid: 'p', text: 'Ankh !', cls: 'heal' });
    }
  }
  function damage(tgt, amount, src) {
    let dmg = amount;
    const absorbed = Math.min(tgt.block, dmg);
    tgt.block -= absorbed; dmg -= absorbed;
    tgt.hp = Math.max(0, tgt.hp - dmg);
    floaters.push({ uid: tgt.uid, text: dmg > 0 ? `-${dmg}` : 'Bloqué', cls: dmg > 0 ? 'dmg' : 'blk' });
    SFX.play(dmg > 0 ? 'hit' : 'block');
    if (dmg >= 15 && C) C.shake = true;
    if (src && tgt.st.thorns && src.hp > 0) damage(src, tgt.st.thorns, null);
    if (tgt.isPlayer) reviveCheck();
    else if (tgt.hp <= 0) { tgt.block = 0; run.kills++; }
  }

  // API exposée aux cartes et potions
  let curCard = null;
  const G = {
    player: () => C.P,
    enemies: () => alive(),
    hit(t, base) {
      if (!t || t.hp <= 0) return;
      damage(t, calcDmg(C.P, t, base), C.P);
      if (curCard && cdef(curCard).type === 'attaque' && C.P.st.venom && t.hp > 0) G.apply(t, 'poison', C.P.st.venom);
    },
    block(n) { C.P.block += n; if (n > 0) { floaters.push({ uid: 'p', text: `+${n} armure`, cls: 'blk' }); SFX.play('block'); } },
    apply(t, st, n) { if (n > 0 && t.hp > 0) t.st[st] = (t.st[st] || 0) + n; },
    draw(n) { drawCards(n); },
    energy(n) { C.energy += n; },
    heal(n) { run.hp = Math.min(run.maxHp, run.hp + n); floaters.push({ uid: 'p', text: `+${n} PV`, cls: 'heal' }); SFX.play('heal'); },
    loseHp(n) { run.hp = Math.max(0, run.hp - n); floaters.push({ uid: 'p', text: `-${n}`, cls: 'dmg' }); reviveCheck(); },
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
      floaters.push({ uid: ent.uid, text: `-${p} ☥`, cls: 'poi' });
      SFX.play('poison');
      ent.st.poison = p - 1;
      if (ent.isPlayer) reviveCheck();
      else if (ent.hp <= 0) { ent.block = 0; run.kills++; }
    }
  }
  const decay = ent => ['weak', 'vuln'].forEach(s => { if (ent.st[s]) ent.st[s]--; });

  function startTurn() {
    C.turn++;
    if (C.turn > 1) C.P.block = 0;
    tickPoison(C.P);
    if (checkEnd()) return;
    if (C.P.st.bronze) G.block(C.P.st.bronze);
    if (C.P.st.deathbook) alive().forEach(e => G.apply(e, 'poison', C.P.st.deathbook));
    C.maxEnergy = 3 + (C.P.st.awaken || 0) + (C.turn === 1 && hasRelic('hermes') ? 1 : 0) + (hasRelic('dharma') && C.turn % 3 === 0 ? 1 : 0);
    C.energy = C.maxEnergy;
    drawCards(5 + (C.turn === 1 && hasRelic('horus') ? 2 : 0));
    // Une seule bannière à la fois : l'annonce élite/boss remplace « Votre tour » au 1er tour
    const intro = C.turn === 1 && { boss: 'Apophis s\'éveille !', elite: 'Élite !' }[C.kind];
    renderCombat();
    banner(intro || 'Votre tour', intro ? 'red' : 'gold');
  }

  async function playCard(c, target) {
    const d = cdef(c), cost = ccost(c);
    if (cost > C.energy || busy || C.over) return;
    hideTip();
    SFX.play('card');
    await flyCard(c, target);
    C.energy -= cost;
    C.hand = C.hand.filter(x => x.uid !== c.uid);
    curCard = c;
    d.play(G, cval(c), target);
    curCard = null;
    if (d.type === 'pouvoir' || d.exhaust) C.exhaust.push(c); else C.discard.push(c);
    C.sel = null;
    if (!checkEnd()) renderCombat();
  }

  // Clone de la carte qui vole vers sa cible (ou vers le héros) ; clics bloqués (busy) pendant le vol
  async function flyCard(c, target) {
    const el = app.querySelector(`.hand .card[data-uid="${c.uid}"]`);
    const to = app.querySelector(`.ent[data-uid="${target ? target.uid : 'p'}"] .unit`);
    if (!el || !to || calm() || window.__edp?.fast || typeof el.animate !== 'function') return;
    busy = true;
    let fly = null;
    try {
      const a = el.getBoundingClientRect(), b = to.getBoundingClientRect();
      fly = el.cloneNode(true);
      fly.classList.add('flying'); fly.classList.remove('sel');
      Object.assign(fly.style, { left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', height: a.height + 'px', fontSize: getComputedStyle(el).fontSize });
      document.body.appendChild(fly);
      el.style.visibility = 'hidden';
      const dx = b.left + b.width / 2 - a.left - a.width / 2, dy = b.top + b.height / 2 - a.top - a.height / 2;
      fly.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) scale(.35) rotate(10deg)`, opacity: .4 }],
        { duration: FLY_MS, easing: 'cubic-bezier(.5, 0, .9, .6)', fill: 'forwards' });
      await sleep(FLY_MS);
    } catch { /* animation indisponible : la carte s'applique sans vol */ } finally {
      fly?.remove();
      busy = false; // jamais bloqué, même si l'animation échoue
    }
  }

  async function endTurn() {
    if (busy || C.over) return;
    busy = true;
    hideTip();
    C.sel = null;
    C.discard.push(...C.hand); C.hand = [];
    if (C.P.st.zen) G.apply(C.P, 'serenity', C.P.st.zen);
    if (C.P.st.serenity) { G.block(C.P.st.serenity); C.P.st.serenity--; }
    if (hasRelic('lotus')) G.block(2);
    decay(C.P);
    renderCombat();
    banner('Tour ennemi', 'red');
    await sleep(500);
    for (const e of alive()) {
      await sleep(380);
      e.block = 0;
      tickPoison(e);
      if (e.hp <= 0) { renderCombat(); if (checkEnd()) { busy = false; return; } continue; }
      const m = e.intent;
      if (m.b) e.block += m.b;
      if (m.s) e.st.str = (e.st.str || 0) + m.s;
      if (m.heal) { e.hp = Math.min(e.maxHp, e.hp + m.heal); floaters.push({ uid: e.uid, text: `+${m.heal} PV`, cls: 'heal' }); }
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
    await sleep(300);
    busy = false;
    startTurn();
  }

  function checkEnd() {
    if (C.over) return true;
    if (run.hp <= 0) { C.over = true; SFX.play('lose'); renderCombat(); setTimeout(() => endRun(false), 900); return true; }
    if (!alive().length) { C.over = true; SFX.play('win'); renderCombat(); banner('Victoire !', 'gold'); setTimeout(winCombat, 900); return true; }
    return false;
  }

  // Intention lisible : icône + valeur, phrase complète en infobulle
  function intentInfo(e) {
    const m = e.intent, parts = [], words = [];
    if (m.a) {
      const d = calcDmg(e, C.P, m.a), h = m.h || 1;
      parts.push(`<span class="i-atk">⚔ ${d}${h > 1 ? '<small>×' + h + '</small>' : ''}</span>`);
      words.push(`attaquer pour <b>${d}</b> dégâts${h > 1 ? ` (${h} fois, total ${d * h})` : ''}`);
    }
    if (m.b) { parts.push(`<span class="i-def">🛡 ${m.b}</span>`); words.push(`gagner ${m.b} armure`); }
    if (m.s) { parts.push(`<span class="i-buf">▲</span>`); words.push(`gagner ${m.s} Force`); }
    const debs = [m.weak && `${m.weak} Faiblesse`, m.vuln && `${m.vuln} Vulnérable`, m.poison && `${m.poison} Malédiction`].filter(Boolean);
    if (debs.length) { parts.push(`<span class="i-deb">✖</span>`); words.push(`vous infliger ${debs.join(', ')}`); }
    if (m.heal) { parts.push(`<span class="i-heal">♥</span>`); words.push(`se soigner de ${m.heal} PV`); }
    return { html: parts.join(''), text: `<b>${esc(m.n)}</b><br>Va ${words.join(', ')}.` };
  }
  const statusHtml = ent => `<div class="statuses">${Object.entries(ent.st).filter(([, n]) => n > 0).map(([k, n]) =>
    `<span class="st ${STATUS[k].good ? 'good' : 'bad'}" ${tipAttr(`<b>${STATUS[k].name} ${n}</b><br>${esc(STATUS[k].desc(n))}`)}>${STATUS[k].icon} ${n}</span>`).join('')}</div>`;
  const barHtml = ent => `<div class="bar ${ent.block ? 'shielded' : ''}">
      ${ent.block ? `<em class="blockb" ${tipAttr(`<b>Armure ${ent.block}</b><br>Absorbe les prochains dégâts.`)}>🛡 ${ent.block}</em>` : ''}
      <div class="trail" style="width:${(C.hpShown[ent.uid] ?? ent.hp) / ent.maxHp * 100}%" data-to="${ent.hp / ent.maxHp * 100}"></div>
      <div class="fill" style="width:${ent.hp / ent.maxHp * 100}%"></div><span>${ent.hp} / ${ent.maxHp}</span></div>`;

  // Aperçu des dégâts de la carte sélectionnée sur chaque ennemi
  function previewOn(e) {
    if (!C.sel) return '';
    const v = cval(C.sel);
    if (v.d == null) return '';
    const d = calcDmg(C.P, e, v.d) * (v.h || 1);
    return `<div class="preview">-${d}</div>`;
  }

  function renderCombat() {
    hideTip(); // l'élément survolé/touché va disparaître
    const P = C.P;
    const bg = C.kind === 'boss' ? 'bg_boss' : C.kind === 'elite' ? 'bg_elite' : 'bg_temple';
    const playable = C.hand.some(c => ccost(c) <= C.energy);
    app.innerHTML = `${hud()}
      <div class="screen combat ${C.kind}" style="--scene:url('assets/sprites/${bg}.png')">
        <div class="arena">
          <div class="ent player" data-uid="p">
            <div class="intent-space"></div>
            ${spr('hero_' + run.char, 'unit')}
            <div class="ename">${esc(P.name)}</div>
            ${barHtml(P)}${statusHtml(P)}
          </div>
          <div class="foes">${C.enemies.map(e => {
            const it = e.hp > 0 ? intentInfo(e) : null;
            return `
            <div style="--dt:-${dyingFor(e)}ms" class="ent foe ${e.hp <= 0 ? (dyingFor(e) >= DIE_MS ? 'dead' : 'dying') : ''} ${C.sel ? 'targetable' : ''} ${e.anim ? 'lunge' : ''} ${ENEMIES[e.id].boss ? 'boss' : ''}" data-uid="${e.uid}">
              <div class="intent-space">${it ? `<div class="intent" ${tipAttr(it.text)}>${it.html}</div>` : ''}</div>
              ${previewOn(e)}
              ${spr('enemy_' + e.id, 'unit')}
              <div class="ename">${esc(e.name)}</div>
              ${barHtml(e)}${statusHtml(e)}
            </div>`;
          }).join('')}</div>
        </div>
        <div class="bottom">
          <div class="side">
            <div class="energy ${C.energy === 0 ? 'empty' : ''}" ${tipAttr('<b>Énergie</b><br>Chaque carte coûte de l\'énergie (rond en haut à gauche). Rechargée à chaque tour.')}>
              <b>${C.energy}</b><small>/ ${C.maxEnergy}</small></div>
            <button class="pile" id="pile-draw" ${tipAttr('Pioche : cartes restantes. Clic pour voir.')}>🂠 <b>${C.draw.length}</b><small>Pioche</small></button>
          </div>
          <div class="hand">${C.hand.map((c, i) => cardHtml(c, `${ccost(c) > C.energy ? 'nope' : ''} ${C.sel?.uid === c.uid ? 'sel' : ''} ${C.shown.has(c.uid) ? '' : 'deal'}`)
            .replace('<div class="cost">', `<div class="key">${i + 1}</div><div class="cost">`)).join('')}</div>
          <div class="side">
            <button class="btn end ${playable ? '' : 'ready'}" id="btn-end" ${busy || C.over ? 'disabled' : ''} ${tipAttr('Terminer le tour (touche E)')}>Fin du tour</button>
            <div class="piles">
              <button class="pile" id="pile-disc" ${tipAttr('Défausse : remélangée dans la pioche quand celle-ci est vide.')}>♻ <b>${C.discard.length}</b><small>Défausse</small></button>
              ${C.exhaust.length ? `<button class="pile" id="pile-exh" ${tipAttr('Cartes épuisées et pouvoirs joués (retirés pour ce combat).')}>✕ <b>${C.exhaust.length}</b><small>Épuisées</small></button>` : ''}
            </div>
          </div>
        </div>
        ${C.sel ? `<div class="hint">Choisissez une cible pour <b>${esc(cname(C.sel))}</b> · clic droit ou Échap pour annuler</div>` : ''}
      </div>`;
    bindHud();
    document.getElementById('btn-end').addEventListener('click', endTurn);
    document.getElementById('pile-draw').addEventListener('click', () => deckModal('Pioche (ordre caché)', [...C.draw].sort(() => 0), null));
    document.getElementById('pile-disc').addEventListener('click', () => deckModal('Défausse', C.discard, null));
    document.getElementById('pile-exh')?.addEventListener('click', () => deckModal('Cartes épuisées', C.exhaust, null));
    app.querySelectorAll('.hand .card').forEach(el => el.addEventListener('click', ev => {
      ev.stopPropagation();
      selectCard(C.hand.find(x => x.uid === +el.dataset.uid));
    }));
    app.querySelectorAll('.foe').forEach(el => el.addEventListener('click', () => {
      const e = C.enemies.find(x => x.uid === el.dataset.uid);
      if (C.sel && e.hp > 0) playCard(C.sel, e);
    }));
    app.querySelector('.combat').addEventListener('contextmenu', ev => { ev.preventDefault(); cancelSel(); });
    fitHand();
    animateCombat();
    flushFloaters();
    // Page « effets » différée : jamais pendant le tour ennemi (busy), affichée au rendu suivant
    if (!busy && !C.over && [P, ...C.enemies].some(e => e.hp > 0 && BOOK_ST.some(k => e.st[k] > 0))) bookTrigger('status');
  }
  // Ne joue que ce qui a changé depuis le rendu précédent (le DOM est recréé à chaque action)
  // Dissolution : un nouveau rendu pendant les 700 ms reprend l'animation où elle en était (animation-delay négatif)
  const DIE_MS = 700;
  const dyingFor = e => (C.died[e.uid] == null ? 0 : Math.round(performance.now() - C.died[e.uid]));
  function animateCombat() {
    let k = 0;
    app.querySelectorAll('.hand .card.deal').forEach(el => { el.style.animationDelay = (k++ * 40) + 'ms'; });
    C.shown = new Set(C.hand.map(c => c.uid));
    app.querySelectorAll('.bar .trail').forEach(t => { void t.offsetWidth; t.style.width = t.dataset.to + '%'; });
    [C.P, ...C.enemies].forEach(e => { C.hpShown[e.uid] = e.hp; if (e.hp <= 0 && !e.isPlayer && C.died[e.uid] == null) C.died[e.uid] = performance.now(); });
    if (C.shake && !calm()) { app.classList.remove('shake'); void app.offsetWidth; app.classList.add('shake'); }
    C.shake = false;
  }
  // Recouvrement des cartes calculé sur la largeur réelle de la main (dépend de l'écran)
  function fitHand() {
    const h = app.querySelector('.hand'), n = h?.children.length;
    if (!n) return;
    const cw = h.children[0].offsetWidth, room = h.clientWidth - parseFloat(getComputedStyle(h).paddingLeft);
    h.style.setProperty('--ov', Math.max(0, (n * cw - room) / Math.max(1, n - 1)) + 'px');
  }
  window.addEventListener('resize', fitHand);
  function selectCard(c) {
    if (!c || busy || C.over) return;
    if (ccost(c) > C.energy) { toast('Pas assez d\'énergie'); return; }
    if (cdef(c).target === 'enemy') {
      const al = alive();
      if (al.length === 1) return playCard(c, al[0]);
      C.sel = C.sel?.uid === c.uid ? null : c; renderCombat();
    } else playCard(c, null);
  }
  const cancelSel = () => { if (C?.sel) { C.sel = null; renderCombat(); } };

  // Raccourcis clavier en combat : 1-9 carte (ou cible si une carte est sélectionnée), E fin du tour, Échap annuler
  document.addEventListener('keydown', ev => {
    if (!C || C.over || !app.querySelector('.combat') || document.querySelector('.modal')) return;
    if (ev.key === 'Escape') return cancelSel();
    if (ev.key === 'e' || ev.key === 'E') return endTurn();
    const k = +ev.key;
    if (k >= 1 && k <= 9) {
      if (C.sel) { const e = alive()[k - 1]; if (e) playCard(C.sel, e); }
      else selectCard(C.hand[k - 1]);
    }
  });

  function flushFloaters() {
    floaters.splice(0).forEach((f, k) => {
      const host = app.querySelector(`.ent[data-uid="${f.uid}"]`);
      if (!host) return;
      const s = document.createElement('div');
      s.className = 'floater ' + f.cls; s.textContent = f.text;
      s.style.animationDelay = (k * 0.1) + 's';
      host.appendChild(s);
      if (f.cls === 'dmg' || f.cls === 'poi') host.classList.add('hurt');
      setTimeout(() => s.remove(), 1300);
    });
  }

  function winCombat() {
    const kind = C.kind;
    C = null;
    if (kind === 'boss') return endRun(true);
    run.combats++;
    if (hasRelic('plume')) run.hp = Math.min(run.maxHp, run.hp + RELICS.plume.v);
    if (kind === 'elite') run.elites++;
    let gold = kind === 'elite' ? rnd(28, 38) : rnd(12, 20);
    if (hasRelic('scarab')) gold = Math.floor(gold * RELICS.scarab.v);
    if (hasRelic('bol')) gold += 12;
    run.gold += gold;
    const relic = kind === 'elite' ? randomRelic() : null;
    if (relic) addRelic(relic);
    const potion = Math.random() < (kind === 'elite' ? 0.6 : 0.4) ? givePotion() : null;
    const choices = rollCards(3, kind === 'elite' ? 0.35 : 0.15);
    const loot = [`<div class="loot-item">● <b>+${gold} or</b></div>`];
    if (relic) loot.push(`<div class="loot-item">${spr('relic_' + relic, 'relic-ico')} <b>${esc(RELICS[relic].name)}</b><small>${esc(RELICS[relic].desc)}</small></div>`);
    if (potion) loot.push(`<div class="loot-item">${spr('potion_' + potion, 'relic-ico')} <b>${esc(POTIONS[potion].name)}</b><small>${esc(POTIONS[potion].desc)}</small></div>`);
    app.innerHTML = `${hud()}<div class="screen reward">
      <h2>Victoire !</h2>
      <div class="loot">${loot.join('')}</div>
      <h3>Ajoutez une carte à votre deck</h3>
      <div class="choices">${choices.map(c => cardHtml(c)).join('')}</div>
      <button class="btn" id="skip">Passer (garder le deck tel quel)</button></div>`;
    bindHud();
    app.querySelectorAll('.choices .card').forEach(el => el.addEventListener('click', () => {
      const c = choices.find(x => x.uid === +el.dataset.uid);
      run.deck.push(c); hideTip(); toast(`<b>${esc(cname(c))}</b> ajoutée au deck`); showMap();
    }));
    document.getElementById('skip').addEventListener('click', showMap);
    bookTrigger('reward');
  }

  // ---------------------------------------------------------------- Repos / boutique / événements
  function showRest() {
    const heal = Math.min(Math.floor(run.maxHp * 0.3), run.maxHp - run.hp);
    app.innerHTML = `${hud()}<div class="screen rest">
      ${spr('scene_autel', 'scene')}
      <h2>Autel sacré</h2><p>Une flamme éternelle brûle devant les statues de dieux oubliés. Choisissez <b>une</b> action.</p>
      <div class="row">
        <button class="btn big" id="r-heal">🔥 Prier<small>Récupérer ${heal} PV</small></button>
        <button class="btn big" id="r-up">⚒ Forger<small>Améliorer une carte</small></button>
      </div></div>`;
    bindHud();
    document.getElementById('r-heal').addEventListener('click', () => { run.hp = Math.min(run.maxHp, run.hp + heal); showMap(); });
    document.getElementById('r-up').addEventListener('click', () => upgradeFlow(showMap, showRest));
    bookTrigger('rest');
  }
  function upgradeFlow(done, cancel) {
    const ok = run.deck.filter(c => !c.up);
    if (!ok.length) return message('Rien à améliorer', 'Toutes vos cartes sont déjà améliorées.', done);
    deckModal('Améliorer une carte (aperçu de la version améliorée)', ok, c => { c.up = true; toast(`<b>${esc(cname(c))}</b> améliorée !`); done(); }, cancel, true);
  }
  function removeFlow(done, cancel) {
    deckModal('Retirer une carte du deck', run.deck, c => { run.deck = run.deck.filter(x => x.uid !== c.uid); toast(`<b>${esc(cname(c))}</b> retirée`); done(); }, cancel);
  }

  function showShop() {
    const cards = rollCards(5, 0.25).map(c => ({ c, price: cdef(c).rarity === 'rare' ? rnd(130, 160) : rnd(50, 75) }));
    const relics = [randomRelic(), randomRelic()].filter((r, i, a) => r && a.indexOf(r) === i).map(r => ({ r, price: rnd(140, 170) }));
    const pots = shuffle(Object.keys(POTIONS)).slice(0, 2).map(p => ({ p, price: rnd(45, 65) }));
    let removePrice = 75;
    const render = () => {
      app.innerHTML = `${hud()}<div class="screen shop">
        <div class="merchant">${spr('npc_marchand', 'npc')}<p>« Des trésors de tous les panthéons, voyageur. Tout a un prix. »</p></div>
        <h3>Cartes</h3>
        <div class="choices">${cards.map((s, k) => `<div class="shop-item ${s.sold ? 'sold' : ''} ${run.gold < s.price ? 'poor' : ''}" data-k="${k}">${cardHtml(s.c)}<div class="price">● ${s.price}</div></div>`).join('')}</div>
        <h3>Reliques, potions & services</h3>
        <div class="row">
          ${relics.map((s, k) => `<button class="btn ware relic-buy ${s.sold ? 'sold' : ''}" data-k="${k}" ${s.sold || run.gold < s.price ? 'disabled' : ''} ${tipAttr(esc(RELICS[s.r].desc))}>
            ${spr('relic_' + s.r, 'ware-ico')}<span>${esc(RELICS[s.r].name)}</span><b>● ${s.price}</b></button>`).join('')}
          ${pots.map((s, k) => `<button class="btn ware pot-buy ${s.sold ? 'sold' : ''}" data-k="${k}" ${s.sold || run.gold < s.price ? 'disabled' : ''} ${tipAttr(esc(POTIONS[s.p].desc))}>
            ${spr('potion_' + s.p, 'ware-ico')}<span>${esc(POTIONS[s.p].name)}</span><b>● ${s.price}</b></button>`).join('')}
          <button class="btn ware" id="s-rem" ${run.gold < removePrice || removePrice < 0 ? 'disabled' : ''} ${tipAttr('Un deck plus petit pioche plus souvent vos meilleures cartes.')}>
            <span class="ware-ico big">✂</span><span>Retirer une carte</span><b>${removePrice < 0 ? 'Vendu' : '● ' + removePrice}</b></button>
        </div>
        <button class="btn big" id="s-leave">Partir →</button></div>`;
      bindHud();
      app.querySelectorAll('.shop-item:not(.sold)').forEach(el => el.addEventListener('click', () => {
        const s = cards[+el.dataset.k];
        if (run.gold < s.price) return toast('Pas assez d\'or');
        run.gold -= s.price; s.sold = true; run.deck.push(s.c); SFX.play('coin'); hideTip(); render();
      }));
      app.querySelectorAll('.relic-buy').forEach(el => el.addEventListener('click', () => {
        const s = relics[+el.dataset.k]; run.gold -= s.price; s.sold = true; addRelic(s.r); SFX.play('coin'); hideTip(); render();
      }));
      app.querySelectorAll('.pot-buy').forEach(el => el.addEventListener('click', () => {
        const s = pots[+el.dataset.k];
        if (!givePotion(s.p)) return;
        run.gold -= s.price; s.sold = true; SFX.play('coin'); hideTip(); render();
      }));
      document.getElementById('s-rem').addEventListener('click', () => removeFlow(() => { run.gold -= removePrice; removePrice = -1; SFX.play('coin'); render(); }, render));
      document.getElementById('s-leave').addEventListener('click', showMap);
    };
    render();
    bookTrigger('shop');
  }

  function showEvent(ev) {
    let after = showMap;
    const notes = [];
    const api = {
      run,
      heal: n => { run.hp = Math.min(run.maxHp, run.hp + n); notes.push(`+${n} PV`); },
      damage: n => { run.hp = Math.max(1, run.hp - n); },
      gold: n => { run.gold += n; },
      note: t => notes.push(t),
      potion: () => { const p = givePotion(); if (p) notes.push(`Vous recevez : <b>${esc(POTIONS[p].name)}</b> — ${esc(POTIONS[p].desc)}`); },
      relic: () => { const r = randomRelic(); if (r) { addRelic(r); after = () => message('Relique obtenue', `<b>${esc(RELICS[r].name)}</b> : ${esc(RELICS[r].desc)}`, showMap, spr('relic_' + r, 'big-relic')); } },
      pickCard: rarity => { const ch = rollCards(3, rarity === 'rare' ? 1 : 0.15); after = () => cardChoice('Choisissez une carte', ch, showMap); },
      removeCard: () => { after = () => removeFlow(showMap, showMap); },
      upgradeCard: () => { after = () => upgradeFlow(showMap, showMap); },
      upgradeRandom: n => {
        const ok = shuffle(run.deck.filter(c => !c.up)).slice(0, n);
        ok.forEach(c => { c.up = true; });
        if (ok.length) notes.push(`Cartes améliorées : ${ok.map(c => `<b>${esc(cname(c))}</b>`).join(', ')}`);
      },
    };
    app.innerHTML = `${hud()}<div class="screen event">
      ${spr('event_' + ev.id, 'scene')}
      <h2>${esc(ev.title)}</h2><p class="story">${esc(ev.text)}</p>
      <div class="col">${ev.choices.map((c, k) => `<button class="btn choice" data-k="${k}" ${c.cond && !c.cond(api) ? 'disabled' : ''}>${esc(c.label)}</button>`).join('')}</div></div>`;
    bindHud();
    app.querySelectorAll('.event .choice').forEach(b => b.addEventListener('click', () => {
      ev.choices[+b.dataset.k].do(api);
      if (notes.length && after === showMap) return message(ev.title, notes.join('<br>'), showMap);
      if (notes.length) toast(notes.join('<br>'));
      after();
    }));
    bookTrigger('event');
  }

  function cardChoice(title, choices, done) {
    app.innerHTML = `${hud()}<div class="screen reward"><h2>${esc(title)}</h2>
      <div class="choices">${choices.map(c => cardHtml(c)).join('')}</div><button class="btn" id="skip">Passer</button></div>`;
    bindHud();
    app.querySelectorAll('.choices .card').forEach(el => el.addEventListener('click', () => { run.deck.push(choices.find(c => c.uid === +el.dataset.uid)); hideTip(); done(); }));
    document.getElementById('skip').addEventListener('click', done);
  }

  function message(title, html, done, art = '') {
    app.innerHTML = `${run ? hud() : ''}<div class="screen msg">${art}<h2>${esc(title)}</h2><p>${html}</p><button class="btn big" id="ok">Continuer</button></div>`;
    if (run) bindHud();
    document.getElementById('ok').addEventListener('click', done);
  }

  // Modale de deck : sans onPick = consultation ; preview = montre la version améliorée
  function deckModal(title, cards, onPick, onCancel, preview = false) {
    hideTip();
    const m = document.createElement('div');
    m.className = 'modal';
    const sorted = [...cards].sort((a, b) => cname(a).localeCompare(cname(b)));
    m.innerHTML = `<div class="modal-box"><h2>${esc(title)}</h2>
      <div class="choices grid">${sorted.length ? sorted.map(c => cardHtml(preview ? { ...c, up: true } : c, onPick ? 'pickable' : '')).join('') : '<p>Aucune carte.</p>'}</div>
      <button class="btn" id="m-close">${onPick ? 'Annuler' : 'Fermer'}</button></div>`;
    document.body.appendChild(m);
    const close = () => { m.remove(); hideTip(); document.removeEventListener('keydown', onKey); };
    const onKey = e => { if (e.key === 'Escape') { close(); onCancel?.(); } };
    document.addEventListener('keydown', onKey);
    m.querySelector('#m-close').addEventListener('click', () => { close(); onCancel?.(); });
    m.addEventListener('click', e => { if (e.target === m) { close(); onCancel?.(); } });
    if (onPick) m.querySelectorAll('.card').forEach(el => el.addEventListener('click', () => {
      close(); onPick(cards.find(c => c.uid === +el.dataset.uid));
    }));
  }

  // ---------------------------------------------------------------- Livre tutoriel (Grimoire)
  // Une seule fenêtre à la fois : les déclencheurs simultanés s'ajoutent à la fenêtre ouverte.
  let book = null; // { el, pages, k, toc, thens }
  const BOOK_ST = ['str', 'weak', 'vuln', 'poison', 'serenity']; // statuts expliqués par la page « effets »
  const bookBtn = `<button class="btn small" id="btn-book" aria-label="Grimoire" ${tipAttr('<b>Le Grimoire</b><br>Toutes les règles du jeu, à relire quand tu veux.')}>📖 <span class="lbl">Grimoire</span></button>`;
  // Boutons du HUD et du titre : Grimoire + son (le bouton son se redessine lui-même)
  // Mis à jour sur place : le focus clavier reste sur le bouton
  const bindMute = () => document.getElementById('btn-mute')?.addEventListener('click', e => {
    meta.mute = SFX.muted = !meta.mute; saveMeta();
    const b = e.currentTarget;
    b.textContent = meta.mute ? '🔇' : '🔊';
    b.setAttribute('aria-label', meta.mute ? 'Activer le son' : 'Couper le son');
    b.setAttribute('aria-pressed', meta.mute);
    b.dataset.tip = meta.mute ? 'Son coupé : clic pour le remettre' : 'Couper le son';
    hideTip();
  });
  const bindBookBtn = () => { document.getElementById('btn-book')?.addEventListener('click', () => openBook()); bindMute(); };
  const muteBtn = () => `<button class="btn small" id="btn-mute" aria-pressed="${meta.mute}" aria-label="${meta.mute ? 'Activer le son' : 'Couper le son'}" ${tipAttr(meta.mute ? 'Son coupé : clic pour le remettre' : 'Couper le son')}>${meta.mute ? '🔇' : '🔊'}</button>`;
  const markSeen = id => { if (!meta.book.includes(id)) { meta.book.push(id); saveMeta(); } };

  function bookTrigger(trigger) {
    const pages = BOOK.filter(p => p.trigger === trigger && !meta.book.includes(p.id) && !book?.pages.includes(p));
    if (!pages.length || book?.toc) return; // rien de neuf, ou lecture libre en cours : ne pas interrompre
    if (book) { book.pages.push(...pages); renderBook(); return; }
    showBook({ pages, k: 0, toc: false, thens: [] }); // thens : bannières retenues pendant la lecture guidée
  }
  // Lecture libre, en commençant par le sommaire
  function openBook() {
    if (!book) showBook({ pages: BOOK, k: -1, toc: true, thens: [] });
  }
  function showBook(b) {
    hideTip();
    book = b;
    b.el = document.createElement('div');
    b.el.className = 'modal book';
    document.body.appendChild(b.el);
    app.inert = true; // focus piégé dans le livre
    b.el.addEventListener('click', onBookClick);
    document.addEventListener('keydown', onBookKey);
    renderBook();
  }
  function closeBook() {
    if (!book) return;
    const thens = book.thens;
    book.el.remove(); book = null; hideTip();
    app.inert = false;
    document.removeEventListener('keydown', onBookKey);
    thens.forEach(f => f());
  }
  const bookGo = d => { const k = book.k + d; if (k >= 0 && k < book.pages.length) { book.k = k; renderBook(); } };
  function onBookKey(e) {
    if (e.key === 'Escape' || (e.key === 'Enter' && !e.target.closest?.('.book button'))) { e.preventDefault(); closeBook(); }
    else if (e.key === 'ArrowRight') bookGo(1);
    else if (e.key === 'ArrowLeft') bookGo(-1);
  }
  function onBookClick(e) {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.id === 'book-ok') closeBook();
    else if (t.id === 'book-next') bookGo(1);
    else if (t.id === 'book-prev') bookGo(-1);
    else if (t.id === 'book-toc') { book.k = -1; renderBook(); }
    else if (t.dataset.page) { book.k = +t.dataset.page; renderBook(); }
    else if (t.id === 'book-reset') {
      meta.book = []; saveMeta();
      toast('Les pages se rouvriront d\'elles-mêmes au bon moment.');
      renderBook();
    }
  }
  function renderBook() {
    SFX.play('page');
    const b = book, n = b.pages.length, focusId = document.activeElement?.id;
    hideTip();
    if (b.k < 0) {
      b.el.innerHTML = `<div class="book-box toc"><h2>📖 Le Grimoire du Panthéon</h2>
        <p class="book-sub">Toutes les règles du jeu. Clique sur une page pour la lire.</p>
        <div class="book-toc">${BOOK.map((p, i) => {
          const seen = meta.book.includes(p.id);
          return `<button class="btn toc-item ${seen ? '' : 'new'}" data-page="${i}">${esc(p.title)}${seen ? '' : '<small>à découvrir</small>'}</button>`;
        }).join('')}</div>
        <div class="book-foot">
          <button class="btn small" id="book-reset" ${tipAttr('Les pages se rouvriront d\'elles-mêmes au bon moment, comme lors de ta première partie.')}>Revoir les conseils</button>
          <button class="btn" id="book-ok">Fermer</button>
        </div></div>`;
      return bookFocus(focusId);
    }
    const p = b.pages[b.k];
    markSeen(p.id);
    b.el.innerHTML = `<div class="book-box">
      <div class="book-spread">
        <div class="book-art">${p.art.map(a => spr(a, 'book-spr')).join('')}</div>
        <div class="book-text"><h2>${esc(p.title)}</h2><p>${kw(p.html)}</p></div>
      </div>
      <div class="book-foot">
        ${b.toc ? '<button class="btn small" id="book-toc">☰ Sommaire</button>' : ''}
        <button class="btn small" id="book-prev" ${b.k === 0 ? 'disabled' : ''} aria-label="Page précédente">◀</button>
        <span class="book-n">${b.k + 1} / ${n}</span>
        <button class="btn small" id="book-next" ${b.k === n - 1 ? 'disabled' : ''} aria-label="Page suivante">▶</button>
        <button class="btn" id="book-ok">${b.toc ? 'Fermer' : 'Compris !'}</button>
      </div></div>`;
    bookFocus(focusId);
  }
  // Garde le focus sur le même bouton après re-rendu (◀ ▶ au clavier), sinon sur #book-ok
  function bookFocus(id) {
    const el = id && book.el.querySelector('#' + id);
    (el && !el.disabled ? el : book.el.querySelector('#book-ok')).focus();
  }

  // ---------------------------------------------------------------- Fin de run & méta
  function endRun(won) {
    C = null;
    const shards = (run.floor + 1) + run.elites * 2 + (won ? 10 : 0);
    meta.shards += shards; meta.earned += shards;
    if (won) meta.wins++;
    saveMeta();
    const newly = Object.keys(CHARACTERS).filter(k => meta.earned >= CHARACTERS[k].unlock && meta.earned - shards < CHARACTERS[k].unlock);
    app.innerHTML = `<div class="screen end ${won ? 'won' : 'lost'}">
      ${won ? spr('enemy_apophis', 'scene dim') : spr('hero_' + run.char, 'scene dim')}
      <h1>${won ? 'Le Chaos est vaincu !' : 'Votre écho s\'éteint...'}</h1>
      <p>${won ? 'Apophis retourne aux ténèbres. Les dieux de tous les panthéons chantent votre nom.' : `Tombé à l'étage ${run.floor + 1} sur ${FLOORS + 1}.`}</p>
      <div class="stats"><span>Ennemis vaincus <b>${run.kills}</b></span><span>Élites <b>${run.elites}</b></span><span>Cartes <b>${run.deck.length}</b></span></div>
      <p class="gain">+${shards} Éclats divins ✧</p>
      ${newly.map(k => `<p class="unlock">Nouveau héros débloqué : <b>${esc(CHARACTERS[k].name)}</b> !</p>`).join('')}
      <button class="btn big" id="again">Retour au temple</button></div>`;
    run = null;
    document.getElementById('again').addEventListener('click', showTitle);
    bookTrigger('end');
  }

  function showTitle() {
    app.innerHTML = `<div class="screen title">
      <h1 class="logo">Échos du Panthéon</h1>
      <p class="tag">Un deckbuilder rogue-like où s'affrontent les mythes du monde entier.</p>
      <h3>Choisissez votre héros</h3>
      <div class="chars">${Object.entries(CHARACTERS).map(([id, ch]) => {
        const ok = unlocked(id);
        return `<button class="char ${ok ? '' : 'locked'}" data-id="${id}" ${ok ? '' : 'disabled'} style="--c:${ch.color}">
          ${spr('hero_' + id, 'portrait')}
          <b>${esc(ch.name)}</b><em>${esc(ch.origin)} · ♥ ${ch.hp} PV</em>
          <span>${ok ? esc(ch.blurb) : `🔒 Gagnez ${ch.unlock} Éclats divins au total pour le débloquer<br>(${meta.earned} / ${ch.unlock})`}</span>
        </button>`;
      }).join('')}</div>
      <div class="meta-bar">
        <span ${tipAttr('Gagnés à chaque partie selon votre progression. Débloquent des héros et achètent des Bénédictions.')}>✧ ${meta.shards} Éclats divins</span>
        <button class="btn small" id="btn-bless">Bénédictions</button>
        <button class="btn small" id="btn-rules">Comment jouer</button>
        ${bookBtn}${muteBtn()}
      </div>
    </div>`;
    bindBookBtn();
    app.querySelectorAll('.char:not(.locked)').forEach(b => b.addEventListener('click', () => { hideTip(); newRun(b.dataset.id); }));
    document.getElementById('btn-bless').addEventListener('click', showBlessings);
    document.getElementById('btn-rules').addEventListener('click', showRules);
  }

  function showRules() {
    message('Comment jouer', `
      <b>But</b> : traverser 8 étages et vaincre Apophis, le Serpent du Chaos.<br><br>
      <b>Carte</b> : choisissez votre chemin entre combats, élites (relique garantie), autels, marchands et rencontres.<br><br>
      <b>Combat</b> : chaque tour, vous piochez 5 cartes et avez 3 <b class="kw k-energy">énergie</b>.
      Les ennemis affichent leur <b>prochaine action</b> : anticipez !
      L'<b class="kw k-block">armure</b> absorbe les dégâts mais disparaît au tour suivant.<br><br>
      <b>Entre les combats</b> : ajoutez des cartes, améliorez-les, trouvez reliques et potions.<br><br>
      <b>Raccourcis</b> : 1-9 jouer une carte · E fin du tour · Échap annuler.`, showTitle);
  }

  function showBlessings() {
    app.innerHTML = `<div class="screen bless"><h2>Bénédictions divines</h2>
      <p>Dépensez vos Éclats pour renforcer toutes vos futures parties. Vous avez <b class="gold">✧ ${meta.shards}</b>.</p>
      <div class="col">${BLESSINGS.map(b => {
        const lvl = meta.bless[b.id] || 0, max = lvl >= b.max, cost = b.cost(lvl);
        return `<button class="btn bl" data-id="${b.id}" ${max || meta.shards < cost ? 'disabled' : ''}>
          <b>${esc(b.name)}</b> <span class="lvl">niveau ${lvl} / ${b.max}</span><small>${esc(b.desc)}</small>${max ? '<em>MAX</em>' : `<em>✧ ${cost}</em>`}</button>`;
      }).join('')}</div>
      <button class="btn" id="back">← Retour</button></div>`;
    app.querySelectorAll('.bl').forEach(el => el.addEventListener('click', () => {
      const b = BLESSINGS.find(x => x.id === el.dataset.id), lvl = meta.bless[b.id] || 0;
      meta.shards -= b.cost(lvl); meta.bless[b.id] = lvl + 1; saveMeta(); showBlessings();
    }));
    document.getElementById('back').addEventListener('click', showTitle);
  }

  // Hook de test, inactif en jeu normal (index.html#debug seulement)
  if (location.hash === '#debug') {
    window.__edp = {
      fast: false, // true : pas de vol de carte (bots de test plus rapides)
      get busy() { return busy; }, get C() { return C; }, get run() { return run; },
      debugCombat(ids, handSize = 5, kind) {
        if (!run) newRun('hoplite');
        startCombat(ids, kind || (ids.some(id => ENEMIES[id].boss) ? 'boss' : ids.some(id => ENEMIES[id].elite) ? 'elite' : 'combat'));
        if (handSize > C.hand.length) { drawCards(handSize - C.hand.length); renderCombat(); }
      },
      // Affiche directement un écran de partie : map, shop, rest, reward, event (arg = id d'événement)
      screen(name, arg) {
        if (!run) newRun('hoplite');
        if (name === 'reward') { C = { kind: 'elite' }; return winCombat(); }
        ({ map: showMap, shop: showShop, rest: showRest, event: () => showEvent(EVENTS.find(e => e.id === arg) || EVENTS[0]) })[name]();
      },
    };
  }
  showTitle();
})();
