const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const URL = pathToFileURL(path.resolve(__dirname, '..', 'index.html')).href;
const rand = a => a[Math.floor(Math.random() * a.length)];

// opts.hash : ex. '#debug' (expose window.__edp) ; opts.touch : écran tactile ; opts.init : script injecté avant le jeu à chaque chargement
async function openGame(viewport = { width: 1280, height: 800 }, meta = { shards: 0, earned: 100, runs: 0, wins: 0, bless: {} }, opts = {}) {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport, hasTouch: !!opts.touch });
  page.on('dialog', d => d.accept());
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  if (opts.init) await page.addInitScript(opts.init);
  await page.goto(URL + (opts.hash || ''));
  await page.evaluate(m => localStorage.setItem('edp-meta-v1', JSON.stringify(m)), meta);
  await page.reload();
  await page.waitForTimeout(300);
  return { browser, page, errors };
}

async function screenOf(page) {
  return page.evaluate(() => {
    const q = s => document.querySelector(s);
    return q('.book') ? 'book' : q('.modal') ? 'modal' : q('.title') ? 'title' : q('.map-screen') ? 'map' : q('.combat') ? 'combat' : q('.reward') ? 'reward'
      : q('.rest') ? 'rest' : q('.shop') ? 'shop' : q('.event') ? 'event' : q('.end') ? 'end' : q('.msg') ? 'msg' : q('.bless') ? 'bless' : '?';
  });
}

// Plays one random valid action on the current screen. Returns the screen name.
async function botStep(page, charId = 'hoplite') {
  const s = await screenOf(page);
  try {
    if (s === 'book') await page.click('#book-ok');
    else if (s === 'modal') { const c = await page.$$('.modal .card.pickable'); if (c.length) await rand(c).click(); else await page.click('#m-close'); }
    else if (s === 'title') await page.click(`.char[data-id=${charId}]`);
    else if (s === 'map') { if (Math.random() < .05) { await page.click('#btn-deck'); return s; } await rand(await page.$$('.mnode.can')).click(); }
    else if (s === 'combat') {
      if (await page.$('#btn-end[disabled]')) { await page.waitForTimeout(150); return s; }
      const foes = await page.$$('.foe.targetable:not(.dead)');
      if (foes.length) { await rand(foes).click(); return s; }
      const cards = await page.$$('.hand .card:not(.nope)');
      if (cards.length) await rand(cards).click({ force: true }); else await page.click('#btn-end');
      await page.waitForTimeout(30);
    }
    else if (s === 'reward') { const c = await page.$$('.choices .card'); if (c.length && Math.random() < .7) await rand(c).click(); else await page.click('#skip'); }
    else if (s === 'rest') await page.click(Math.random() < .5 ? '#r-heal' : '#r-up');
    else if (s === 'shop') {
      const items = await page.$$('.shop-item:not(.sold)'); const rel = await page.$$('.relic-buy:not([disabled])');
      if (rel.length && Math.random() < .5) await rel[0].click(); else if (items.length && Math.random() < .4) await items[0].click();
      else if (Math.random() < .2 && !(await page.$('#s-rem[disabled]'))) await page.click('#s-rem'); else await page.click('#s-leave');
    }
    else if (s === 'event') await rand(await page.$$('.event .btn:not([disabled])')).click();
    else if (s === 'msg') await page.click('#ok');
    else if (s === 'end') await page.click('#again');
    else await page.waitForTimeout(200);
  } catch (e) { await page.waitForTimeout(100); }
  await page.waitForTimeout(20);
  return s;
}

// Script d'init : note dans window.__viol toute 2e fenêtre .book et tout livre ouvert pendant le tour ennemi
const watchBook = () => {
  window.__viol = []; let prev = 0;
  new MutationObserver(() => {
    const n = document.querySelectorAll('.book').length;
    if (n > 1) window.__viol.push('deux .book dans le DOM');
    if (n > prev && window.__edp && window.__edp.busy) window.__viol.push('livre ouvert pendant le tour ennemi : ' + document.querySelector('.book').textContent.slice(0, 40));
    prev = n;
  }).observe(document, { childList: true, subtree: true });
};

module.exports = { openGame, botStep, screenOf, watchBook, URL };
