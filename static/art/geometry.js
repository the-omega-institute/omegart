import { live } from './live.js'

const { sin, cos, PI } = Math
const tau = 2 * PI
const phi = (1 + Math.sqrt(5)) / 2

// A glint follows the direction of a sampled thread. Screen blending lets
// several dim threads build up light without clipping their crossings to white.
function threadMaterial(T, behind = false) {
  return new T.ShaderMaterial({
    lights: true, vertexColors: true, transparent: true, depthWrite: false,
    depthFunc: behind ? T.GreaterDepth : T.LessEqualDepth,
    blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcColorFactor,
    blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor,
    uniforms: T.UniformsUtils.merge([T.UniformsLib.lights, {
      transmission: { value: behind ? .093 : 1 },
    }]),
    vertexShader: `
      #include <common>
      #include <lights_pars_begin>
      attribute vec3 strand;
      attribute float fibre;
      varying vec3 radiance;
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        vec3 point = (modelMatrix * vec4(position, 0.)).xyz / length(modelMatrix[0].xyz);
        vec3 axis = normalMatrix * strand;
        vec3 t = axis / max(length(axis), 1e-6);
        vec3 l = directionalLights[0].direction;
        vec3 key = directionalLights[0].color;
        vec3 sky = hemisphereLights[0].skyColor;
        vec3 eye = vec3(0., 0., 1.);
        float along = dot(t, normalize(eye + l));
        float across = dot(t, normalize(vec3(.8, -.4, 1.)));
        float depth = smoothstep(-.6, .65, point.z);
        float spot = smoothstep(-.75, .75, dot(point, l));
        float glint = .22 + .17 * spot + .53 * exp(-16. * along * along);
        float spec = exp(-85. * along * along) * (.13 + .87 * spot);
        float fill = .13 + .23 * exp(-48. * across * across);
        float value = max(max(color.r, color.g), color.b);
        vec3 dye = mix(color / (value + .0001), vec3(1., .85, .67), .009);
        vec3 light = dye * (.435 * key * (glint + .49 * spec) + .968 * sky * fill);
        light += key * vec3(1., .84, .6) * .074 * spec;
        light *= (.12 + .88 * pow(value, .82)) * (.47 + 1.12 * depth) * fibre;
        radiance = 1. - exp(-light);
      }`,
    fragmentShader: `
      varying vec3 radiance;
      uniform float transmission;
      void main() {
        gl_FragColor = vec4(radiance, 1.);
        #include <colorspace_fragment>
        gl_FragColor *= transmission;
      }`,
  })
}

// Only write depth. A slightly recessed surface keeps the original lines on
// the front, and lets the second pass distinguish the threads behind them.
function depthMask(T, positions, paths, count, every) {
  const geometry = new T.BufferGeometry()
  const { steps } = paths.at(-count)
  const stride = steps + 1
  const rows = 1 + (count - 1) / every
  const points = new Float32Array(rows * stride * 3), faces = []
  for (let j = 0; j < rows; j++) {
    const { first } = paths.at(j * every - count)
    for (let d = 0; d < stride * 3; d++) points[j * stride * 3 + d] = positions[first * 3 + d]
    if (!j) continue
    for (let i = 1; i <= steps; i++) {
      const k = j * stride + i
      faces.push(k - stride - 1, k - stride, k, k, k - 1, k - stride - 1)
    }
  }
  geometry.setAttribute('position', new T.BufferAttribute(points, 3))
  geometry.setIndex(faces)
  return new T.Mesh(geometry, new T.MeshBasicMaterial({
    colorWrite: false, side: T.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: 2.4, polygonOffsetUnits: 3,
  }))
}

