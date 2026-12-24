'use strict';
// Fusion de cartes : glisser à la souris et au doigt, touche F, paire sans recette, Codex, retour des cartes d'origine.
const assert = require('node:assert/strict');
const path = require('node:path');
const { openGame } = require('./helpers');
const SHOTS = process.env.FUSION_SHOTS;

const start = (page, ids) => page.evaluate(ids => {
  __edp.screen('map');
  __edp.run.deck = ids.map((id, k) => ({ id: id.replace('+', ''), up: id.endsWith('+'), uid: 9000 + k }));
  __edp.debugCombat(['cyclope'], ids.length);
}, ids);
const hand = page => page.evaluate(() => __edp.C.hand.map(c => c.id + (c.up ? '+' : '')).sort());
const at = async (page, id) => {
  const b = await page.locator('.hand .card').nth(await page.evaluate(id => __edp.C.hand.findIndex(c => c.id === id), id)).boundingBox();
  return [b.x + b.width / 2, b.y + b.height / 2];
};
const meta = page => page.evaluate(() => { localStorage.setItem('edp-meta-v1', JSON.stringify({ earned: 100, book: BOOK.map(p => p.id) })); });

(async () => {
  // Souris
  let g = await openGame({ width: 1280, height: 800 }, undefined, { hash: '#debug' });
  try {
    const p = g.page;
    await meta(p); await p.reload();
    await start(p, ['lance+', 'frappe', 'parade', 'parade']);
    await p.waitForTimeout(1400);
    assert.equal(await p.locator('.card.fusible').count(), 0, 'Une recette inconnue ne doit pas être signalée');
    const drag = async (a, b, shot) => {
      const from = await at(p, a), to = await at(p, b);
      await p.mouse.move(...from); await p.mouse.down(); await p.mouse.move(from[0], from[1] - 40, { steps: 4 }); await p.mouse.move(...to, { steps: 8 });
      if (shot && SHOTS) await p.screenshot({ path: path.join(SHOTS, shot) });
      await p.mouse.up(); await p.waitForTimeout(80);
    };
    await drag('parade', 'frappe');
    assert.deepEqual(await hand(p), ['frappe', 'lance+', 'parade', 'parade'], 'Paire sans recette : rien ne change, la carte n’est pas jouée');
    assert.equal(await p.locator('.dragging, .fuse-ok, .drop-ok, .ghost').count(), 0);
    const energy = await p.evaluate(() => __edp.C.energy);
    await drag('lance', 'frappe', 'glisser.png');
    assert.deepEqual(await hand(p), ['estoc+', 'parade', 'parade'], 'Fusion améliorée si une des deux cartes l’est');
    assert.equal(await p.evaluate(() => __edp.C.energy), energy - 1, 'La fusion coûte 1 énergie');
    assert.ok((await p.locator('.toast').first().innerText()).includes('Estoc de Persée'));
    if (SHOTS) { await p.waitForTimeout(200); await p.screenshot({ path: path.join(SHOTS, 'fusion.png') }); }
    const hp = await p.evaluate(() => __edp.C.enemies[0].hp);
    await p.locator('.card.r-fusion').click();
    await p.waitForFunction(hp => __edp.C.enemies[0].hp === hp - 22, hp, { timeout: 3000 });
    assert.deepEqual(await p.evaluate(() => __edp.run.deck.map(c => c.id)), ['lance', 'frappe', 'parade', 'parade'], 'Le deck garde les cartes d’origine');

    // Glisser sur un personnage joue la carte ; lâcher ailleurs, ou sur la mauvaise cible, ne fait rien
    await p.evaluate(() => { __edp.run.deck = ['frappe', 'parade', 'parade'].map((id, k) => ({ id, up: false, uid: 9100 + k })); __edp.debugCombat(['cyclope', 'sphinx'], 3); });
    await p.waitForTimeout(1400);
    const onto = async (id, sel, shot) => {
      const from = await at(p, id), b = await p.locator(sel).boundingBox();
      await p.mouse.move(...from); await p.mouse.down(); await p.mouse.move(b.x + b.width / 2, b.y + b.height * .6, { steps: 10 });
      if (shot && SHOTS) await p.waitForTimeout(200), await p.screenshot({ path: path.join(SHOTS, shot) });
      await p.mouse.up(); await p.waitForTimeout(500);
    };
    const state = () => p.evaluate(() => { const C = __edp.C; return { hand: C.hand.length, block: C.P.block, hurt: C.enemies.map(e => e.maxHp - e.hp) }; });
    const s0 = await state();
    await onto('frappe', '.ent.player'); await onto('frappe', '.hud');
    assert.deepEqual(await state(), s0, 'Attaque lâchée hors d’un ennemi : rien');
    await onto('frappe', '.foe[data-uid=e1]', 'viser.png');
    assert.deepEqual((await state()).hurt, [0, 6], 'L’ennemi visé est touché, pas l’autre');
    await onto('parade', '.ent.player');
    assert.equal((await state()).block, s0.block + 5);
    await p.evaluate(() => { __edp.C.energy = 0; });
    await onto('parade', '.ent.player');
    assert.equal((await state()).hand, 1, 'Sans énergie, la carte reste en main');

    // Sans énergie : refus expliqué, cartes intactes
    await start(p, ['lance', 'frappe']); await p.evaluate(() => { __edp.C.energy = 0; }); await p.keyboard.press('f');
    assert.deepEqual(await hand(p), ['frappe', 'lance']);
    assert.ok((await p.locator('.toast').last().innerText()).includes('Fusionner coûte 1 énergie'));

    // Recette connue : signalée, et touche F ; deux exemplaires de la même carte
    await start(p, ['lance', 'frappe', 'parade']);
    assert.equal(await p.locator('.card.fusible').count(), 2);
    await p.keyboard.press('f');
    assert.deepEqual(await hand(p), ['estoc', 'parade']);
    await start(p, ['katana', 'garde']); await p.keyboard.press('f');
    assert.deepEqual(await hand(p), ['garde', 'katana'], 'Une seule katana ne fusionne pas avec elle-même');
    await start(p, ['katana', 'katana']); await p.keyboard.press('f');
    assert.deepEqual(await hand(p), ['nitoryu']);

    // Chaque recette : cartes du même héros, jouable, normale et améliorée ; jamais en récompense
    const bad = await p.evaluate(() => FUSIONS.flatMap(id => {
      const c = CARDS[id], out = [];
      if (!c.from.every(x => CARDS[x] && (!CARDS[x].pool || CARDS[x].pool === c.pool))) out.push(id + ' : ingrédients');
      if (FUSIONS.some(o => o !== id && fusionOf(...c.from) !== id)) out.push(id + ' : recette en double');
      for (const v of [c.v, c.vu]) if (/undefined|NaN/.test(c.desc(v))) out.push(id + ' : description');
      return out;
    }));
    assert.deepEqual(bad, []);
    for (const id of await p.evaluate(() => FUSIONS)) for (const up of ['', '+']) {
      await start(p, (await p.evaluate(id => CARDS[id].from, id)).map(x => x + up));
      await p.keyboard.press('f');
      assert.deepEqual(await hand(p), [id + up]);
      const ok = await p.evaluate(async () => {
        const C = __edp.C; __edp.fast = true; C.energy = 9; C.P.st.serenity = 3; C.enemies[0].st.poison = 4;
        const read = () => JSON.stringify([C.P.block, C.P.st, C.enemies[0].hp, C.enemies[0].st]), before = read();
        document.querySelector('.hand .card').click(); await new Promise(r => setTimeout(r, 0));
        return read() !== before && !/NaN|null/.test(read());
      });
      assert.ok(ok, id + up + ' : aucun effet');
      await p.evaluate(() => { __edp.fast = false; });
    }
    await p.evaluate(() => { for (let k = 0; k < 40; k++) { __edp.screen('reward'); if (document.querySelector('.choices .r-fusion')) throw new Error('fusion en récompense'); } });

    // Codex : l'inconnue ne montre qu'un ingrédient, la connue sa recette
    await meta(p); await p.evaluate(() => { const m = JSON.parse(localStorage.getItem('edp-meta-v1')); m.seen = { cards: ['estoc'] }; localStorage.setItem('edp-meta-v1', JSON.stringify(m)); });
    await p.reload();
    await p.click('#btn-codex'); await p.click('[data-kind=fusions]');
    const text = await p.locator('.codex-grid').innerText();
    assert.ok(text.includes('Lance de Persée + Frappe') && !text.includes('Samsara') && text.includes('une carte à trouver'));
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'codex.png') });
    assert.deepEqual(g.errors, []);
  } finally { await g.browser.close(); }

  // Doigt, sur téléphone ; contre Chronos la main défile, on soulève d'abord la carte
  g = await openGame({ width: 390, height: 844 }, undefined, { hash: '#debug', touch: true });
  try {
    const p = g.page, cdp = await p.context().newCDPSession(p);
    const touch = (type, pt) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pt ? [{ x: pt[0], y: pt[1] }] : [] });
    await meta(p); await p.reload();
    for (const boss of [false, true]) {
      await start(p, ['lance', 'frappe', 'parade', 'parade', 'parade']);
      if (boss) await p.evaluate(() => __edp.debugCombat(['chronos'], 5));
      await p.waitForTimeout(boss ? 2600 : 1400);
      if (boss) { // la seconde carte est hors de l'écran : la main doit défiler
        await p.evaluate(() => { const C = __edp.C, rank = { lance: 0, parade: 1, frappe: 2 }; C.hand.sort((a, b) => rank[a.id] - rank[b.id]); C.sel = C.hand[0]; });
        await p.keyboard.press('Escape');
      }
      const from = await at(p, 'lance'), to = boss ? [365, from[1]] : await at(p, 'frappe');
      await touch('touchStart', from);
      for (let k = 1; k <= 5; k++) await touch('touchMove', [from[0], from[1] - k * 12]);
      for (let k = 1; k <= 8; k++) await touch('touchMove', [from[0] + (to[0] - from[0]) * k / 8, from[1] - 60 + (to[1] - from[1] + 60) * k / 8]);
      if (boss) for (let k = 0; k < 24; k++) await touch('touchMove', [365 - k % 2, to[1]]);
      if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `doigt${boss ? '-chronos' : ''}.png`) });
      await touch('touchEnd'); await p.waitForTimeout(100);
      assert.deepEqual(await hand(p), ['estoc', 'parade', 'parade', 'parade'], 'Fusion au doigt' + (boss ? ' contre Chronos' : ''));
    }
    assert.deepEqual(g.errors, []);
    // Contre Chronos, au doigt, jusqu'au boss
    await p.evaluate(() => { __edp.C.energy = 3; __edp.C.enemies[0].block = 0; });
    const b = await p.locator('.e-chronos .unit').boundingBox();
    await p.locator('.card.r-fusion').scrollIntoViewIfNeeded();
    const f = await at(p, 'estoc'), t = [b.x + b.width / 2, b.y + b.height / 2];
    await touch('touchStart', f);
    for (let k = 1; k <= 10; k++) await touch('touchMove', [f[0] + (t[0] - f[0]) * k / 10, f[1] + (t[1] - f[1]) * k / 10]);
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'doigt-viser.png') });
    await touch('touchEnd');
    await p.waitForFunction(() => __edp.C.enemies[0].hp === __edp.C.enemies[0].maxHp - 16, null, { timeout: 3000 });
    assert.deepEqual(g.errors, []);
  } finally { await g.browser.close(); }
  console.log('fusion PASS');
})().catch(e => { console.error(e); process.exitCode = 1; });
