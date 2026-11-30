// Agrega las fragancias nuevas de scripts/data/*.cjs a src/productos.json (sin duplicar).
// Uso: node scripts/add_perfumes.cjs
const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, '..', 'src', 'productos.json');
const productos = JSON.parse(fs.readFileSync(file, "utf8")).filter((p) => p.id <= 1000); // re-ejecutable

const lotes = [
  ['Árabes', require('./data/nuevos_arabes.cjs')],
  ['Diseñador', require('./data/nuevos_disenador_caballeros.cjs')],
  ['Diseñador', require('./data/nuevos_disenador_damas.cjs')],
];

const OPTIONS = [
  { size: 'DECANTS 10ML', price: 35 },
  { size: '60 ML (Genérico)', price: 135 },
  { size: '100 ML (Genérico)', price: 185 },
  { size: 'Botella Completa (Original)', price: 'Cotizar en tienda' },
  { size: 'Relleno (Genérico)', price: 'Cotizar en tienda' },
];
// Fotos disponibles para fragancias nuevas (nombre → ruta en /public)
const IMAGES = { 'Nautica Voyage': '/images/disenador/nautica_voyage.jpg' };
const SEASON = { P: 'Primavera', V: 'Verano', O: 'Otoño', I: 'Invierno' };
const GENDER = { C: 'Caballeros', D: 'Damas', U: null };

const FAMILIES = [
  ['Dulces', /dulce|caramelo|afrutado|cereza|chicle|frutos|praliné|miel/i],
  ['Cítricos', /cítrico/i],
  ['Amaderados', /amaderado|oud|cuero|ahumado|tabaco|pachulí|mineral/i],
  ['Florales', /floral|rosa|nardos|iris/i],
  ['Especiados', /especiado/i],
  ['Acuáticos', /acuático|marino/i],
  ['Avainillados', /avainillado|vainilla/i],
];

const lista = (arr) => arr.length > 1 ? `${arr.slice(0, -1).join(', ')} y ${arr[arr.length - 1]}` : arr[0];
const lower = (arr) => arr.map((n) => n.toLowerCase());

function occasion(seasons, time) {
  const warm = seasons.includes('V') && !seasons.includes('I');
  const cold = seasons.includes('I') && !seasons.includes('V');
  if (time === 'DN') return warm ? 'Versátil: del día a la noche en clima cálido' : 'Versátil: oficina de día y salidas de noche';
  if (time === 'N') return cold ? 'Citas, cenas y noches frescas' : 'Salidas nocturnas y eventos especiales';
  return warm ? 'Uso diario, oficina y días calurosos' : 'Uso diario y reuniones';
}

const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
const existentes = new Set(productos.map((p) => norm(`${p.brand || ''}${p.name}`)));
let nextId = Math.max(1000, ...productos.map((p) => p.id)) + 1;
let added = 0;

for (const [category, items] of lotes) {
  for (const [name, brand, g, accords, top, heart, base, seasons, time] of items) {
    const key = norm(`${brand}${name}`);
    if (existentes.has(key)) continue;
    existentes.add(key);
    const families = FAMILIES.filter(([, re]) => accords.some((a) => re.test(a))).map(([f]) => f);
    productos.push({
      id: nextId++,
      name,
      brand,
      category,
      subcategory: GENDER[g],
      image: IMAGES[name] || null,
      options: OPTIONS,
      description: `${name} de ${brand}: una fragancia de carácter ${accords[0].toLowerCase()} y ${accords[1].toLowerCase()} que abre con ${lista(lower(top))}, revela un corazón de ${lista(lower(heart))} y se asienta sobre ${lista(lower(base))}.`,
      accords,
      notes: { top, heart, base },
      climate: {
        seasons: seasons.split('').map((s) => SEASON[s]),
        time: time.split('').map((t) => (t === 'D' ? 'Día' : 'Noche')),
        occasion: occasion(seasons, time),
      },
      longevity: '8 - 12+ Horas (Excelente fijación)',
      sillage: 'Moderada a Intensa (Deja estela atractiva)',
      aromaFamilies: families.slice(0, 3),
    });
    added++;
  }
}

fs.writeFileSync(file, JSON.stringify(productos, null, 2) + '\n');
console.log(`Agregadas ${added} fragancias. Total: ${productos.length}.`);
