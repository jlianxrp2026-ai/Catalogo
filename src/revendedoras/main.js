// Página /revendedoras: el texto está en revendedoras/index.html (así lo leen los buscadores); aquí solo el formulario
import './revendedoras.css'
import { guardarRef, leerRef } from '../lib/referido'

guardarRef()
const $ = (s) => document.querySelector(s)
const form = $('#rv-form')
const error = $('.rv-error')
const boton = form.querySelector('button')

const mostrarError = (texto, campo) => {
  error.textContent = texto
  error.hidden = false
  campo?.setAttribute('aria-invalid', 'true')
  campo?.focus()
}

form.addEventListener('input', (e) => e.target.removeAttribute('aria-invalid'))
form.addEventListener('submit', async (e) => {
  e.preventDefault()
  error.hidden = true
  const f = form.elements
  if (f.nombre.value.trim().length < 3) return mostrarError('Escribe tu nombre y apellido.', f.nombre)
  const digitos = f.telefono.value.replace(/\D/g, '').length
  if (digitos < 8 || digitos > 15) return mostrarError('Revisa tu número de WhatsApp: debe tener 8 dígitos.', f.telefono)
  if (f.zona.value.trim().length < 3) return mostrarError('Escribe tu municipio y departamento.', f.zona)
  if (!f.mayor.checked) return mostrarError('Para participar debes tener 18 años o más.', f.mayor)
  if (!f.acepta.checked) return mostrarError('Lee el reglamento y marca que estás de acuerdo.', f.acepta)
  boton.disabled = true
  boton.textContent = 'Enviando…'
  try {
    const datos = new FormData(form)
    const res = await fetch('/api/revendedoras', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...Object.fromEntries(datos), redes: datos.getAll('redes'), mayor: true, acepta: true, ref: leerRef() }),
    })
    const data = await res.json().catch(() => null)
    // Si falla el servidor y no nuestra función, `error` no es un texto: se muestra el aviso general
    if (!res.ok || !data?.ok) throw new Error(typeof data?.error === 'string' ? data.error : '')
    form.hidden = true
    $('#rv-listo').hidden = false
    $('#rv-listo').focus()
  } catch (err) {
    const conocido = !(err instanceof TypeError) && err.message
    mostrarError(conocido || 'No se pudo enviar. Tus datos siguen aquí: intenta de nuevo o mándalos por WhatsApp.')
    if (!conocido) {
      const a = document.createElement('a')
      a.href = `https://wa.me/50231158711?text=${encodeURIComponent(`Hola, quiero ser revendedora.\nNombre: ${f.nombre.value}\nWhatsApp: ${f.telefono.value}\nLugar: ${f.zona.value}`)}`
      a.target = '_blank'
      a.rel = 'noopener noreferrer'
      a.textContent = 'Mandar por WhatsApp'
      error.append(' ', a)
    }
  }
  boton.disabled = false
  boton.textContent = 'Enviar mi solicitud'
})

$('#rv-compartir').addEventListener('click', async () => {
  const url = `${window.location.origin}/revendedoras`
  try {
    if (navigator.share) return await navigator.share({ title: 'Quiero ser revendedora · World of Mia', url })
    await navigator.clipboard.writeText(url)
    $('#rv-aviso').textContent = 'Link copiado. Pégalo en WhatsApp.'
  } catch (err) { if (err.name !== 'AbortError') window.prompt('Copia el link:', url) }
})