function threads(T, group, projection, id) {
  const positions = [], colours = [], indices = [], paths = [], fibres = []
  const axes = [], previous = new T.Vector3(), tangent = new T.Vector3()
  const ink = new T.Color()
  let masked = false
  function trace(steps, sample, colour, intensity = () => 1, { highlight, guide = paths.length % 16 === 0 } = {}) {
    const first = positions.length / 3
    const index = paths.length
    paths.push({ first, steps, highlight })
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const p = sample(t)
      positions.push(p.x, p.y, p.z)
      ink.set(colour).multiplyScalar(intensity(t))
      colours.push(ink.r, ink.g, ink.b)
    }
    if (projection) return
    // Vary brightness between adjacent threads, never along a single thread.
    // The crystal's darker opaque backing needs a little more light on its cuts.
    const strength = steps === 1 ? (id === 'research' ? 1.2 : 1)
      : guide ? 1.5 : .32 + .76 * (.5 + .5 * sin(415.2 * index + .4)) ** 1.5
    previous.fromArray(positions, first * 3)
    const closed = steps > 1 && tangent.fromArray(positions, (first + steps) * 3).distanceToSquared(previous) < 1e-18
    for (let i = first; i <= first + steps; i++) {
      const left = i > first ? i - 1 : closed ? first + steps - 1 : i
      const right = i < first + steps ? i + 1 : closed ? first + 1 : i
      previous.fromArray(positions, 3 * left)
      tangent.fromArray(positions, 3 * right).sub(previous).normalize()
      axes.push(tangent.x, tangent.y, tangent.z)
      fibres.push(strength)
      if (i > first) indices.push(i - 1, i)
    }
  }
  trace.mask = (count, every = 1, reverse = false) => {
    if (projection) return
    group.add(depthMask(T, positions, paths, count, every))
    masked = true
    if (!reverse) return
    // The end of a Möbius thread continues at the opposite row. Both
    // endpoints need the same two-sided tangent and the same thread weight.
    for (let i = 0; i < count; i++) {
      const { first, steps } = paths.at(i - count)
      const next = paths.at(-1 - i).first
      previous.fromArray(positions, 3 * (first + steps - 1))
      tangent.fromArray(positions, 3 * (next + 1)).sub(previous).normalize()
      tangent.toArray(axes, 3 * (first + steps))
      tangent.toArray(axes, 3 * next)
      if (i < count / 2) fibres.fill(fibres[first], next, next + steps + 1)
    }
  }
  function finish() {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(colours, 3))
    geometry.userData.paths = paths
    if (projection) return new T.LineSegments(geometry, new T.LineBasicMaterial())
    geometry.setIndex(indices)
    geometry.setAttribute('strand', new T.Float32BufferAttribute(axes, 3))
    geometry.setAttribute('fibre', new T.Float32BufferAttribute(fibres, 1))
    const lines = new T.LineSegments(geometry, threadMaterial(T))
    // Share the geometry. Projection, fitting and isolation see one path batch.
    if (masked) lines.add(new T.LineSegments(geometry, threadMaterial(T, true)))
    return lines
  }
  return { trace, finish }
}

function hopf(T, trace) {
  // Common phase on both complex coordinates of S^3. Each fixed
  // (latitude, longitude) gives one whole circle after stereographic projection.
  function circle(u, latitude, longitude) {
    const r = 0.74 / (1 - cos(latitude) * sin(u))
    const waist = r * sin(latitude)
    return new T.Vector3(waist * cos(u + longitude), r * cos(latitude) * cos(u),
      -waist * sin(u + longitude))
  }
  for (let k = 0; k < 3; k++) {
    const centre = 0.28 + tau * k / 3
    const palette = [
      [0xb5bdff, 0xe5f6ff, 0x9184ff],
      [0xff4c33, 0xffbb8a, 0xfa2452],
      [0xf8edde, 0xffffff, 0xffc4ab],
    ][k]
    for (let i = -45; i <= 45; i++) {
      const offset = i / 45
      const latitude = 0.96 + 0.075 * sin(PI * offset)
      const longitude = centre + 0.38 * offset
      const rim = i % 15 === 0
      const colour = rim ? palette[1] : palette[i % 5 === 0 ? 2 : 0]
      const gain = (rim ? 1.35 : 0.78 + 0.53 * cos(i * 2.4)) * (k === 1 ? 1.65 : 1)
      // Isolate the central circle of the scarlet and pearl bundles on request.
      const highlight = i === 0 && k > 0 ? (k === 1 ? 0xff4123 : 0xfff8e9) : undefined
      trace(192, t => circle(t * tau, latitude, longitude), colour,
        t => gain * (0.048 + 1.6 * cos(t * tau + offset * 1.2 + k) ** 4), { highlight, guide: rim })
    }
    trace.mask(91, 3)
  }
  trace(160, t => circle(t * tau, PI / 2, 0), 0xffad83)
  trace(160, t => {
    const rho = 0.74 * (Math.SQRT2 + cos(t * tau))
    return new T.Vector3(rho * cos(0.4), 0.74 * sin(t * tau), rho * sin(0.4))
  }, 0x8995ac)
}

