import { live } from './live.js'

const { sin, cos, PI } = Math
const tau = 2 * PI
const phi = (1 + Math.sqrt(5)) / 2

// Camera-space highlights. A loose thread reflects around its tangent. A dense
// weave also reflects the studio's long light strips across the surface normal.
function finishMaterial(T, tint, polish, accent = tint) {
  const woven = tint !== undefined
  return new T.ShaderMaterial({
    lights: true, side: T.DoubleSide, vertexColors: !woven,
    polygonOffset: woven, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
    defines: woven ? { WOVEN: 1 } : {},
    uniforms: T.UniformsUtils.merge([T.UniformsLib.lights, {
      base: { value: new T.Color(tint) }, accent: { value: new T.Color(accent) },
      polish: { value: polish ?? 0 },
    }]),
    vertexShader: `
      attribute vec3 strand;
      varying vec3 axis, face, pigment;
      varying vec2 grain;
      varying float depth;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * p;
        axis = normalMatrix * strand;
        depth = (modelMatrix * vec4(position, 0.)).z / length(modelMatrix[0].xyz);
        #ifdef WOVEN
          face = normalMatrix * normal;
          grain = uv;
        #else
          pigment = color;
        #endif
      }`,
    fragmentShader: `
      #include <common>
      #include <lights_pars_begin>
      uniform vec3 base, accent;
      uniform float polish;
      varying vec3 axis, face, pigment;
      varying vec2 grain;
      varying float depth;
      void main() {
        vec3 t = axis / max(length(axis), 1e-6);
        vec3 l = vec3(0., 1., 0.), key = vec3(0.), sky = vec3(0.);
        #if NUM_DIR_LIGHTS > 0
          l = directionalLights[0].direction;
          key = directionalLights[0].color;
        #endif
        #if NUM_HEMI_LIGHTS > 0
          sky = hemisphereLights[0].skyColor;
        #endif
        vec3 h = normalize(l + vec3(0.,0.,1.));
        float along = dot(t, h);
        float silk = exp(-36. * along * along);
        float nearSide = smoothstep(-.65, .6, depth);
        #ifdef WOVEN
          vec3 n = face / max(length(face), 1e-6);
          if (n.z < 0.) n = -n;
          vec3 r = 2. * n.z * n - vec3(0.,0.,1.);
          float rim = pow(max(0., 1. - n.z), 3.);
          vec3 dye = mix(base, accent, smoothstep(.12, 1.1, grain.y + .32 * (1. - n.z)));
          float softbox = dot(r - l, normalize(vec3(1., .34, .14)));
          float strip = exp(-mix(9., 86., polish) * softbox * softbox)
                      * smoothstep(-.62, .9, dot(r, l));
          float band = exp(-62. * pow2(r.y + .39 * r.x + .22));
          float diffuse = max(0., dot(n, l));
          float spec = pow(max(0., dot(n, h)), mix(14., 110., polish));
          vec3 body = dye * (sky * (.025 + .085 * n.y * n.y) + key * (.14 * diffuse + .16 * silk));
          vec3 glint = dye * key * (.95 * strip + .15 * silk);
          glint += sky * mix(dye, vec3(1.), .19) * (.64 * band + .93 * rim);
          glint += key * (.65 * spec + .44 * pow4(strip) * polish);
          // Gradually average the fine fluting once strands are subpixel.
          float row = grain.x * mix(.22, .46, polish);
          float fine = 1. - smoothstep(.25, .84, fwidth(row));
          float groove = cos(PI2 * row);
          float edge = 1. - smoothstep(.0, 1.4, grain.x);
          float rib = pow(.5 + .5 * cos(row * 1.34), 16.);
          vec3 light = body + glint * (.64 + .36 * polish);
          light *= 1. + fine * (.39 * groove + .21 * cos(row * 2.71)) + .14 * sin(row * 1.53);
          light += (.83 * edge + .45 * rib + fine * .41 * pow(max(groove, 0.), 6.)) * (glint + .24 * key * sqrt(dye));
          light *= mix(.17, 1.35, nearSide);
        #else
          vec3 light = pigment * (.22 * sky + key * (.18 + .54 * silk));
          light += sqrt(pigment) * key * .32 * pow4(silk);
          light *= mix(.22, 1.65, nearSide);
        #endif
        gl_FragColor = vec4(light / (1. + .48 * light), 1.);
        #include <colorspace_fragment>
      }`,
  })
}

