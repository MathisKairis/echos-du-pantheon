'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { openGame } = require('./helpers');

(async () => {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    const { browser, page, errors } = await openGame(viewport, {}, { hash: '#debug', touch: viewport.width < 640 });
    try {
      await page.evaluate(() => localStorage.setItem('edp-meta-v1', JSON.stringify({
        earned: 100, speed: 'normal', book: BOOK.map(p => p.id)
      })));
      await page.reload();
      await page.evaluate(() => { __edp.fast = true; __edp.debugCombat(['chronos']); });
      assert.equal(await page.locator('.boss-chronos .chronos-scene').count(), 1);
      assert.equal(await page.locator('.chronos-scene').getAttribute('aria-hidden'), 'true');
      assert.equal(await page.locator('.chronos-scene').evaluate(e => getComputedStyle(e).pointerEvents), 'none');
      const loaded = await page.evaluate(async () => Promise.all(
        ['clock', 'floor', 'frame'].map(name => new Promise(resolve => {
          const img = new Image(); img.onload = () => resolve(true); img.onerror = () => resolve(false);
          img.src = 'assets/chronos/' + name + '.svg';
        }))
      ));
      assert.ok(loaded.every(Boolean), 'Tous les calques doivent charger');
      await page.waitForFunction(() => document.querySelector('.e-chronos img.unit')?.naturalWidth > 0, null, { timeout: 5000 });
      await page.waitForTimeout(1700);
      if (process.env.CHRONOS_SHOTS) {
        await page.screenshot({ path: path.join(process.env.CHRONOS_SHOTS, 'chronos-' + viewport.width + '.png') });
      }
      await page.evaluate(() => VisualEffects.impact({ left: 100, top: 100, width: 40, height: 40 }, 'hit', 15));
      assert.ok(await page.locator('.chronos-camera').evaluate(e => e.getAnimations().some(a => a.playState === 'running')));
      if (viewport.width < 640) {
        const scroll = await page.locator('.hand').evaluate(e => { e.scrollLeft = 100; return e.scrollLeft; });
        assert.ok(scroll > 0, 'La main tactile défile horizontalement');
      }
      await page.evaluate(() => document.querySelector('.hand .card:not(.nope)').click());
      if (await page.locator('.foe.targetable').count()) await page.locator('.foe.targetable').click();
      await page.waitForFunction(() => !__edp.busy);
      if (viewport.width < 640) {
        assert.ok(await page.locator('.hand').evaluate(e => e.scrollLeft > 0), 'Défilement conservé après une action');
      }
      assert.equal(await page.locator('.chronos-scene.scene-enter').count(), 0, 'Entrée jouée une seule fois');
      await page.emulateMedia({ reducedMotion: 'reduce' });
      assert.equal(await page.locator('.chronos-motes i').first().evaluate(e => getComputedStyle(e).animationName), 'none');
      await page.evaluate(() => __edp.debugCombat(['apophis']));
      assert.equal(await page.locator('.chronos-scene').count(), 0, 'Les autres arènes restent inchangées');
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  }
  console.log('chronos-scene PASS');
})().catch(e => { console.error(e); process.exitCode = 1; });
