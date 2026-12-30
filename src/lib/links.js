// Link propio de cada perfume: /perfume/khamrah-57 (el número final es el id, así el link sigue sirviendo si cambia el nombre)
const slug = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
export const perfumePath = (p) => `/perfume/${slug(p.name)}-${p.id}`
export const idFromPath = (path) => Number(/^\/perfume\/(?:.*-)?(\d+)\/?$/.exec(path)?.[1]) || null
