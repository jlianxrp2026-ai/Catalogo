// ============================================================
// PRECIOS DE BOTELLA COMPLETA (ORIGINAL), en quetzales.
// El nombre debe coincidir exactamente con el de productos.json.
// Los perfumes que no estén aquí siguen como "Cotizar en tienda".
// ============================================================
export const PRECIOS_ORIGINAL = {
  // Árabes
  '9 AM': 560,
  '9 PM': 560,
  '9 AM Dive': 500,
  '9 PM Rebel': 650,
  'Odyssey Aqua': 550,
  'Odyssey Artisto': 575,
  'Asad Zanzibar': 450,
  Asad: 475,
  "Bade'e Al Oud For Glory": 550,
  "Bade'e Al Oud Noble Blush": 450,
  Bourbon: 550,
  'Club de Nuit Iconic': 500,
  'Club de Nuit Intense Man': 550,
  'Club de Nuit Limited Edition': 750,
  'Club de Nuit Urban Man': 550,
  'Fakhar Platin': 475,
  'Fakhar Black': 475,
  'Hawas Ice': 675,
  'Hawas For Him': 550,
  Khamrah: 500,
  'Khamrah Qahwa': 500,
  Limoni: 500,
  'Odyssey Mandarin Sky': 530,
  'Odyssey Mandarin Sky Elixir': 550,
  'Odyssey Homme White Edition': 500,
  'Odyssey Spectra': 500,
  'Odyssey Mega': 420,
  Yara: 450,
  'Yara Candy': 450,
  'Yara Tous': 400,
  'Yara Moi': 450,

  // Diseñador
  'Nautica Voyage': 250,
}

const ORIGINAL = 'Botella Completa (Original)'

// Devuelve el catálogo con los precios de arriba aplicados a la opción de botella original
export function aplicarPrecios(productos) {
  return productos.map((p) => {
    const precio = PRECIOS_ORIGINAL[p.name]
    if (precio === undefined) return p
    return { ...p, options: p.options.map((o) => (o.size === ORIGINAL ? { ...o, price: precio } : o)) }
  })
}
