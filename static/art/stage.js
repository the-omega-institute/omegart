import * as T from '../three/three.module.min.js'
import { sculpture } from './geometry.js'

const root = document.documentElement
const host = document.querySelector('#scene')
const water = document.querySelector('#water')
const ripples = water.getContext('2d')
const sample = document.createElement('canvas')
const image = sample.getContext('2d')
let canvas = host.querySelector('canvas')
const scene = new T.Scene()
const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 12)
camera.position.z = 6
camera.updateMatrixWorld()
const key = new T.DirectionalLight(0xffeedb, 3.45)
key.position.set(-3, 4, 3)
scene.add(key, new T.HemisphereLight(0xc4deff, 0x735275, 1.55))
let model, renderer, ctx, pointer, animation, previous
let pitch, yaw, zoom, aspect
export const motion = matchMedia('(prefers-reduced-motion: reduce)')
export let paused = motion.matches
export let isolated = false

// Sample the near edge of the current frame before WebGL discards it.
// The offsets depend only on the row, so pausing also freezes the water.
function reflect() {
  const { width, height } = sample
  const floor = root.classList.contains('down')
  image.clearRect(0, 0, width, height)
  image.drawImage(canvas, 0, 0, width, height)
  ripples.clearRect(0, 0, width, height)
  for (let j = 0; j < height; j++) {
    const distance = floor ? j / height : 1 - j / height
    const wave = 0.35 * Math.sin(j * 0.72) + 0.3 * Math.cos(j * 5.42) + 0.8 * Math.sin(j * j * 17.38)
    const x = wave * width * (0.002 + distance * 0.04)
    const y = (floor ? 1 - distance * 0.65 : distance * 0.65) * height + wave * (1 + distance * 5)
    ripples.globalAlpha = (0.7 + 0.24 * Math.sin(j * 31.94)) * (1 - 0.48 * distance)
    ripples.drawImage(sample, 0, T.MathUtils.clamp(Math.floor(y), 0, height - 2), width, 2, x, j, width, 1)
  }
}

export function flip() {
  const floor = root.classList.toggle('down')
  request()
  return !floor
}

// Build tubes only when first needed. Sample the same centreline vertices as
// the Canvas projection, with depth testing to show which circle crosses first.
function makeFibres() {
  const { geometry } = model.children.find(part => part.geometry.userData.paths)
  return geometry.userData.paths.filter(path => path.highlight).map(({ first, steps, highlight }) => {
    const points = Array.from({ length: steps }, (_, i) =>
      new T.Vector3().fromBufferAttribute(geometry.attributes.position, first + i))
    const curve = new T.CatmullRomCurve3(points, true)
    const material = new T.MeshStandardMaterial({ color: highlight, emissive: highlight,
      emissiveIntensity: 0.3, roughness: 0.34 })
    return new T.Mesh(new T.TubeGeometry(curve, steps, 0.0048, 8, true), material)
  })
}

export function isolate(value) {
  if (isolated === value) return
  isolated = value
  root.classList.toggle('thin', isolated)
  if (renderer) {
    if (!model.userData.fibres) {
      model.userData.original = model.children.filter(part => part.visible)
      model.userData.fibres = makeFibres()
      model.add(...model.userData.fibres)
    }
    for (const part of model.userData.original) part.visible = !isolated
    for (const fibre of model.userData.fibres) fibre.visible = isolated
  }
  request()
}

