'use strict';
/*
 * Échos du Panthéon — données du jeu (cartes, personnages, ennemis, reliques, événements).
 * Les effets de cartes reçoivent `g` (API de combat, voir game.js), `v` (valeurs) et `t` (cible).
 */

const STATUS = {
  str:      { name: 'Force',       icon: '⚔', good: true,  desc: n => `+${n} dégâts par coup.` },
  weak:     { name: 'Faiblesse',   icon: '↓', good: false, desc: n => `Inflige 25% de dégâts en moins (${n} tour(s)).` },
  vuln:     { name: 'Vulnérable',  icon: '✖', good: false, desc: n => `Subit 50% de dégâts en plus (${n} tour(s)).` },
  poison:   { name: 'Malédiction', icon: '☥', good: false, desc: n => `Perd ${n} PV au début de son tour, puis diminue de 1.` },
  serenity: { name: 'Sérénité',    icon: '❀', good: true,  desc: n => `Gagne ${n} armure à la fin du tour, puis baisse de 1.` },
  thorns:   { name: 'Épines',      icon: '✦', good: true,  desc: n => `Renvoie ${n} dégâts à chaque coup reçu.` },
  venom:    { name: "Venin d'Apophis", icon: '§', good: true, desc: n => `Chaque coup de vos attaques applique ${n} Malédiction.` },
  awaken:   { name: 'Éveil',       icon: '☀', good: true,  desc: n => `+${n} énergie au début du tour.` },
  bronze:   { name: 'Cuirasse de bronze', icon: '⛨', good: true, desc: n => `Gagne ${n} armure au début du tour.` },
  deathbook: { name: 'Livre des Morts', icon: '✉', good: true, desc: n => `Début du tour : ${n} Malédiction à tous les ennemis.` },
  zen:      { name: 'Paix intérieure', icon: '☯', good: true, desc: n => `Fin du tour : +${n} Sérénité.` },
};

