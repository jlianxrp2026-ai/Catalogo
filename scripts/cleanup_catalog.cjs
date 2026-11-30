// Limpia productos.json: elimina duplicados, corrige nombres, géneros y agrega la marca.
// Uso: node scripts/cleanup_catalog.cjs
const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, '..', 'src', 'productos.json');
const productos = JSON.parse(fs.readFileSync(file, 'utf8'));

// Duplicados verificados comparando las fotos
const DUPLICADOS = {
  86: '212 Sexy (Caballeros) usaba la foto de la versión de dama → se conserva #174',
  165: 'valentino (Caballeros) misma foto que #223',
  104: 'creed aventus repetido en Nicho (#232)',
  139: 'layton repetido en Nicho (#234)',
  172: 'yslss es el mismo YSL Y EDP (#171)',
  41: 'MEGA es el mismo Odyssey Mega (#43)',
  56: 'bade al oud hyg es el mismo Honor & Glory (#35)',
  64: 'fakhar feminino es el mismo Fakhar Rose (#66)',
};

// id: [nombre limpio, marca, cambios opcionales]
const L = 'Lattafa', AR = 'Armaf', AF = 'Afnan', AH = 'Al Haramain', RA = 'Rasasi', MA = 'Maison Alhambra';
const CH = 'Carolina Herrera', GA = 'Giorgio Armani', HB = 'Hugo Boss', VA = 'Valentino', PR = 'Rabanne';
const JPG = 'Jean Paul Gaultier', VE = 'Versace', DI = 'Dior', CN = 'Chanel', YSL = 'Yves Saint Laurent';
const TF = 'Tom Ford', AZ = 'Azzaro', HW = 'Halloween';
const MAP = {
  1: ['9 AM', AF], 2: ['9 PM', AF], 3: ['9 AM Dive', AF],
  4: ['Amber Oud Gold Edition', AH], 5: ['Amber Oud Aqua Dubai', AH], 6: ['Amber Oud Dubai Night', AH],
  7: ['Amber Oud Private Edition', AH], 8: ['Amber Oud Ruby Edition', AH], 9: ['Amber Oud White Edition', AH],
  10: ['Amber Oud', AH], 11: ['Odyssey Aqua', AR], 12: ['Odyssey Artisto', AR],
  13: ['Asad Zanzibar', L], 14: ['Asad', L], 15: ["Bade'e Al Oud For Glory", L],
  16: ['Bharara Bleu', 'Bharara'], 17: ['Bharara King', 'Bharara'], 18: ['Bourbon'],
  19: ['Glacier Le Noir'], 20: ['Club de Nuit Iconic', AR], 21: ['Club de Nuit Intense Man', AR],
  22: ['Club de Nuit Limited Edition', AR], 23: ['Club de Nuit Urban Man', AR],
  24: ['Fakhar Platin', L], 25: ['Fakhar Black', L], 26: ['Glacier Bold'], 27: ['Hayaati', L],
  28: ['Hawas Black', RA], 29: ['Hawas Elixir', RA], 30: ['Hawas Fire', RA], 31: ['Hawas For Him', RA],
  32: ['Hawas Ice', RA], 33: ['Hawas Malibu', RA], 34: ['His Confession', L],
  35: ["Bade'e Al Oud Honor & Glory", L, { subcategory: null }],
  36: ['Jean Lowe Immortal', MA], 37: ['Khamrah Dukhan', L], 38: ['Khamrah', L], 39: ['Limoni'],
  40: ['Odyssey Mandarin Sky', AR], 42: ['Odyssey Homme White Edition', AR], 43: ['Odyssey Mega', AR],
  44: ['Odyssey Spectra', AR], 45: ['Odyssey Homme', AR], 46: ['Odyssey Wild One', AR], 47: ['Khamrah Qahwa', L],
  48: ['Rebel'], 49: ['Salvo Elixir', MA], 50: ['Salvo Intense', MA], 51: ['Viking Dubai'], 52: ['Viking Kashmir'],
  53: ['Yeah! EDP', MA], 54: ['9 AM Pour Femme', AF], 55: ['9 PM Pour Femme', AF],
  57: ["Bade'e Al Oud Amethyst", L], 58: ["Bade'e Al Oud Noble Blush", L], 59: ["Bade'e Al Oud Sublime", L],
  60: ['Club de Nuit Untold', AR], 61: ['Club de Nuit Maleka', AR], 62: ['Delilah', MA], 63: ['Eclaire', L],
  65: ['Fakhar Gold Extrait', L], 66: ['Fakhar Rose', L], 67: ['Haya', L], 68: ['Hayaati Gold Elixir', L],
  69: ['Hayaati Florence', L], 70: ['Her Confession', L], 71: ['Jardin de Paris'],
  72: ['Le Male Elixir Absolu', JPG, { category: 'Diseñador', subcategory: 'Caballeros' }],
  73: ['Mayar Cherry Intense', L], 74: ['Mayar', L], 75: ['Mayar Natural Intense', L],
  76: ['Nebras', L], 77: ['Nebras Elixir', L], 78: ['Princess of Arab Privé'], 79: ['Princess of Arab'],
  80: ['Yara Candy', L], 81: ['Yara Moi', L], 82: ['Yara Tous', L], 83: ['Yara', L],
  84: ['212 Men Heroes', CH], 85: ['212 Men NYC', CH], 87: ['212 VIP Black Elixir', CH],
  88: ['212 VIP Black', CH], 89: ['212 VIP Men', CH], 90: ['Acqua di Giò EDT', GA],
  91: ['Acqua di Giò Parfum', GA], 92: ['Acqua di Giò Profondo', GA], 93: ['Bad Boy Cobalt', CH],
  94: ['Bad Boy', CH], 95: ['Born in Roma Uomo', VA], 96: ['Bleu de Chanel', CN],
  97: ['Boss Bottled Absolu', HB], 98: ['Boss Bottled', HB], 99: ['Boss Bottled EDP', HB],
  100: ['Boss Bottled Elixir', HB], 101: ['Boss Bottled Infinite', HB], 102: ['Boss Bottled Parfum', HB],
  103: ['Boss Bottled Unlimited', HB], 105: ['Dolce & Gabbana EDT', 'Dolce & Gabbana'],
  106: ['Dior Homme Cologne', DI], 107: ['Dior Homme Intense', DI], 108: ['Dior Homme Parfum', DI],
  109: ['Dior Homme', DI], 110: ['The One for Men', 'Dolce & Gabbana'], 111: ['Dylan Blue Pour Homme', VE],
  112: ['Sauvage Elixir', DI], 113: ['Eros Energy', VE], 114: ['Eros Flame', VE], 115: ['Eros', VE],
  116: ['Gentleman (Edición Negra)', 'Givenchy'], 117: ['Gentleman', 'Givenchy'],
  118: ['Born in Roma Green Stravaganza Uomo', VA], 119: ['Halloween Man Hero', HW],
  120: ['Halloween Man', HW], 121: ['Halloween Man Mystery', HW], 122: ['Halloween Man X', HW],
  123: ['Hugo Man EDT', HB], 124: ['Imagination', 'Louis Vuitton'], 125: ['Invictus EDT', PR],
  126: ['Invictus Parfum', PR], 127: ['Invictus Platinum', PR], 128: ['Invictus Victory', PR],
  129: ['Invictus Victory Elixir', PR], 130: ['Le Beau Le Parfum', JPG], 131: ['Le Male Elixir', JPG],
  132: ['Le Male Le Parfum', JPG], 133: ['Le Beau Paradise Garden', JPG],
  134: ['Scandal Pour Homme Le Parfum', JPG], 135: ['Scandal Pour Homme Absolu', JPG],
  136: ['Scandal Pour Homme EDT', JPG], 137: ['Scandal Pour Homme Intense', JPG], 138: ['Ultra Male', JPG],
  140: ['1 Million Elixir', PR], 141: ['1 Million Parfum', PR], 142: ['MYSLF', YSL],
  143: ['Nitro Black', 'Dumont'], 144: ['Ombré Leather', TF], 145: ['1 Million Royal', PR],
  146: ['1 Million', PR], 147: ['Oud Wood', TF], 148: ['Phantom Parfum', PR], 149: ['Phantom', PR],
  150: ['Phantom Intense', PR], 151: ['Polo Blue', 'Ralph Lauren'], 152: ['Polo Red', 'Ralph Lauren'],
  153: ['Versace Pour Homme', VE], 154: ['Luna Rossa', 'Prada'], 155: ['Sauvage Parfum', DI],
  156: ['Spicebomb Dark Leather', 'Viktor & Rolf'], 157: ['Stronger With You Absolutely', GA],
  158: ['Stronger With You Intensely', GA], 159: ['Stronger With You', GA],
  160: ['The Most Wanted EDP Intense', AZ], 161: ['The Most Wanted Parfum', AZ], 162: ['Tobacco Vanille', TF],
  163: ['Born in Roma Intense Uomo', VA, { image: '/images/disenador/valentino_born_in_roma_intense_uomo.jpg' }], 164: ['Born in Roma Coral Fantasy Uomo', VA],
  166: ['Wanted by Night', AZ], 167: ['Wanted EDT', AZ], 168: ['Born in Roma Yellow Dream Uomo', VA],
  169: ['Y EDT', YSL], 170: ['Y Le Parfum', YSL], 171: ['Y EDP', YSL],
  173: ['212 NYC', CH], 174: ['212 Sexy', CH], 175: ['212 VIP Rosé', CH], 176: ['212 VIP Rosé Elixir', CH],
  177: ['Black Opium Extreme', YSL], 178: ['Black Opium', YSL], 179: ['Bright Crystal Parfum', VE],
  180: ['Chance Eau Tendre', CN], 181: ['N°5 EDP', CN], 182: ['Classique EDP', JPG], 183: ['Classique EDT', JPG],
  184: ['Coco Noir', CN], 185: ['Coco Mademoiselle', CN], 186: ['Crystal Noir', VE],
  187: ['Donna Born in Roma Extradose', VA], 188: ['Donna Born in Roma Green Stravaganza', VA],
  189: ['Donna Born in Roma Intense', VA], 190: ['Dylan Purple', VE], 191: ['Dylan Turquoise', VE],
  192: ['Chance Eau Splendide', CN], 193: ['Fame EDP', PR], 194: ['Good Girl Blush', CH],
  195: ['Good Girl Glam', CH], 196: ['Good Girl', CH], 197: ['Good Girl Elixir', CH],
  198: ['In Love With You Freeze', GA], 199: ['In Love With You', GA], 200: ['Divine', JPG],
  201: ['La Belle Paradise Garden', JPG], 202: ['La Belle', JPG], 203: ['La Bomba', CH],
  204: ['Lady Million EDP', PR], 205: ['Lady Million Royal', PR], 206: ['La Belle Le Parfum', JPG],
  207: ['Million Gold for Her', PR], 208: ['Miss Dior EDP', DI], 209: ['Miss Dior EDT', DI],
  210: ['Miss Dior Parfum', DI], 211: ['My Way', GA], 212: ['N°5 EDP Red Edition', CN],
  213: ['Olympéa EDP', PR], 214: ['Paradoxe Virtual Flower', 'Prada'], 215: ['Paradoxe', 'Prada'],
  216: ['Pure XS for Her', PR], 217: ['Scandal Absolu', JPG], 218: ['Scandal Intense', JPG],
  219: ['Scandal Le Parfum', JPG], 220: ['So Scandal!', JPG], 221: ['Donna Born in Roma Yellow Dream', VA],
  222: ['Valentino Uomo', VA, { subcategory: 'Caballeros' }], 223: ['Donna Born in Roma', VA],
  224: ['Bright Crystal', VE], 225: ['Very Good Girl Elixir', CH], 226: ['Very Good Girl', CH],
  227: ['Yellow Diamond', VE], 228: ['Libre', YSL], 229: ['Frasco Azul 50 ml'], 230: ['Frasco Negro 100 ml'],
  231: ['Aventus Absolu', 'Creed'], 232: ['Aventus', 'Creed'], 233: ['Erba Pura', 'Xerjoff'],
  234: ['Layton', 'Parfums de Marly'], 235: ['Naxos', 'Xerjoff'],
};

let removed = 0;
const out = [];
for (const p of productos) {
  if (DUPLICADOS[p.id]) { removed++; console.log(`- #${p.id} ${p.name}: ${DUPLICADOS[p.id]}`); continue; }
  const m = MAP[p.id];
  if (m) {
    p.name = m[0];
    if (m[1]) p.brand = m[1];
    if (m[2]) Object.assign(p, m[2]);
  }
  out.push(p);
}

fs.writeFileSync(file, JSON.stringify(out, null, 2) + '\n');
console.log(`Eliminados ${removed} duplicados. Quedan ${out.length} perfumes.`);
