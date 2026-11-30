// ============================================================
// MÁS VENDIDOS — edita el orden o los perfumes de cada ranking.
// `name` debe coincidir con el nombre del perfume en productos.json.
// `size` es la presentación que aparece seleccionada por defecto.
// ============================================================
export const TOP_GENERICOS = [
  { name: 'Born in Roma Intense Uomo', size: '60 ML (Genérico)' },
  { name: 'Erba Pura', size: '60 ML (Genérico)' },
  { name: 'Odyssey Mandarin Sky', size: '60 ML (Genérico)' },
]

// Perfumes que giran en el carrusel 3D de la portada (el primero aparece al frente)
export const HERO_ROTATION = [
  'Phantom Intense',
  'Bad Boy',
  // Para volver a mostrar los frascos 3D, agrégalos aquí, por ejemplo:
  // 'Born in Roma Intense Uomo', 'Nautica Voyage', 'Odyssey Mandarin Sky', 'Khamrah', 'Erba Pura',
]

// Perfumes de la portada que se pueden destapar al tocarlos.
// `split`: altura (0-1 desde arriba de la foto) donde termina la tapa.
// `top`: foto donde se ve la parte de arriba de la tapa (centro y radio del círculo, 0-1).
export const HERO_CAPS = {
  'Born in Roma Intense Uomo': {
    split: 348 / 1200,
    top: { src: '/images/disenador/valentino_born_in_roma_intense_destapado.jpg', cx: 483.5 / 736, cy: 153.5 / 736, r: 58 / 736 },
  },
}

// Perfumes de la portada que se muestran con su video girando (fondo quitado).
// Para agregar otro: node scripts/video_to_sprite.cjs <video> <nombre> y copia aquí su meta.json.
// mode: 'loop' si el video da la vuelta completa, 'pingpong' si solo gira una parte (va y regresa).
export const HERO_SPRITES = {
  'Phantom Intense': {
    src: '/videos/phantom-intense/sprite.webp',
    mode: 'loop',
    meta: { frames: 95, cols: 10, rows: 10, frameWidth: 228, frameHeight: 480, fps: 18.87 },
  },
  'Bad Boy': {
    src: '/videos/bad-boy/sprite.webp',
    mode: 'pingpong',
    meta: { frames: 96, cols: 10, rows: 10, frameWidth: 184, frameHeight: 480, fps: 19.15 },
  },
}

export const TOP_ORIGINALES = [
  { name: 'Odyssey Mandarin Sky', size: 'Botella Completa (Original)' },
  { name: 'Nautica Voyage', size: 'Botella Completa (Original)' },
  { name: 'Khamrah', size: 'Botella Completa (Original)' },
]