// ---------------------------------------------------------------- Cartes
// type : attaque | compétence | pouvoir ; target : enemy | all | self
const CARDS = {
  // Communes de départ
  frappe:   { name: 'Frappe', cost: 1, type: 'attaque', rarity: 'base', target: 'enemy',
    v: { d: 6 }, vu: { d: 9 }, desc: v => `Inflige ${v.d} dégâts.`, play: (g, v, t) => g.hit(t, v.d) },
  parade:   { name: 'Parade', cost: 1, type: 'compétence', rarity: 'base', target: 'self',
    v: { b: 5 }, vu: { b: 8 }, desc: v => `Gagne ${v.b} armure.`, play: (g, v) => g.block(v.b) },

  // ---- Hoplite d'Athéna (Grèce) : armure, force, gros coups
  charge:   { name: 'Charge de phalange', cost: 2, type: 'attaque', rarity: 'base', target: 'enemy', pool: 'hoplite',
    v: { d: 12, x: 2 }, vu: { d: 16, x: 2 }, desc: v => `Inflige ${v.d} dégâts. Applique ${v.x} Vulnérable.`,
    play: (g, v, t) => { g.hit(t, v.d); g.apply(t, 'vuln', v.x); } },
  lance:    { name: 'Lance de Persée', cost: 1, type: 'attaque', rarity: 'commune', pool: 'hoplite', target: 'enemy',
    v: { d: 9 }, vu: { d: 12 }, desc: v => `Inflige ${v.d} dégâts.`, play: (g, v, t) => g.hit(t, v.d) },
  egide:    { name: "Bouclier d'Égide", cost: 1, type: 'compétence', rarity: 'commune', pool: 'hoplite', target: 'self',
    v: { b: 8, x: 1 }, vu: { b: 11, x: 1 }, desc: v => `Gagne ${v.b} armure. Applique ${v.x} Faiblesse à tous les ennemis.`,
    play: (g, v) => { g.block(v.b); g.enemies().forEach(e => g.apply(e, 'weak', v.x)); } },
  tourbillon: { name: 'Tourbillon spartiate', cost: 1, type: 'attaque', rarity: 'commune', pool: 'hoplite', target: 'all',
    v: { d: 6 }, vu: { d: 9 }, desc: v => `Inflige ${v.d} dégâts à tous les ennemis.`,
    play: (g, v) => g.enemies().forEach(e => g.hit(e, v.d)) },
  phalange: { name: 'Mur de boucliers', cost: 2, type: 'compétence', rarity: 'commune', pool: 'hoplite', target: 'self',
    v: { b: 15 }, vu: { b: 20 }, desc: v => `Gagne ${v.b} armure.`, play: (g, v) => g.block(v.b) },
  titan:    { name: 'Défi du Titan', cost: 1, type: 'attaque', rarity: 'rare', pool: 'hoplite', target: 'enemy',
    v: { p: 100 }, vu: { p: 150 }, desc: v => `Inflige des dégâts égaux à ${v.p}% de votre armure.`,
    play: (g, v, t) => g.hit(t, Math.floor(g.player().block * v.p / 100)) },
  ares:     { name: "Colère d'Arès", cost: 1, type: 'pouvoir', rarity: 'rare', pool: 'hoplite', target: 'self',
    v: { x: 2 }, vu: { x: 3 }, desc: v => `Gagne ${v.x} Force.`, play: (g, v) => g.apply(g.player(), 'str', v.x) },
  foudre:   { name: 'Foudre de Zeus', cost: 2, type: 'attaque', rarity: 'rare', pool: 'hoplite', target: 'enemy',
    v: { d: 22 }, vu: { d: 29 }, desc: v => `Inflige ${v.d} dégâts.`, play: (g, v, t) => g.hit(t, v.d) },
  achille:  { name: "Fureur d'Achille", cost: 0, type: 'compétence', rarity: 'commune', pool: 'hoplite', target: 'self', exhaust: true,
    v: { e: 2, l: 3 }, vu: { e: 2, l: 1 }, desc: v => `Perd ${v.l} PV. Gagne ${v.e} énergie. Épuisée.`,
    play: (g, v) => { g.loseHp(v.l); g.energy(v.e); } },
  rempart:  { name: 'Rempart de Troie', cost: 2, type: 'pouvoir', rarity: 'rare', pool: 'hoplite', target: 'self',
    v: { x: 5 }, vu: { x: 8 }, desc: v => `Gagne ${v.x} Épines.`, play: (g, v) => g.apply(g.player(), 'thorns', v.x) },
  marathon: { name: 'Course de Marathon', cost: 1, type: 'compétence', rarity: 'commune', pool: 'hoplite', target: 'self',
    v: { b: 4, n: 2 }, vu: { b: 7, n: 2 }, desc: v => `Gagne ${v.b} armure. Pioche ${v.n} cartes.`,
    play: (g, v) => { g.block(v.b); g.draw(v.n); } },
  heracles: { name: "Massue d'Héraclès", cost: 3, type: 'attaque', rarity: 'rare', pool: 'hoplite', target: 'enemy',
    v: { d: 30 }, vu: { d: 38 }, desc: v => `Inflige ${v.d} dégâts.`, play: (g, v, t) => g.hit(t, v.d) },
  meduse:   { name: 'Regard de Méduse', cost: 2, type: 'compétence', rarity: 'rare', pool: 'hoplite', target: 'all', exhaust: true,
    v: { x: 2 }, vu: { x: 3 }, desc: v => `Applique ${v.x} Faiblesse et ${v.x} Vulnérable à tous les ennemis. Épuisée.`,
    play: (g, v) => g.enemies().forEach(e => { g.apply(e, 'weak', v.x); g.apply(e, 'vuln', v.x); }) },
  bronze:   { name: 'Cuirasse de bronze', cost: 2, type: 'pouvoir', rarity: 'rare', pool: 'hoplite', target: 'self',
    v: { x: 6 }, vu: { x: 8 }, desc: v => `Début de chaque tour : +${v.x} armure.`, play: (g, v) => g.apply(g.player(), 'bronze', v.x) },

  // ---- Prêtresse d'Anubis (Égypte) : malédiction (poison) qui ronge
  cobra:    { name: 'Morsure de cobra', cost: 1, type: 'attaque', rarity: 'base', pool: 'pretresse', target: 'enemy',
    v: { d: 5, x: 2 }, vu: { d: 6, x: 4 }, desc: v => `Inflige ${v.d} dégâts. Applique ${v.x} Malédiction.`,
    play: (g, v, t) => { g.hit(t, v.d); g.apply(t, 'poison', v.x); } },
  fleaux:   { name: "Fléaux d'Égypte", cost: 2, type: 'compétence', rarity: 'commune', pool: 'pretresse', target: 'all',
    v: { x: 5 }, vu: { x: 7 }, desc: v => `Applique ${v.x} Malédiction à tous les ennemis.`,
    play: (g, v) => g.enemies().forEach(e => g.apply(e, 'poison', v.x)) },
  jugement: { name: "Jugement d'Anubis", cost: 1, type: 'compétence', rarity: 'rare', pool: 'pretresse', target: 'enemy', exhaust: true,
    v: {}, vu: {}, costU: 0, desc: () => `Double la Malédiction de la cible. Épuisée.`,
    play: (g, v, t) => g.apply(t, 'poison', t.st.poison || 0) },
  sable:    { name: 'Tempête de sable', cost: 1, type: 'compétence', rarity: 'commune', pool: 'pretresse', target: 'self',
    v: { b: 6, x: 1 }, vu: { b: 9, x: 2 }, desc: v => `Gagne ${v.b} armure. Applique ${v.x} Faiblesse à tous les ennemis.`,
    play: (g, v) => { g.block(v.b); g.enemies().forEach(e => g.apply(e, 'weak', v.x)); } },
  scarabee: { name: 'Scarabée sacré', cost: 1, type: 'compétence', rarity: 'commune', pool: 'pretresse', target: 'self',
    v: { n: 2 }, vu: { n: 3 }, desc: v => `Pioche ${v.n} cartes.`, play: (g, v) => g.draw(v.n) },
  ra:       { name: 'Œil de Râ', cost: 2, type: 'attaque', rarity: 'commune', pool: 'pretresse', target: 'enemy',
    v: { d: 15 }, vu: { d: 20 }, desc: v => `Inflige ${v.d} dégâts.`, play: (g, v, t) => g.hit(t, v.d) },
  embaume:  { name: 'Bandelettes', cost: 1, type: 'compétence', rarity: 'commune', pool: 'pretresse', target: 'self',
    v: { b: 8 }, vu: { b: 11 }, desc: v => `Gagne ${v.b} armure.`, play: (g, v) => g.block(v.b) },
  apophis:  { name: "Venin d'Apophis", cost: 1, type: 'pouvoir', rarity: 'rare', pool: 'pretresse', target: 'self',
    v: { x: 1 }, vu: { x: 2 }, desc: v => `Chaque coup de vos attaques applique ${v.x} Malédiction.`,
    play: (g, v) => g.apply(g.player(), 'venom', v.x) },
  seth:     { name: 'Souffle de Seth', cost: 0, type: 'compétence', rarity: 'commune', pool: 'pretresse', target: 'enemy', exhaust: true,
    v: { x: 4 }, vu: { x: 6 }, desc: v => `Applique ${v.x} Malédiction. Épuisée.`, play: (g, v, t) => g.apply(t, 'poison', v.x) },
  maat:     { name: 'Balance de Maât', cost: 1, type: 'compétence', rarity: 'rare', pool: 'pretresse', target: 'enemy',
    v: { m: 1 }, vu: { m: 2 }, desc: v => `Gagne une armure égale à ${v.m === 1 ? 'la' : v.m + '×'} Malédiction de la cible.`,
    play: (g, v, t) => g.block((t.st.poison || 0) * v.m) },
  khopesh:  { name: 'Lame khopesh', cost: 1, type: 'attaque', rarity: 'commune', pool: 'pretresse', target: 'enemy',
    v: { d: 4, h: 2 }, vu: { d: 5, h: 2 }, desc: v => `Inflige ${v.d} dégâts ${v.h} fois.`,
    play: (g, v, t) => { for (let i = 0; i < v.h; i++) g.hit(t, v.d); } },
  livre:    { name: 'Livre des Morts', cost: 2, type: 'pouvoir', rarity: 'rare', pool: 'pretresse', target: 'self',
    v: { x: 2 }, vu: { x: 3 }, desc: v => `Début de chaque tour : ${v.x} Malédiction à tous les ennemis.`,
    play: (g, v) => g.apply(g.player(), 'deathbook', v.x) },
  ammit:    { name: "Festin d'Ammit", cost: 2, type: 'attaque', rarity: 'rare', pool: 'pretresse', target: 'enemy',
    v: { d: 6 }, vu: { d: 9 }, desc: v => `Inflige ${v.d} dégâts + la Malédiction de la cible.`,
    play: (g, v, t) => g.hit(t, v.d + (t.st.poison || 0)) },
  sarcophage: { name: 'Sarcophage', cost: 1, type: 'compétence', rarity: 'commune', pool: 'pretresse', target: 'enemy',
    v: { x: 2, y: 3 }, vu: { x: 2, y: 5 }, desc: v => `Applique ${v.x} Faiblesse et ${v.y} Malédiction.`,
    play: (g, v, t) => { g.apply(t, 'weak', v.x); g.apply(t, 'poison', v.y); } },
  osiris:   { name: "Pacte d'Osiris", cost: 0, type: 'compétence', rarity: 'commune', pool: 'pretresse', target: 'self', exhaust: true,
    v: { l: 4 }, vu: { l: 2 }, desc: v => `Perd ${v.l} PV. Pioche 2 cartes. Gagne 1 énergie. Épuisée.`,
    play: (g, v) => { g.loseHp(v.l); g.draw(2); g.energy(1); } },

  // ---- Moine du Lotus (bouddhisme) : sérénité, énergie, enchaînements
  meditation: { name: 'Méditation', cost: 1, type: 'compétence', rarity: 'base', pool: 'moine', target: 'self',
    v: { x: 3 }, vu: { x: 4 }, desc: v => `Gagne ${v.x} Sérénité.`, play: (g, v) => g.apply(g.player(), 'serenity', v.x) },
  paume:    { name: 'Paume du lotus', cost: 1, type: 'attaque', rarity: 'commune', pool: 'moine', target: 'enemy',
    v: { d: 7, x: 1 }, vu: { d: 10, x: 1 }, desc: v => `Inflige ${v.d} dégâts. Gagne ${v.x} Sérénité.`,
    play: (g, v, t) => { g.hit(t, v.d); g.apply(g.player(), 'serenity', v.x); } },
  mantra:   { name: 'Mantra', cost: 0, type: 'compétence', rarity: 'commune', pool: 'moine', target: 'self',
    v: { n: 1 }, vu: { n: 2 }, desc: v => `Pioche ${v.n} carte${v.n > 1 ? 's' : ''}.`, play: (g, v) => g.draw(v.n) },
  eveil:    { name: 'Éveil', cost: 2, type: 'pouvoir', rarity: 'rare', pool: 'moine', target: 'self', costU: 1,
    v: {}, vu: {}, desc: () => `+1 énergie au début de chaque tour.`, play: g => g.apply(g.player(), 'awaken', 1) },
  centmains: { name: 'Cent mains', cost: 1, type: 'attaque', rarity: 'commune', pool: 'moine', target: 'enemy',
    v: { d: 3, h: 4 }, vu: { d: 4, h: 4 }, desc: v => `Inflige ${v.d} dégâts ${v.h} fois.`,
    play: (g, v, t) => { for (let i = 0; i < v.h; i++) g.hit(t, v.d); } },
  milieu:   { name: 'Voie du milieu', cost: 1, type: 'compétence', rarity: 'commune', pool: 'moine', target: 'self',
    v: { b: 8, n: 1 }, vu: { b: 11, n: 1 }, desc: v => `Gagne ${v.b} armure. Pioche ${v.n} carte.`,
    play: (g, v) => { g.block(v.b); g.draw(v.n); } },
  karma:    { name: 'Karma', cost: 1, type: 'attaque', rarity: 'rare', pool: 'moine', target: 'enemy',
    v: { m: 3 }, vu: { m: 4 }, desc: v => `Inflige ${v.m}× votre Sérénité en dégâts.`,
    play: (g, v, t) => g.hit(t, (g.player().st.serenity || 0) * v.m) },
  feulotus: { name: 'Lotus de feu', cost: 2, type: 'attaque', rarity: 'commune', pool: 'moine', target: 'enemy',
    v: { d: 14, x: 2 }, vu: { d: 18, x: 2 }, desc: v => `Inflige ${v.d} dégâts. Gagne ${v.x} Sérénité.`,
    play: (g, v, t) => { g.hit(t, v.d); g.apply(g.player(), 'serenity', v.x); } },
  koan:     { name: 'Koan', cost: 0, type: 'compétence', rarity: 'commune', pool: 'moine', target: 'self',
    v: { x: 1 }, vu: { x: 2 }, desc: v => `Gagne ${v.x} Sérénité. Pioche 1 carte.`,
    play: (g, v) => { g.apply(g.player(), 'serenity', v.x); g.draw(1); } },
  paix:     { name: 'Paix intérieure', cost: 1, type: 'pouvoir', rarity: 'rare', pool: 'moine', target: 'self',
    v: { x: 1 }, vu: { x: 2 }, desc: v => `Fin de chaque tour : +${v.x} Sérénité.`, play: (g, v) => g.apply(g.player(), 'zen', v.x) },
  illumination: { name: 'Illumination', cost: 0, type: 'compétence', rarity: 'rare', pool: 'moine', target: 'self', exhaust: true,
    v: { e: 2 }, vu: { e: 3 }, desc: v => `Gagne ${v.e} énergie. Épuisée.`, play: (g, v) => g.energy(v.e) },
  roue:     { name: 'Roue de la vie', cost: 1, type: 'compétence', rarity: 'commune', pool: 'moine', target: 'self', exhaust: true,
    v: { h: 8 }, vu: { h: 12 }, desc: v => `Récupère ${v.h} PV. Épuisée.`, play: (g, v) => g.heal(v.h) },
  dragon:   { name: 'Souffle du dragon', cost: 2, type: 'attaque', rarity: 'rare', pool: 'moine', target: 'all',
    v: { d: 11 }, vu: { d: 15 }, desc: v => `Inflige ${v.d} dégâts à tous les ennemis.`,
    play: (g, v) => g.enemies().forEach(e => g.hit(e, v.d)) },
  detachement: { name: 'Détachement', cost: 1, type: 'compétence', rarity: 'commune', pool: 'moine', target: 'self', exhaust: true,
    v: { x: 3 }, vu: { x: 5 }, desc: v => `Gagne ${v.x} Sérénité. Épuisée.`, play: (g, v) => g.apply(g.player(), 'serenity', v.x) },
  nirvana:  { name: 'Nirvana', cost: 2, type: 'compétence', rarity: 'rare', pool: 'moine', target: 'self',
    v: { m: 2 }, vu: { m: 3 }, desc: v => `Gagne ${v.m}× votre Sérénité en armure.`,
    play: (g, v) => g.block((g.player().st.serenity || 0) * v.m) },

  // ---- Combos de la main conservée (API de game.js : g.handSize(), g.discardHand())
  reserve:  { name: 'Réserve de guerre', cost: 1, type: 'compétence', rarity: 'commune', pool: 'hoplite', target: 'self', art: 'phalange',
    v: { b: 2, m: 10 }, vu: { b: 3, m: 10 }, desc: v => `Gagne ${v.b} armure par autre carte en main (max ${v.m}).`,
    play: (g, v) => g.block(Math.min(v.m, v.b * g.handSize())) },
  contagion: { name: 'Contagion', cost: 1, type: 'compétence', rarity: 'rare', pool: 'pretresse', target: 'enemy', art: 'fleaux',
    v: { p: 50 }, vu: { p: 100 }, desc: v => `Applique aux autres ennemis ${v.p}% de la Malédiction de la cible.`,
    play: (g, v, t) => g.enemies().filter(e => e !== t).forEach(e => g.apply(e, 'poison', Math.floor((t.st.poison || 0) * v.p / 100))) },
  patience: { name: 'Patience', cost: 0, type: 'compétence', rarity: 'commune', pool: 'moine', target: 'self', exhaust: true, art: 'paix',
    v: { m: 3 }, vu: { m: 4 }, desc: v => `Gagne 1 Sérénité par autre carte en main (max ${v.m}). Épuisée.`,
    play: (g, v) => g.apply(g.player(), 'serenity', Math.min(v.m, g.handSize())) },
  souffle:  { name: 'Dernier souffle', cost: 1, type: 'compétence', rarity: 'rare', pool: 'moine', target: 'self', exhaust: true, art: 'nirvana',
    v: { k: 2, m: 3, n: 3 }, vu: { k: 1, m: 3, n: 3 },
    desc: v => `Défaussez votre main. Gagne 1 énergie par carte défaussée au-delà de ${v.k} (max ${v.m}). Pioche ${v.n} cartes. Épuisée.`,
    play: (g, v) => { const n = g.discardHand(); g.energy(Math.min(v.m, Math.max(0, n - v.k))); g.draw(v.n); } },
  // ---- Samouraï du Soleil levant (Japon) : la main conservée, coups multiples, Force
  katana:   { name: 'Katana', cost: 1, type: 'attaque', rarity: 'base', pool: 'samourai', target: 'enemy',
    v: { d: 3, m: 4 }, vu: { d: 4, m: 5 }, desc: v => `Inflige ${v.d} dégâts, +1 par autre carte en main (max +${v.m}).`,
    play: (g, v, t) => g.hit(t, v.d + Math.min(v.m, g.handSize())) },
  garde:    { name: 'Garde du samouraï', cost: 1, type: 'compétence', rarity: 'base', pool: 'samourai', target: 'self',
    v: { b: 3, m: 3 }, vu: { b: 4, m: 4 }, desc: v => `Gagne ${v.b} armure, +1 par autre carte en main (max +${v.m}).`,
    play: (g, v) => g.block(v.b + Math.min(v.m, g.handSize())) },
  iaijutsu: { name: 'Iaijutsu', cost: 2, type: 'attaque', rarity: 'base', pool: 'samourai', target: 'enemy',
    v: { d: 5, x: 2, m: 4 }, vu: { d: 6, x: 3, m: 4 }, desc: v => `Dégainer : inflige ${v.d} dégâts, +${v.x} par autre carte en main (max ${v.m} cartes).`,
    play: (g, v, t) => g.hit(t, v.d + v.x * Math.min(v.m, g.handSize())) },
  zen:      { name: 'Esprit zen', cost: 1, type: 'pouvoir', rarity: 'base', pool: 'samourai', target: 'self',
    v: { x: 1 }, vu: { x: 2 }, desc: v => `Gagne ${v.x} Force.`, play: (g, v) => g.apply(g.player(), 'str', v.x) },
  ruban:    { name: 'Ruban de soie', cost: 1, type: 'compétence', rarity: 'commune', pool: 'samourai', target: 'self',
    v: { b: 5, n: 1 }, vu: { b: 7, n: 1 }, desc: v => `Gagne ${v.b} armure. Pioche ${v.n} carte.`, play: (g, v) => { g.block(v.b); g.draw(v.n); } },
  sakura:   { name: 'Pétales de sakura', cost: 1, type: 'attaque', rarity: 'commune', pool: 'samourai', target: 'all',
    v: { d: 5, n: 1 }, vu: { d: 7, n: 1 }, desc: v => `Inflige ${v.d} dégâts à tous les ennemis. Pioche ${v.n} carte.`,
    play: (g, v) => { g.enemies().forEach(e => g.hit(e, v.d)); g.draw(v.n); } },
  shuriken: { name: 'Shuriken', cost: 0, type: 'attaque', rarity: 'commune', pool: 'samourai', target: 'enemy', exhaust: true,
    v: { d: 3, h: 2 }, vu: { d: 4, h: 2 }, desc: v => `Inflige ${v.d} dégâts ${v.h} fois. Épuisée.`,
    play: (g, v, t) => { for (let i = 0; i < v.h; i++) g.hit(t, v.d); } },
  kabuto:   { name: 'Kabuto', cost: 2, type: 'compétence', rarity: 'commune', pool: 'samourai', target: 'self',
    v: { b: 8, m: 5 }, vu: { b: 10, m: 5 }, desc: v => `Gagne ${v.b} armure, +1 par autre carte en main (max +${v.m}).`,
    play: (g, v) => g.block(v.b + Math.min(v.m, g.handSize())) },
  ventlame: { name: 'Vent de lames', cost: 1, type: 'attaque', rarity: 'commune', pool: 'samourai', target: 'enemy',
    v: { d: 4, h: 2 }, vu: { d: 5, h: 2 }, desc: v => `Inflige ${v.d} dégâts ${v.h} fois.`,
    play: (g, v, t) => { for (let i = 0; i < v.h; i++) g.hit(t, v.d); } },
  serment:  { name: 'Serment de bushido', cost: 1, type: 'compétence', rarity: 'commune', pool: 'samourai', target: 'self', exhaust: true,
    v: { b: 6, k: 3 }, vu: { b: 8, k: 3 }, desc: v => `Gagne ${v.b} armure. Gagne 1 Force si vous avez ${v.k} autres cartes en main ou plus. Épuisée.`,
    play: (g, v) => { g.block(v.b); if (g.handSize() >= v.k) g.apply(g.player(), 'str', 1); } },
  lanterne: { name: 'Lanterne de papier', cost: 0, type: 'compétence', rarity: 'commune', pool: 'samourai', target: 'self', exhaust: true,
    v: { n: 2 }, vu: { n: 3 }, desc: v => `Pioche ${v.n} cartes. Épuisée.`, play: (g, v) => g.draw(v.n) },
  millecoupes: { name: 'Mille coupes', cost: 2, type: 'attaque', rarity: 'rare', pool: 'samourai', target: 'enemy',
    v: { d: 3, h: 6 }, vu: { d: 4, h: 6 }, desc: v => `Inflige ${v.d} dégâts ${v.h} fois.`,
    play: (g, v, t) => { for (let i = 0; i < v.h; i++) g.hit(t, v.d); } },
  onimasque: { name: "Masque d'oni", cost: 2, type: 'attaque', rarity: 'rare', pool: 'samourai', target: 'enemy',
    v: { d: 8, x: 2 }, vu: { d: 11, x: 2 }, desc: v => `Inflige ${v.d} dégâts. Applique ${v.x} Faiblesse et ${v.x} Vulnérable.`,
    play: (g, v, t) => { g.hit(t, v.d); g.apply(t, 'weak', v.x); g.apply(t, 'vuln', v.x); } },
  tempete:  { name: 'Tempête de lames', cost: 2, type: 'attaque', rarity: 'rare', pool: 'samourai', target: 'enemy',
    v: { d: 4, m: 8 }, vu: { d: 5, m: 8 }, desc: v => `Inflige ${v.d} dégâts par autre carte en main (max ${v.m}).`,
    play: (g, v, t) => g.hit(t, v.d * Math.min(v.m, g.handSize())) },
  aneantissement: { name: 'Anéantissement', cost: 2, type: 'attaque', rarity: 'rare', pool: 'samourai', target: 'enemy', exhaust: true, art: 'bushido',
    v: { d: 7 }, vu: { d: 9 }, desc: v => `Défaussez votre main. Inflige ${v.d} dégâts par carte défaussée. Épuisée.`,
    play: (g, v, t) => g.hit(t, v.d * g.discardHand()) },
};

