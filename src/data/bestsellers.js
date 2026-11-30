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
  'Born in Roma Intense Uomo',
  'Yara',
  'Yara Candy',
  'Yara Tous',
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

// Perfumes de la portada que el cliente puede girar (vistas sacadas de su video, con el fondo quitado).
// Para agregar otro: node scripts/video_to_sprite.cjs <video> <nombre> 48 1000 [gris|solido|calido|oscuro] --vistas
// y copia aquí su meta.json. src es la carpeta de las vistas (NN.jpg + NN-m.png).
// mode: 'loop' si el video da la vuelta completa, 'pingpong' si solo gira una parte (va y regresa).
export const HERO_SPRITES = {
  'Phantom Intense': {
    src: '/videos/phantom-intense/',
    mode: 'loop',
    meta: { frames: 48, views: true, frameWidth: 386, frameHeight: 814, fps: 9.43 },
  },
  'Bad Boy': {
    src: '/videos/bad-boy/',
    mode: 'pingpong',
    meta: { frames: 48, views: true, frameWidth: 384, frameHeight: 1000, fps: 9.57 },
  },
  // con video, el Born in Roma ya no usa el frasco 3D que se destapa (HERO_CAPS)
  'Born in Roma Intense Uomo': {
    src: '/videos/born-in-roma-intense/',
    mode: 'pingpong',
    meta: { frames: 48, views: true, frameWidth: 600, frameHeight: 1000, fps: 9.57 },
  },
  Yara: {
    src: '/videos/yara/',
    mode: 'pingpong',
    meta: { frames: 48, views: true, frameWidth: 414, frameHeight: 1000, fps: 11.95 },
  },
  'Yara Candy': {
    src: '/videos/yara-candy/',
    mode: 'loop',
    meta: { frames: 48, views: true, frameWidth: 432, frameHeight: 1000, fps: 11.95 },
  },
  'Yara Tous': {
    src: '/videos/yara-tous/',
    mode: 'pingpong',
    meta: { frames: 48, views: true, frameWidth: 422, frameHeight: 968, fps: 17.14 },
  },
}

export const TOP_ORIGINALES = [
  { name: 'Odyssey Mandarin Sky', size: 'Botella Completa (Original)' },
  { name: 'Nautica Voyage', size: 'Botella Completa (Original)' },
  { name: 'Khamrah', size: 'Botella Completa (Original)' },
]
