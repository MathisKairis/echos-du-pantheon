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
  // Hasard du jeu : Math.random, ou suite à graine (mulberry32) pour le Défi du jour. Animations et sons gardent Math.random.
  let rng = Math.random;
  const seeded = GameRules.seeded;
  const rnd = (a, b) => a + Math.floor(rng() * (b - a + 1));
  const pick = arr => arr[Math.floor(rng() * arr.length)];
  const shuffle = arr => { for (let i = arr.length - 1; i > 0; i--) { const j = rnd(0, i); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  // Vitesse du tour ennemi (réglage ⚙) : multiplie les pauses entre les actions ennemies
  const SPEEDS = { normal: ['Normale', 1], rapide: ['Rapide', .5], instant: ['Instantanée', 0] };
  const pause = ms => sleep(ms * SPEEDS[meta.speed][1]);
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
  const TOTAL_FLOORS = ACTS.reduce((t, a) => t + a.floors + 1, 0); // 21 étages, boss compris
  const absFloor = () => ACTS.slice(0, run.act).reduce((t, a) => t + a.floors + 1, 0) + run.floor + 1; // étage continu, 0 avant le 1er choix
  // Entier >= 0 fini, sinon 0 (la méta vient du disque : on ne lui fait pas confiance)
  const num = v => { v = Math.floor(Number(v)); return Number.isFinite(v) && v > 0 ? v : 0; };
  function loadMeta() {
    let m = null;
    try { m = JSON.parse(localStorage.getItem(META_KEY)); } catch { /* stockage indisponible ou corrompu */ }
    if (!m || typeof m !== 'object' || Array.isArray(m)) m = {};
    const bless = {}, mb = m.bless && typeof m.bless === 'object' ? m.bless : {};
    BLESSINGS.forEach(b => { const l = Math.min(b.max, num(mb[b.id])); if (l) bless[b.id] = l; });
    const book = Array.isArray(m.book) ? BOOK.map(p => p.id).filter(id => m.book.includes(id)) : [];
    const seen = {};
    for (const [kind, catalog] of Object.entries({ cards: CARDS, relics: RELICS, enemies: ENEMIES, achievements: Object.fromEntries(DIVINE.achievements.map(a => [a.id, a])) })) {
      seen[kind] = Array.isArray(m.seen?.[kind]) ? [...new Set(m.seen[kind].filter(id => Object.hasOwn(catalog, id)))] : [];
    }
    return { shards: num(m.shards), earned: num(m.earned), runs: num(m.runs), wins: num(m.wins), bless, book, seen, mute: m.mute === true,
      speed: Object.hasOwn(SPEEDS, m.speed) ? m.speed : 'normal', asc: ascOf(m.asc), daily: dailyOf(m.daily) };
  }
  // Ascension max débloquée par héros (0 à 10)
  function ascOf(a) {
    const out = {};
    Object.keys(CHARACTERS).forEach(k => { out[k] = Math.min(ASCENSION.length, num(a && typeof a === 'object' ? a[k] : 0)); });
    return out;
  }
  // Meilleur résultat du Défi du jour : { date: 'AAAA-MM-JJ', floor, won }
  function dailyOf(d) {
    if (!d || typeof d !== 'object' || !/^\d{4}-\d{2}-\d{2}$/.test(d.date)) return null;
    return { date: d.date, floor: Math.min(TOTAL_FLOORS, num(d.floor)), won: d.won === true };
  }
  let meta = loadMeta();
  SFX.muted = meta.mute;
  const saveMeta = () => { try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch { /* stockage indisponible */ } };
  function discover(kind, id) {
    if (meta.seen[kind] && !meta.seen[kind].includes(id)) { meta.seen[kind].push(id); saveMeta(); }
  }
  const unlocked = id => meta.earned >= CHARACTERS[id].unlock;

  // ---------------------------------------------------------------- Cartes
  let uidSeq = 1;
  const mkCard = (id, up = false) => { discover('cards', id); return { id, up, uid: uidSeq++ }; };
  const cdef = c => CARDS[c.id];
  const cval = c => (c.up ? cdef(c).vu : cdef(c).v);
  const ccost = c => (c.up && cdef(c).costU != null ? cdef(c).costU : cdef(c).cost);
  const cname = c => cdef(c).name + (c.up ? '+' : '');
  const TYPE_LABEL = { attaque: 'Attaque', 'compétence': 'Compétence', pouvoir: 'Pouvoir' };
  // Valeur d'un coup avant les modificateurs, comme lors de la résolution.
  function baseHit(c, target) {
    const v = cval(c);
    if (!C || !C.P) return v.d;
    const hand = Math.max(0, C.hand.length - (C.hand.some(x => x.uid === c.uid) ? 1 : 0));
    switch (c.id) {
      case 'titan': return Math.floor(C.P.block * v.p / 100);
      case 'ammit': return v.d + (target?.st.poison || 0);
      case 'karma': return (C.P.st.serenity || 0) * v.m;
      case 'katana': case 'nitoryu': return v.d + Math.min(v.m, hand);
      case 'pesee': return v.d + 2 * (target?.st.poison || 0);
      case 'samsara': return (C.P.st.serenity || 0) * v.m;
      case 'iaijutsu': return v.d + v.x * Math.min(v.m, hand);
      case 'tempete': return v.d * Math.min(v.m, hand);
      case 'aneantissement': return v.d * hand;
      case 'entaille': return v.d + Math.min(v.m, wounds(G));
      case 'pactesang': return v.d + Math.min(v.m, Math.floor((run.maxHp - run.hp + v.l) / 10)); // les PV sont payés avant le coup
      case 'executeur': return target && hurt(target) ? v.d * 2 : v.d;
      default: return v.d;
    }
  }

  // Description avec les dégâts réels en combat (Force, Faiblesse, Vulnérable de la cible)
  function cardDesc(c, target) {
    const d = cdef(c), v = { ...cval(c) };
    let html = esc(d.desc(v));
    if (C && C.P && d.type === 'attaque' && v.d != null && baseHit(c, target) === v.d && !['katana', 'nitoryu', 'iaijutsu', 'tempete', 'aneantissement', 'ammit', 'pesee', 'entaille', 'pactesang'].includes(c.id)) {
      const eff = calcDmg(C.P, target || { st: {} }, v.d);
      if (eff !== v.d) {
        html = esc(d.desc({ ...v, d: eff })).replace(`${eff} dégâts`, `<span class="${eff > v.d ? 'buff' : 'nerf'}">${eff}</span> dégâts`);
      }
    }
    return kw(html);
  }
  // Carte fusionnée : les deux images d'origine, coupées en diagonale
  const cardArt = (id, cls) => CARDS[id].from
    ? `<span class="fuse-art">${CARDS[id].from.map(x => spr('card_' + (CARDS[x].art || x), cls)).join('')}</span>`
    : spr('card_' + (CARDS[id].art || id), cls);
  const cardHtml = (c, extra = '', target = null) => {
    const d = cdef(c), plain = d.desc(cval(c)), tips = kwTips(plain);
    return `<div class="card ${d.type} r-${d.rarity} ${c.up ? 'up' : ''} ${extra}" role="button" tabindex="0" aria-label="${esc(cname(c) + ' : ' + plain)}" data-uid="${c.uid}" ${tips ? tipAttr(tips) : ''}>
      <div class="cost">${ccost(c)}</div>
      <div class="cname">${esc(cname(c))}</div>
      <div class="cart">${cardArt(c.id, 'cardart')}</div>
      <div class="ctype">${TYPE_LABEL[d.type]}${d.rarity === 'rare' ? ' · rare' : d.rarity === 'legendaire' ? ' · légendaire' : d.from ? ' · fusion' : ''}</div>
      <div class="cdesc ${plain.length > 80 ? 'xlong' : plain.length > 48 ? 'long' : ''}">${cardDesc(c, target)}</div>
    </div>`;
  };
  const poolFor = (charId, rarity) => Object.keys(CARDS).filter(k => CARDS[k].pool === charId && !['base', 'legendaire', 'fusion'].includes(CARDS[k].rarity) && (!rarity || CARDS[k].rarity === rarity));
  const rollCards = (n, rareChance) => {
    const out = new Set();
    let guard = 0;
    while (out.size < n && guard++ < 100) out.add(pick(poolFor(run.char, rng() < rareChance ? 'rare' : 'commune')));
    return [...out].map(id => mkCard(id));
  };

  // ---------------------------------------------------------------- Run
  let run = null;
  const RUN_KEY = 'edp-run-v1';
  let runSeed = '';
  function readCheckpoint() {
    try {
      const s = JSON.parse(localStorage.getItem(RUN_KEY));
      if (!s || s.version !== 1 || !s.run || !Object.hasOwn(CHARACTERS, s.run.char) ||
          !Number.isInteger(s.run.act) || !ACTS[s.run.act] || !Array.isArray(s.run.map) ||
          !Array.isArray(s.run.deck) || !s.run.deck.length || !s.run.deck.every(c => Object.hasOwn(CARDS, c.id)) ||
          !Object.hasOwn(ENEMIES, s.run.boss) || !Array.isArray(s.run.relics) ||
          !s.run.relics.every(r => Object.hasOwn(RELICS, r)) || !Array.isArray(s.run.potions) ||
          !s.run.potions.every(p => Object.hasOwn(POTIONS, p)) || !Number.isInteger(s.rng) || typeof s.seed !== 'string') return null;
      const r = s.run, floors = ACTS[r.act].floors;
      if (r.map.length !== floors + 1 || !Number.isInteger(r.floor) || r.floor < -1 || r.floor >= floors ||
          !Number.isFinite(r.hp) || !Number.isFinite(r.maxHp) || r.maxHp <= 0 ||
          !Number.isFinite(r.gold) || !r.stats || !r.stats.played ||
          !r.map.every((row, f) => Array.isArray(row) && row.length > 0 && row.every((n, i) =>
            n && n.f === f && n.i === i && Object.hasOwn(NODE, n.type) && Array.isArray(n.next) &&
            n.next.every(j => Number.isInteger(j) && j >= 0 && j < (r.map[f + 1]?.length || 0)))) ||
          (r.floor >= 0 && !r.map[r.floor]?.[r.node?.i])) return null;
      return s;
    } catch { return null; }
  }
  function saveCheckpoint() {
    try {
      if (run && rng.state) localStorage.setItem(RUN_KEY, JSON.stringify({ version: 1, run, seed: runSeed, rng: rng.state(), uidSeq, elapsed: Date.now() - run.stats.start }));
    } catch { /* Le jeu reste jouable sans stockage. */ }
  }
  function clearCheckpoint() { try { localStorage.removeItem(RUN_KEY); } catch { /* stockage indisponible */ } }
  function resumeRun() {
    const s = readCheckpoint();
    if (!s) return showTitle();
    run = s.run; runSeed = s.seed; rng = seeded(runSeed); rng.restore(s.rng);
    uidSeq = Math.max(Number(s.uidSeq) || 1, ...run.deck.map(c => (Number(c.uid) || 0) + 1));
    run.node = run.floor >= 0 ? run.map[run.floor]?.[run.node?.i] || null : null;
    if (run.floor >= 0 && !run.node) { run = null; clearCheckpoint(); return showTitle(); }
    run.stats.start = Date.now() - (Number(s.elapsed) || 0); // durée jouée, sans le temps d'absence
    C = null; busy = false; showMap();
  }
  const hasRelic = id => run.relics.includes(id);
  // floor < 0 : reliques de départ, pas de page « loot »
  const addRelic = id => { if (!id) return; run.relics.push(id); RELICS[id].onPick?.(run); discover('relics', id); if (run.floor >= 0) bookTrigger('loot'); };
  // Relique à combo déclenchée : son icône brille au prochain rendu
  const trigger = id => { if (!hasRelic(id)) return false; C.pings.add(id); return true; };
  const randomRelic = () => {
    const pool = Object.keys(RELICS).filter(k => !RELICS[k].starter && !RELICS[k].fusion && !run.relics.includes(k));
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

  // daily : Défi du jour (graine = date, sans Bénédictions, niveau 0)
  function newRun(charId, asc = 0, daily = null) {
    const ch = CHARACTERS[charId], A = ascParams(asc), bless = daily ? {} : meta.bless;
    runSeed = daily || `${Date.now()}-${Math.random()}`;
    rng = seeded(runSeed);
    const patron = daily ? null : patronSel;
    const maxHp = Math.round((ch.hp + 4 * (bless.vigueur || 0)) * A.maxHpMul) - (patron ? DIVINE.patronCost : 0);
    run = { char: charId, asc, daily, patron, omen: false, pactUsed: false, act: 0, maxHp, hp: maxHp, gold: 99 + 25 * (bless.tresor || 0), deck: ch.deck.map(id => mkCard(id)),
      relics: [], potions: A.startPotion ? ['nectar'] : [], floor: -1, node: null, map: null, elites: 0, kills: 0, combats: 0,
      stats: { dealt: 0, taken: 0, cards: 0, played: {}, gold: 0, start: Date.now() } }; // stats : écran de fin uniquement
    run.map = genMap();
    addRelic(ch.relic);
    if (bless.faveur) addRelic(randomRelic());
    meta.runs++; saveMeta();
    showMap();
  }

  // ---------------------------------------------------------------- Carte à embranchements
  // Étages par acte (+1 pour le boss) ; numérotation continue dans le HUD (1 à 16)
  function genMap() {
    const FLOORS = ACTS[run.act].floors, floors = [];
    for (let f = 0; f < FLOORS; f++) {
      const n = f === 0 ? 3 : rnd(3, 4);
      floors.push(Array.from({ length: n }, (_, i) => ({ f, i, n, type: nodeType(f), next: [] })));
      // Sur les étages libres, proposer une alternative au combat.
      if (f > 0 && f < FLOORS - 1 && !(f === 4 && run.act === 0)) {
        const row = floors[f];
        if (row.every(n => n.type === row[0].type)) {
          row[rnd(0, n - 1)].type = row[0].type === 'event' ? 'combat' : 'event';
        }
      }
    }
    floors.push([{ f: FLOORS, i: 0, n: 1, type: 'boss', next: [] }]);
    const rel = (i, len) => i / Math.max(1, len - 1);
    for (let f = 0; f < FLOORS; f++) {
      const cur = floors[f], nxt = floors[f + 1];
      cur.forEach((node, i) => {
        const j = nxt.length === 1 ? 0 : Math.round(i * (nxt.length - 1) / (cur.length - 1));
        node.next.push(j);
        if (rng() < 0.4 && nxt.length > 1) {
          const k = Math.min(nxt.length - 1, Math.max(0, j + (rng() < 0.5 ? -1 : 1)));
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
    // Boss de l'acte tiré avec la carte (graine du Défi du jour) ; ACTS[i].boss : id ou tableau d'ids
    const b = ACTS[run.act].boss;
    run.boss = Array.isArray(b) ? pick(b) : b;
    return floors;
  }
  function nodeType(f) {
    if (f === 0) return 'combat';
    if (f === 4 && run.act === 0) return 'tresor';
    if (f === ACTS[run.act].floors - 1) return 'repos';
    const w = [['combat', 45], ['event', 22], ['shop', 11], ...(f >= 2 ? [['elite', 13], ['repos', 9], ['pact', 5]] : [])];
    let r = rng() * w.reduce((s, x) => s + x[1], 0);
    for (const [t, p] of w) { if ((r -= p) < 0) return t; }
    return 'combat';
  }
  const NODE = {
    pact: { icon: '☾', label: 'Pacte', desc: 'Sacrifiez des PV max pour une offrande exceptionnelle.' },
    combat: { icon: '⚔', label: 'Combat', desc: 'Un combat ordinaire. Récompense : or + choix de carte.' },
    elite:  { icon: '☠', label: 'Élite', desc: 'Un ennemi redoutable. Récompense : relique garantie.' },
    repos:  { icon: '🔥', label: 'Autel', desc: 'Se soigner (30% PV) ou améliorer une carte.' },
    shop:   { icon: '⚖', label: 'Marchand', desc: 'Acheter cartes, reliques, potions ; retirer une carte.' },
    event:  { icon: '?', label: 'Oracle', desc: 'Une rencontre mystérieuse avec des choix.' },
    tresor: { icon: '◈', label: 'Trésor', desc: 'Une relique gratuite.' },
    boss:   { icon: '♛', label: 'Boss', desc: 'Le gardien de l\'acte, tiré au hasard à chaque partie.' },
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
      <div class="hud-c">Étage <b>${absFloor()}</b> / ${TOTAL_FLOORS}${run.asc ? ` <span class="hud-asc" ${tipAttr(`<b>Ascension ${run.asc}</b><br>${ascList(run.asc)}`)}>· Asc. ${run.asc}</span>` : ''}${run.daily ? ' · Défi' : ''}</div>
      <div class="hud-r">
        <div class="relics">${run.relics.map(r => `<span class="relic ${C?.pings?.has(r) ? 'ping' : ''}" data-id="${r}" ${tipAttr(`<b>${esc(RELICS[r].name)}</b><br>${esc(RELICS[r].desc)}`)}>${spr('relic_' + r, 'relic-ico')}</span>`).join('')}</div>
        <div class="pots">${pots}</div>
        <button class="btn small" id="btn-deck" ${tipAttr('Voir toutes vos cartes')}>🂠 Deck ${run.deck.length}</button>
        ${bookBtn}${setBtn}${muteBtn()}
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
    app.dataset.act = String(run.act);
    saveCheckpoint();
    C = null; document.getElementById('fx')?.replaceChildren(); // fin de combat : plus de braises ni d'étincelles
    const reachable = run.floor < 0 ? run.map[0].map((_, i) => i) : run.node.next;
    const yOf = f => f / ACTS[run.act].floors * 84 + 8; // marge pour que les nœuds ne débordent pas du cadre
    const rows = run.map.map((floor, f) => {
      const nodes = floor.map((n, i) => {
        const can = f === run.floor + 1 && reachable.includes(i);
        const cls = [`t-${n.type}`, can && 'can', n.visited && 'done', run.node === n && 'cur', !can && !n.visited && 'far'].filter(Boolean).join(' ');
        return `<button class="mnode ${cls}" aria-label="Étage ${f + 1} : ${NODE[n.type].label}" style="left:${(i + 1) / (floor.length + 1) * 100}%" data-f="${f}" data-i="${i}" ${can ? '' : 'disabled'}
          ${tipAttr(`<b>${NODE[n.type].label}</b><br>${n.type === 'boss' ? `Le gardien de l'acte : <b>${esc(ENEMIES[run.boss].name)}</b>.` : NODE[n.type].desc}`)}>${NODE[n.type].icon}</button>`;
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
        <p class="act-caption">Acte ${run.act + 1} · ${esc(ACTS[run.act].name)}</p>
        <h2>${run.floor < 0 ? 'Choisissez votre point de départ' : 'Choisissez votre prochaine étape'}</h2>
        <div class="map"><svg viewBox="0 0 100 100" preserveAspectRatio="none">${lines}</svg>${rows}</div>
        <div class="route-options" aria-label="Étapes accessibles">${reachable.map(i => {
          const n = run.map[run.floor + 1][i], info = NODE[n.type];
          return `<button class="btn route-option" data-route="${i}"><b>${info.icon} ${info.label}</b><small>${info.desc}</small></button>`;
        }).join('')}</div>
        <div class="legend">${Object.values(NODE).map(n => `<span ${tipAttr(n.desc)}><i>${n.icon}</i> ${n.label}</span>`).join('')}</div>
      </div>`;
    bindHud();
    app.querySelectorAll('[data-route]').forEach(b => b.addEventListener('click', () =>
      app.querySelector(`.mnode.can[data-i="${b.dataset.route}"]`)?.click()));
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
      case 'pact': return showPact();
      case 'combat': return startCombat(pick(run.floor < ACTS[run.act].easyUntil ? ACTS[run.act].easy : ACTS[run.act].hard), 'combat');
      case 'elite': return startCombat(pick(ACTS[run.act].elite), 'elite');
      case 'boss': return startCombat([run.boss], 'boss');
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
    if (kind === 'boss') SFX.play('boss');
    floaters.length = 0;
    // Montée en puissance (SCALING) et Ascension ; le boss n'a que les effets d'Ascension
    const S = SCALING, A = ascParams(run.asc), k = Math.max(0, run.floor + ACTS[run.act].scaleBase - S.from);
    const enemies = ids.map((id, n) => {
      discover('enemies', id);
      const d = ENEMIES[id], base = rnd(d.hp[0], d.hp[1]);
      const hp = Math.round(d.boss ? base * A.bossHp : base * (1 + k * S.hp) * (d.elite ? A.eliteHp : A.hpMul) * (ids.length > 1 ? S.duoHp : 1));
      return { uid: 'e' + n, id, name: d.name, hp, maxHp: hp, block: 0, st: d.boss && A.bossStr ? { str: A.bossStr } : {},
        dmgMul: d.boss ? 1 : (1 + k * S.dmg) * A.dmgMul, mi: d.elite || d.boss ? 0 : rnd(0, d.moves.length - 1), intent: null };
    });
    const P = { uid: 'p', isPlayer: true, name: CHARACTERS[run.char].name, block: 0, st: {}, get hp() { return run.hp; }, set hp(v) { run.hp = v; }, get maxHp() { return run.maxHp; } };
    C = { kind, enemies, P, chain: 0, awakened: false, draw: shuffle(run.deck.map(c => ({ ...c }))), hand: [], discard: [], exhaust: [], energy: 0, maxEnergy: 3, turn: 0, sel: null, over: false,
      // Animations : on ne rejoue que ce qui change d'un rendu à l'autre
      pings: new Set(), attacks: 0, shown: new Set(), hpShown: {}, died: {}, shake: 0, pAnim: false };
    if (kind === 'boss' && meta.speed !== 'instant') C.cinema = VisualEffects.cinema(ENEMIES[ids[0]].name.split(',')[0]);
    if (hasRelic('egide')) P.block += 6;
    if (hasRelic('mala')) P.st.serenity = 2;
    if (hasRelic('trident')) P.st.str = 1;
    if (hasRelic('toison')) run.hp = Math.min(run.maxHp, run.hp + 3);
    if (run.patron === 'athena') P.block += 5;
    if (run.patron === 'lotus') P.st.serenity = (P.st.serenity || 0) + 2;
    if (hasRelic('accord')) P.st.str = (P.st.str || 0) + 2;
    if (hasRelic('aurore')) { P.block += 3; P.st.divineEnergy = 2; }
    enemies.forEach(e => {
      if (run.patron === 'anubis') e.st.poison = (e.st.poison || 0) + 2;
      if (hasRelic('accord')) e.st.weak = 2;
      if (run.omen) e.st.str = (e.st.str || 0) + 2;
      if (hasRelic('canope')) e.st.poison = (e.st.poison || 0) + 2;
      if (hasRelic('lyre')) e.st.weak = (e.st.weak || 0) + 1;
      if (hasRelic('vajra')) damage(e, 6, null);
      chooseIntent(e);
    });
    run.omen = false;
    bookTrigger('combat');
    startTurn();
  }

  const alive = () => C.enemies.filter(e => e.hp > 0);
  const eAtk = (e, m) => Math.round(m.a * e.dmgMul); // attaque de base d'un ennemi, mise à l'échelle
  function chooseIntent(e) {
    const d = ENEMIES[e.id];
    if (d.phaseMoves && e.hp <= e.maxHp / 2 && !e.phase) { e.phase = true; e.mi = 0; }
    const m = e.phase ? d.phaseMoves : d.moves;
    e.intent = m[e.mi % m.length]; e.mi++;
  }

  function calcDmg(src, tgt, base) {
    return GameRules.damage(src, tgt, base);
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
    const before = tgt.hp;
    tgt.hp = Math.max(0, tgt.hp - dmg);
    if (!tgt.isPlayer && tgt.hp > 0 && ENEMIES[tgt.id]?.phaseMoves && !tgt.phase && tgt.hp <= tgt.maxHp / 2) chooseIntent(tgt);
    run.stats[tgt.isPlayer ? 'taken' : 'dealt'] += before - tgt.hp;
    floaters.push({ uid: tgt.uid, text: dmg > 0 ? `-${dmg}` : 'Bloqué', n: dmg, cls: dmg > 0 ? 'dmg' : 'blk' });
    SFX.play(dmg > 0 ? 'hit' : 'block');
    if (dmg > 0 && C) C.shake = Math.max(C.shake || 0, dmg); // amplitude de la secousse selon le plus gros coup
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
    handSize: () => C.hand.length, // la carte jouée est déjà sortie de la main (playCard)
    discardHand() { const n = C.hand.length; C.discard.push(...C.hand); C.hand = []; C.sel = null; return n; },
    heal(n) { run.hp = Math.min(run.maxHp, run.hp + n); floaters.push({ uid: 'p', text: `+${n} PV`, cls: 'heal' }); SFX.play('heal'); },
    loseHp(n) { run.stats.taken += Math.min(n, run.hp); run.hp = Math.max(0, run.hp - n); floaters.push({ uid: 'p', text: `-${n}`, n, cls: 'dmg' }); reviveCheck();
      if (trigger('fenrir')) G.block(RELICS.fenrir.v);
      G.apply(C.P, 'str', C.P.st.rage); },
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
      run.stats[ent.isPlayer ? 'taken' : 'dealt'] += Math.min(p, ent.hp);
      ent.hp = Math.max(0, ent.hp - p);
      if (!ent.isPlayer && ent.hp > 0 && ENEMIES[ent.id]?.phaseMoves && !ent.phase && ent.hp <= ent.maxHp / 2) chooseIntent(ent);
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
    C.chain = 0;
    if (C.turn > 1) C.P.block = C.P.block && trigger('talos') ? Math.min(RELICS.talos.v, C.P.block) : 0;
    tickPoison(C.P);
    if (checkEnd()) return;
    if (C.P.st.bronze) G.block(C.P.st.bronze);
    if (C.P.st.deathbook) alive().forEach(e => G.apply(e, 'poison', C.P.st.deathbook));
    C.maxEnergy = 3 + (C.P.st.awaken || 0) + (C.turn === 1 && hasRelic('hermes') ? 1 : 0) + (C.turn === 1 && run.patron === 'amaterasu' ? 1 : 0) + (C.turn === 1 ? C.P.st.divineEnergy || 0 : 0) + (hasRelic('dharma') && C.turn % 3 === 0 ? 1 : 0);
    delete C.P.st.divineEnergy;
    C.energy = C.maxEnergy + (C.saved && trigger('sablier') ? C.saved : 0);
    C.mirror = false;
    // Les cartes non jouées restent en main : on complète jusqu'à 5 (+2 au 1er tour avec Horus)
    drawCards(Math.max(0, 5 + (C.turn === 1 && hasRelic('horus') ? 2 : 0) - C.hand.length));
    // Une seule bannière à la fois : l'annonce élite/boss remplace « Votre tour » au 1er tour
    const intro = C.turn === 1 && { boss: `${ENEMIES[run.boss].name.split(',')[0]} s'éveille !`, elite: 'Élite !' }[C.kind];
    renderCombat();
    // L'annonce plein écran du boss suffit, sauf si le Grimoire l'a masquée
    if (C.turn > 1 || !C.cinema || book) banner(intro || 'Votre tour', intro ? (C.kind === 'boss' ? 'boss-intro' : 'red') : 'gold');
  }

  async function playCard(c, target) {
    const d = cdef(c), cost = ccost(c);
    if (cost > C.energy || busy || C.over) return;
    hideTip();
    SFX.play('card');
    await flyCard(c, target);
    C.energy -= cost;
    C.hand = C.hand.filter(x => x.uid !== c.uid);
    run.stats.cards++; run.stats.played[c.id] = (run.stats.played[c.id] || 0) + 1;
    C.chain++;
    if (C.chain >= 2) SFX.play('combo', 2 ** (Math.min(C.chain - 2, 12) / 6)); // un ton plus haut à chaque carte
    curCard = c;
    C.pAnim = d.type === 'attaque'; // élan du héros au rendu qui suit
    d.play(G, cval(c), target);
    if (C.chain === RELICS.echo.v && run.hp > 0 && alive().length && trigger('echo')) d.play(G, cval(c), target?.hp > 0 ? target : alive()[0]);
    curCard = null;
    const spent = d.type === 'pouvoir' || d.exhaust;
    if (spent) C.exhaust.push(c); else C.discard.push(c);
    if (d.from && trigger('enclume')) G.apply(C.P, 'str', 1);
    if (d.type === 'attaque' && ++C.attacks % RELICS.croc.v === 0 && trigger('croc')) G.energy(1);
    if (cost === 0 && trigger('thyrse')) alive().forEach(e => damage(e, RELICS.thyrse.v, null));
    if (spent && trigger('urne')) { G.block(RELICS.urne.v); G.draw(1); }
    if (!C.hand.length && !C.mirror && trigger('miroir')) { C.mirror = true; G.draw(RELICS.miroir.v); }
    C.sel = null;
    if (!checkEnd()) renderCombat();
    if (C) C.pAnim = false;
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
    C.saved = Math.min(RELICS.sablier.v, C.energy);
    if (C.P.st.zen) G.apply(C.P, 'serenity', C.P.st.zen);
    if (C.P.st.serenity) { G.block(C.P.st.serenity); C.P.st.serenity--; }
    if (hasRelic('lotus')) G.block(2);
    const hadVulnerability = (C.P.st.vuln || 0) > 0;
    if (C.P.st.weak) C.P.st.weak--;
    renderCombat();
    banner('Tour ennemi', 'red');
    await pause(500);
    // Un changement de phase pendant ce tour remplace e.intent : on joue l'action annoncée, la nouvelle attend le tour suivant
    const announced = new Map(alive().map(e => [e, e.intent]));
    for (const e of alive()) {
      await pause(380);
      e.block = 0;
      tickPoison(e);
      if (e.hp <= 0) { renderCombat(); if (checkEnd()) { busy = false; return; } continue; }
      const m = announced.get(e);
      if (m.b) e.block += m.b;
      if (m.s) e.st.str = (e.st.str || 0) + m.s;
      if (m.heal) { e.hp = Math.min(e.maxHp, e.hp + m.heal); floaters.push({ uid: e.uid, text: `+${m.heal} PV`, cls: 'heal' }); }
      if (m.a) for (let k = 0; k < (m.h || 1); k++) { damage(C.P, calcDmg(e, C.P, eAtk(e, m)), e); if (C.P.hp <= 0) break; }
      if (m.weak) G.apply(C.P, 'weak', m.weak);
      if (m.vuln) G.apply(C.P, 'vuln', m.vuln);
      if (m.poison) G.apply(C.P, 'poison', m.poison);
      decay(e);
      e.anim = true;
      renderCombat();
      e.anim = false;
      if (checkEnd()) { busy = false; return; }
    }
    alive().filter(e => e.intent === announced.get(e)).forEach(chooseIntent);
    if (hadVulnerability && C.P.st.vuln) C.P.st.vuln--;
    await pause(300);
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
      const d = calcDmg(e, C.P, eAtk(e, m)), h = m.h || 1;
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
    const base = baseHit(C.sel, e);
    if (base == null || cdef(C.sel).type !== 'attaque') return '';
    const hits = (v.h || 1) + (C.sel.id === 'tempeteacier' ? Math.min(v.m, wounds(G)) : 0);
    const d = calcDmg(C.P, e, base) * hits;
    return `<div class="preview">-${d}</div>`;
  }

  function renderCombat() {
    hideTip(); // l'élément survolé/touché va disparaître
    const P = C.P;
    const bg = C.kind === 'boss' || run.act === 2 ? 'bg_boss' : C.kind === 'elite' ? 'bg_elite' : 'bg_temple';
    const playable = C.hand.some(c => ccost(c) <= C.energy);
    const chronos = C.kind === 'boss' && C.enemies[0]?.id === 'chronos';
    const handScroll = chronos ? app.querySelector('.hand')?.scrollLeft || 0 : 0;
    app.innerHTML = `${hud()}
      <div class="screen combat ${C.kind} ${run.hp > 0 && run.hp <= run.maxHp * .25 ? 'danger' : ''} ${C.kind === 'boss' ? 'boss-' + C.enemies[0].id : ''} ${C.kind === 'boss' && C.enemies.some(e => e.hp > 0 && (e.phase || e.hp <= e.maxHp / 2)) ? 'awakened' : ''} spd-${meta.speed}" style="--scene:url('assets/sprites/${bg}.png')">
        ${C.chain >= 2 ? `<div class="chain-indicator t${Math.min(3, Math.floor(C.chain / 2))} ${C.chain !== C.chainShown ? 'pop' : ''}" aria-hidden="true"><b>×${C.chain}</b> Enchaînement</div>` : ''}
        <div class="arena">
          ${chronos ? VisualEffects.chronosScene(!C.chronosShown) : ''}
          <div class="ent player ${C.pAnim ? 'lunge' : ''}" style="${breath('p')}" data-uid="p">
            <div class="intent-space"></div>
            ${spr('hero_' + run.char, 'unit')}
            <div class="ename">${esc(P.name)}</div>
            ${barHtml(P)}${statusHtml(P)}
          </div>
          <div class="foes">${C.enemies.map(e => {
            const it = e.hp > 0 ? intentInfo(e) : null;
            return `
            <div style="--dt:-${dyingFor(e)}ms;${breath(e.uid)}" class="ent foe e-${e.id} ${e.hp <= 0 ? (dyingFor(e) >= DIE_MS ? 'dead' : 'dying') : ''} ${C.sel ? 'targetable' : ''} ${e.anim ? 'lunge' : ''} ${ENEMIES[e.id].boss ? 'boss' : ''}" data-uid="${e.uid}" ${C.sel && e.hp > 0 ? `role="button" tabindex="0" aria-label="Cibler ${esc(e.name)}"` : ''}>
              <div class="intent-space">${it ? `<div class="intent" ${tipAttr(it.text)}>${it.html}</div>` : ''}</div>
              ${previewOn(e)}
              ${spr('enemy_' + (ENEMIES[e.id].art || e.id), 'unit')}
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
          <div class="hand" ${chronos ? 'aria-label="Main de cartes"' : ''}>${C.hand.map((c, i) => cardHtml(c, `${ccost(c) > C.energy ? 'nope' : ''} ${C.sel?.uid === c.uid ? 'sel' : ''} ${C.shown.has(c.uid) ? '' : c.uid === C.fused ? 'fused' : 'deal'} ${knownPartner(c) ? 'fusible' : ''}`)
            .replace('<div class="cost">', `<div class="key">${(i + 1) % 10}</div><div class="cost">`)).join('')}</div>
          <div class="side">
            <button class="btn end ${playable ? '' : 'ready'}" id="btn-end" ${busy || C.over ? 'disabled' : ''} ${tipAttr('Terminer le tour (touche E).<br>Vos cartes non jouées restent en main ; au tour suivant, vous complétez jusqu\'à 5 cartes.')}>Fin du tour</button>
            <div class="piles">
              <button class="pile" id="pile-disc" ${tipAttr('Défausse : remélangée dans la pioche quand celle-ci est vide.')}>♻ <b>${C.discard.length}</b><small>Défausse</small></button>
              ${C.exhaust.length ? `<button class="pile" id="pile-exh" ${tipAttr('Cartes épuisées et pouvoirs joués (retirés pour ce combat).')}>✕ <b>${C.exhaust.length}</b><small>Épuisées</small></button>` : ''}
            </div>
          </div>
        </div>
        ${C.sel ? `<div class="hint">Choisissez une cible pour <b>${esc(cname(C.sel))}</b> · clic droit, Échap ou appui long pour annuler</div>` : ''}
      </div>`;
    if (chronos) C.chronosShown = true;
    if (chronos) app.querySelector('.hand').scrollLeft = handScroll;
    bindHud();
    C.pings.clear();
    if (C.kind === 'boss' && !C.awakened && C.enemies.some(e => e.hp > 0 && e.hp <= e.maxHp / 2)) {
      C.awakened = true;
      if (meta.speed !== 'instant') VisualEffects.cinema('Le gardien s’éveille', 'phase');
    }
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
    if (!calm() && !window.__edp?.fast) app.querySelectorAll('.ent').forEach(ent => {
      const key = ent.dataset.uid, unit = ent.querySelector('.unit');
      if (ent.classList.contains('lunge')) SpriteMotion.attack(key);
      if (unit) SpriteMotion.attach(unit, key, key === 'p' ? 1 : -1);
    });
    animateCombat();
    flushFloaters();
    // Page « effets » différée : jamais pendant le tour ennemi (busy), affichée au rendu suivant
    if (!busy && !C.over && [P, ...C.enemies].some(e => e.hp > 0 && BOOK_ST.some(k => e.st[k] > 0))) bookTrigger('status');
  }
  // Ne joue que ce qui a changé depuis le rendu précédent (le DOM est recréé à chaque action)
  // Dissolution : un nouveau rendu pendant les 700 ms reprend l'animation où elle en était (animation-delay négatif)
  const DIE_MS = 700;
  // Respiration : durée propre à chaque entité, phase tirée de l'horloge pour ne pas repartir de zéro à chaque rendu
  const breath = uid => {
    let h = 0; for (const ch of uid) h = (h * 31 + ch.charCodeAt(0)) % 997;
    const d = 2.3 + (h % 9) * .13;
    return `--bd:${d}s;--bp:-${((performance.now() / 1000 + h) % d).toFixed(2)}s`;
  };
  const dyingFor = e => (C.died[e.uid] == null ? 0 : Math.round(performance.now() - C.died[e.uid]));
  function animateCombat() {
    let k = 0;
    app.querySelectorAll('.hand .card.deal').forEach(el => { el.style.animationDelay = (k++ * 40) + 'ms'; });
    C.shown = new Set(C.hand.map(c => c.uid));
    app.querySelectorAll('.bar .trail').forEach(t => { void t.offsetWidth; t.style.width = t.dataset.to + '%'; });
    [C.P, ...C.enemies].forEach(e => { C.hpShown[e.uid] = e.hp; if (e.hp <= 0 && !e.isPlayer && C.died[e.uid] == null) { C.died[e.uid] = performance.now(); killFx(e); } });
    C.chainShown = C.chain;
    if (C.shake && !calm()) {
      app.style.setProperty('--amp', Math.min(1.8, Math.max(.3, C.shake / 15)).toFixed(2));
      app.classList.remove('shake'); void app.offsetWidth; app.classList.add('shake');
    }
    C.shake = 0;
  }
  // Ennemi vaincu : gerbe dorée, et éclat sur les bords pour le dernier
  function killFx(e) {
    const u = app.querySelector(`.ent[data-uid="${e.uid}"] .unit`)?.getBoundingClientRect();
    SFX.play('kill');
    if (u) burst(u, 24, 'soul', ENEMIES[e.id].boss ? 260 : 160);
    if (!alive().length) VisualEffects.flash('gold');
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
  // ---- Fusion : glisser une carte de la main sur une autre (touche F au clavier). Ne dure que le combat.
  const partners = c => C.hand.filter(x => x.uid !== c.uid && fusionOf(c.id, x.id));
  const knownPartner = c => partners(c).some(x => meta.seen.cards.includes(fusionOf(c.id, x.id)));
  function fuseCards(a, b) {
    const id = a && b && a.uid !== b.uid && fusionOf(a.id, b.id);
    if (!id || busy || C.over) return;
    const free = !C.fused && hasRelic('philosophale');
    if (!free && C.energy < FUSION_COST) { toast(`Fusionner coûte ${FUSION_COST} énergie`); return; }
    if (free) trigger('philosophale'); else C.energy -= FUSION_COST;
    const isNew = !meta.seen.cards.includes(id), made = mkCard(id, a.up || b.up);
    C.hand = C.hand.filter(x => x.uid !== a.uid).map(x => (x.uid === b.uid ? made : x));
    C.sel = null; C.fused = made.uid;
    if (trigger('chimere')) { G.block(RELICS.chimere.v); G.draw(1); }
    SFX.play('rare');
    renderCombat();
    const el = app.querySelector(`.hand .card[data-uid="${made.uid}"]`);
    if (el) burst(el.getBoundingClientRect(), 22, 'soul', 190);
    if (isNew) { VisualEffects.flash('gold'); toast(`✦ Fusion découverte : <b>${esc(cname(made))}</b>`); }
  }
  let drag = null; // { uid, el, ghost, x, y, id }
  const handCard = uid => C?.hand.find(c => c.uid === uid);
  const cardEl = c => app.querySelector(`.hand .card[data-uid="${c.uid}"]`);
  // Où lâcher la carte pour la jouer : un ennemi (attaque, effet sur tous) ou le héros (le reste)
  const playTargets = c => (cdef(c).target === 'self' ? [C.P] : alive());
  const entEl = t => app.querySelector(`.ent[data-uid="${t.uid}"]`);
  // Cible sous le pointeur : { card } à fusionner ou { ent } à viser ; la plus proche si plusieurs se recouvrent
  function dropTarget(e) {
    const c = handCard(drag.uid);
    if (!c) return {};
    const under = (list, elOf, top) => list.map(x => ({ x, r: elOf(x).getBoundingClientRect() }))
      .filter(({ r }) => e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top - top && e.clientY <= r.bottom)
      .sort((p, q) => Math.abs(p.r.left + p.r.width / 2 - e.clientX) - Math.abs(q.r.left + q.r.width / 2 - e.clientX))[0]?.x;
    const card = under(partners(c), cardEl, 20);
    return card ? { card } : { ent: under(playTargets(c), entEl, 0) };
  }
  function endDrag() {
    drag?.ghost?.remove();
    app.querySelectorAll('.dragging, .fuse-ok, .drop-ok').forEach(el => el.classList.remove('dragging', 'fuse-ok', 'drop-ok', 'drop-over'));
    drag = null;
  }
  document.addEventListener('pointerdown', e => {
    const el = e.button === 0 && !drag && C && !busy && !C.over && !document.querySelector('.modal') && e.target.closest?.('.hand .card');
    if (el) drag = { uid: +el.dataset.uid, el, x: e.clientX, y: e.clientY, id: e.pointerId };
  });
  document.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.el.isConnected) return endDrag(); // main redessinée entre-temps
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y, c = handCard(drag.uid);
    if (!drag.ghost) {
      if (Math.hypot(dx, dy) < 12) return;
      hideTip();
      // Copie posée sur la page : la main défilante (Chronos, téléphone) couperait la carte
      const r = drag.el.getBoundingClientRect(), g = drag.ghost = drag.el.cloneNode(true);
      g.classList.add('flying', 'ghost');
      Object.assign(g.style, { left: r.left + 'px', top: r.top + 'px', width: drag.el.offsetWidth + 'px', height: drag.el.offsetHeight + 'px', fontSize: getComputedStyle(drag.el).fontSize });
      document.body.appendChild(g);
      drag.el.classList.add('dragging');
      partners(c).forEach(x => cardEl(x).classList.add('fuse-ok'));
      if (ccost(c) <= C.energy) playTargets(c).forEach(t => entEl(t).classList.add('drop-ok'));
    }
    drag.el.parentElement.scrollLeft += e.clientX > innerWidth - 45 ? 16 : e.clientX < 45 ? -16 : 0;
    drag.ghost.style.translate = `${dx}px ${dy}px`;
    const { card, ent } = dropTarget(e), over = card ? cardEl(card) : ent && entEl(ent);
    drag.ghost.classList.toggle('aim', !!ent); // rétrécie pour laisser voir la cible
    app.querySelectorAll('.fuse-ok, .drop-ok').forEach(el => el.classList.toggle('drop-over', el === over));
  });
  document.addEventListener('pointerup', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const moved = drag.ghost && drag.el.isConnected, c = handCard(drag.uid), { card, ent } = moved ? dropTarget(e) : {};
    endDrag();
    if (!moved) return;
    swallow = true; setTimeout(() => { swallow = false; }, 50); // le clic qui suit ne doit pas jouer la carte
    if (card) fuseCards(c, card);
    else if (ent && ccost(c) > C.energy) toast('Pas assez d\'énergie');
    else if (ent) playCard(c, cdef(c).target === 'enemy' ? ent : null);
  });
  document.addEventListener('pointercancel', endDrag);
  app.addEventListener('dragstart', e => e.preventDefault()); // pas de glisser natif des images
  const cancelSel = () => { if (C?.sel) { C.sel = null; renderCombat(); } };
  // Toucher : appui long (450 ms) = annuler la carte sélectionnée ; le clic qui suit le relâchement est ignoré
  let pressT = 0, pressXY = null, swallow = false;
  document.addEventListener('pointerdown', e => {
    swallow = false;
    if (e.pointerType !== 'touch' || !C?.sel || document.querySelector('.modal')) return; // jamais à travers une fenêtre (livre, ⚙, deck)
    pressXY = [e.clientX, e.clientY];
    clearTimeout(pressT);
    pressT = setTimeout(() => { if (C?.sel && !busy && !C.over && !document.querySelector('.modal')) { swallow = true; hideTip(); cancelSel(); } }, 450);
  });
  ['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, () => { clearTimeout(pressT); pressXY = null; }));
  document.addEventListener('pointermove', e => { if (pressXY && Math.hypot(e.clientX - pressXY[0], e.clientY - pressXY[1]) > 12) clearTimeout(pressT); });
  document.addEventListener('click', e => { if (swallow) { swallow = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);

  // Raccourcis clavier : 1-9 et 0 pour les cartes, E pour finir le tour, Échap pour annuler.
  document.addEventListener('keydown', ev => {
    if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches?.('[role="button"]')) {
      ev.preventDefault(); ev.target.click(); return;
    }
    if (!C || C.over || !app.querySelector('.combat') || document.querySelector('.modal')) return;
    if (ev.key === 'Escape') return cancelSel();
    if (ev.key === 'e' || ev.key === 'E') return endTurn();
    if (ev.key === 'f' || ev.key === 'F') { const a = C.hand.find(c => partners(c).length); return a && fuseCards(a, partners(a)[0]); }
    const k = ev.key === '0' ? 10 : +ev.key;
    if (k >= 1 && k <= 10) {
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
      const n = f.n || 0, u = host.querySelector('.unit')?.getBoundingClientRect();
      if (u) VisualEffects.impact(u, f.cls === 'blk' ? 'shield' : f.cls === 'heal' ? 'heal' : f.cls === 'poi' ? 'curse' : 'hit', n);
      if (f.cls === 'dmg' && n >= 15) s.classList.add('big');
      host.appendChild(s);
      if (f.cls === 'dmg' || f.cls === 'poi') { host.classList.add('hurt'); SpriteMotion.hurt(f.uid, n); }
      if (u && f.cls === 'dmg') burst(u, Math.min(22, 4 + Math.round(n * .6)), '', 70 + n * 3);
      if (u && f.cls === 'blk') burst(u, 7, 'blue', 50);
      if (f.uid === 'p' && f.cls === 'dmg') VisualEffects.flash('pain', Math.min(1, .35 + n / 30));
      setTimeout(() => s.remove(), 1300);
    });
  }

  // ---------------------------------------------------------------- Particules : un seul calque #fx, FX_MAX au plus à la fois
  const FX_MAX = 40, AMBIENT_MAX = 16; // l'ambiance laisse toujours de la place aux impacts
  const fxLayer = () => document.getElementById('fx') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'fx' }));
  const rand = (a, b) => a + Math.random() * (b - a);
  function particle(cls, frames, duration, easing = 'ease-out') {
    const L = fxLayer();
    if (L.childElementCount >= FX_MAX) return;
    const p = L.appendChild(document.createElement('i'));
    p.className = cls;
    setTimeout(() => p.remove(), duration + 50);
    try { p.animate(frames, { duration, easing, fill: 'forwards' }); } catch { p.remove(); }
  }
  // Gerbe depuis le centre d'un sprite : étincelles (cls '') ou éclats d'armure ('blue')
  function burst(r, n, cls, spread) {
    if (calm() || window.__edp?.fast) return;
    const x = r.left + r.width / 2, y = r.top + r.height * .55;
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), d = spread * rand(.4, 1), dx = Math.cos(a) * d, dy = Math.sin(a) * d * .7;
      particle(cls, [{ transform: `translate(${x}px, ${y}px)`, opacity: 1 },
        { transform: `translate(${x + dx}px, ${y + dy}px)`, opacity: .9, offset: .55 },
        { transform: `translate(${x + dx * 1.15}px, ${y + dy + 26}px)`, opacity: 0 }], rand(380, 620), 'cubic-bezier(.15, .8, .4, 1)');
    }
  }
  // Butin : des pièces volent du coffre au compteur d'or, qui défile jusqu'au nouveau total
  function coinRain(gain) {
    const from = app.querySelector('.reward-chest')?.getBoundingClientRect(), el = app.querySelector('.hud-gold');
    if (!from || !el || calm() || window.__edp?.fast) return;
    const to = el.getBoundingClientRect(), total = run.gold, FLY = 620, STEP = 45, n = Math.min(14, 5 + Math.floor(gain / 4));
    const x = from.left + from.width / 2, y = from.top + from.height / 2;
    for (let i = 0; i < n; i++) {
      const sx = x + rand(-70, 70), sy = y - rand(10, 60);
      setTimeout(() => {
        particle('coin', [{ transform: `translate(${x}px, ${y}px) scale(.4)` }, { transform: `translate(${sx}px, ${sy}px) scale(1.2)`, offset: .3 },
          { transform: `translate(${to.left + 6}px, ${to.top + 6}px) scale(.8)` }], FLY, 'ease-in-out');
      }, i * STEP);
    }
    const t0 = performance.now() + FLY, dur = n * STEP;
    const tick = now => {
      const k = Math.max(0, Math.min(1, (now - t0) / dur));
      if (!el.isConnected) return; // écran quitté ou HUD redessiné avec le bon total
      el.textContent = `● ${Math.round(total - gain * (1 - k))} or`;
      if (k > 0) SFX.play('coin');
      if (k < 1) requestAnimationFrame(tick); else el.classList.add('gain');
    };
    requestAnimationFrame(tick);
  }
  // Ambiance du combat : braises qui montent (et pétales de sakura qui tombent avec le samouraï)
  setInterval(() => {
    const cb = app.querySelector('.combat');
    if (!cb || calm() || window.__edp?.fast || document.hidden || fxLayer().childElementCount >= AMBIENT_MAX) return;
    const r = cb.getBoundingClientRect();
    if (run?.char === 'samourai' && Math.random() < .5) {
      const x = rand(r.left + r.width * .2, r.right), y = rand(r.top, r.top + r.height * .3), dx = rand(-180, -60), dy = rand(160, 300);
      particle('petal', [{ transform: `translate(${x}px, ${y}px)`, opacity: 0 }, { transform: `translate(${x + dx * .5 + 20}px, ${y + dy * .5}px)`, opacity: .9 },
        { transform: `translate(${x + dx}px, ${y + dy}px)`, opacity: 0 }], rand(6000, 9000), 'linear');
    } else {
      const x = rand(r.left, r.right), y = rand(r.top + r.height * .3, r.top + r.height * .7), dx = rand(-30, 30), dy = rand(-160, -80);
      particle('ember', [{ transform: `translate(${x}px, ${y}px)`, opacity: 0 }, { transform: `translate(${x + dx}px, ${y + dy * .5}px)`, opacity: .8 },
        { transform: `translate(${x - dx * .5}px, ${y + dy}px)`, opacity: 0 }], rand(4000, 7000), 'linear');
    }
  }, 380);
  // Souris (un seul écouteur, posé une fois) : parallaxe du décor et inclinaison 3D de la carte survolée. Rien au toucher.
  let pmFrame = 0;
  window.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || pmFrame || calm()) return;
    pmFrame = requestAnimationFrame(() => {
      pmFrame = 0;
      if (!app.querySelector('.combat')) return;
      app.style.setProperty('--px', ((.5 - e.clientX / innerWidth) * 12).toFixed(1) + 'px');
      app.style.setProperty('--py', ((.5 - e.clientY / innerHeight) * 8).toFixed(1) + 'px');
      const c = e.target.closest?.('.hand .card');
      if (!c) return;
      const r = c.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
      c.style.setProperty('--ry', ((fx - .5) * 14).toFixed(1) + 'deg'); c.style.setProperty('--rx', ((.5 - fy) * 10).toFixed(1) + 'deg');
      c.style.setProperty('--mx', (fx * 100).toFixed(0) + '%'); c.style.setProperty('--my', (fy * 100).toFixed(0) + '%');
    });
  });

  function winCombat() {
    const kind = C.kind;
    C = null; document.getElementById('fx')?.replaceChildren();
    if (kind === 'boss') return run.act < ACTS.length - 1 ? nextAct() : endRun(true);
    run.combats++;
    if (hasRelic('plume')) run.hp = Math.min(run.maxHp, run.hp + RELICS.plume.v);
    if (kind === 'elite') run.elites++;
    let gold = kind === 'elite' ? rnd(28, 38) : rnd(12, 20);
    if (hasRelic('scarab')) gold = Math.floor(gold * RELICS.scarab.v);
    if (hasRelic('bol')) gold += 12;
    if (hasRelic('aile')) { run.hp = Math.min(run.maxHp, run.hp + 8); gold += 15; }
    gold = Math.floor(gold * ascParams(run.asc).goldMul);
    run.gold += gold; run.stats.gold += gold;
    const relic = kind === 'elite' ? randomRelic() : null;
    if (relic) addRelic(relic);
    const potion = rng() < (kind === 'elite' ? 0.6 : 0.4) ? givePotion() : null;
    const choices = rollCards(3, kind === 'elite' ? 0.35 : 0.15);
    const loot = [`<div class="loot-item">● <b>+${gold} or</b></div>`];
    if (relic) loot.push(`<div class="loot-item">${spr('relic_' + relic, 'relic-ico')} <b>${esc(RELICS[relic].name)}</b><small>${esc(RELICS[relic].desc)}</small></div>`);
    if (potion) loot.push(`<div class="loot-item">${spr('potion_' + potion, 'relic-ico')} <b>${esc(POTIONS[potion].name)}</b><small>${esc(POTIONS[potion].desc)}</small></div>`);
    app.innerHTML = `${hud()}<div class="screen reward">
      <div class="reward-seal" aria-hidden="true">${spr('scene_tresor', 'reward-chest')}</div><h2>Victoire !</h2>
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
    coinRain(gold);
    if (choices.some(c => cdef(c).rarity === 'rare')) SFX.play('rare');
    bookTrigger('reward');
  }

  // Boss d'acte vaincu : soin, relique, nouvelle carte de l'acte suivant (appelé une fois par boss)
  function nextAct() {
    SFX.play('act');
    const done = ACTS[run.act], beaten = run.boss, heal = Math.min(Math.floor(run.maxHp * done.healAfter), run.maxHp - run.hp);
    run.hp += heal;
    const r = done.relicAfter ? randomRelic() : null;
    const legend = run.act === 0 ? mkCard(LEGENDARY[run.char]) : null;
    if (legend) run.deck.push(legend);
    run.act++; run.floor = -1; run.node = null; run.map = genMap();
    if (r) addRelic(r);
    const next = ACTS[run.act], boss = ENEMIES[run.boss].name;
      message(`${ENEMIES[beaten].name.split(',')[0]} est vaincu !`, `${run.act === 1 ? "Les portes des Enfers s'ouvrent devant vous." : "Les cieux de Chronos se dévoilent."}${heal ? `<br>Vous récupérez <b>${heal} PV</b>.` : ''}
      ${r ? `<br>Vous obtenez <b>${esc(RELICS[r].name)}</b> : ${esc(RELICS[r].desc)}` : ''}
      ${legend ? `<br>Carte légendaire obtenue : <b>${esc(cname(legend))}</b>.` : ''}
      <br><br>Acte ${run.act + 1} : <b>${esc(next.name)}</b>. Traversez ${next.floors} étages, puis affrontez <b>${esc(boss)}</b>.`,
      showMap, spr('enemy_' + (ENEMIES[run.boss].art || run.boss), 'big-relic'));
  }

  // ---------------------------------------------------------------- Repos / boutique / événements
  function showRest() {
    const heal = Math.min(Math.floor(run.maxHp * ascParams(run.asc).restHeal), run.maxHp - run.hp);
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
  function showPact() {
    const available = !run.pactUsed && run.maxHp > 20;
    app.innerHTML = `${hud()}<div class="screen event pact-screen">
      ${spr('scene_pacte', 'scene')}<h2>Pacte des ombres</h2>
      <p class="story">Une voix propose de graver votre nom dans le destin.</p>
      <button class="btn big" id="p-accept" ${available ? '' : 'disabled'}>Accepter le pacte<small>−12 PV max · +100 or · +2 Éclats en fin de partie</small></button>
      <button class="btn" id="p-leave">Refuser</button></div>`;
    bindHud();
    document.getElementById('p-accept').onclick = () => {
      if (run.pactUsed || run.maxHp <= 20) return;
      run.pactUsed = true; run.maxHp -= 12; run.hp = Math.min(run.hp, run.maxHp);
      run.gold += 100; run.stats.gold += 100; showMap();
    };
    document.getElementById('p-leave').onclick = showMap;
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
      const recipes = DIVINE.recipes.filter(r => r.parts.every(hasRelic) && !hasRelic(r.result));
      app.innerHTML = `${hud()}<div class="screen shop">
        <div class="merchant">${spr('npc_marchand', 'npc')}<p>« Des trésors de tous les panthéons, voyageur. Tout a un prix. »</p></div>
        <h3>Cartes</h3>
        <div class="choices">${cards.map((s, k) => `<div class="shop-item ${s.sold ? 'sold' : ''} ${run.gold < s.price ? 'poor' : ''}" data-k="${k}">${cardHtml(s.c)}<div class="price">● ${s.price}</div></div>`).join('')}</div>
        <h3>Reliques, potions & services</h3>
        <div class="row">
          ${recipes.map(r => `<button class="btn ware fuse" data-result="${r.result}" ${run.gold < r.cost ? 'disabled' : ''}>
            ${spr('relic_' + r.result, 'ware-ico')}<span>✦ Fusionner</span><b>${esc(RELICS[r.result].name)}</b><small>${r.parts.map(p => esc(RELICS[p].name)).join(' + ')} · ● ${r.cost}</small></button>`).join('')}
          ${relics.map((s, k) => `<button class="btn ware relic-buy ${s.sold ? 'sold' : ''}" data-k="${k}" ${s.sold || run.gold < s.price ? 'disabled' : ''} ${tipAttr(esc(RELICS[s.r].desc))}>
            ${spr('relic_' + s.r, 'ware-ico')}<span>${esc(RELICS[s.r].name)}</span><b>● ${s.price}</b></button>`).join('')}
          ${pots.map((s, k) => `<button class="btn ware pot-buy ${s.sold ? 'sold' : ''}" data-k="${k}" ${s.sold || run.gold < s.price ? 'disabled' : ''} ${tipAttr(esc(POTIONS[s.p].desc))}>
            ${spr('potion_' + s.p, 'ware-ico')}<span>${esc(POTIONS[s.p].name)}</span><b>● ${s.price}</b></button>`).join('')}
          <button class="btn ware" id="s-rem" ${run.gold < removePrice || removePrice < 0 ? 'disabled' : ''} ${tipAttr('Un deck plus petit pioche plus souvent vos meilleures cartes.')}>
            <span class="ware-ico big">✂</span><span>Retirer une carte</span><b>${removePrice < 0 ? 'Vendu' : '● ' + removePrice}</b></button>
        </div>
        <button class="btn big" id="s-leave">Partir →</button></div>`;
      bindHud();
      app.querySelectorAll('.fuse').forEach(el => el.onclick = () => {
        const r = recipes.find(x => x.result === el.dataset.result);
        if (!r || run.gold < r.cost || !r.parts.every(hasRelic) || hasRelic(r.result)) return;
        run.gold -= r.cost; run.relics = run.relics.filter(id => !r.parts.includes(id));
        addRelic(r.result); SFX.play('coin'); render();
      });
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
    let spent = 0;
    const notes = [];
    const api = {
      run,
      heal: n => { run.hp = Math.min(run.maxHp, run.hp + n); notes.push(`+${n} PV`); },
      damage: n => { run.stats.taken += Math.max(0, Math.min(n, run.hp - 1)); run.hp = Math.max(1, run.hp - n); },
      gold: n => { if (n > 0) n = Math.floor(n * ascParams(run.asc).goldMul); else spent -= n; run.gold += n; if (n > 0) run.stats.gold += n; },
      note: t => notes.push(t),
      omen: () => { run.omen = true; notes.push('Le prochain combat commence avec +2 Force pour les ennemis.'); },
      chance: p => rng() < p, // hasard à graine (Défi du jour) : à préférer à Math.random dans les événements
      potion: () => { const p = givePotion(); if (p) notes.push(`Vous recevez : <b>${esc(POTIONS[p].name)}</b> — ${esc(POTIONS[p].desc)}`); },
      relic: () => { const r = randomRelic(); if (r) { addRelic(r); after = () => message('Relique obtenue', `<b>${esc(RELICS[r].name)}</b> : ${esc(RELICS[r].desc)}`, showMap, spr('relic_' + r, 'big-relic')); } },
      pickCard: rarity => { const ch = rollCards(3, rarity === 'rare' ? 1 : 0.15); after = () => cardChoice('Choisissez une carte', ch, showMap); },
      removeCard: () => { after = () => removeFlow(showMap, () => { run.gold += spent; showMap(); }); },
      upgradeCard: () => { after = () => upgradeFlow(showMap, () => { run.gold += spent; showMap(); }); },
      upgradeRandom: n => {
        const ok = shuffle(run.deck.filter(c => !c.up)).slice(0, n);
        ok.forEach(c => { c.up = true; });
        if (ok.length) notes.push(`Cartes améliorées : ${ok.map(c => `<b>${esc(cname(c))}</b>`).join(', ')}`);
      },
    };
    app.innerHTML = `${hud()}<div class="screen event">
      ${spr('event_' + (ev.art || ev.id), 'scene')}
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
  const bindBookBtn = () => {
    document.getElementById('btn-book')?.addEventListener('click', () => openBook());
    document.getElementById('btn-set')?.addEventListener('click', showSettings);
    bindMute();
  };
  const setBtn = `<button class="btn small" id="btn-set" aria-label="Réglages" ${tipAttr('<b>Réglages</b><br>Vitesse du tour ennemi.')}>⚙</button>`;
  // Panneau de réglages (modale) : Échap, clic à côté ou « Fermer » le referme
  function showSettings() {
    hideTip();
    const m = document.createElement('div');
    m.className = 'modal settings';
    document.body.appendChild(m);
    app.inert = true; // focus piégé dans le panneau
    const close = () => { m.remove(); hideTip(); document.removeEventListener('keydown', onKey); app.inert = !!book; document.getElementById('btn-set')?.focus(); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    const render = () => {
      m.innerHTML = `<div class="modal-box"><h2>⚙ Réglages</h2>
        <h3>Vitesse du tour ennemi</h3>
        <div class="row speeds">${Object.entries(SPEEDS).map(([k, [label]]) =>
          `<button class="btn ${meta.speed === k ? 'on' : ''}" data-speed="${k}" aria-pressed="${meta.speed === k}">${label}</button>`).join('')}</div>
        <p class="set-help">Rapide : les ennemis agissent deux fois plus vite. Instantanée : sans aucune pause.</p>
        <button class="btn" id="set-close">Fermer</button></div>`;
      m.querySelector(`[data-speed="${meta.speed}"]`).focus();
    };
    m.addEventListener('click', e => {
      const b = e.target.closest('[data-speed]');
      if (b) { meta.speed = b.dataset.speed; saveMeta(); render(); }
      else if (e.target === m || e.target.id === 'set-close') close();
    });
    document.addEventListener('keydown', onKey);
    render();
  }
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
    clearCheckpoint();
    C = null; document.getElementById('fx')?.replaceChildren();
    const floor = absFloor(), shards = Math.max(1, Math.floor(floor * SHARDS.perFloor) + run.elites * SHARDS.elite + (run.pactUsed ? 2 : 0) + (won ? SHARDS.win + run.asc * SHARDS.asc : 0));
    meta.shards += shards; meta.earned += shards;
    if (won) meta.wins++;
    // Le Défi du jour (niveau 0 imposé) ne débloque pas d'Ascension
    const newAsc = won && !run.daily && run.asc + 1 > meta.asc[run.char] && run.asc < ASCENSION.length ? run.asc + 1 : 0;
    if (newAsc) meta.asc[run.char] = newAsc;
    const best = meta.daily?.date === run.daily ? meta.daily : null;
    const record = !!run.daily && (!best || (won && !best.won) || (won === best.won && floor > best.floor));
    if (record) meta.daily = { date: run.daily, floor, won };
    DIVINE.achievements.filter(a => a.test(run, won)).forEach(a => discover('achievements', a.id));
    saveMeta();
    rng = Math.random;
    const newly = Object.keys(CHARACTERS).filter(k => meta.earned >= CHARACTERS[k].unlock && meta.earned - shards < CHARACTERS[k].unlock);
    app.innerHTML = `<div class="screen end ${won ? 'won' : 'lost'}">
      ${won ? spr('enemy_' + (ENEMIES[run.boss].art || run.boss), 'scene dim') : spr('hero_' + run.char, 'scene dim')}
      <h1>${won ? 'Les gardiens sont tombés !' : 'Votre écho s\'éteint...'}</h1>
      <p>${won ? `${esc(ENEMIES[run.boss].name.split(',')[0])}, le gardien du dernier acte, est tombé : vous êtes libre. Les dieux de tous les panthéons chantent votre nom.` : `Tombé à l'étage ${Math.max(1, floor)} sur ${TOTAL_FLOORS}.`}</p>
      ${run.daily ? `<p class="gain">Défi du jour ${esc(run.daily)}${record ? ' : nouveau record du jour !' : ''}</p>` : ''}
      <div class="stats">${endStats().map(([k, v]) => `<span>${k} <b>${esc(v)}</b></span>`).join('')}</div>
      <p class="gain">+${shards} Éclats divins ✧</p>
      ${newAsc ? `<p class="unlock">Ascension ${newAsc} débloquée pour ce héros !</p>` : ''}
      ${newly.map(k => `<p class="unlock">Nouveau héros débloqué : <b>${esc(CHARACTERS[k].name)}</b> !</p>`).join('')}
      <button class="btn big" id="again">Retour au temple</button></div>`;
    run = null;
    document.getElementById('again').addEventListener('click', showTitle);
    bookTrigger('end');
  }

  // Statistiques de la partie (run.stats), affichées sur l'écran de fin
  function endStats() {
    const s = run.stats, sec = Math.round((Date.now() - s.start) / 1000);
    const top = Object.entries(s.played).sort((a, b) => b[1] - a[1])[0];
    return [['Étage atteint', `${Math.max(1, absFloor())} / ${TOTAL_FLOORS}`], ['Ascension', run.asc], ['Durée', `${Math.floor(sec / 60)} min ${String(sec % 60).padStart(2, '0')} s`],
      ['Dégâts infligés', s.dealt], ['Dégâts subis', s.taken], ['Cartes jouées', s.cards],
      ['Carte la plus jouée', top ? `${CARDS[top[0]].name} (×${top[1]})` : '—'], ['Ennemis vaincus', run.kills], ['Élites', run.elites],
      ['Or gagné', s.gold], ['Cartes dans le deck', run.deck.length]];
  }

  // Ascension : effets cumulés d'un niveau, lisibles
  const ascList = n => ASCENSION.slice(0, n).map(a => `${a.lvl}. <b>${esc(a.name)}</b> : ${esc(a.desc)}`).join('<br>');
  let ascSel = 0, patronSel = null;
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  // Héros du jour : rotation sur les 3 héros (même défi pour tous, permet d'essayer un héros encore verrouillé)
  const dailyHero = () => { const ids = Object.keys(CHARACTERS), [y, m, d] = today().split('-').map(Number); return ids[Math.floor(Date.UTC(y, m - 1, d) / 864e5) % ids.length]; };
  function showTitle() {
    delete app.dataset.act;
    const maxAsc = Math.max(0, ...Object.keys(CHARACTERS).filter(unlocked).map(k => meta.asc[k])); // héros jouables seulement
    ascSel = Math.min(ascSel, maxAsc);
    const dh = dailyHero(), db = meta.daily?.date === today() ? meta.daily : null;
    app.innerHTML = `<div class="screen title">
      ${readCheckpoint() ? '<div class="resume-panel"><button class="btn big" id="resume-run">▶ Reprendre la partie</button><small>Reprise au dernier choix terminé.</small></div>' : ''}
      <div class="temple-heading">
        <div class="temple-emblem" aria-hidden="true"><img src="assets/pantheon-mark.svg" alt=""></div>
        <div class="temple-kicker">Chroniques mythologiques</div>
        <h1 class="logo">Échos du Panthéon</h1>
        <div class="temple-rule" aria-hidden="true"></div>
      </div>
      <p class="tag">Un deckbuilder rogue-like où s'affrontent les mythes du monde entier.</p>
      <h3>Choisissez votre héros</h3>
      <label class="patron-select">Protecteur divin
        <select id="patron-select"><option value="">Sans protecteur</option>
          ${Object.entries(DIVINE.patrons).map(([id, p]) => `<option value="${id}" ${patronSel === id ? 'selected' : ''}>${p.icon} ${p.name}</option>`).join('')}
        </select><small>${patronSel ? `${esc(DIVINE.patrons[patronSel].desc)} −${DIVINE.patronCost} PV max.` : `Bonus en combat contre ${DIVINE.patronCost} PV max.`}</small>
      </label>
      <div class="chars">${Object.entries(CHARACTERS).map(([id, ch]) => {
        const ok = unlocked(id);
        return `<button class="char ${ok ? '' : 'locked'}" data-id="${id}" ${ok ? '' : 'disabled'} style="--c:${ch.color}">
          ${spr('hero_' + id, 'portrait')}
          <b>${esc(ch.name)}</b><em>${esc(ch.origin)} · ♥ ${ch.hp} PV</em>
          <span>${ok ? esc(ch.blurb) : `🔒 Gagnez ${ch.unlock} Éclats divins au total pour le débloquer<br>(${meta.earned} / ${ch.unlock})`}</span>
          ${ok && maxAsc ? `<small class="asc-max">Ascension max : ${meta.asc[id]}${ascSel > meta.asc[id] ? ` · jouera au niveau ${meta.asc[id]}` : ''}</small>` : ''}
        </button>`;
      }).join('')}</div>
      ${maxAsc ? `<div class="asc-pick">
        <button class="btn small" id="asc-minus" aria-label="Baisser l'Ascension" ${ascSel ? '' : 'disabled'}>−</button>
        <div class="asc-info"><b>Ascension ${ascSel}</b> ${ascSel ? `: ${esc(ASCENSION[ascSel - 1].name)}` : ': partie normale'}
          ${ascSel ? `<small>${ascList(ascSel)}</small><small>Héros concernés : ${Object.keys(CHARACTERS).filter(k => unlocked(k) && meta.asc[k] >= ascSel).map(k => esc(CHARACTERS[k].name)).join(', ') || 'aucun'}</small>` : '<small>Niveaux de difficulté cumulés, débloqués héros par héros en vainquant Chronos.</small>'}</div>
        <button class="btn small" id="asc-plus" aria-label="Monter l'Ascension" ${ascSel < maxAsc ? '' : 'disabled'}>+</button>
      </div>` : ''}
      <div class="daily">
        <button class="btn" id="btn-daily" ${tipAttr('La même partie pour tout le monde aujourd\'hui : même carte, mêmes récompenses. Sans Bénédictions, sans Ascension.')}>☀ Défi du jour</button>
        <span>Héros du jour : <b>${esc(CHARACTERS[dh].name)}</b>${db ? ` · Record : ${db.won ? 'victoire' : `étage ${db.floor} / ${TOTAL_FLOORS}`}` : ''}</span>
      </div>
      <div class="meta-bar">
        <span ${tipAttr('Gagnés à chaque partie selon votre progression. Débloquent des héros et achètent des Bénédictions.')}>✧ ${meta.shards} Éclats divins</span>
        <button class="btn small" id="btn-bless">Bénédictions</button>
        <button class="btn small" id="btn-codex">Codex</button>
        <button class="btn small" id="btn-rules">Comment jouer</button>
        ${bookBtn}${setBtn}${muteBtn()}
      </div>
    </div>`;
    bindBookBtn();
    document.getElementById('btn-codex').onclick = showCodex;
    document.getElementById('resume-run')?.addEventListener('click', resumeRun);
    document.getElementById('patron-select').addEventListener('change', e => { patronSel = e.target.value || null; showTitle(); document.getElementById('patron-select').focus(); });
    const startFresh = (id, lvl, daily = null) => {
      if (readCheckpoint() && !window.confirm('Commencer une nouvelle partie effacera la reprise actuelle. Continuer ?')) return;
      newRun(id, lvl, daily);
    };
    app.querySelectorAll('.char:not(.locked)').forEach(b => b.addEventListener('click', () => {
      hideTip();
      const lvl = Math.min(ascSel, meta.asc[b.dataset.id]);
      if (lvl < ascSel) toast(`Ce héros n'a débloqué que l'Ascension ${lvl}.`);
      startFresh(b.dataset.id, lvl);
    }));
    const stepAsc = (d, id) => { ascSel = Math.max(0, Math.min(maxAsc, ascSel + d)); showTitle(); const b = document.getElementById(id); (b.disabled ? document.querySelector('.asc-pick .btn:not(:disabled)') : b)?.focus(); };
    document.getElementById('asc-minus')?.addEventListener('click', () => stepAsc(-1, 'asc-minus'));
    document.getElementById('asc-plus')?.addEventListener('click', () => stepAsc(1, 'asc-plus'));
    document.getElementById('btn-daily').addEventListener('click', () => { hideTip(); startFresh(dh, 0, today()); });
    document.getElementById('btn-bless').addEventListener('click', showBlessings);
    document.getElementById('btn-rules').addEventListener('click', showRules);
  }

  function showCodex() {
    const modal = document.createElement('div');
    modal.className = 'modal codex';
    const cat = keep => Object.fromEntries(Object.entries(CARDS).filter(([id]) => keep(id)));
    const catalogs = {
      cards: ['Cartes', cat(id => !CARDS[id].from)], fusions: ['Fusions', cat(id => CARDS[id].from)], relics: ['Reliques', RELICS], enemies: ['Gardiens et créatures', ENEMIES],
      achievements: ['Succès', Object.fromEntries(DIVINE.achievements.map(a => [a.id, a]))],
    };
    const render = kind => {
      const [label, catalog] = catalogs[kind], found = (meta.seen[kind] || meta.seen.cards).filter(id => Object.hasOwn(catalog, id));
      modal.innerHTML = `<div class="modal-box codex-box" role="dialog" aria-modal="true" aria-label="Codex des découvertes">
        <h2>Codex des découvertes</h2>
        <div class="row">${Object.entries(catalogs).map(([id, [name]]) => `<button class="btn small ${id === kind ? 'on' : ''}" data-kind="${id}">${name}</button>`).join('')}</div>
        <p>${label} · ${found.length} / ${Object.keys(catalog).length}</p>
        <div class="codex-grid">${Object.entries(catalog).map(([id, item]) => {
          if (!found.includes(id)) return `<div class="codex-entry unknown">◇<small>${kind === 'achievements' ? `<b>${esc(item.name)}</b><br>${esc(item.desc)}` : item.from ? `<b>${esc(CARDS[item.from[0]].name)}</b><br>+ une carte à trouver` : 'À découvrir'}</small></div>`;
          const art = kind === 'relics' ? 'relic_' + id : kind === 'enemies' ? 'enemy_' + (item.art || id) : '';
          const desc = typeof item.desc === 'function' ? item.desc(item.v) : item.desc || '';
          const pic = catalog[id] === CARDS[id] ? cardArt(id, 'codex-art') : spr(art || 'scene_trophee', 'codex-art');
          const recipe = item.from ? `<i>${item.from.map(x => esc(CARDS[x].name)).join(' + ')}</i><br>` : '';
          return `<div class="codex-entry">${pic}<b>${esc(item.name)}</b><small>${recipe}${esc(desc)}</small></div>`;
        }).join('')}</div><button class="btn" id="codex-close">Fermer</button></div>`;
      modal.querySelectorAll('[data-kind]').forEach(b => b.onclick = () => render(b.dataset.kind));
      modal.querySelector('#codex-close').onclick = close;
    };
    const onKey = e => { if (e.key === 'Escape') close(); };
    const close = () => {
      modal.remove(); document.removeEventListener('keydown', onKey); app.inert = false;
      document.getElementById('btn-codex')?.focus();
    };
    document.body.appendChild(modal); app.inert = true;
    modal.addEventListener('click', e => { if (e.target === modal) close(); });
    document.addEventListener('keydown', onKey); render('cards'); modal.querySelector('#codex-close').focus();
  }

  function showRules() {
    message('Comment jouer', `
      <b>But</b> : traverser les trois actes et vaincre Chronos dans les cieux. Chaque gardien dévoile de nouvelles intentions à mi-vie.<br><br>
      <b>Protecteurs</b> : choisissez un dieu au temple pour un bonus à chaque combat, contre ${DIVINE.patronCost} PV max. Le Défi du jour se joue sans protecteur.<br><br>
      <b>Forgeron</b> : le marchand peut fusionner certaines paires de reliques contre de l'or. Les pactes sacrifient des PV max pour de l'or et des Éclats.<br><br>
      <b>Carte</b> : choisissez votre chemin entre combats, élites (relique garantie), autels, marchands et rencontres.<br><br>
      <b>Combat</b> : vos cartes non jouées restent en main et, chaque tour, vous complétez votre main jusqu'à 5 cartes. Vous avez 3 <b class="kw k-energy">énergie</b>.
      Les ennemis affichent leur <b>prochaine action</b> : anticipez !
      L'<b class="kw k-block">armure</b> absorbe les dégâts mais disparaît au tour suivant.<br><br>
      <b>Jouer une carte</b> : cliquez dessus, ou glissez-la sur un ennemi (sur votre héros pour l'armure et les pouvoirs).<br><br>
      <b>Fusion</b> : en combat, glissez une carte sur une autre (touche F au clavier). Pour ${FUSION_COST} énergie, certaines paires créent une carte plus puissante, jusqu'à la fin du combat. Le Codex garde les recettes trouvées.<br><br>
      <b>Entre les combats</b> : ajoutez des cartes, améliorez-les, trouvez reliques et potions.<br><br>
      <b>Raccourcis</b> : 1-9 jouer une carte · E fin du tour · Échap, clic droit ou appui long annuler.<br><br>
      <b>Réglages ⚙</b> : accélérez le tour ennemi (Rapide ou Instantanée).`, showTitle);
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
      // Saute à l'acte 2 (carte neuve) ; yama() lance son boss
      act2() { if (!run) newRun('hoplite'); run.act = 1; run.floor = -1; run.node = null; run.map = genMap(); showMap(); },
      yama(handSize = 5) { this.act2(); run.floor = ACTS[1].floors; this.debugCombat([run.boss], handSize); },
      debugCombat(ids, handSize = 5, kind) {
        if (!run) newRun('hoplite');
        startCombat(ids, kind || (ids.some(id => ENEMIES[id].boss) ? 'boss' : ids.some(id => ENEMIES[id].elite) ? 'elite' : 'combat'));
        if (handSize > C.hand.length) { drawCards(handSize - C.hand.length); renderCombat(); }
      },
      // Affiche directement un écran de partie : map, shop, rest, reward, event (arg = id d'événement)
      screen(name, arg) {
        if (!run) newRun('hoplite');
        if (name === 'reward') { C = { kind: 'elite' }; return winCombat(); }
        if (name === 'bossWin') { C = { kind: 'boss' }; return winCombat(); }
        ({ map: showMap, shop: showShop, rest: showRest, pact: showPact, event: () => showEvent(EVENTS.find(e => e.id === arg) || EVENTS[0]) })[name]();
      },
    };
  }
  showTitle();
})();