// ---------------------------------------------------------------- Personnages
const CHARACTERS = {
  hoplite: { name: "Hoplite d'Athéna", origin: 'Grèce', hp: 90, relic: 'egide', unlock: 0, color: '#d9a441',
    blurb: "Guerrier de la phalange. Armure épaisse, Force et coups dévastateurs.",
    deck: ['frappe', 'frappe', 'frappe', 'frappe', 'lance', 'parade', 'parade', 'parade', 'parade', 'charge'] },
  pretresse: { name: "Prêtresse d'Anubis", origin: 'Égypte', hp: 74, relic: 'canope', unlock: 8, color: '#5fb3a1',
    blurb: "Gardienne des morts. Ses Malédictions rongent les ennemis tour après tour.",
    deck: ['frappe', 'frappe', 'frappe', 'frappe', 'parade', 'parade', 'parade', 'parade', 'cobra', 'cobra'] },
  moine: { name: 'Moine du Lotus', origin: 'Himalaya', hp: 78, relic: 'mala', unlock: 18, color: '#e07a3f',
    blurb: "Maître de la Sérénité. Accumule le calme puis le libère d'un coup.",
    deck: ['frappe', 'frappe', 'frappe', 'frappe', 'parade', 'parade', 'parade', 'parade', 'meditation', 'paume'] },
  samourai: { name: 'Samouraï du Soleil levant', origin: 'Japon', hp: 84, relic: 'omamori', unlock: 30, color: '#c8453b',
    blurb: "Maître du sabre. Garde ses cartes en main pour des coups de plus en plus puissants.",
    deck: ['katana', 'katana', 'katana', 'katana', 'garde', 'garde', 'garde', 'garde', 'iaijutsu', 'zen'] },
};