function arcCell(T, trace, group) {
  // Bilinear chart through the three axes and the midpoint of the yz arc.
  function cap(s, t, radius) {
    const m = s * t * Math.SQRT1_2
    return new T.Vector3((1 - s) * (1 - t), (1 - s) * t + m, -s * (1 - t) - m)
      .setLength(radius)
  }
  for (let layer = 0; layer <= 3; layer++) {
    const r = 0.56 + 0.44 * layer / 3
    for (let i = 0; i <= 54; i++) {
      const f = i / 54
      const colour = i % 18 ? [0x477adc, 0x649aff, 0x7de3ff, 0x76ffdf][layer] : 0xfff2cb
      const shine = t => i % 18 ? 0.1 + 0.78 * sin(PI * (t + f) + layer) ** 6 : 1
      trace(48, t => cap(f, t, r), colour, shine)
      trace(48, t => cap(t, f, r), colour, shine)
    }
  }
  for (const side of [0, 1]) {
    for (let i = 0; i < 36; i++) {
      const f = i / 36
      trace(1, t => cap(side, f, 0.56 + 0.44 * t), 0x81deff)
      trace(1, t => cap(f, side, 0.56 + 0.44 * t), 0x597eba)
    }
  }
  trace(1, t => cap(0.5, 0.5, 0.48 + 0.59 * t), 0xffbe68)
  const shell = new T.IcosahedronGeometry(1.32)
  const edges = new T.EdgesGeometry(shell)
  const ends = edges.getAttribute('position')
  for (let i = 0; i < ends.count; i += 2) {
    trace(1, t => new T.Vector3().fromBufferAttribute(ends, i + t), 0x8cacbf)
  }
  edges.dispose()
  // Keep only the three corner facets of each face, leaving the cap visible.
  const facets = []
  const vertices = shell.getAttribute('position')
  for (let i = 0; i < vertices.count; i += 3) {
    const face = [0, 1, 2].map(j => new T.Vector3().fromBufferAttribute(vertices, i + j))
    face.forEach((point, j) => {
      for (const offset of [0, 1, 2]) {
        facets.push(...point.clone().lerp(face[(j + offset) % 3], 0.15).toArray())
      }
    })
  }
  shell.dispose()
  const tips = new T.BufferGeometry()
  tips.setAttribute('position', new T.Float32BufferAttribute(facets, 3))
  tips.computeVertexNormals()
  group.add(new T.Mesh(tips, new T.MeshStandardMaterial({
    color: 0x8ae6ff, emissive: 0x193b54, metalness: 0.44, roughness: 0.24, side: T.DoubleSide,
  })))
}

function klein(T, trace) {
  function surface(u, v) {
    const r = 1.15 + 0.42 * (cos(u / 2) * sin(v) - sin(u / 2) * sin(2 * v))
    const y = 0.42 * (sin(u / 2) * sin(v) + cos(u / 2) * sin(2 * v))
    return new T.Vector3(r * cos(u), y, r * sin(u))
  }
  // F8(2pi, v) = F8(0, -v). Follow both sheets before closing a strand.
  for (let i = 1; i < 120; i++) {
    const v = PI * i / 120
    trace(320, t => surface(2 * tau * t, v), i % 20 ? (i < 60 ? 0x6dfbff : 0xf2acff) : 0xffdea9,
      t => 0.08 + 1.21 * sin(2 * tau * t + 2 * v) ** 4)
  }
  trace.mask(119, 2)
  for (let i = 0; i < 32; i++) {
    const u = tau * i / 32
    trace(128, t => surface(u, t * tau), i % 4 ? 0x6f94be : 0xff9f88,
      t => 0.09 + 0.8 * cos(t * tau + u / 2) ** 6)
  }
  trace(160, t => surface(t * tau, 0), 0xff7956)
  trace(320, t => surface(2 * tau * t, 0.06), 0xffcfa4)
}

