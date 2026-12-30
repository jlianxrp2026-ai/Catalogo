// Enlace entre WORLD OF MIA (esta PC) y la página web. Va en la carpeta "enlace-web", dentro de la del sistema.
// Cada minuto manda existencias y precios de los perfumes y crea las facturas de los pedidos web entregados,
// con la misma función de ventas del sistema. No cambia ningún archivo del sistema.
//   node enlace.mjs --configurar   conecta esta PC: muestra un código que se acepta en el panel (y hace un respaldo)
//   node enlace.mjs                se queda trabajando
//   node enlace.mjs --una-vez      hace una sola vuelta
import { createHash, randomBytes } from 'node:crypto'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const DIR = path.dirname(fileURLToPath(import.meta.url))
const SERVER = process.env.WOM_SERVER || path.join(DIR, '..', 'server')
const CONFIG = process.env.ENLACE_CONFIG || path.join(DIR, 'config.json')
const LOG = path.join(path.dirname(CONFIG), 'enlace.log')
const PAGINA = process.env.ENLACE_URL || 'https://worldofmiagt.com'
const CADA = 60_000
const PUERTO = 5199 // solo para que no haya dos enlaces trabajando a la vez
const CATEGORIA = 'perfumes'

function log(msg) {
  const linea = `${new Date().toLocaleString('sv-SE')} ${msg}`
  console.log(linea)
  try {
    if (fs.existsSync(LOG) && fs.statSync(LOG).size > 1_000_000) fs.renameSync(LOG, `${LOG}.anterior`)
    fs.appendFileSync(LOG, `${linea}\n`)
  } catch { /* sin registro */ }
}
const salir = (msg) => { log(msg); process.exit(1) }

// La base de datos se daña si se escribe por la red: solo en la PC donde está guardada
if (/^(\\\\|\/\/)/.test(fs.realpathSync.native(SERVER))) salir('Esta carpeta está en otra PC. Enciende el enlace en la PC del sistema.')

const importar = (f) => import(pathToFileURL(path.join(SERVER, f)).href)
const { default: db } = await importar('db.js')

if (process.argv.includes('--configurar')) {
  // La clave se crea aquí y nadie la ve: a la página solo va su huella, y vale hasta que se acepta en el panel
  const clave = randomBytes(24).toString('base64url')
  const huella = createHash('sha256').update(clave).digest('hex')
  const codigo = String(parseInt(huella.slice(0, 12), 16) % 1_000_000).padStart(6, '0')
  console.log(`\n   CODIGO:  ${codigo.slice(0, 3)} ${codigo.slice(3)}\n\n1. Abre worldofmiagt.com/pedidos y toca Sistema.\n2. Si sale este mismo codigo, toca Aceptar.\n\nEsperando... no cierres esta ventana.\n`)
  const limite = Date.now() + 10 * 60_000
  let aviso = ''
  for (;;) {
    const d = await fetch(`${PAGINA}/api/sistema`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ vincular: huella }), signal: AbortSignal.timeout(15_000),
    }).then((r) => r.json()).catch(() => ({ error: 'Sin conexión con la página' }))
    if (d.aceptada) break
    if (d.error && d.error !== aviso) console.log(`${d.error}. Se sigue intentando...`)
    aviso = d.error
    if (Date.now() > limite) salir('Se acabó el tiempo. Abre Configurar_ENLACE_WEB otra vez.')
    await new Promise((r) => setTimeout(r, 4000))
  }
  const { crearRespaldo } = await importar('backup.js')
  log(`Respaldo hecho: ${crearRespaldo('antes-de-enlace-web')}`)
  fs.writeFileSync(CONFIG, JSON.stringify({ url: PAGINA, clave, pc: os.hostname() }, null, 2))
  log('Listo: esta PC ya está conectada.')
  await new Promise((r) => setTimeout(r, 800)) // en Windows, Node falla si se cierra con la conexión recién usada
  process.exit(0)
}

let config = null
try { config = JSON.parse(fs.readFileSync(CONFIG, 'utf8')) } catch { salir('Falta configurar: abre Configurar_ENLACE_WEB.bat') }
if (config.pc !== os.hostname()) salir('Este enlace se configuró en otra PC.')