// ---------------------------------------------------------------- Reliques
const RELICS = {
  egide:   { name: "Fragment d'Égide", icon: '🛡', desc: 'Début de combat : +6 armure.', starter: true },
  canope:  { name: 'Vase canope',      icon: '⚱', desc: 'Début de combat : 2 Malédiction à tous les ennemis.', starter: true },
  mala:    { name: 'Chapelet mala',    icon: '📿', desc: 'Début de combat : +2 Sérénité.', starter: true },
  ankh:    { name: 'Ankh de vie',      icon: '☥', desc: 'La première fois que vous tombez à 0 PV, revenez avec 30% de vos PV max.' },
  horus:   { name: "Œil d'Horus",      icon: '👁', desc: 'Premier tour de chaque combat : piochez 2 cartes de plus.' },
  dharma:  { name: 'Roue du Dharma',   icon: '☸', desc: 'Tous les 3 tours : +1 énergie.' },
  pomme:   { name: "Pomme d'or",       icon: '🍎', desc: 'Ramassage : +10 PV max.', onPick: r => { r.maxHp += 10; r.hp += 10; } },
  plume:   { name: 'Plume de Maât',    icon: '🪶', v: 4, desc: 'Fin de combat : récupérez 4 PV.' },
  hermes:  { name: "Sandales d'Hermès", icon: '👡', desc: 'Premier tour de chaque combat : +1 énergie.' },
  lyre:    { name: "Lyre d'Orphée",    icon: '🎵', desc: 'Début de combat : 1 Faiblesse à tous les ennemis.' },
  trident: { name: 'Trident de Poséidon', icon: '🔱', desc: 'Début de combat : +1 Force.' },
  lotus:   { name: "Fleur de lotus",   icon: '🪷', desc: 'Fin de chaque tour : +2 armure.' },
  scarab:  { name: 'Scarabée doré',    icon: '🪲', v: 1.75, desc: 'Les combats rapportent 75% d\'or en plus.' },
  toison:  { name: "Toison d'or",     icon: '🐏', desc: 'Début de combat : récupérez 3 PV.' },
  sistre:  { name: "Sistre d'Hathor",  icon: '🎐', desc: '+1 emplacement de potion.' },
  vajra:   { name: 'Vajra',            icon: '⚡', desc: 'Début de combat : 6 dégâts à tous les ennemis.' },
  bol:     { name: 'Bol à aumônes',    icon: '🥣', desc: '+12 or après chaque combat.' },
  omamori: { name: 'Omamori', icon: '🧧', desc: 'Ramassage : +6 PV max et une potion d\'Encens sacré.', starter: true,
    onPick: r => { r.maxHp += 6; r.hp += 6; if (r.potions.length < 3 + (r.relics.includes('sistre') ? 1 : 0)) r.potions.push('encens'); } },
  // Reliques à combos (effets dans game.js, avec un éclat sur l'icône à chaque déclenchement)
  philosophale: { name: 'Pierre philosophale', icon: '🜍', desc: 'La première fusion de chaque combat est gratuite.' },
  chimere: { name: 'Griffe de la Chimère', icon: '✦', v: 4, desc: 'Chaque fusion : piochez 1 carte et gagnez 4 armure.' },
  enclume: { name: "Enclume d'Héphaïstos", icon: '⚒', desc: 'Chaque carte de fusion jouée : +1 Force pour ce combat.' },
  echo:    { name: "Conque de l'Écho", icon: '🐚', v: 4, desc: 'La 4e carte de chaque tour est jouée deux fois.' },
  sablier: { name: 'Sablier de Chronos', icon: '⏳', v: 2, desc: "Gardez jusqu'à 2 énergie non dépensée pour le tour suivant." },
  croc:    { name: 'Croc de Cerbère', icon: '🦷', v: 3, desc: 'Toutes les 3 attaques jouées : +1 énergie.' },
  thyrse:  { name: 'Thyrse de Dionysos', icon: '🍇', v: 4, desc: 'Chaque carte à 0 énergie jouée : 4 dégâts à tous les ennemis.' },
  urne:    { name: 'Urne funéraire', icon: '⚱', v: 5, desc: 'Chaque pouvoir ou carte Épuisée joué : +5 armure et piochez 1 carte.' },
  miroir:  { name: "Miroir d'Amaterasu", icon: '🪞', v: 2, desc: 'Une fois par tour, quand votre main est vide : piochez 2 cartes.' },
  talos:   { name: 'Cuirasse de Talos', icon: '🛡', v: 10, desc: "Gardez jusqu'à 10 armure d'un tour à l'autre." },
  ambroisie: { name: 'Ambroisie',      icon: '🍯', desc: 'Ramassage : récupérez tous vos PV.', onPick: r => { r.hp = r.maxHp; } },
};

