'use strict';
// Vérifie src/book.js : node tests/book-data.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const ctx = vm.createContext({});
for (const f of ['src/data.js', 'src/book.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
const BOOK = vm.runInContext('BOOK', ctx);
const errs = [];
const ids = 'quete chemin cartes ennemi armure effets recompense autel marchand oracle tresors eclats'.split(' ');
const trig = 'map map combat combat combat status reward rest shop event loot end'.split(' ');
if (BOOK.length !== 12) errs.push('length ' + BOOK.length);
BOOK.forEach((p, i) => {
  if (p.id !== ids[i]) errs.push(`page ${i}: id ${p.id} != ${ids[i]}`);
  if (p.trigger !== trig[i]) errs.push(`${p.id}: trigger ${p.trigger}`);
  if (!p.title || !p.html || !p.art.length) errs.push(`${p.id}: champ vide`);
  p.art.forEach(a => { if (!fs.existsSync(path.join(root, 'assets/sprites', a + '.png'))) errs.push(`${p.id}: sprite manquant ${a}`); });
});
if (new Set(BOOK.map(p => p.id)).size !== BOOK.length) errs.push('ids dupliqués');

// Données citées par les textes (équilibrage validé) : les descriptions doivent suivre les valeurs
const [CHARACTERS, CARDS, EVENTS, RELICS] = ['CHARACTERS', 'CARDS', 'EVENTS', 'RELICS'].map(n => vm.runInContext(n, ctx));
if (CHARACTERS.hoplite.hp !== 90) errs.push('hoplite: ' + CHARACTERS.hoplite.hp + ' PV au lieu de 90');
for (const id of ['achille', 'osiris']) for (const v of [CARDS[id].v, CARDS[id].vu])
  if (!CARDS[id].exhaust || !CARDS[id].desc(v).includes('Épuisée')) errs.push(`${id}: « Épuisée » absent ou exhaust faux`);
// Simule un choix d'événement : renvoie l'or dépensé si la condition passe avec `gold` or
const spend = (evId, k, gold) => {
  let d = 0; const c = EVENTS.find(e => e.id === evId).choices[k];
  const api = { run: { gold, hp: 50, maxHp: 80 }, gold: n => { d += n; }, relic() {}, removeCard() {}, potion() {}, damage() {}, note() {} };
  if (c.cond && !c.cond(api)) return null;
  c.do(api); return -d;
};
if (spend('puits', 0, 70) !== 70 || spend('puits', 0, 69) !== null || !/70 or/.test(EVENTS.find(e => e.id === 'puits').choices[0].label)) errs.push('puits : offrande != 70 or');
if (spend('stupa', 0, 50) !== 50 || spend('stupa', 0, 49) !== null || !/50 or/.test(EVENTS.find(e => e.id === 'stupa').choices[0].label)) errs.push('stupa : offrande != 50 or');
if (RELICS.plume.v !== 4 || !RELICS.plume.desc.includes(`${RELICS.plume.v} PV`)) errs.push('plume : desc/v incohérents ' + RELICS.plume.desc);
const pct = Math.round((RELICS.scarab.v - 1) * 100);
if (pct !== 75 || !RELICS.scarab.desc.includes(`${pct}%`)) errs.push('scarab : desc/v incohérents ' + RELICS.scarab.desc);

if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
console.log('book-data OK (' + BOOK.length + ' pages, données citées cohérentes)');
