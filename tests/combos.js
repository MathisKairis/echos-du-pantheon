'use strict';
// Cartes combo (main conservée) et nouveaux ennemis : Réserve, Contagion, Patience, Dernier souffle ; cobra, lion, gasha.
// node tests/combos.js
const { openGame } = require('./helpers');
const fails = [];
const check = (ok, msg) => { if (!ok) fails.push(msg); };

async function open() {
  const g = await openGame({ width: 1280, height: 800 }, {}, { hash: '#debug' });
  await g.page.evaluate(() => localStorage.setItem('edp-meta-v1', JSON.stringify({ earned: 100, book: BOOK.map(p => p.id), speed: 'instant' })));
  await g.page.reload(); await g.page.waitForTimeout(200);
  await g.page.evaluate(() => { __edp.fast = true; });
  return g;
}

// Combat dont la main = la carte testée + `others` Frappes (le deck entier est en main), puis on la joue.
// poison : Malédiction posée sur le 1er ennemi avant de jouer. Renvoie le texte de la carte et l'état avant/après.
async function play(p, { card, up = false, others, foes = ['harpie'], poison = 0 }) {
  await p.evaluate(({ card, up, others, foes, poison }) => {
    __edp.screen('map');
    const run = __edp.run;
    run.relics = [];
    run.deck = [{ id: card, up, uid: 8999 }, ...Array.from({ length: others }, (_, i) => ({ id: 'frappe', up: false, uid: 9000 + i }))];
    __edp.debugCombat(foes, others + 1);
    const C = __edp.C;
    C.P.block = 0; C.P.st = {}; C.energy = 3;
    C.enemies.forEach(e => { e.st = {}; });
    C.enemies[0].st.poison = poison;
  }, { card, up, others, foes, poison });
  const before = await p.evaluate(() => {
    const C = __edp.C, el = document.querySelector('.hand .card[data-uid="8999"]'), img = el.querySelector('.cart .spr');
    return { hand: C.hand.length, energy: C.energy, desc: el.querySelector('.cdesc').textContent, ph: img.classList.contains('spr-ph'), src: img.dataset.id };
  });
  await p.$eval('.hand .card[data-uid="8999"]', el => el.click()); // les cartes se chevauchent : clic direct sur l'élément
  if (foes.length > 1) await p.click('.foe[data-uid="e0"]', { force: true });
  await p.waitForTimeout(80);
  const after = await p.evaluate(() => {
    const C = __edp.C;
    return { block: C.P.block, serenity: C.P.st.serenity || 0, energy: C.energy, hand: C.hand.length, discard: C.discard.length, draw: C.draw.length,
      exhausted: C.exhaust.some(c => c.uid === 8999), poison: C.enemies.map(e => e.st.poison || 0), sel: C.sel };
  });
  return { before, after };
}
const nums = s => (s.match(/\d+/g) || []).map(Number);