// ---------------------------------------------------------------- Ennemis
// Chaque coup : { n: nom, a: dégâts, h: nb de coups, b: armure, s: force, weak, vuln, poison, heal }
const ENEMIES = {
  harpie:   { name: 'Harpie',            hp: [20, 24], moves: [{ n: 'Serres', a: 4, h: 2 }, { n: 'Cri strident', a: 5, weak: 2 }] },
  scarabee: { name: 'Scarabée géant',    hp: [28, 32], moves: [{ n: 'Mandibules', a: 8 }, { n: 'Carapace', b: 8, a: 4 }] },
  preta:    { name: 'Preta affamé',      hp: [24, 28], moves: [{ n: 'Dévorer', a: 7, heal: 4 }, { n: 'Lamentation', vuln: 2 }, { n: 'Griffes', a: 9 }] },
  momie:    { name: 'Momie',             hp: [32, 36], moves: [{ n: 'Étreinte', a: 6, weak: 1 }, { n: 'Coup lourd', a: 11 }] },
  satyre:   { name: 'Satyre',            hp: [22, 26], moves: [{ n: 'Flûte enivrante', s: 2 }, { n: 'Coup de corne', a: 7 }, { n: 'Coup de corne', a: 7 }] },
  meduse:   { name: 'Méduse',            hp: [30, 34], moves: [{ n: 'Regard pétrifiant', weak: 2, vuln: 1 }, { n: 'Chevelure de serpents', a: 3, h: 3, poison: 2 }, { n: 'Flèche', a: 10 }] },
  tengu:    { name: 'Tengu',             hp: [28, 32], moves: [{ n: 'Rafale', a: 3, h: 3 }, { n: 'Envol', b: 10, s: 1 }, { n: 'Coup de bec', a: 10 }] },
  chacal:   { name: 'Chacal des sables', hp: [14, 17], moves: [{ n: 'Morsure', a: 5 }, { n: 'Hurlement', s: 1, b: 4 }] },
  cobra:    { name: 'Cobra royal',       hp: [20, 24], moves: [{ n: 'Crachat de venin', a: 4, poison: 2 }, { n: 'Morsure', a: 8 }, { n: 'Posture', b: 6, weak: 1 }] },
  lion:     { name: 'Lion de Némée',     hp: [32, 36], moves: [{ n: 'Peau invulnérable', b: 12, s: 1 }, { n: 'Griffes', a: 7, h: 2 }, { n: 'Bond', a: 11 }] },
  cyclope:  { name: 'Cyclope',  elite: true, hp: [66, 72], moves: [{ n: 'Rugissement', s: 3 }, { n: 'Massue', a: 16 }, { n: 'Rochers', a: 6, h: 2 }] },
  sphinx:   { name: 'Sphinx',   elite: true, hp: [58, 62], moves: [{ n: 'Énigme', vuln: 2, weak: 2 }, { n: 'Griffes', a: 14 }, { n: 'Garde', b: 14, a: 6 }] },
  asura:    { name: 'Asura aux six bras', elite: true, hp: [62, 66], moves: [{ n: 'Six bras', a: 2, h: 6 }, { n: 'Fureur', s: 1, b: 10 }, { n: 'Six bras', a: 2, h: 6 }] },
  ammit:    { name: "Ammit, la Dévoreuse", elite: true, hp: [64, 68], moves: [{ n: 'Rugissement', s: 2, b: 10 }, { n: 'Dévorer le cœur', a: 14, heal: 5 }, { n: 'Morsure', a: 7, h: 2 }] },
  minotaure: { name: 'Minotaure', elite: true, hp: [68, 72], moves: [{ n: 'Labyrinthe', b: 12, s: 2 }, { n: 'Charge', a: 18 }, { n: 'Coups de cornes', a: 8, h: 2 }] },
  // Acte 2 : le monde des morts (Enfers grecs / Duat / Naraka)
  ombre:    { name: 'Ombre errante',     hp: [24, 28], moves: [{ n: 'Plainte glaçante', weak: 2, vuln: 1 }, { n: 'Toucher des morts', a: 5, poison: 2 }, { n: 'Toucher des morts', a: 5, poison: 2 }] },
  oni:      { name: 'Oni de Naraka',     hp: [48, 54], moves: [{ n: 'Rage', s: 2 }, { n: 'Massue de fer', a: 10 }, { n: 'Massue de fer', a: 10, b: 6 }] },
  cerbere:  { name: 'Cerbère',           hp: [42, 48], moves: [{ n: 'Trois gueules', a: 4, h: 3 }, { n: 'Hurlement', b: 8, weak: 1 }, { n: 'Morsure', a: 13 }] },
  gasha:    { name: 'Gashadokuro',       hp: [38, 44], moves: [{ n: 'Se relever', b: 12, s: 1 }, { n: 'Écrasement', a: 15 }, { n: 'Os brisés', a: 4, h: 3 }] },
  chaudron: { name: 'Gardien des chaudrons', elite: true, hp: [64, 68], moves: [{ n: 'Attiser les flammes', b: 10, s: 2 }, { n: 'Huile bouillante', a: 6, h: 2, poison: 2 }, { n: 'Massue de pierre', a: 17 }] },
  hydre:    { name: 'Hydre de Lerne', boss: true, hp: [140, 140],
    moves: [{ n: 'Trois têtes', a: 6, h: 3 }, { n: 'Les têtes repoussent', b: 8, heal: 10 }, { n: 'Quatre gueules', a: 5, h: 4 }, { n: 'Fureur des têtes', s: 2, weak: 1 }] },
  spectre:  { name: 'Spectre de Naraka', boss: true, hp: [135, 135],
    moves: [{ n: 'Plainte spectrale', weak: 2, vuln: 2 }, { n: 'Toucher glacial', a: 12, poison: 4 }, { n: 'Drain de vie', a: 9, heal: 8 }, { n: 'Hantise', a: 6, h: 3, poison: 2 }] },
  yama:     { name: 'Yama, Roi des Enfers', boss: true, hp: [150, 150],
    moves: [{ n: 'Balance des âmes', b: 20, vuln: 2 }, { n: 'Verdict', a: 19 }, { n: 'Chaînes infernales', a: 5, h: 3, poison: 3 }, { n: 'Sentence', s: 2, weak: 2 }] },
  apophis:  { name: 'Apophis, Serpent du Chaos', boss: true, hp: [145, 145],
    moves: [{ n: 'Ténèbres', poison: 3, b: 15 }, { n: 'Morsure', a: 20 }, { n: 'Constriction', a: 6, h: 3 }, { n: 'Éclipse', s: 3, weak: 2 }] },
};