// Each opening view keeps the feature that identifies the work in front of the
// label. The four generated families use the same choice for every member so
// a discovered sequence stays visually comparable while its geometry changes.
const catalogueViews = {
  hopf: { pitch: 1.47, yaw: 1.248, roll: -0.35, zoom: 0.98 },
  'arc-cell': { pitch: -0.62, yaw: 0.79, roll: 0, zoom: 0.92 },
  klein: { pitch: 0.71, yaw: 0.45, roll: -0.21, zoom: 0.96 },
  'golden-breath': { pitch: 0.46, yaw: 0.66, roll: 0.19, zoom: 0.92 },
  'pascal-sail': { pitch: -0.24, yaw: 0.32, roll: -0.06, zoom: 0.98 },
  'fibonacci-bloom': { pitch: 0.35, yaw: -0.12, roll: -0.16, zoom: 0.81 },
  'chebyshev-weave': { pitch: 0.06, yaw: 0.11, roll: 0.08, zoom: 0.97 },
  direction: { pitch: 0.67, yaw: 0.28, roll: 0.21, zoom: 0.94 },
  research: { pitch: 0.55, yaw: 0, roll: 0, zoom: 0.9 },
  books: { pitch: 0.52, yaw: 0.62, roll: 0, zoom: 0.9 },
  studio: { pitch: 0.4, yaw: -0.8, roll: 0, zoom: 0.94 },
  verification: { pitch: 1.24, yaw: 0.36, roll: -0.2, zoom: 0.94 },
  outreach: { pitch: 0.92, yaw: 0.28, roll: -0.2, zoom: 0.94 },
  publication: { pitch: 0.35, yaw: -0.15, roll: -0.06, zoom: 0.9 },
  review: { pitch: 0.96, yaw: 0.37, roll: 0.24, zoom: 0.94 },
  'form-mobius': { pitch: 0.81, yaw: -0.62, roll: -0.15, zoom: 0.95 },
  'form-plane': { pitch: 0.81, yaw: -0.15, roll: -0.17, zoom: 0.9 },
  'form-klein': { pitch: 0.93, yaw: -0.63, roll: 0.17, zoom: 0.92 },
  'form-hopf': { pitch: 0.92, yaw: 0.26, roll: -0.23, zoom: 0.92 },
}

const familyViews = [
  { pitch: 0.72, yaw: -0.58, roll: -0.12, zoom: 0.95 },
  { pitch: 0.44, yaw: -0.7, roll: 0.12, zoom: 0.92 },
  { pitch: 0.86, yaw: 0.35, roll: -0.16, zoom: 0.94 },
  { pitch: 0.82, yaw: -0.28, roll: 0.12, zoom: 0.92 },
]

function viewFor(work) {
  return catalogueViews[work.id] ?? familyViews[work.familyIndex]
}

function paint2d(canvas, ctx, model, pairOnly = false) {
  const half = canvas.height / 2
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.lineWidth = 0.85
  const pos = new T.Vector3(), color = new T.Color()
  model.updateMatrix()
  for (const part of model.children) {
    if (!part.isLineSegments) continue
    const { attributes, userData } = part.geometry
    function vertex(i) {
      pos.fromBufferAttribute(attributes.position, i).applyMatrix4(model.matrix)
      return [canvas.width / 2 + half * pos.x, half * (1 - pos.y)]
    }
    if (!userData.paths) {
      ctx.strokeStyle = part.material.color.getStyle()
      ctx.beginPath()
      for (let i = 0; i < attributes.position.count; i += 2) {
        ctx.moveTo(...vertex(i))
        ctx.lineTo(...vertex(i + 1))
      }
      ctx.stroke()
      continue
    }
    for (const { first, steps, highlight } of userData.paths) {
      if (pairOnly && !highlight) continue
      if (pairOnly) ctx.lineWidth = Math.max(2, half * 0.008)
      ctx.strokeStyle = pairOnly ? color.setHex(highlight).getStyle()
        : color.fromBufferAttribute(attributes.color, first + (steps >> 1)).getStyle()
      ctx.beginPath()
      ctx.moveTo(...vertex(first))
      const stride = Math.max(1, Math.floor(steps / Math.min(100, half)))
      for (let j = stride; j < steps; j += stride) ctx.lineTo(...vertex(first + j))
      ctx.lineTo(...vertex(first + steps))
      ctx.stroke()
    }
  }
}

function release(group) {
  for (const part of group.children) {
    part.geometry.dispose()
    part.material.dispose()
    // Occluded threads share the parent geometry and own their material.
    for (const pass of part.children) pass.material.dispose()
  }
}

// Reuse the fallback projection. Only the small raster survives each preview.
const previews = new Map()
export function thumbnail(work) {
  const tile = document.createElement('canvas')
  tile.width = 256
  tile.height = 192
  tile.setAttribute('aria-hidden', 'true')
  const context = tile.getContext('2d')
  if (previews.has(work.id)) {
    context.drawImage(previews.get(work.id), 0, 0)
  } else {
    const group = sculpture(T, work, true)
    const view = viewFor(work)
    group.rotation.set(view.pitch, view.yaw, view.roll)
    group.scale.setScalar(view.zoom)
    paint2d(tile, context, group)
    release(group)
    if (previews.size >= 48) previews.delete(previews.keys().next().value)
    previews.set(work.id, tile)
  }
  return tile
}

function request() {
  if (!animation && !document.hidden) animation = requestAnimationFrame(frame)
}