function goldenBreath(T, trace) {
  const phase = 0.8
  function breath(theta, u) {
    const h = sin(theta), y = cos(theta)
    const r = 1 + 0.16 * (h ** 3 * sin(3 * u - phase) + y * h * cos(phi * phase))
    return new T.Vector3(h * cos(u), y, h * sin(u)).multiplyScalar(r)
  }
  for (let i = 0; i <= 168; i++) {
    const u = tau * i / 168
    trace(144, t => breath(t * PI, u + t * tau / phi), i % 7 ? 0xffae28 : 0xffffce,
      t => 0.14 + 1.6 * cos(PI * t + 1.5 * u) ** 4)
  }
  trace.mask(169, 2)
  for (let i = 1; i < 18; i++) {
    trace(168, t => breath(i * PI / 18, t * tau), 0xff7541, t => 0.4 + 0.33 * sin(t * tau * 3 - phase))
  }
  // The eight basis blades are the three-bit vertices. Highlight the
  // Hamiltonian cycle in reflected Gray order among the twelve generator edges.
  const corners = Array.from({ length: 8 }, (_, mask) =>
    new T.Vector3(...[1, 2, 4].map(bit => mask & bit ? 1.12 : -1.12)))
  const order = corners.map((_, i) => i ^ (i >> 1))
  for (const mask of order) {
    for (const bit of [1, 2, 4]) {
      if (mask & bit) continue
      const next = mask ^ bit
      const d = Math.abs(order.indexOf(next) - order.indexOf(mask))
      trace(1, t => corners[mask].clone().lerp(corners[next], t), d === 1 || d === 7 ? 0xffd689 : 0x88665a)
    }
  }
  for (const [u, tilt, r] of [[0.28, 0.36, 1.23], [1.46, -0.49, 1.31]]) {
    const right = new T.Vector3(cos(u), 0, sin(u))
    const tall = new T.Vector3(-sin(u) * sin(tilt), cos(tilt), cos(u) * sin(tilt))
    const ring = (a, radius) => right.clone().multiplyScalar(cos(a)).addScaledVector(tall, sin(a)).multiplyScalar(radius)
    for (const radius of [r, r - 0.026]) trace(180, t => ring(t * tau, radius), 0xfff8cc)
    for (let i = 0; i < 15; i++) trace(1, t => ring(i * tau / 15, r - 0.026 * t), 0xffffff)
  }
}

const pieces = { hopf, 'arc-cell': arcCell, klein, 'golden-breath': goldenBreath }

export function sculpture(THREE, { id, draw }, projection = false) {
  const group = new THREE.Group()
  const lines = threads(THREE, group, projection, id)
  if (draw) draw(THREE, group, lines.trace)
  else if (Object.hasOwn(pieces, id)) pieces[id](THREE, lines.trace, group)
  else live(THREE, group, lines.trace, id)
  group.add(lines.finish())
  // The two reference circles shift the bounding box away from the Hopf axis.
  const centre = new THREE.Vector3()
  if (id !== 'hopf') new THREE.Box3().setFromObject(group, true).getCenter(centre)
  let radius = 0
  const point = new THREE.Vector3()
  for (const { geometry } of group.children) {
    geometry.translate(-centre.x, -centre.y, -centre.z)
    const positions = geometry.getAttribute('position')
    for (let i = 0; i < positions.count; i++) {
      radius = Math.max(radius, point.fromBufferAttribute(positions, i).length())
    }
  }
  for (const { geometry } of group.children) geometry.scale(1 / radius, 1 / radius, 1 / radius)
  return group
}