const ENCOUNTERS = {
  easy:  [['harpie'], ['scarabee'], ['preta'], ['chacal', 'chacal']],
  hard:  [['momie'], ['satyre', 'chacal'], ['harpie', 'harpie'], ['momie', 'chacal'], ['cobra', 'harpie'], ['lion', 'chacal'], ['scarabee', 'preta'], ['satyre', 'harpie'],
          ['meduse'], ['tengu'], ['tengu', 'chacal']],
  elite: [['cyclope'], ['sphinx'], ['asura'], ['ammit'], ['minotaure']],
  boss:  [['apophis']],
};

// ---------------------------------------------------------------- Actes
// floors : nombre d'étages avant le boss ; scaleBase : valeur ajoutée à (étage de l'acte) pour SCALING (k = max(0, étage + scaleBase - from)).
// healAfter : fraction de PV max rendue à la fin de l'acte (après le boss) ; relicAfter : relique offerte.
// Combats : easy pour les étages < easyUntil, sinon hard ; elite commun.
const ACTS = [
  { name: 'Les sables des dieux', floors: 8, boss: ['apophis', 'hydre'], scaleBase: 0, easyUntil: 3, healAfter: 0.5, relicAfter: true,
    easy: ENCOUNTERS.easy, hard: ENCOUNTERS.hard, elite: ENCOUNTERS.elite },
  { name: 'Le monde des morts', floors: 6, boss: ['yama', 'spectre'], scaleBase: 3, easyUntil: 1, healAfter: 0, relicAfter: false,
    easy: [['ombre'], ['oni'], ['ombre', 'ombre']],
    hard: [['cerbere'], ['oni', 'ombre'], ['cerbere', 'ombre'], ['momie', 'ombre'], ['meduse'], ['tengu', 'ombre'], ['scarabee', 'oni'], ['gasha']],
    elite: [['cyclope'], ['sphinx'], ['asura'], ['ammit'], ['minotaure'], ['chaudron']] },
];