function frame(now) {
  animation = 0
  if (!model) return
  const running = !paused && !pointer && !document.querySelector('dialog[open]')
  if (running && previous) yaw -= Math.min(now - previous, 100) * 0.00005
  previous = running ? now : 0
  model.rotation.set(pitch, yaw, model.userData.view.roll)
  model.scale.setScalar(Math.min(1, aspect) * zoom)
  if (renderer) renderer.render(scene, camera)
  else paint2d(canvas, ctx, model, isolated)
  reflect()
  if (running) request()
}

function resize() {
  const w = host.clientWidth, h = Math.max(1, host.clientHeight)
  // WebGL lines are one drawing-buffer pixel wide. Keep their density close
  // to the 2x mobile view, including on high-density desktop screens.
  const side = Math.max(w, h)
  const dpr = Math.min(renderer ? Math.max(1, 840 / side) : devicePixelRatio, 2, 1920 / side)
  aspect = w / h
  water.width = sample.width = Math.min(540, w)
  water.height = sample.height = Math.max(2, Math.min(176, Math.floor(h / 3)))
  camera.left = -aspect
  camera.right = aspect
  camera.updateProjectionMatrix()
  if (renderer) renderer.setSize(w * dpr, h * dpr, false)
  else {
    canvas.width = w * dpr
    canvas.height = h * dpr
  }
  request()
}

function fallback() {
  renderer?.dispose()
  renderer = null
  const replacement = canvas.cloneNode()
  canvas.replaceWith(replacement)
  canvas = replacement
  ctx = canvas.getContext('2d')
  root.dataset.renderer = 'canvas'
  pointer = null
  resize()
}

const gl = canvas.getContext('webgl2', { antialias: true, alpha: true })
if (gl) {
  try {
    renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true })
    root.dataset.renderer = 'webgl'
    canvas.addEventListener('webglcontextlost', fallback, { once: true })
  } catch {
    fallback()
  }
} else fallback()
new ResizeObserver(resize).observe(host)
document.addEventListener('visibilitychange', () => {
  previous = 0
  if (document.hidden) {
    cancelAnimationFrame(animation)
    animation = 0
  } else request()
})
for (const dialog of document.querySelectorAll('dialog')) dialog.addEventListener('close', request)

export function reset() {
  isolate(false)
  pitch = model.userData.view.pitch
  yaw = model.userData.view.yaw
  zoom = model.userData.view.zoom
  previous = 0
  request()
}

export function display(work) {
  const next = sculpture(T, work, !renderer)
  if (model) {
    isolate(false)
    scene.remove(model)
    release(model)
  }
  model = next
  model.userData.view = viewFor(work)
  scene.add(model)
  root.dataset.work = work.id
  reset()
}

export function pause(value) {
  paused = value
  previous = 0
  request()
}

export function magnify(by) {
  zoom = T.MathUtils.clamp(zoom * by, 0.5, 3)
  request()
}

function rotate(x, y) {
  yaw += x
  pitch += y
  request()
}
let tapping
host.addEventListener('pointerdown', e => {
  if (!e.isPrimary || e.button !== 0) return
  host.setPointerCapture(e.pointerId)
  pointer = e
  tapping = true
})
host.addEventListener('pointermove', e => {
  if (pointer?.pointerId !== e.pointerId) return
  if (tapping && Math.hypot(e.clientX - pointer.clientX, e.clientY - pointer.clientY) < 5) return
  tapping = false
  rotate((e.clientX - pointer.clientX) * 0.009, (e.clientY - pointer.clientY) * 0.009)
  pointer = e
})
host.addEventListener('pointerup', e => {
  if (tapping && pointer?.pointerId === e.pointerId && root.dataset.work === 'hopf') {
    document.getElementById('threads').click()
  }
})
host.addEventListener('lostpointercapture', () => {
  pointer = null
  request()
})
host.addEventListener('wheel', e => {
  if (e.ctrlKey) return
  e.preventDefault()
  magnify(Math.exp(-e.deltaY * 0.001))
}, { passive: false })
host.addEventListener('keydown', e => {
  if (!e.key.startsWith('Arrow')) return
  e.preventDefault()
  e.stopPropagation()
  rotate(({ ArrowLeft: -0.2, ArrowRight: 0.2 })[e.key] || 0,
    ({ ArrowUp: -0.2, ArrowDown: 0.2 })[e.key] || 0)
})
resize()
