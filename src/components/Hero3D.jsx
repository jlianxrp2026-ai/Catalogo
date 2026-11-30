import { useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { ContactShadows, Environment, Float, Lightformer, OrbitControls, Sparkles, useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { buildBottleGeometry, buildReliefMap } from '../lib/silhouette'

const HEIGHT = 2.9
const DEPTH = 0.9 // grosor del frasco

// Material de vidrio pulido con relieve sacado de la foto
function glassMaterial(map, relief) {
  return new THREE.MeshPhysicalMaterial({
    map,
    normalMap: relief,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughness: 0.3,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    specularIntensity: 1,
    ior: 1.5,
    envMapIntensity: 0.5,
  })
}

// Recorta una franja horizontal de la foto (para separar tapa y cuerpo)
function cropRows(img, y0, y1) {
  const c = document.createElement('canvas')
  c.width = img.width
  c.height = Math.max(1, Math.round(y1 - y0))
  c.getContext('2d').drawImage(img, 0, y0, img.width, c.height, 0, 0, img.width, c.height)
  return c
}

// Recorta el círculo de la parte de arriba de la tapa desde la otra foto
function cropCircle(img, { cx, cy, r }) {
  const size = 256
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')
  const R = r * img.width
  ctx.drawImage(img, cx * img.width - R, cy * img.height - R, R * 2, R * 2, 0, 0, size, size)
  return c
}

const canvasTexture = (canvas) => {
  const t = new THREE.CanvasTexture(canvas)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

// Animación de entrada común: aparece girando y creciendo
function useEntrance(group) {
  const born = useRef(0)
  useFrame((_, delta) => {
    if (!group.current) return
    born.current = Math.min(1, born.current + delta * 1.4)
    const e = 1 - Math.pow(1 - born.current, 3)
    group.current.scale.setScalar(0.55 + 0.45 * e)
    group.current.rotation.y = (1 - e) * Math.PI * 1.5
  })
}

// Frasco de vidrio de una sola pieza
function GlassBottle({ texture }) {
  const group = useRef()
  useEntrance(group)
  const { geometry } = useMemo(() => buildBottleGeometry(texture.image, { height: HEIGHT, depth: DEPTH }), [texture])
  const relief = useMemo(() => buildReliefMap(texture.image), [texture])
  const material = useMemo(() => glassMaterial(texture, relief), [texture, relief])
  return (
    <group ref={group}>
      <mesh geometry={geometry} material={material} />
    </group>
  )
}

// Frasco con tapa separada: al tocarlo la tapa se levanta, se ve el atomizador y sale la esencia
function CappedBottle({ texture, topTexture, cap, open, onToggle }) {
  const group = useRef()
  const capGroup = useRef()
  const mist = useRef()
  useEntrance(group)

  const parts = useMemo(() => {
    const img = texture.image
    const splitPx = Math.round(cap.split * img.height)
    const capCanvas = cropRows(img, 0, splitPx)
    const bodyCanvas = cropRows(img, splitPx, img.height)
    const capH = HEIGHT * (splitPx / img.height)
    const bodyH = HEIGHT - capH
    const capGeo = buildBottleGeometry(capCanvas, { height: capH, depth: DEPTH * 0.6, center: false }).geometry
    const bodyGeo = buildBottleGeometry(bodyCanvas, { height: bodyH, depth: DEPTH, center: false }).geometry
    const capY = HEIGHT / 2 - capH / 2 // centro de la franja de la tapa
    const bodyY = HEIGHT / 2 - capH - bodyH / 2
    const splitY = HEIGHT / 2 - capH

    const cb = capGeo.boundingBox
    const capW = cb.max.x - cb.min.x
    const capX = (cb.min.x + cb.max.x) / 2
    const capTop = capY + cb.max.y
    const capDepthScale = capW / (cb.max.z - cb.min.z) // tapa redonda: tan profunda como ancha
    // centrar todo el frasco verticalmente
    const minY = bodyY + bodyGeo.boundingBox.min.y
    const offsetY = -(minY + capTop) / 2

    const capTex = canvasTexture(capCanvas)
    const bodyTex = canvasTexture(bodyCanvas)
    return {
      capGeo, bodyGeo, capY, bodyY, splitY, capW, capX, capTop, capDepthScale, offsetY,
      capMat: glassMaterial(capTex, buildReliefMap(capCanvas)),
      bodyMat: glassMaterial(bodyTex, buildReliefMap(bodyCanvas)),
      topMat: topTexture
        ? new THREE.MeshPhysicalMaterial({ map: canvasTexture(cropCircle(topTexture.image, cap.top)), roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05 })
        : new THREE.MeshPhysicalMaterial({ color: '#111', roughness: 0.3, clearcoat: 1 }),
    }
  }, [texture, topTexture, cap])

  const sprayH = (parts.capTop - parts.splitY) * 0.42
  const sprayR = parts.capW * 0.2
  const capPivotY = parts.splitY // la tapa gira desde su base

  // Abrir/cerrar con transición suave
  useFrame((state, delta) => {
    const g = capGroup.current
    if (!g) return
    const k = 1 - Math.pow(0.001, delta)
    const ty = open ? 0.55 : 0
    const tx = open ? parts.capW * 0.9 : 0
    g.position.y = THREE.MathUtils.lerp(g.position.y, capPivotY + ty, k * 0.6)
    g.position.x = THREE.MathUtils.lerp(g.position.x, tx, k * 0.6)
    g.rotation.z = THREE.MathUtils.lerp(g.rotation.z, open ? -0.35 : 0, k * 0.6)
    g.rotation.x = THREE.MathUtils.lerp(g.rotation.x, open ? 0.95 : 0, k * 0.6)
    if (mist.current) mist.current.visible = open && g.position.y > capPivotY + 0.3
  })

  return (
    <group ref={group}>
      <group position-y={parts.offsetY} onClick={(e) => { e.stopPropagation(); onToggle?.() }}
        onPointerOver={() => { document.body.style.cursor = 'pointer' }} onPointerOut={() => { document.body.style.cursor = '' }}>
        {/* cuerpo */}
        <mesh geometry={parts.bodyGeo} material={parts.bodyMat} position-y={parts.bodyY} />

        {/* atomizador (queda escondido bajo la tapa) */}
        <group position={[parts.capX, parts.splitY, 0]}>
          <mesh position-y={sprayH / 2}>
            <cylinderGeometry args={[sprayR, sprayR * 1.1, sprayH, 32]} />
            <meshPhysicalMaterial color="#0b0b0c" roughness={0.25} metalness={0.4} clearcoat={1} />
          </mesh>
          <mesh position={[0, sprayH * 0.72, sprayR * 0.98]} rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[sprayR * 0.18, sprayR * 0.18, 0.01, 16]} />
            <meshBasicMaterial color="#d4d4d8" />
          </mesh>
        </group>

        {/* esencia que sale del atomizador */}
        <group ref={mist} visible={false} position={[parts.capX, parts.splitY + sprayH * 0.72, 0.25]}>
          <Sparkles count={45} scale={[0.5, 0.35, 0.6]} position={[0, 0.05, 0.25]} size={4} speed={1.6} color="#ffffff" opacity={0.85} noise={1.5} />
        </group>

        {/* tapa: pivota desde su base */}
        <group ref={capGroup} position-y={capPivotY}>
          <group scale={[1, 1, parts.capDepthScale]}>
            <mesh geometry={parts.capGeo} material={parts.capMat} position-y={parts.capY - capPivotY} />
          </group>
          {/* parte de arriba de la tapa con el logo (foto de la tapa destapada) */}
          <mesh position={[parts.capX, parts.capTop - capPivotY - 0.015, 0]} rotation-x={-Math.PI / 2} material={parts.topMat}>
            <circleGeometry args={[parts.capW * 0.46, 48]} />
          </mesh>
        </group>
      </group>
    </group>
  )
}

function Stage({ items, index, capOpen, onToggleCap }) {
  const srcs = useMemo(() => {
    const s = new Set()
    items.forEach((it) => { if (it.sprite) return; s.add(it.image); if (it.cap?.top) s.add(it.cap.top.src) })
    return [...s]
  }, [items])
  const textures = useTexture(srcs)
  textures.forEach((t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8 })
  const tex = (src) => textures[srcs.indexOf(src)]
  const item = items[index % items.length]
  if (item.sprite) return null // se muestra con su video (SpriteSpinner) encima del lienzo
  if (item.cap) {
    return (
      <CappedBottle key={index} texture={tex(item.image)} topTexture={item.cap.top ? tex(item.cap.top.src) : null}
        cap={item.cap} open={capOpen} onToggle={onToggleCap} />
    )
  }
  return <GlassBottle key={index} texture={tex(item.image)} />
}

export default function Hero3D({ items, index = 0, onInteract, capOpen = false, onToggleCap }) {
  if (!items?.length) return null
  return (
    <Canvas className="hero-canvas" camera={{ position: [0, 0.15, 6.6], fov: 36 }} dpr={[1, 2]} gl={{ antialias: true, alpha: true, toneMapping: THREE.NoToneMapping }}>
      <ambientLight intensity={1.35} />
      <directionalLight position={[2.5, 3, 5]} intensity={0.9} />
      <directionalLight position={[-3, 1, -4]} intensity={0.9} />
      <Float speed={1.2} rotationIntensity={0} floatIntensity={0.5}>
        <Stage items={items} index={index} capOpen={capOpen} onToggleCap={onToggleCap} />
      </Float>
      <ContactShadows position={[0, -HEIGHT / 2 - 0.2, 0]} opacity={0.75} scale={6} blur={2.4} far={3} color="#000000" />
      <Sparkles count={50} scale={[7, 5, 4]} size={2} speed={0.3} color="#ffffff" opacity={0.5} />
      {/* Estudio de luz: franjas verticales que dibujan los reflejos del vidrio */}
      <Environment resolution={512}>
        <Lightformer form="rect" intensity={4} position={[-2.2, 0, 4]} scale={[0.5, 8, 1]} />
        <Lightformer form="rect" intensity={2.5} position={[2.6, 0, 4]} scale={[0.25, 8, 1]} />
        <Lightformer form="rect" intensity={1.5} position={[0, 4, 2]} rotation-x={Math.PI / 2} scale={[6, 2, 1]} />
        <Lightformer form="rect" intensity={2} position={[0, 0, -5]} scale={[6, 6, 1]} />
      </Environment>
      {/* Arrastrar con el mouse o el dedo para girar; gira solo cuando nadie lo toca */}
      <OrbitControls
        enableZoom={false}
        enablePan={false}
        autoRotate={!capOpen}
        autoRotateSpeed={1.6}
        enableDamping
        dampingFactor={0.08}
        rotateSpeed={0.8}
        minPolarAngle={Math.PI / 2 - 0.35}
        maxPolarAngle={Math.PI / 2 + 0.2}
        onStart={() => onInteract?.(true)}
        onEnd={() => onInteract?.(false)}
      />
    </Canvas>
  )
}