// ---------------------------------------------------------------- Montée en puissance par étage
// k = max(0, étage de l'acte + ACTS[act].scaleBase - from) ; étage de l'acte : 0 = premier combat. Ne s'applique pas au boss.
// PV ennemi x (1 + k*hp) ; dégâts des attaques ennemies (champ a) x (1 + k*dmg), arrondi ; combat à 2+ ennemis : PV x duoHp.
const SCALING = { from: 2, hp: 0.05, dmg: 0.10, duoHp: 0.75 };

// Éclats divins gagnés en fin de partie : floor(étageAbsolu * perFloor) + élites * elite + (victoire ? win + niveauAscension * asc : 0)
// Rythme proche d'avant (9 étages, 1 par étage) : ~0.6 par étage.
const SHARDS = { perFloor: 0.6, elite: 2, win: 10, asc: 2 };

// ---------------------------------------------------------------- Ascension (niveaux de difficulté, cumulatifs)
// Niveau N actif = effets des niveaux 1..N. Valeurs par défaut : voir ASC_BASE. Voir ascParams(lvl).
const ASC_BASE = { eliteHp: 1, goldMul: 1, restHeal: 0.3, dmgMul: 1, hpMul: 1, startPotion: true, bossHp: 1, maxHpMul: 1, bossStr: 0 };
const ASCENSION = [
  { lvl: 1,  name: 'Élites robustes',     desc: 'Les élites ont 20 % de PV en plus.',                   eliteHp: 1.2 },
  { lvl: 2,  name: 'Bourse légère',       desc: "Vous gagnez 25 % d'or en moins.",                      goldMul: 0.75 },
  { lvl: 3,  name: 'Flamme vacillante',   desc: "L'autel ne soigne plus que 20 % des PV (au lieu de 30 %).", restHeal: 0.2 },
  { lvl: 4,  name: 'Coups plus durs',     desc: 'Les attaques des ennemis normaux et des élites font 10 % de dégâts en plus (pas celles des boss).', dmgMul: 1.1 },
  { lvl: 5,  name: 'Ennemis endurcis',    desc: 'Les ennemis normaux ont 15 % de PV en plus.',          hpMul: 1.15 },
  { lvl: 6,  name: 'Sans provisions',     desc: 'Vous ne commencez plus avec une potion.',              startPotion: false },
  { lvl: 7,  name: 'Boss grandis',      desc: 'Les boss (Apophis, Yama) ont 7 % de PV en plus.',                   bossHp: 1.07 },
  { lvl: 8,  name: 'Corps fragile',       desc: 'Vos PV max de départ sont réduits de 7 %.',            maxHpMul: 0.93 },
  { lvl: 9,  name: 'Boss enragés',      desc: 'Les boss commencent le combat avec +1 Force.',            bossStr: 1 },
  { lvl: 10, name: 'Chaos absolu',        desc: 'Les boss commencent le combat avec +2 Force (au total).', bossStr: 2 },
];
// Paramètres cumulés pour un niveau donné (0 = partie normale)
const ascParams = lvl => ASCENSION.filter(a => a.lvl <= lvl).reduce((p, { lvl: _l, name: _n, desc: _d, ...e }) => Object.assign(p, e), { ...ASC_BASE });