const { default: ventas } = await importar('routes/ventas.js')
const crearVenta = ventas.stack.find((l) => l.route?.path === '/' && l.route.methods.post)?.route.stack.at(-1).handle
if (!crearVenta) salir('No encuentro la función de ventas del sistema (¿se actualizó?). No se hace nada.')

const categoria = db.prepare('SELECT id FROM categorias WHERE lower(nombre) = ?').get(CATEGORIA)?.id
const sucursal = db.prepare('SELECT id FROM puntos_venta ORDER BY id').all()
if (!categoria || sucursal.length !== 1) salir('Se esperaba la categoría "Perfumes" y una sola sucursal. No se hace nada.')
const punto_venta_id = sucursal[0].id

const leerProductos = () => db.prepare(`
  SELECT p.id, p.nombre, p.precio_venta AS precio, COALESCE(i.stock, 0) AS stock
  FROM productos p LEFT JOIN inventario i ON i.producto_id = p.id AND i.punto_venta_id = ?
  WHERE p.categoria_id = ? AND p.activo = 1 ORDER BY p.id
`).all(punto_venta_id, categoria)

// Últimas facturas de pedidos web: van en cada vuelta, así la página se entera aunque se haya ido el internet
const facturasWeb = () => db.prepare("SELECT numero_factura, notas FROM ventas WHERE notas LIKE '[WEB:%' ORDER BY id DESC LIMIT 60").all()
  .map((v) => ({ pedido: /^\[WEB:([^\]]+)\]/.exec(v.notas)?.[1], factura: v.numero_factura }))

function facturar(f) {
  const marca = `[WEB:${f.pedido}]`
  const existente = db.prepare('SELECT numero_factura FROM ventas WHERE instr(notas, ?) > 0').get(marca)
  if (existente) return { pedido: f.pedido, factura: existente.numero_factura }
  try {
    let venta = null
    const res = { status() { return this }, json(d) { venta = d; return this } }
    crearVenta({
      body: { punto_venta_id, metodo_pago: f.metodo_pago, descuento: f.descuento, items: f.items, notas: `${marca} ${f.notas}` },
      user: { id: null, nombre: 'Página web', rol: 'VENDEDOR' },
    }, res)
    log(`Factura ${venta.numero_factura} por Q${venta.total}`)
    return { pedido: f.pedido, factura: venta.numero_factura }
  } catch (err) {
    log(`No se pudo facturar un pedido: ${err.message}`)
    return { pedido: f.pedido, error: err.status ? err.message : 'Error en el sistema de la tienda' }
  }
}

async function enviar(errores = []) {
  const r = await fetch(`${config.url}/api/sistema`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-clave-sistema': config.clave },
    body: JSON.stringify({ productos: leerProductos(), facturas: [...facturasWeb(), ...errores] }),
    signal: AbortSignal.timeout(20_000),
  })
  const d = await r.json().catch(() => ({}))
  if (r.status === 401) claveMala = config.clave
  if (!r.ok) throw new Error(r.status === 401 ? 'La página no reconoce esta PC: abre Configurar_ENLACE_WEB y acéptala en el panel.' : d.error || `La página respondió ${r.status}`)
  return d
}

let ultimo = null
let claveMala = null // no se insiste con una clave rechazada: la página bloquea tras varios intentos
async function vuelta() {
  // Si se configuró otra clave, se toma sin reiniciar
  try { config = JSON.parse(fs.readFileSync(CONFIG, 'utf8')) } catch { /* se está guardando: sigue la anterior */ }
  if (config.clave === claveMala) return
  try {
    const { facturar: pendientes = [] } = await enviar()
    if (pendientes.length) await enviar(pendientes.map(facturar).filter((f) => f.error))
    if (ultimo !== 'ok') log('Conectado con la página.')
    ultimo = 'ok'
  } catch (err) {
    const msg = err.name === 'TimeoutError' || err.message === 'fetch failed' ? 'Sin conexión con la página; se reintenta solo.' : err.message
    if (ultimo !== msg) log(msg)
    ultimo = msg
  }
}

if (process.argv.includes('--una-vez')) {
  await vuelta()
  setTimeout(() => process.exit(0), 300)
} else {
  const candado = net.createServer()
  candado.once('error', () => salir('El enlace ya estaba encendido.'))
  candado.listen(PUERTO, '127.0.0.1', async () => {
    for (;;) {
      await vuelta()
      await new Promise((r) => setTimeout(r, CADA))
    }
  })
}
