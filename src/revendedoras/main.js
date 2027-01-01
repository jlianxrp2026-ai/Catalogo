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
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error)
    form.hidden = true
    $('#rv-listo').hidden = false
    $('#rv-listo').focus()
  } catch (err) {
    mostrarError(err instanceof TypeError || !err.message ? 'No se pudo enviar. Intenta de nuevo o escríbenos al 3115-8711.' : err.message)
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
