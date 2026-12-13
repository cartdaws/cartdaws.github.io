// Everything she can wear, how it shows in the wardrobe, and what each piece suits (for style challenges).
import { HAIR_COLORS, METALS } from './character.js';

const DRESS_COLORS = ['#d49a22', '#c0392b', '#e86a92', '#a98ad6', '#2f5fb3', '#2e8b62', '#1e1b22', '#f3ece0', '#2aa6a0', '#e8742a'];
const COAT_COLORS = ['#7a4a2c', '#c49a6c', '#efe6d6', '#1f1d22', '#e8a6b8', '#8fa88a', '#9a2a2a', '#4a6fa5'];
const FRAME_COLORS = ['#d0314c', '#1e1b22', '#c9a14a', '#e86a92', '#2f5fb3', '#f3ece0', '#7a4a2c'];
const SHOE_COLORS = ['#3a2620', '#1e1b22', '#f3ece0', '#c0392b', '#e86a92', '#c49a6c', '#2f5fb3', '#d49a22'];
const HAT_COLORS = ['#c0392b', '#1e1b22', '#f3ece0', '#e86a92', '#d49a22', '#2e8b62', '#a98ad6', '#e8d6a8'];
const LIPS = ['#8c4a44', '#b8323a', '#7a2040', '#d86a86', '#b07060', '#5a2a5a'];
const SHADOWS = ['none', '#e08ab0', '#d9a441', '#4a7ad0', '#8a5ac0', '#2e8b62'];

// one tab of the wardrobe: a few rows, each either a set of styles or a set of colours, for one outfit key
export const TABS = [
  { id: 'dress', icon: '👗', label: 'Dress', focus: 'body', rows: [
    { key: 'dress', styles: [
      ['button', 'Button knit', ['casual', 'cosy']], ['slip', 'Satin slip', ['fancy', 'night']], ['skater', 'Skater', ['cute', 'party']],
      ['maxi', 'Maxi', ['summer', 'beach', 'fancy']], ['tee', 'Tee & jeans', ['casual', 'sporty']]] },
    { key: 'pattern', styles: [
      ['ribbed', 'Ribbed', ['cosy']], ['plain', 'Plain', []], ['dots', 'Dots', ['cute']], ['stripes', 'Stripes', ['beach']],
      ['floral', 'Flowers', ['summer', 'cute']], ['gingham', 'Gingham', ['cute', 'summer']]] },
    { key: 'dressColor', colors: DRESS_COLORS },
  ] },
  { id: 'coat', icon: '🧥', label: 'Coat', focus: 'body', rows: [
    { key: 'coat', styles: [
      ['none', 'No coat', ['summer', 'beach', 'party']], ['teddy', 'Teddy coat', ['cosy', 'winter']], ['denim', 'Denim jacket', ['casual']],
      ['cardigan', 'Cardigan', ['cosy', 'casual']], ['puffer', 'Puffer', ['winter', 'sporty']]] },
    { key: 'coatColor', colors: COAT_COLORS },
  ] },
  { id: 'hair', icon: '💇🏽‍♀️', label: 'Hair', focus: 'head', rows: [
    { key: 'hair', styles: [['buns', 'Space buns', ['cute']], ['puff', 'Puff', ['sporty']], ['ponytail', 'Ponytail', ['sporty']], ['curls', 'Curls', []], ['afro', 'Afro', ['party']], ['braids', 'Braids', []]] },
    { key: 'hairColor', colors: Object.keys(HAIR_COLORS), swatch: (k) => HAIR_COLORS[k][1], label: (k) => k },
  ] },
  { id: 'glasses', icon: '👓', label: 'Glasses', focus: 'face', rows: [
    { key: 'glasses', styles: [['none', 'None', []], ['square', 'Square', ['casual']], ['round', 'Round', ['casual']], ['cateye', 'Cat-eye', ['fancy', 'night']], ['shades', 'Shades', ['summer', 'beach']], ['hearts', 'Hearts', ['party', 'cute']]] },
    { key: 'glassesColor', colors: FRAME_COLORS },
  ] },
  { id: 'jewels', icon: '💍', label: 'Jewels', focus: 'chest', rows: [
    { key: 'earrings', title: 'Earrings', styles: [['none', 'None', []], ['hoops', 'Hoops', ['casual']], ['big', 'Big hoops', ['party', 'night']], ['studs', 'Pearls', ['fancy']], ['stars', 'Stars', ['cute', 'party']]] },
    { key: 'necklace', title: 'Necklace', styles: [['none', 'None', []], ['chains', 'Layered chains', ['casual', 'night']], ['pearls', 'Pearls', ['fancy']], ['choker', 'Choker', ['night', 'party']], ['pendant', 'Heart', ['cute']]] },
    { key: 'metal', title: 'Metal', colors: Object.keys(METALS), swatch: (k) => METALS[k], label: (k) => k },
  ] },
  { id: 'shoes', icon: '👠', label: 'Shoes', focus: 'feet', rows: [
    { key: 'shoes', styles: [['flats', 'Flats', ['casual', 'cute']], ['sneakers', 'Sneakers', ['sporty', 'casual']], ['boots', 'Boots', ['winter', 'night']], ['heels', 'Heels', ['fancy', 'night', 'party']], ['sandals', 'Sandals', ['summer', 'beach']]] },
    { key: 'shoesColor', colors: SHOE_COLORS },
  ] },
  { id: 'hat', icon: '👒', label: 'Hats', focus: 'head', rows: [
    { key: 'hat', styles: [['none', 'None', []], ['beanie', 'Beanie', ['winter', 'cosy', 'sporty']], ['beret', 'Beret', ['cute', 'fancy']], ['sunhat', 'Sun hat', ['summer', 'beach']], ['bow', 'Bow', ['cute', 'party']], ['crown', 'Tiara', ['party', 'fancy']]] },
    { key: 'hatColor', title: 'Colour (also hair ties)', colors: HAT_COLORS },
  ] },
  { id: 'makeup', icon: '💄', label: 'Makeup', focus: 'face', rows: [
    { key: 'lips', title: 'Lips', colors: LIPS },
    { key: 'shadow', title: 'Eyeshadow', colors: SHADOWS, swatch: (c) => (c === 'none' ? 'transparent' : c) },
  ] },
  { id: 'scene', icon: '🌅', label: 'Scene', focus: 'body', rows: [
    { key: 'scene', styles: [['bedroom', 'Bedroom', []], ['runway', 'Runway', []], ['park', 'Park', []], ['beach', 'Beach', []], ['snow', 'Snow', []]] },
  ] },
];