(async () => {
  const g = await open(), p = g.page;

  // Illustrations : chaque carte combo charge card_<art> (pas de carré de remplacement)
  for (const id of ['reserve', 'contagion', 'patience', 'souffle']) {
    const r = await play(p, { card: id, others: 0 });
    const art = await p.evaluate(id => CARDS[id].art || id, id);
    check(r.before.src === 'card_' + art, `${id} : illustration ${r.before.src} au lieu de card_${art}`);
    await p.evaluate(id => { __edp.screen('map'); __edp.run.deck = [{ id, up: false, uid: 8999 }]; __edp.debugCombat(['harpie'], 1); }, id);
    await p.waitForTimeout(150);
    check(!(await p.$('.hand .card .spr-ph')), `${id} : illustration manquante (.spr-ph)`);
  }

  // Réserve de guerre : « X armure par autre carte en main (max M) »
  {
    let r = await play(p, { card: 'reserve', others: 4 });
    const [x, m] = nums(r.before.desc);
    check(x === 2 && m === 10, `Réserve : description « ${r.before.desc} »`);
    check(r.after.block === Math.min(m, 4 * x) && r.after.block === 8, `Réserve, 4 autres cartes : ${r.after.block} armure (attendu 8)`);
    r = await play(p, { card: 'reserve', others: 0 });
    check(r.after.block === 0, `Réserve, main vide : ${r.after.block} armure (attendu 0)`);
    r = await play(p, { card: 'reserve', others: 6 });
    check(r.after.block === 10, `Réserve, 6 autres cartes : ${r.after.block} armure (plafond 10)`);
    r = await play(p, { card: 'reserve', up: true, others: 4 });
    check(r.after.block === 10, `Réserve+, 4 autres cartes : ${r.after.block} armure (3×4 plafonné à 10)`);
  }

  // Contagion : « X% de la Malédiction de la cible » sur les autres ennemis
  {
    let r = await play(p, { card: 'contagion', others: 2, foes: ['harpie', 'chacal', 'chacal'], poison: 7 });
    const [pc] = nums(r.before.desc);
    check(pc === 50, `Contagion : description « ${r.before.desc} »`);
    check(r.after.poison.join() === '7,3,3', `Contagion 50 % de 7 : Malédictions ${r.after.poison.join()} (attendu 7,3,3)`);
    r = await play(p, { card: 'contagion', up: true, others: 2, foes: ['harpie', 'chacal'], poison: 4 });
    check(r.after.poison.join() === '4,4', `Contagion+ 100 % de 4 : ${r.after.poison.join()}`);
    r = await play(p, { card: 'contagion', others: 2, foes: ['harpie'], poison: 5 });
    check(r.after.poison.join() === '5' && r.after.energy === 2, `Contagion contre un seul ennemi : ${JSON.stringify(r.after)}`);
  }

  // Patience : « 1 Sérénité par autre carte en main (max M). Épuisée. »
  {
    let r = await play(p, { card: 'patience', others: 2 });
    const [, m] = nums(r.before.desc);
    check(m === 3 && /Épuisée/.test(r.before.desc), `Patience : description « ${r.before.desc} »`);
    check(r.after.serenity === 2 && r.after.exhausted, `Patience, 2 autres cartes : ${JSON.stringify(r.after)}`);
    r = await play(p, { card: 'patience', others: 6 });
    check(r.after.serenity === 3, `Patience, 6 autres cartes : Sérénité ${r.after.serenity} (plafond 3)`);
    r = await play(p, { card: 'patience', others: 0 });
    check(r.after.serenity === 0 && r.after.exhausted, `Patience, main vide : Sérénité ${r.after.serenity}`);
  }

  // Dernier souffle : défausse la main, +1 énergie par carte au-delà de K (max M), pioche N, épuisée
  {
    let r = await play(p, { card: 'souffle', others: 4 });
    const [, k, m, n] = nums(r.before.desc);
    check(k === 2 && m === 3 && n === 3 && /Épuisée/.test(r.before.desc), `Dernier souffle : description « ${r.before.desc} »`);
    check(r.after.energy === 3 - 1 + 2, `Dernier souffle, 4 cartes défaussées : énergie ${r.after.energy} (attendu 4)`);
    check(r.after.hand === 3 && r.after.discard + r.after.draw === 1 && r.after.exhausted && r.after.sel === null,
      `Dernier souffle : main ${r.after.hand}, défausse ${r.after.discard}, épuisée ${r.after.exhausted}`);
    r = await play(p, { card: 'souffle', others: 7 });
    check(r.after.energy === 3 - 1 + 3, `Dernier souffle, 7 cartes : énergie ${r.after.energy} (plafond +3)`);
    check(r.after.hand === 3 && r.after.discard + r.after.draw === 4, `Dernier souffle, 7 cartes : main ${r.after.hand}, défausse+pioche ${r.after.discard + r.after.draw}`);
    r = await play(p, { card: 'souffle', others: 1 });
    check(r.after.energy === 2, `Dernier souffle, 1 carte : énergie ${r.after.energy} (aucun bonus)`);
    const dom = await p.$$eval('.hand .card', els => els.length);
    check(dom === r.after.hand, `Dernier souffle : ${dom} cartes affichées pour ${r.after.hand} en main`);
  }
  check(!g.errors.length, 'erreurs (cartes) : ' + g.errors.join(' | '));
  await g.browser.close();

  // Nouveaux ennemis : combat lancé, intentions affichées, sprite présent, un tour complet sans erreur
  for (const foes of [['cobra'], ['lion', 'chacal'], ['gasha'], ['cobra', 'harpie'], ['chaudron']]) {
    const g = await open(), p = g.page;
    await p.evaluate(foes => { __edp.screen('map'); __edp.run.hp = __edp.run.maxHp = 500; __edp.debugCombat(foes, 5); }, foes);
    await p.waitForTimeout(300);
    const r = await p.evaluate(() => [...document.querySelectorAll('.foe')].map(f => {
      const u = f.querySelector('.unit').getBoundingClientRect();
      return { intent: f.querySelector('.intent')?.textContent.trim() || '', ph: !!f.querySelector('.spr-ph'), w: Math.round(u.width), h: Math.round(u.height) };
    }));
    r.forEach((e, i) => {
      check(e.intent.length > 0, `${foes[i]} : intention absente`);
      check(!e.ph, `${foes[i]} : sprite manquant (assets/sprites/enemy_${foes[i]}.png)`);
    });
    if (foes[0] === 'lion') check(r[0].w === r[1].w && r[0].h === r[1].h, `lion ${r[0].w}×${r[0].h} ≠ chacal ${r[1].w}×${r[1].h}`);
    for (let t = 0; t < 2; t++) {
      await p.evaluate(async () => {
        document.getElementById('btn-end').click();
        await new Promise(r => setTimeout(r, 0));
        while (__edp.busy) await new Promise(r => setTimeout(r, 10));
      });
    }
    check(await p.evaluate(() => __edp.C.turn) === 3, `${foes} : tours ennemis non joués`);
    check(!g.errors.length, `${foes} : erreurs ` + g.errors.join(' | '));
    await g.browser.close();
  }

  // Chaudron : élite de l'acte 2 seulement (game.js tire dans ACTS[run.act].elite)
  {
    const g = await open();
    const r = await g.page.evaluate(() => ACTS.map(a => a.elite.flat().includes('chaudron')));
    check(!r[0] && r[1], `chaudron : présent dans les élites des actes ${JSON.stringify(r)} (attendu acte 2 seul)`);
    await g.browser.close();
  }

  if (fails.length) { console.error('ÉCHEC combos :\n - ' + fails.join('\n - ')); process.exit(1); }
  console.log('OK combos : Réserve, Contagion, Patience, Dernier souffle, cobra / lion / gasha / chaudron');
})().catch(e => { console.error(e); process.exit(1); });