// Build an indexed strip from adjacent parameter curves. Keep the original
// samples for the Canvas projection and accessible low-cost previews.
function cloth(T, positions, axes, paths, count, tint, polish, { accent, join, every = 1 }) {
  const geometry = new T.BufferGeometry()
  const uv = [], faces = []
  const { steps } = paths.at(-count)
  const stride = steps + 1
  // Sample a smooth sheet more sparsely than its engraved fibres.
  const rows = 1 + (count - 1) / every
  const points = new Float32Array(rows * stride * 3), tangents = new Float32Array(points.length)
  for (let j = 0; j < rows; j++) {
    const { first } = paths.at(j * every - count)
    for (let d = 0; d < stride * 3; d++) {
      points[j * stride * 3 + d] = positions[first * 3 + d]
      tangents[j * stride * 3 + d] = axes[first * 3 + d]
    }
    for (let i = 0; i <= steps; i++) {
      uv.push(every * Math.min(j, rows - 1 - j), j / (rows - 1))
      if (i && j) {
        const k = j * stride + i
        faces.push(k - stride - 1, k - stride, k, k, k - 1, k - stride - 1)
      }
    }
  }
  geometry.setAttribute('position', new T.BufferAttribute(points, 3))
  geometry.setAttribute('strand', new T.BufferAttribute(tangents, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setIndex(faces)
  geometry.computeVertexNormals()
  // Join the two one-sided estimates at a chart boundary. A Möbius seam
  // reverses the order of the rows and the surface normal, but not the tangent.
  const a = new T.Vector3(), b = new T.Vector3()
  function weld(i, j, sign = 1) {
    for (const key of ['normal', 'strand']) {
      const attr = geometry.attributes[key], direction = key === 'normal' ? sign : 1
      a.fromBufferAttribute(attr, i).addScaledVector(b.fromBufferAttribute(attr, j), direction).normalize()
      attr.setXYZ(i, a.x, a.y, a.z)
      attr.setXYZ(j, direction * a.x, direction * a.y, direction * a.z)
    }
  }
  if (join === 'poles') {
    for (let i = 0; i <= steps; i++) weld(i, (rows - 1) * stride + i)
  } else if (join !== 'open') {
    const reverse = join === 'reverse'
    for (let j = 0; j < rows; j++) weld(j * stride, (reverse ? rows - 1 - j : j) * stride + steps, reverse ? -1 : 1)
  }
  return new T.Mesh(geometry, finishMaterial(T, tint, polish, accent))
}

function threads(T, group, projection) {
  const positions = [], colours = [], indices = [], paths = []
  const axes = [], previous = new T.Vector3(), tangent = new T.Vector3()
  const ink = new T.Color()
  function trace(steps, sample, colour, intensity = () => 1, highlight) {
    const first = positions.length / 3
    paths.push({ first, steps, highlight })
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const p = sample(t)
      positions.push(p.x, p.y, p.z)
      ink.set(colour).multiplyScalar(intensity(t))
      colours.push(ink.r, ink.g, ink.b)
    }
    if (projection) return
    for (let i = first; i <= first + steps; i++) {
      previous.fromArray(positions, 3 * Math.max(first, i - 1))
      tangent.fromArray(positions, 3 * Math.min(i + 1, first + steps)).sub(previous).normalize()
      axes.push(tangent.x, tangent.y, tangent.z)
      if (i > first) indices.push(i - 1, i)
    }
  }
  trace.weave = (rows, tint, polish, options = {}) => {
    if (projection) return
    const { steps } = paths.at(-rows)
    indices.length -= 2 * rows * steps
    group.add(cloth(T, positions, axes, paths, rows, tint, polish, options))
  }
  function finish() {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(colours, 3))
    geometry.setIndex(indices)
    geometry.userData.paths = paths
    if (!projection) geometry.setAttribute('strand', new T.Float32BufferAttribute(axes, 3))
    const lines = new T.LineSegments(geometry, projection ? new T.LineBasicMaterial() : finishMaterial(T))
    lines.visible = indices.length > 0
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
        t => gain * (0.048 + 1.6 * cos(t * tau + offset * 1.2 + k) ** 4), highlight)
    }
    trace.weave(91, [0xadc4ff, 0xfe300b, 0xffebce][k], k === 1 ? .78 : 1, { every: 3 })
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
  trace.weave(119, 0x26cad2, .64, { accent: 0xa86cea, every: 2 })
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
  trace.weave(169, 0xff9b19, .94, { join: 'poles', every: 2 })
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
  const lines = threads(THREE, group, projection)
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
