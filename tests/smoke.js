// Parties complètes jouées par un bot. node smoke.js [nombre de parties, 3 par défaut]
const { openGame, botStep, screenOf, watchBook } = require('./helpers');
const RUNS = +process.argv[2] || 3, MAX_RUN_STEPS = 2500;
(async () => {
  const { browser, page, errors } = await openGame({ width: 1280, height: 800 }, undefined, { hash: '#debug', init: watchBook });
  await page.evaluate(() => { __edp.fast = true; }); // pas de vol de carte : bot plus rapide
  const seen = new Set(); const fails = [];
  const chars = ['hoplite', 'pretresse', 'moine']; let runs = 0, steps = 0, act2 = 0, yama = 0, runSteps = 0, phs = 0, tutos = 0, books = 0;
  while (runs < RUNS && runSteps++ < MAX_RUN_STEPS) {
    steps++;
    const s = await screenOf(page); seen.add(s);
    phs += await page.$$eval('.spr-ph', e => e.length);
    tutos += await page.$$eval('.tuto', e => e.length);
    books = Math.max(books, await page.$$eval('.book', e => e.length));
    if (s === 'end') { runs++; runSteps = 0; }
    // Parties 1, 5, 9… : héros invulnérable (hoplite, puis prêtresse, puis moine) pour traverser l'acte 2 jusqu'à Yama
    if (runs % 3 === Math.floor(runs / 3) % 3) await page.evaluate(() => { const r = __edp.run; if (r) { r.maxHp = Math.max(r.maxHp, 999); r.hp = r.maxHp; } });
    const st = await page.evaluate(() => [__edp.run?.act, __edp.C?.enemies?.some(e => e.id === 'yama')]);
    if (st[0] === 1) act2++;
    if (st[1]) yama++;
    await botStep(page, chars[runs % 3]);
  }
  const viol = await page.evaluate(() => window.__viol);
  if (runs < RUNS) fails.push(`only ${runs}/${RUNS} runs finished (partie bloquée ? ${runSteps} étapes sans fin)`);
  if (RUNS >= 2 && (!act2 || !yama)) fails.push(`acte 2 non traversé (étapes en acte 2 : ${act2}, contre Yama : ${yama})`);
  if (errors.length) fails.push('errors: ' + errors.slice(0, 5).join(' | '));
  if (phs) fails.push('missing sprites (.spr-ph) seen: ' + phs);
  if (tutos) fails.push('.tuto seen: ' + tutos);
  if (books > 1) fails.push(`${books} .book en même temps`);
  if (viol.length) fails.push('livre : ' + [...new Set(viol)].join(' | '));
  for (const n of ['combat', 'reward', 'map', 'end', 'book']) if (!seen.has(n)) fails.push('screen never seen: ' + n);
  console.log('runs', runs, 'steps', steps, 'acte2', act2, 'yama', yama, 'screens', [...seen].join(','));
  await browser.close();
  if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('PASS');
})();
