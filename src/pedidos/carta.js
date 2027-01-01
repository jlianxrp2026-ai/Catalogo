// La solicitud contada como carta (para el PDF y el panel)
const lista = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} y ${a.at(-1)}`)
const VIEJAS = { no: '', catalogo: 'ventas por catálogo', redes: 'ventas por redes o WhatsApp' } // solicitudes anteriores al campo escrito

export function cartaDe(s) {
  const experiencia = (VIEJAS[s.experiencia] ?? s.experiencia).replace(/[.\s]+$/, '')
  return [
    `Hola, soy ${s.nombre}, de ${s.zona}, y tengo interés en ser parte del programa de revendedores de World of Mia.`,
    s.redes.length ? `Estoy dispuest@ a compartir en ${lista(s.redes)}.` : '',
    experiencia ? `Sobre mi experiencia: ${experiencia}.` : 'Sería mi primera vez vendiendo.',
    s.mensaje ? `También quiero contarles o preguntarles: ${s.mensaje}` : '',
    'Tengo 18 años o más y leí el reglamento.',
    `Estaré atent@ a cualquier información. Mi número es ${s.telefono}.`,
  ].filter(Boolean)
}
