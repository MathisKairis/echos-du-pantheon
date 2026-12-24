'use strict';
// Reliques à combos : chaque effet se déclenche au bon moment, et pas sans la relique.
const assert = require('node:assert/strict');
const { openGame } = require('./helpers');

(async () => {
  const { browser, page, errors } = await openGame(undefined, undefined, { hash: '#debug' });
  try {
    await page.evaluate(() => localStorage.setItem('edp-meta-v1', JSON.stringify({ earned: 100, speed: 'instant', book: BOOK.map(p => p.id) })));
    await page.reload();
    // Combat avec une relique (ou aucune), un deck donné et des ennemis inoffensifs ; joue les ids dans l'ordre ('+' = fusion, 'fin' = fin du tour)
    const fight = (relic, deck, moves, opt = {}) => page.evaluate(async ([relic, deck, moves, opt]) => {
      __edp.fast = true; __edp.screen('map');
      const R = __edp.run; R.relics = relic ? [relic] : []; R.hp = R.maxHp;
      R.deck = deck.map((id, k) => ({ id, up: false, uid: 5000 + k }));
      __edp.debugCombat(['cyclope', 'cyclope'], opt.hand || 0);
      const C = __edp.C, wait = () => new Promise(r => setTimeout(r, 5));
      C.enemies.forEach(e => { e.hp = e.maxHp = 500; e.intent = { n: 'Rien' }; });
      C.energy = opt.energy ?? 3;
      const pinged = new Set(), look = () => document.querySelectorAll('.relic.ping').forEach(el => pinged.add(el.dataset.id));
      for (const m of moves) {
        if (m === '+') document.dispatchEvent(new KeyboardEvent('keydown', { key: 'f' }));
        else if (m === 'fin') { document.querySelector('#btn-end').click(); while (__edp.busy) { await wait(); look(); } }
        else {
          const c = C.hand.find(x => x.id === m); if (!c) throw new Error('absente : ' + m);
          document.querySelector(`.hand .card[data-uid="${c.uid}"]`).click();
          if (C.sel) document.querySelector('.foe.targetable').click();
        }
        await wait(); look();
      }
      return { energy: C.energy, block: C.P.block, str: C.P.st.str || 0, hand: C.hand.length, lost: C.enemies.map(e => 500 - e.hp), ping: [...pinged].includes(relic) };
    }, [relic, deck, moves, opt]);
    const both = async (relic, ...a) => { const off = await fight(null, ...a), on = await fight(relic, ...a); assert.ok(on.ping, relic + ' : icône muette'); return [off, on]; };
    let off, on;

    [off, on] = await both('philosophale', ['lance', 'frappe', 'lance', 'frappe'], ['+', '+']);
    assert.deepEqual([off.energy, on.energy], [1, 2], 'Seule la première fusion est gratuite');
    [off, on] = await both('chimere', ['lance', 'frappe', 'parade'], ['parade', '+']);
    assert.deepEqual([on.block - off.block, on.hand - off.hand], [4, 1], 'Armure et pioche');
    [off, on] = await both('enclume', ['lance', 'frappe'], ['+', 'estoc']);
    assert.deepEqual([off.str, on.str], [0, 1]);
    [off, on] = await both('echo', ['frappe', 'frappe', 'frappe', 'frappe', 'frappe'], ['frappe', 'frappe', 'frappe', 'frappe'], { energy: 9 });
    assert.deepEqual([off.lost[0], on.lost[0]], [24, 30], 'La 4e carte compte double');
    [off, on] = await both('sablier', ['parade'], ['fin']);
    assert.deepEqual([off.energy, on.energy], [3, 5], 'Au plus 2 énergie gardée');
    [off, on] = await both('croc', ['frappe', 'frappe', 'frappe', 'frappe'], ['frappe', 'frappe', 'frappe']);
    assert.deepEqual([off.energy, on.energy], [0, 1]);
    [off, on] = await both('thyrse', ['shuriken', 'parade'], ['shuriken', 'parade']);
    assert.deepEqual(on.lost.map((n, k) => n - off.lost[k]), [4, 4], 'Tous les ennemis, seulement pour la carte à 0');
    [off, on] = await both('urne', ['ares', 'parade'], ['ares', 'parade']);
    assert.equal(on.block - off.block, 5);
    [off, on] = await both('miroir', ['frappe', 'parade'], ['frappe', 'parade'], { energy: 9 });
    assert.deepEqual([off.hand, on.hand], [0, 2]);
    [off, on] = await both('talos', ['parade', 'parade', 'parade'], ['parade', 'parade', 'parade', 'fin']);
    assert.deepEqual([off.block, on.block], [0, 10], 'Au plus 10 armure gardée');

    // Le coup de grâce ne casse rien : toutes les reliques à la fois, dernier ennemi achevé par une carte à 0 énergie jouée en 4e
    await page.evaluate(() => {
      const R = __edp.run; R.relics = ['philosophale', 'chimere', 'enclume', 'echo', 'sablier', 'croc', 'thyrse', 'urne', 'miroir', 'talos'];
      R.deck = ['shuriken', 'parade'].map((id, k) => ({ id, up: false, uid: 6000 + k }));
      __edp.debugCombat(['chacal']); __edp.C.enemies[0].hp = 3; __edp.C.chain = 3;
      const c = __edp.C.hand.find(x => x.id === 'shuriken'); document.querySelector(`.hand .card[data-uid="${c.uid}"]`).click();
    });
    await page.waitForSelector('.reward', { timeout: 4000 });
    assert.deepEqual(errors, []);
    console.log('reliques PASS');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
