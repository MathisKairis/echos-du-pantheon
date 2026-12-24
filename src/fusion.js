'use strict';
// Fusion de cartes en combat : glisser une carte de la main sur l'autre. La carte créée reste jusqu'à la fin du combat, puis les deux d'origine reviennent.
// from : les deux cartes à réunir (deux fois la même = il en faut deux exemplaires). Améliorée si l'une des deux l'est.
Object.assign(CARDS, Object.fromEntries(Object.entries({
  // ---- Hoplite
  estoc: { name: 'Estoc de Persée', from: ['lance', 'frappe'], cost: 1, type: 'attaque', pool: 'hoplite', target: 'enemy',
    v: { d: 16 }, vu: { d: 22 }, desc: v => `Inflige ${v.d} dégâts.`, play: (g, v, t) => g.hit(t, v.d) },
  tortue: { name: "Muraille d'Athéna", from: ['egide', 'phalange'], cost: 2, type: 'compétence', pool: 'hoplite', target: 'self',
    v: { b: 26, x: 2 }, vu: { b: 34, x: 2 }, desc: v => `Gagne ${v.b} armure. Applique ${v.x} Faiblesse à tous les ennemis.`,
    play: (g, v) => { g.block(v.b); g.enemies().forEach(e => g.apply(e, 'weak', v.x)); } },
  olympe: { name: "Colère de l'Olympe", from: ['foudre', 'heracles'], cost: 3, type: 'attaque', pool: 'hoplite', target: 'all',
    v: { d: 40 }, vu: { d: 52 }, desc: v => `Inflige ${v.d} dégâts à tous les ennemis.`, play: (g, v) => g.enemies().forEach(e => g.hit(e, v.d)) },
  avatar: { name: "Avatar d'Arès", from: ['ares', 'bronze'], cost: 2, type: 'pouvoir', pool: 'hoplite', target: 'self',
    v: { x: 3, b: 7 }, vu: { x: 4, b: 9 }, desc: v => `Gagne ${v.x} Force. Début de chaque tour : +${v.b} armure.`,
    play: (g, v) => { g.apply(g.player(), 'str', v.x); g.apply(g.player(), 'bronze', v.b); } },
  // ---- Prêtresse
  uraeus: { name: "Crochets d'Uræus", from: ['cobra', 'frappe'], cost: 1, type: 'attaque', pool: 'pretresse', target: 'enemy',
    v: { d: 12, x: 3 }, vu: { d: 15, x: 5 }, desc: v => `Inflige ${v.d} dégâts. Applique ${v.x} Malédiction.`,
    play: (g, v, t) => { g.hit(t, v.d); g.apply(t, 'poison', v.x); } },
  dixieme: { name: 'Dixième plaie', from: ['fleaux', 'seth'], cost: 2, type: 'compétence', pool: 'pretresse', target: 'all',
    v: { x: 10 }, vu: { x: 13 }, desc: v => `Applique ${v.x} Malédiction à tous les ennemis.`, play: (g, v) => g.enemies().forEach(e => g.apply(e, 'poison', v.x)) },
  duat: { name: 'Portes de la Duat', from: ['livre', 'apophis'], cost: 2, type: 'pouvoir', pool: 'pretresse', target: 'self',
    v: { x: 3, y: 1 }, vu: { x: 4, y: 2 }, desc: v => `Début de chaque tour : ${v.x} Malédiction à tous les ennemis. Chaque coup de vos attaques applique ${v.y} Malédiction.`,
    play: (g, v) => { g.apply(g.player(), 'deathbook', v.x); g.apply(g.player(), 'venom', v.y); } },
  pesee: { name: 'Pesée du cœur', from: ['jugement', 'ammit'], cost: 2, type: 'attaque', pool: 'pretresse', target: 'enemy', exhaust: true,
    v: { d: 8 }, vu: { d: 12 }, desc: v => `Double la Malédiction de la cible, puis inflige ${v.d} dégâts + sa Malédiction. Épuisée.`,
    play: (g, v, t) => { g.apply(t, 'poison', t.st.poison || 0); g.hit(t, v.d + (t.st.poison || 0)); } },
  // ---- Moine
  millelotus: { name: 'Paume aux mille lotus', from: ['paume', 'frappe'], cost: 1, type: 'attaque', pool: 'moine', target: 'enemy',
    v: { d: 14, x: 2 }, vu: { d: 19, x: 2 }, desc: v => `Inflige ${v.d} dégâts. Gagne ${v.x} Sérénité.`,
    play: (g, v, t) => { g.hit(t, v.d); g.apply(g.player(), 'serenity', v.x); } },
  silence: { name: 'Grand silence', from: ['meditation', 'milieu'], cost: 1, type: 'compétence', pool: 'moine', target: 'self',
    v: { b: 9, x: 3, n: 1 }, vu: { b: 12, x: 4, n: 1 }, desc: v => `Gagne ${v.b} armure et ${v.x} Sérénité. Pioche ${v.n} carte.`,
    play: (g, v) => { g.block(v.b); g.apply(g.player(), 'serenity', v.x); g.draw(v.n); } },
  samsara: { name: 'Samsara', from: ['karma', 'nirvana'], cost: 2, type: 'attaque', pool: 'moine', target: 'enemy',
    v: { m: 4, k: 2 }, vu: { m: 5, k: 3 }, desc: v => `Inflige ${v.m}× votre Sérénité en dégâts. Gagne ${v.k}× votre Sérénité en armure.`,
    play: (g, v, t) => { const s = g.player().st.serenity || 0; g.hit(t, s * v.m); g.block(s * v.k); } },
  bouddha: { name: 'Bouddha intérieur', from: ['eveil', 'paix'], cost: 2, type: 'pouvoir', pool: 'moine', target: 'self',
    v: { x: 2 }, vu: { x: 3 }, desc: v => `+1 énergie au début de chaque tour. Fin de chaque tour : +${v.x} Sérénité.`,
    play: (g, v) => { g.apply(g.player(), 'awaken', 1); g.apply(g.player(), 'zen', v.x); } },
  // ---- Samouraï
  nitoryu: { name: 'Nitōryū, les deux sabres', from: ['katana', 'katana'], cost: 1, type: 'attaque', pool: 'samourai', target: 'enemy',
    v: { d: 4, m: 4, h: 2 }, vu: { d: 5, m: 5, h: 2 }, desc: v => `Inflige ${v.d} dégâts ${v.h} fois, +1 par coup par autre carte en main (max +${v.m}).`,
    play: (g, v, t) => { const d = v.d + Math.min(v.m, g.handSize()); for (let i = 0; i < v.h; i++) g.hit(t, d); } },
  gardefleurie: { name: 'Garde fleurie', from: ['garde', 'ruban'], cost: 1, type: 'compétence', pool: 'samourai', target: 'self',
    v: { b: 9, m: 4, n: 1 }, vu: { b: 12, m: 4, n: 1 }, desc: v => `Gagne ${v.b} armure, +1 par autre carte en main (max +${v.m}). Pioche ${v.n} carte.`,
    play: (g, v) => { g.block(v.b + Math.min(v.m, g.handSize())); g.draw(v.n); } },
  ventsakura: { name: 'Ouragan de pétales', from: ['sakura', 'ventlame'], cost: 1, type: 'attaque', pool: 'samourai', target: 'all',
    v: { d: 6, h: 2, n: 1 }, vu: { d: 8, h: 2, n: 1 }, desc: v => `Inflige ${v.d} dégâts ${v.h} fois à tous les ennemis. Pioche ${v.n} carte.`,
    play: (g, v) => { for (let i = 0; i < v.h; i++) g.enemies().forEach(e => g.hit(e, v.d)); g.draw(v.n); } },
  satori: { name: 'Satori du sabre', from: ['zen', 'millecoupes'], cost: 2, type: 'attaque', pool: 'samourai', target: 'enemy',
    v: { x: 1, d: 3, h: 7 }, vu: { x: 2, d: 4, h: 7 }, desc: v => `Gagne ${v.x} Force, puis inflige ${v.d} dégâts ${v.h} fois.`,
    play: (g, v, t) => { g.apply(g.player(), 'str', v.x); for (let i = 0; i < v.h; i++) g.hit(t, v.d); } },
  // ---- Berserker
  pactesang: { name: 'Pacte de sang', from: ['entaille', 'saignee'], cost: 1, type: 'attaque', pool: 'berserker', target: 'enemy',
    v: { l: 3, d: 13, m: 7 }, vu: { l: 3, d: 17, m: 7 }, desc: v => `Perdez ${v.l} PV. Inflige ${v.d} dégâts, +1 par 10 PV manquants (max +${v.m}).`,
    play: (g, v, t) => { g.loseHp(v.l); g.hit(t, v.d + Math.min(v.m, wounds(g))); } },
  midgard: { name: 'Rempart de Midgard', from: ['rondache', 'runes'], cost: 1, type: 'compétence', pool: 'berserker', target: 'self',
    v: { b: 14, n: 1 }, vu: { b: 18, n: 1 }, desc: v => `Gagne ${v.b} armure. Pioche ${v.n} carte.`, play: (g, v) => { g.block(v.b); g.draw(v.n); } },
  meute: { name: 'Meute sauvage', from: ['sanglier', 'loup'], cost: 1, type: 'attaque', pool: 'berserker', target: 'enemy', exhaust: true,
    v: { d: 24, s: 5 }, vu: { d: 31, s: 6 }, desc: v => `Inflige ${v.d} dégâts. Récupérez ${v.s} PV. Épuisée.`, play: (g, v, t) => { g.hit(t, v.d); g.heal(v.s); } },
  asgard: { name: "Jugement d'Asgard", from: ['oeilodin', 'thor'], cost: 2, type: 'attaque', pool: 'berserker', target: 'all',
    v: { d: 27, x: 2 }, vu: { d: 34, x: 2 }, desc: v => `Inflige ${v.d} dégâts et ${v.x} Vulnérable à tous les ennemis.`,
    play: (g, v) => g.enemies().forEach(e => { g.hit(e, v.d); g.apply(e, 'vuln', v.x); }) },
}).map(([id, c]) => [id, { ...c, rarity: 'fusion' }])));
const FUSION_COST = 1; // énergie ; gratuite, la fusion rendait le jeu bien trop facile (simulation : 92 % de victoires contre 75 %)
const FUSIONS = Object.keys(CARDS).filter(id => CARDS[id].from);
// Id de la carte créée par deux cartes, ou undefined
const fusionOf = (a, b) => FUSIONS.find(id => { const [x, y] = CARDS[id].from; return (a === x && b === y) || (a === y && b === x); });
