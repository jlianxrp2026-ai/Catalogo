// PDF de una solicitud de revendedora, escrito como carta. Se arma en el teléfono o PC con los datos guardados.
import { jsPDF } from 'jspdf'
import { cartaDe } from './carta'

// La letra del PDF no tiene emojis: se quitan para que no salgan signos raros
const limpio = (t) => String(t).replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[–—]/g, '-').replace(/…/g, '...').replace(/[^\n\x20-\x7e\xa1-\xff]/g, '').replace(/ {2,}/g, ' ').replace(/ +([,.])/g, '$1')

export function crearPDF(s) {
  const doc = new jsPDF({ unit: 'mm', format: 'letter' })
  const X = 25
  const ANCHO = 166
  const ALTO = 279
  let y = 28
  const escribir = (texto, { size = 12, bold = false, gris = false, salto = 6 } = {}) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size).setTextColor(gris ? 95 : 20)
    for (const fila of doc.splitTextToSize(limpio(texto), ANCHO)) {
      if (y > ALTO - 25) { doc.addPage(); y = 28 }
      doc.text(fila, X, y)
      y += size * 0.55
    }
    y += salto
  }
  const fecha = new Date(s.at).toLocaleString('es-GT', { timeZone: 'America/Guatemala', dateStyle: 'long', timeStyle: 'short' })
  doc.setProperties({ title: limpio(`Solicitud de ${s.nombre}`), author: 'World of Mia' })
  escribir('World of Mia', { size: 11, gris: true, salto: 2 })
  escribir('Solicitud para ser revendedora', { size: 20, bold: true, salto: 1 })
  escribir(`Recibida el ${fecha}`, { size: 10, gris: true, salto: 4 })
  doc.setDrawColor(190).line(X, y, X + ANCHO, y)
  y += 12
  for (const parrafo of cartaDe(s)) escribir(parrafo)
  y += 4
  escribir(s.nombre, { bold: true, salto: 1 })
  escribir(`WhatsApp: ${s.telefono}`, { salto: 1 })
  escribir(s.zona, { salto: 8 })
  escribir(['Enviada desde worldofmiagt.com/revendedoras', `Reglamento leído: versión ${s.reglamento}`, s.ref && `Invitada con el código ${s.ref}`, s.codigo && `Código asignado: ${s.codigo}`].filter(Boolean).join('\n'), { size: 9, gris: true })
  const nombre = s.nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase()
  return new File([doc.output('blob')], `solicitud-${nombre || 'revendedora'}.pdf`, { type: 'application/pdf' })
}
