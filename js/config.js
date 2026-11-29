'use strict';
// Paramètres et définitions des bâtiments.
const N = 64;              // taille de la carte (cases)
const MONTH_SEC = 10;      // durée d'un mois en secondes (vitesse x1)
const TICK = 0.5;          // pas de la logique de simulation
const WALK_SPEED = 1.5;    // cases par seconde
const WAGE = 0.2;          // salaire mensuel par travailleur
const WORKFORCE_RATIO = 0.4;
const START_MONEY = 5000;

const MONTHS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];

const CATS = [
  { id: 'terrain', name: 'Terrain', items: ['clear', 'road'] },
  { id: 'habitat', name: 'Habitat', items: ['house', 'garden'] },
  { id: 'eau', name: 'Eau', items: ['well', 'fountain', 'reservoir'] },
  { id: 'food', name: 'Alimentation', items: ['farm', 'granary', 'market'] },
  { id: 'services', name: 'Services', items: ['prefecture', 'engineer', 'temple', 'theatre', 'forum'] },
];

const DEFS = {
  clear: { name: 'Dégager', cost: 2, icon: '⛏️', key: 'X', desc: 'Supprime arbres, ruines, routes et bâtiments. Glissez pour une zone.' },
  road: { name: 'Route', cost: 4, w: 1, d: 1, icon: '🛤️', key: 'R', desc: 'Les citoyens ne circulent que sur les routes. Glissez pour tracer.' },
  house: { name: 'Logement', cost: 10, w: 1, d: 1, icon: '🏠', key: 'L', desc: 'Parcelle occupée par des immigrants. Elle évolue avec l’eau, la nourriture et les services. Glissez pour une zone.' },
  garden: { name: 'Jardin', cost: 12, w: 1, d: 1, icon: '🌳', jobs: 0, fire: 0, dmg: 0, desc: 'Embellit le quartier (rayon 2). Requis, ou un temple, pour les Domus.' },
  well: { name: 'Puits', cost: 10, w: 1, d: 1, icon: '🪣', jobs: 0, radius: 2, fire: 0, dmg: 0.5, desc: 'Eau de base pour les maisons dans un rayon de 2 cases. Sans personnel.' },
  fountain: { name: 'Fontaine', cost: 30, w: 1, d: 1, icon: '⛲', jobs: 4, radius: 3, fire: 0, dmg: 1, desc: 'Eau courante (rayon 3). Doit se trouver à 12 cases maximum d’un réservoir.' },
  reservoir: { name: 'Réservoir', cost: 150, w: 3, d: 3, icon: '🏺', jobs: 0, fire: 0, dmg: 2, desc: 'Doit toucher une rivière ou un lac. Alimente les fontaines à 12 cases maximum.' },
  farm: { name: 'Ferme de blé', cost: 60, w: 3, d: 3, icon: '🌾', jobs: 10, fire: 2, dmg: 1, desc: 'Produit du blé, livré par charrette au grenier le plus proche.' },
  granary: { name: 'Grenier', cost: 120, w: 3, d: 3, icon: '🏚️', jobs: 12, fire: 3, dmg: 3, cap: 2400, desc: 'Stocke le blé et approvisionne les marchés reliés par la route.' },
  market: { name: 'Marché', cost: 40, w: 2, d: 2, icon: '🧺', jobs: 5, fire: 4, dmg: 2, walker: 'market', desc: 'Une marchande distribue la nourriture aux maisons sur son passage.' },
  prefecture: { name: 'Préfecture', cost: 30, w: 1, d: 1, icon: '🔥', jobs: 6, fire: 1, dmg: 1.5, walker: 'prefect', desc: 'Le préfet réduit les risques d’incendie et éteint les feux.' },
  engineer: { name: 'Poste d’ingénieurs', cost: 30, w: 1, d: 1, icon: '🔧', jobs: 5, fire: 2, dmg: 1, walker: 'engineer', desc: 'L’ingénieur entretient les bâtiments et prévient les effondrements.' },
  temple: { name: 'Temple', cost: 80, w: 2, d: 2, icon: '🏛️', jobs: 2, fire: 2, dmg: 2.5, walker: 'priest', desc: 'Le prêtre apporte la religion aux maisons. Embellit aussi le quartier.' },
  theatre: { name: 'Théâtre', cost: 150, w: 3, d: 3, icon: '🎭', jobs: 8, fire: 3, dmg: 3, walker: 'actor', desc: 'Les acteurs divertissent les habitants.' },
  forum: { name: 'Forum', cost: 75, w: 2, d: 2, icon: '⚖️', jobs: 6, fire: 2, dmg: 2.5, walker: 'taxman', desc: 'Le percepteur enregistre les maisons. Seules les maisons enregistrées paient l’impôt.' },
  ruins: { name: 'Ruines', w: 1, d: 1, jobs: 0, fire: 0, dmg: 0 },
};

const HOUSE = [
  { name: 'Terrain à bâtir', cap: 5, tax: 0, fire: 0, dmg: 0 },
  { name: 'Petite tente', cap: 5, tax: 0.2, fire: 6, dmg: 0 },
  { name: 'Grande tente', cap: 8, tax: 0.3, fire: 6, dmg: 0 },
  { name: 'Cabane', cap: 12, tax: 0.45, fire: 5, dmg: 0.5 },
  { name: 'Casa', cap: 16, tax: 0.6, fire: 4, dmg: 1 },
  { name: 'Insula', cap: 22, tax: 0.8, fire: 3, dmg: 1.5 },
  { name: 'Domus', cap: 30, tax: 1.0, fire: 2, dmg: 1 },
];

// Ce qu'il faut pour passer du niveau i au niveau i+1
const HOUSE_NEEDS = [
  'des habitants',
  'de l’eau (puits ou fontaine)',
  'de la nourriture (marché)',
  'la religion (passage d’un prêtre)',
  'l’eau courante d’une fontaine et du divertissement (théâtre)',
  'un cadre agréable (jardin ou temple à 2-3 cases)',
];

const WALKERS = {
  prefect: { name: 'Préfet', color: '#b23a2e' },
  engineer: { name: 'Ingénieur', color: '#c98a2e' },
  priest: { name: 'Prêtre', color: '#f2ede0' },
  market: { name: 'Marchande', color: '#5e8f4a' },
  actor: { name: 'Acteur', color: '#7a4fa0' },
  taxman: { name: 'Percepteur', color: '#2f5f9f' },
  immigrant: { name: 'Immigrants', color: '#8c7d6a' },
  cart: { name: 'Charrette de blé', color: '#7d5433' },
};