// ---------------------------------------------------------------- Événements (oracle)
// choice.do(api) — api : run, heal, damage, gold, relic, pickCard, removeCard, upgradeCard, addCurse, log
const EVENTS = [
  { id: 'puits', title: 'Le puits des souhaits',
    text: "Une margelle de marbre fendue. Au fond, des pièces scintillent sous l'eau noire. Une voix murmure : « Une offrande, mortel ? »",
    choices: [
      { label: 'Jeter 70 or (relique)', cond: a => a.run.gold >= 70, do: a => { a.gold(-70); a.relic(); } },
      { label: 'Plonger la main (+60 or, -8 PV)', do: a => { a.gold(60); a.damage(8); } },
      { label: 'Partir', do: () => {} },
    ] },
  { id: 'delphes', title: "L'Oracle de Delphes",
    text: "La Pythie, perchée sur son trépied, respire les vapeurs. « Je vois ton avenir... mais la vérité a un prix. »",
    choices: [
      { label: 'Payer de ton sang (-10 PV, carte rare)', do: a => { a.damage(10); a.pickCard('rare'); } },
      { label: 'Écouter la prophétie (améliorer une carte)', do: a => a.upgradeCard() },
    ] },
  { id: 'bodhi', title: "L'arbre de la Bodhi",
    text: "Sous les racines d'un figuier immense, un silence parfait. Le temps semble suspendu.",
    choices: [
      { label: 'Méditer (récupérer 35% PV)', do: a => a.heal(Math.floor(a.run.maxHp * 0.35)) },
      { label: 'Renoncer à un attachement (retirer une carte)', do: a => a.removeCard() },
    ] },
  { id: 'osiris', title: "La balance d'Osiris",
    text: "Une balance d'or flotte dans la pénombre. Sur un plateau, une plume. L'autre plateau attend ton cœur.",
    choices: [
      { label: 'Poser ton cœur (+8 PV max, -15 PV)', cond: a => a.run.hp > 15, do: a => { a.run.maxHp += 8; a.damage(15); } },
      { label: 'Voler la plume (+50 or)', do: a => a.gold(50) },
      { label: 'Partir', do: () => {} },
    ] },
  { id: 'nectar', title: 'Le banquet oublié',
    text: "Une table dressée pour des dieux qui ne sont jamais venus. Coupes de nectar, fruits dorés.",
    choices: [
      { label: 'Boire le nectar (récupérer 20 PV)', do: a => a.heal(20) },
      { label: 'Emporter une coupe (+40 or)', do: a => a.gold(40) },
    ] },
  { id: 'labyrinthe', title: 'Le labyrinthe de Dédale',
    text: "Des couloirs de pierre qui se tordent à l'infini. Au loin, un mugissement... et l'éclat d'un trésor.",
    choices: [
      { label: "S'aventurer (50% : relique, sinon -14 PV)", do: a => { if (a.chance(0.5)) a.relic(); else { a.damage(14); a.note('Le Minotaure vous a trouvé. Vous fuyez, blessé (-14 PV).'); } } },
      { label: 'Rebrousser chemin', do: () => {} },
    ] },
  { id: 'stupa', title: 'Le stupa des moines',
    text: "Un petit stupa blanc couvert de drapeaux de prière. Un vieux moine vous sourit en silence.",
    choices: [
      { label: 'Faire une offrande (-50 or, retirer une carte)', cond: a => a.run.gold >= 50, do: a => { a.gold(-50); a.removeCard(); } },
      { label: 'Recevoir sa bénédiction (potion)', do: a => a.potion() },
    ] },
  { id: 'styx', title: 'Le passeur du Styx',
    text: "Charon tend une main osseuse depuis sa barque. « Une obole pour la traversée... ou nage, si tu l'oses. »",
    choices: [
      { label: 'Payer une obole (-30 or, améliorer 2 cartes au hasard)', cond: a => a.run.gold >= 30, do: a => { a.gold(-30); a.upgradeRandom(2); } },
      { label: 'Traverser à la nage (-10 PV, +5 PV max)', cond: a => a.run.hp > 10, do: a => { a.damage(10); a.run.maxHp += 5; } },
      { label: 'Rebrousser chemin', do: () => {} },
    ] },
];

// ---------------------------------------------------------------- Potions (consommables)
// any : utilisable hors combat
const POTIONS = {
  nectar: { name: 'Nectar des dieux', desc: 'Récupère 15 PV. Utilisable hors combat.', any: true, use: g => g.heal(15) },
  feu:    { name: 'Feu grégeois',     desc: 'Inflige 12 dégâts à tous les ennemis.', use: g => g.enemies().forEach(e => g.hit(e, 12)) },
  nil:    { name: 'Eau du Nil',       desc: 'Gagne 12 armure.', use: g => g.block(12) },
  encens: { name: 'Encens sacré',     desc: 'Gagne 2 Force pour ce combat.', use: g => g.apply(g.player(), 'str', 2) },
  the:    { name: 'Thé des moines',   desc: 'Gagne 2 énergie et pioche 2 cartes.', use: g => { g.energy(2); g.draw(2); } },
};

// Coûts de la boutique de méta-progression (Éclats divins)
const BLESSINGS = [
  { id: 'vigueur', name: 'Vigueur des héros', desc: '+4 PV max au départ par niveau.', max: 5, cost: l => 4 + l * 3 },
  { id: 'tresor',  name: 'Trésor des temples', desc: '+25 or au départ par niveau.',   max: 4, cost: l => 3 + l * 3 },
  { id: 'faveur',  name: 'Faveur divine',      desc: 'Commencer avec une relique aléatoire.', max: 1, cost: () => 20 },
];