// backdrops: a gradient behind her (top to bottom, or from the middle out), the floor, and her little stage
export const SCENES = {
  bedroom: { kind: 'radial', stops: [[0, '#fbeee2'], [0.55, '#ecd6c4'], [1, '#d9bcae']], floor: '#f2dfcf', plinth: 0xd9b8a8, fog: 0xe9d6c6 },
  runway: { kind: 'radial', stops: [[0, '#6a4480'], [0.55, '#2a1a34'], [1, '#120a18']], floor: '#3a2a44', plinth: 0x2a2034, fog: 0x1a1222, spot: true },
  park: { kind: 'linear', stops: [[0, '#a8d8f0'], [0.55, '#e6f4f2'], [0.56, '#b9dca0'], [1, '#8cc07a']], floor: '#9ccc84', plinth: 0x7aa868, fog: 0xbfe0c0 },
  beach: { kind: 'linear', stops: [[0, '#8ccff0'], [0.47, '#d6f0f6'], [0.48, '#4ab0c8'], [0.56, '#8ad6d8'], [0.57, '#f2dfaa'], [1, '#e8cc8a']], floor: '#f2dcaa', plinth: 0xe0c48a, fog: 0xf0e4c4 },
  snow: { kind: 'linear', stops: [[0, '#c0cfe6'], [0.55, '#eef2f8'], [1, '#ffffff']], floor: '#f6f8fc', plinth: 0xdfe6f0, fog: 0xeef2f8 },
};

export const THEMES = [
  { name: 'Snow day', icon: '❄️', want: ['winter', 'cosy'], avoid: ['beach', 'summer'], scene: 'snow' },
  { name: 'Beach trip', icon: '🏖️', want: ['beach', 'summer'], avoid: ['winter'], scene: 'beach' },
  { name: 'Night out', icon: '🪩', want: ['night', 'party'], avoid: ['sporty', 'cosy'], scene: 'runway' },
  { name: 'Fancy gala', icon: '🥂', want: ['fancy'], avoid: ['sporty', 'casual'], scene: 'runway' },
  { name: 'Brunch with friends', icon: '🥞', want: ['cute', 'casual'], avoid: ['winter', 'night'], scene: 'park' },
  { name: 'Gym day', icon: '🏃🏽‍♀️', want: ['sporty'], avoid: ['fancy', 'night'], scene: 'park' },
  { name: 'Cosy night in', icon: '🕯️', want: ['cosy'], avoid: ['fancy', 'night'], scene: 'bedroom' },
];

// what an outfit's pieces say about it
const TAGS = {};
for (const tab of TABS) for (const row of tab.rows) if (row.styles) for (const [id, , tags] of row.styles) TAGS[row.key + ':' + id] = tags;
const SCORED = ['dress', 'pattern', 'coat', 'shoes', 'hat', 'glasses', 'earrings', 'necklace'];

// how well an outfit suits a theme: 1 to 5 stars, and the pieces that helped and hurt
export function rate(outfit, theme) {
  let score = 0, max = 0;
  const good = [], bad = [], meh = [];
  for (const key of SCORED) {
    const tags = TAGS[key + ':' + outfit[key]] || [];
    const hit = tags.some((t) => theme.want.includes(t)), miss = tags.some((t) => theme.avoid.includes(t));
    const weight = key === 'dress' || key === 'coat' || key === 'shoes' ? 2 : 1;
    max += weight;
    if (hit) { score += weight; good.push(key); }
    if (miss) { score -= weight; bad.push(key); }
    if (!hit && !miss && weight > 1) meh.push(key);
  }
  const stars = Math.max(1, Math.min(5, Math.round(1 + (4 * score) / (max * 0.55))));
  return { stars, good, bad, meh };
}
