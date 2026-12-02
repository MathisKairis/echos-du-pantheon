// Parties complètes jouées par un bot. node smoke.js [nombre de parties, 3 par défaut]
const { openGame, botStep, screenOf, watchBook } = require('./helpers');
const RUNS = +process.argv[2] || 3, MAX_RUN_STEPS = 2500;
(async () => {
  const { browser, page, errors } = await openGame({ width: 1280, height: 800 }, undefined, { hash: '#debug', init: watchBook });
  await page.evaluate(() => { __edp.fast = true; }); // pas de vol de carte : bot plus rapide
  const seen = new Set(); const fails = [];
  const chars = ['hoplite', 'pretresse', 'moine']; let runs = 0, steps = 0, runSteps = 0, phs = 0, tutos = 0, books = 0;
  while (runs < RUNS && runSteps++ < MAX_RUN_STEPS) {
    steps++;
    const s = await screenOf(page); seen.add(s);
    phs += await page.$$eval('.spr-ph', e => e.length);
    tutos += await page.$$eval('.tuto', e => e.length);
    books = Math.max(books, await page.$$eval('.book', e => e.length));
    if (s === 'end') { runs++; runSteps = 0; }
    await botStep(page, chars[runs % 3]);
  }
  const viol = await page.evaluate(() => window.__viol);
  if (runs < RUNS) fails.push(`only ${runs}/${RUNS} runs finished (partie bloquée ? ${runSteps} étapes sans fin)`);
  if (errors.length) fails.push('errors: ' + errors.slice(0, 5).join(' | '));
  if (phs) fails.push('missing sprites (.spr-ph) seen: ' + phs);
  if (tutos) fails.push('.tuto seen: ' + tutos);
  if (books > 1) fails.push(`${books} .book en même temps`);
  if (viol.length) fails.push('livre : ' + [...new Set(viol)].join(' | '));
  for (const n of ['combat', 'reward', 'map', 'end', 'book']) if (!seen.has(n)) fails.push('screen never seen: ' + n);
  console.log('runs', runs, 'steps', steps, 'screens', [...seen].join(','));
  await browser.close();
  if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('PASS');
})();
