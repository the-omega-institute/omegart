import * as T from '../three/three.module.min.js'
import { sculpture } from './geometry.js'

const root = document.documentElement
const host = document.querySelector('#scene')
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

// Each opening view keeps the feature that identifies the work in front of the
// label. The four generated families use the same choice for every member so
// a discovered sequence stays visually comparable while its geometry changes.
const catalogueViews = {
  hopf: { pitch: 1.36, yaw: -0.78, roll: -0.12, zoom: 0.95 },
  'arc-cell': { pitch: -0.62, yaw: 0.79, roll: 0, zoom: 0.92 },
  klein: { pitch: 0.71, yaw: 0.45, roll: -0.21, zoom: 0.96 },
  'golden-breath': { pitch: 0.46, yaw: 0.66, roll: 0.19, zoom: 0.92 },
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

function paint2d(canvas, ctx, model) {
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
    for (const { first, steps } of userData.paths) {
      ctx.strokeStyle = color.fromBufferAttribute(attributes.color, first + (steps >> 1)).getStyle()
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
  if (running && previous) yaw += Math.min(now - previous, 100) * 0.000085
  previous = running ? now : 0
  model.rotation.set(pitch, yaw, model.userData.view.roll)
  model.scale.setScalar(Math.min(1, aspect) * zoom)
  if (renderer) renderer.render(scene, camera)
  else paint2d(canvas, ctx, model)
  if (running) request()
}

function resize() {
  const w = host.clientWidth, h = Math.max(1, host.clientHeight)
  const dpr = Math.min(devicePixelRatio, 2, 1920 / Math.max(w, h))
  aspect = w / h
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
  pitch = model.userData.view.pitch
  yaw = model.userData.view.yaw
  zoom = model.userData.view.zoom
  previous = 0
  request()
}

export function display(work) {
  const next = sculpture(T, work, !renderer)
  if (model) {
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
host.addEventListener('pointerdown', e => {
  if (!e.isPrimary || e.button !== 0) return
  host.setPointerCapture(e.pointerId)
  pointer = e
})
host.addEventListener('pointermove', e => {
  if (pointer?.pointerId !== e.pointerId) return
  rotate((e.clientX - pointer.clientX) * 0.009, (e.clientY - pointer.clientY) * 0.009)
  pointer = e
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
