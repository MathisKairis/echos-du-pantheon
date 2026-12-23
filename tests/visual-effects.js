'use strict';
const assert = require('node:assert/strict');
const { openGame } = require('./helpers');
(async () => {
  const { browser, page, errors } = await openGame(undefined, undefined, { hash: '#debug' });
  await page.evaluate(() => {
    __edp.debugCombat(['apophis']);
    document.querySelector('#book-ok')?.click();
  });
  assert.equal(await page.locator('.cinema-intro.boss').count(), 1);
  await page.evaluate(() => {
    __edp.C.enemies[0].hp = Math.floor(__edp.C.enemies[0].maxHp / 2);
    __edp.C.chain = 3;
    document.querySelector('#btn-deck').click();
    document.querySelector('#m-close').click();
    document.querySelector('#btn-end').click();
  });
  await page.waitForFunction(() => !__edp.busy);
  await page.waitForFunction(() => document.querySelector('.combat.awakened'));
  // Une seule annonce de boss à la fois, et aucune en vitesse « instantané »
  const intro = async speed => {
    await page.evaluate(speed => {
      localStorage.setItem('edp-meta-v1', JSON.stringify({ earned: 100, speed, book: BOOK.map(p => p.id) }));
      localStorage.removeItem('edp-run-v1');
    }, speed);
    await page.reload();
    return page.evaluate(() => {
      __edp.debugCombat(['apophis'], 5, 'boss');
      return [document.querySelectorAll('.cinema-intro').length, document.querySelectorAll('.banner').length];
    });
  };
  assert.deepEqual(await intro('normal'), [1, 0]);
  assert.deepEqual(await intro('instant'), [0, 1]);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => VisualEffects.cinema('Test'));
  assert.equal(await page.locator('.cinema-intro:visible').count(), 0);
  assert.deepEqual(errors, []);
  await browser.close();
  console.log('visual-effects PASS');
})().catch(e => { console.error(e); process.exitCode = 1; });
