'use strict';
const assert = require('node:assert/strict');
const { openGame } = require('./helpers');
(async () => {
  const { browser, page, errors } = await openGame(undefined, undefined, { hash: '#debug' });
  await page.evaluate(() => localStorage.setItem('edp-meta-v1', JSON.stringify({
    earned: 100, speed: 'instant', book: BOOK.map(p => p.id)
  })));
  await page.reload();
  await page.selectOption('#patron-select', 'anubis');
  await page.click('.char[data-id=hoplite]');
  assert.deepEqual(await page.evaluate(() => [__edp.run.hp, __edp.run.maxHp]), [80, 80], 'Offrande au protecteur : -10 PV max');
  await page.evaluate(() => { __edp.debugCombat(['harpie']); });
  assert.equal(await page.evaluate(() => __edp.C.enemies[0].st.poison), 2);
  await page.evaluate(() => { __edp.run.relics.push('trident', 'lyre'); __edp.run.gold = 200; __edp.screen('shop'); });
  await page.click('.fuse[data-result=accord]');
  assert.deepEqual(await page.evaluate(() => __edp.run.relics.filter(r => ['trident', 'lyre', 'accord'].includes(r))), ['accord']);
  await page.evaluate(() => __edp.screen('event', 'serment'));
  await page.click('.event .choice:first-child');
  await page.click('#ok');
  assert.equal(await page.evaluate(() => __edp.run.omen), true);
  // Aucun événement ne doit bloquer la partie, même ruiné et presque mort
  assert.deepEqual(await page.evaluate(() => EVENTS.filter(ev => {
    Object.assign(__edp.run, { gold: 0, hp: 1, omen: true });
    __edp.screen('event', ev.id);
    return !document.querySelector('.event .choice:not(:disabled)');
  }).map(ev => ev.id)), [], 'Événement sans issue');
  await page.evaluate(() => { __edp.run.hp = __edp.run.maxHp; }); // le serment reste actif pour la suite
  await page.evaluate(() => { __edp.fast = true; __edp.debugCombat(['chronos'], 10); });
  assert.equal(await page.evaluate(() => __edp.C.enemies[0].st.str), 2);
  await page.evaluate(() => {
    const e = __edp.C.enemies[0]; e.hp = Math.floor(e.maxHp / 2) + 1; e.block = 0;
    __edp.C.energy = 3;
    document.querySelector('.hand .card.attaque').click();
  });
  if (await page.locator('.foe.targetable').count()) await page.locator('.foe.targetable').click();
  await page.waitForFunction(() => __edp.C.enemies[0].phase === true);
  await page.evaluate(() => { __edp.screen('bossWin'); });
  await page.click('#ok');
  assert.equal(await page.evaluate(() => __edp.run.act), 1);
  await page.evaluate(() => __edp.screen('pact'));
  const before = await page.evaluate(() => ({ hp: __edp.run.maxHp, gold: __edp.run.gold }));
  await page.click('#p-accept');
  assert.deepEqual(await page.evaluate(() => ({ hp: __edp.run.maxHp, gold: __edp.run.gold, used: __edp.run.pactUsed })),
    { hp: before.hp - 12, gold: before.gold + 100, used: true });
  await page.evaluate(() => __edp.screen('pact'));
  assert.equal(await page.locator('#p-accept').isDisabled(), true);
  await page.evaluate(() => __edp.screen('bossWin'));
  await page.click('#ok');
  assert.equal(await page.evaluate(() => __edp.run.boss), 'chronos');
  await page.evaluate(() => __edp.debugCombat(['astrel', 'moire', 'archonte']));
  await page.waitForFunction(() => [...document.querySelectorAll('.foe .unit')].every(i => i.matches('canvas.warp') || (i.complete && i.naturalWidth > 0)));
  await page.evaluate(() => __edp.screen('bossWin'));
  assert.equal(await page.locator('.end.won').count(), 1);
  await page.click('#again');
  await page.click('#btn-codex');
  await page.click('[data-kind=enemies]');
  assert.ok((await page.locator('.codex-grid').innerText()).includes('Archonte solaire'));
  await page.click('[data-kind=achievements]');
  assert.ok((await page.locator('.codex-grid').innerText()).includes('Couronne céleste'));
  await page.click('#codex-close');
  // Codex complet : chaque carte, relique, ennemi et succès a son image
  await page.evaluate(() => {
    const m = JSON.parse(localStorage.getItem('edp-meta-v1'));
    m.seen = { cards: Object.keys(CARDS), relics: Object.keys(RELICS), enemies: Object.keys(ENEMIES), achievements: DIVINE.achievements.map(a => a.id) };
    localStorage.setItem('edp-meta-v1', JSON.stringify(m));
  });
  await page.reload();
  await page.click('#btn-codex');
  for (const kind of ['cards', 'relics', 'enemies', 'achievements']) {
    await page.click(`[data-kind=${kind}]`);
    await page.waitForFunction(() => [...document.querySelectorAll('.codex-grid img')].every(i => i.complete));
    assert.equal(await page.locator('.codex-grid .spr-ph').count(), 0, 'Image manquante : ' + kind);
  }
  await page.click('#codex-close');
  assert.deepEqual(errors, []);
  await browser.close();
  console.log('divine PASS');
})().catch(e => { console.error(e); process.exitCode = 1; });
