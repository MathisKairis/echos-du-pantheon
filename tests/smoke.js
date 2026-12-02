const { openGame, botStep, screenOf } = require('./helpers');
(async () => {
  const { browser, page, errors } = await openGame({ width: 1280, height: 800 });
  const seen = new Set(); const fails = [];
  const chars = ['hoplite', 'pretresse', 'moine']; let runs = 0, steps = 0, phs = 0, tutos = 0;
  while (runs < 3 && steps++ < 6000) {
    const s = await screenOf(page); seen.add(s);
    phs += await page.$$eval('.spr-ph', e => e.length);
    tutos += await page.$$eval('.tuto', e => e.length);
    if (s === 'end') runs++;
    await botStep(page, chars[runs % 3]);
  }
  if (errors.length) fails.push('errors: ' + errors.slice(0, 5).join(' | '));
  if (phs) fails.push('missing sprites (.spr-ph) seen: ' + phs);
  if (tutos) fails.push('.tuto seen: ' + tutos);
  for (const n of ['combat', 'reward', 'map', 'end']) if (!seen.has(n)) fails.push('screen never seen: ' + n);
  console.log('runs', runs, 'steps', steps, 'screens', [...seen].join(','));
  await browser.close();
  if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('PASS');
})();
