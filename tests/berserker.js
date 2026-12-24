'use strict';
// Berserker : PV payés, coups selon les blessures, Œil d'Odin, Amulette de Fenrir, aperçu des dégâts, fusions, mort par sa propre carte.
const assert = require('node:assert/strict');
const { openGame } = require('./helpers');

(async () => {
  const { browser, page, errors } = await openGame({ width: 1280, height: 800 }, undefined, { hash: '#debug' });
  try {
    await page.evaluate(() => localStorage.setItem('edp-meta-v1', JSON.stringify({ earned: 44, speed: 'instant', book: BOOK.map(p => p.id) })));
    await page.reload();
    assert.ok(await page.locator('.char[data-id="berserker"]').isDisabled(), 'Verrouillé à 44 Éclats');
    await page.evaluate(() => localStorage.setItem('edp-meta-v1', JSON.stringify({ earned: 45, speed: 'instant', book: BOOK.map(p => p.id) })));
    await page.reload();
    await page.click('.char[data-id="berserker"]');
    assert.deepEqual(await page.evaluate(() => [__edp.run.char, __edp.run.hp, __edp.run.relics.join()]), ['berserker', 76, 'fenrir']);

    // Joue des cartes dans l'ordre ('+' = fusion) avec un nombre de PV donné ; preview : aperçu affiché avant chaque attaque ciblée
    const play = (deck, moves, { hp = 76, foe = 500, relics = [], up = false } = {}) => page.evaluate(async ([deck, moves, hp, foe, relics, up]) => {
      __edp.fast = true; const R = __edp.run, wait = () => new Promise(r => setTimeout(r, 5));
      R.relics = relics; R.hp = hp; R.deck = deck.map((id, k) => ({ id, up, uid: 8000 + k }));
      __edp.debugCombat(['cyclope', 'cyclope'], deck.length); // deux ennemis : seul, il serait visé d'office, sans aperçu
      const C = __edp.C, e = C.enemies[0], preview = []; e.maxHp = 500; e.hp = foe; C.enemies[1].hp = C.enemies[1].maxHp = 500; C.energy = 9;
      for (const m of moves) {
        if (m === '+') document.dispatchEvent(new KeyboardEvent('keydown', { key: 'f' }));
        else {
          const c = C.hand.find(x => x.id === m); if (!c) throw new Error('absente : ' + m);
          document.querySelector(`.hand .card[data-uid="${c.uid}"]`).click();
          if (C.sel) { preview.push(-document.querySelector('.foe .preview').textContent); document.querySelector('.foe.targetable').click(); }
        }
        await wait();
      }
      return { hp: R.hp, dealt: foe - e.hp, block: C.P.block, str: C.P.st.str || 0, energy: C.energy, preview, over: !!C.over };
    }, [deck, moves, hp, foe, relics, up]);
    let r;

    for (const [hp, dmg] of [[76, 4], [56, 6], [8, 8]]) { r = await play(['entaille'], ['entaille'], { hp }); assert.deepEqual([r.dealt, r.preview[0]], [dmg, dmg], `Entaille à ${hp} PV`); }
    assert.equal((await play(['rondache'], ['rondache'], { hp: 39 })).block, 5);
    assert.equal((await play(['rondache'], ['rondache'], { hp: 38 })).block, 8, 'Moitié des PV');
    r = await play(['sanglier'], ['sanglier'], { relics: ['fenrir'] });
    assert.deepEqual([r.hp, r.dealt, r.block], [74, 11, 2], 'PV payés, armure de Fenrir');
    r = await play(['oeilodin', 'saignee', 'sanglier'], ['oeilodin', 'saignee', 'sanglier']);
    assert.deepEqual([r.str, r.dealt], [2, 13], "Œil d'Odin : +1 Force par carte qui coûte des PV");
    r = await play(['ragnarok', 'sanglier'], ['ragnarok', 'sanglier']);
    assert.deepEqual([r.str, r.dealt], [2, 13]);
    for (const [hp, dmg] of [[76, 12], [56, 20], [8, 28]]) { r = await play(['tempeteacier'], ['tempeteacier'], { hp }); assert.deepEqual([r.dealt, r.preview[0]], [dmg, dmg], `Tempête à ${hp} PV`); }
    for (const [foe, dmg] of [[251, 14], [250, 28]]) { r = await play(['executeur'], ['executeur'], { foe }); assert.deepEqual([r.dealt, r.preview[0]], [dmg, dmg], `Bourreau à ${foe}`); }
    r = await play(['loup'], ['loup'], { hp: 50 });
    assert.deepEqual([r.hp, r.dealt, r.preview[0]], [53, 9, 9]);
    r = await play(['entaille', 'saignee'], ['+', 'pactesang'], { hp: 68 });
    assert.deepEqual([r.hp, r.dealt, r.preview[0]], [65, 14, 14], 'Les PV payés comptent dans le coup');
    r = await play(['sanglier', 'loup'], ['+', 'meute'], { hp: 50 });
    assert.deepEqual([r.hp, r.dealt, r.preview[0]], [55, 24, 24]);
    // Chaque carte et chaque fusion se joue, améliorée ou non
    const ids = await page.evaluate(() => Object.keys(CARDS).filter(k => CARDS[k].pool === 'berserker'));
    assert.equal(ids.length, 23);
    for (const up of [false, true]) for (const id of ids) await play([id], [id], { up });
    // Payer son dernier PV met fin à la partie, sans blocage
    r = await play(['saignee', 'entaille'], ['saignee'], { hp: 3 });
    assert.deepEqual([r.hp, r.over], [0, true]);
    await page.waitForSelector('.screen.end', { timeout: 4000 });
    assert.deepEqual(errors, []);
    console.log('berserker PASS');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
