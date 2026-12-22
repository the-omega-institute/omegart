const { cos, sin, PI, sqrt, acos } = Math
const tau = 2 * PI
const pearl = 0xfff5d7, ice = 0x80eeff, coral = 0xff5837, gold = 0xffbc50
const phi = (1 + sqrt(5)) / 2

export function live(T, group, trace, id) {
  const V = (x, y, z) => new T.Vector3(x, y, z)
  const segment = (a, b, color, gain = 1) => trace(1, t => a.clone().lerp(b, t), color, () => gain)
  // Alternate polished edges and finer striations across a single chart.
  function silk(count, sample, color, steps = 144, strand = i => i) {
    for (let i = 0; i <= count; i++) {
      const v = i / count, thread = strand(i, count)
      const phase = 3 * (thread / count)
      trace(steps, t => sample(tau * t, v), thread % 32 ? color : pearl,
        t => thread % 16 ? 0.075 + 0.74 * cos(t * tau + phase) ** 6 : 1)
    }
  }

  switch (id) {
    case 'direction': {
      const axis = V(cos(PI / 6), 0, sin(PI / 6))
      const normal = V(-axis.z, 0, axis.x)
      silk(112, (u, v) => axis.clone().multiplyScalar(cos(u))
        .addScaledVector(normal, sin(u) * cos(PI * v))
        .add(V(0, sin(u) * sin(PI * v), 0)), 0x718cdb)
      segment(axis.clone().negate(), axis, pearl)
      for (const d of [-1, 1]) {
        silk(30, (u, v) => axis.clone().multiplyScalar(d * (1.1 - 0.2 * v))
          .addScaledVector(normal, 0.09 * sin(u) * sin(PI * v))
          .add(V(0, 0.09 * cos(u) * sin(PI * v), 0)), d < 0 ? ice : coral, 48)
        trace.weave(31, d < 0 ? ice : coral, .82)
      }
      break
    }
    case 'research': {
      const shell = new T.IcosahedronGeometry()
      const vertices = shell.attributes.position
      for (let i = 0; i < vertices.count; i += 3) {
        const face = [0, 1, 2].map(j => new T.Vector3().fromBufferAttribute(vertices, i + j))
        const centre = face.reduce((a, p) => a.add(p), new T.Vector3()).divideScalar(3)
        for (let j = 0; j < 28; j++) {
          const triangle = face.map(p => p.clone().lerp(centre, j / 28))
          triangle.forEach((p, k) => segment(p, triangle[(k + 1) % 3],
            j === 0 ? pearl : i % 2 ? ice : 0x7473ff, j === 0 ? 1 : 0.05 + 0.55 * cos(j / 7 + k) ** 6))
        }
      }
      // Let the near facets hide the rear engraving without covering their own lines.
      group.add(new T.Mesh(shell, new T.MeshStandardMaterial({
        color: 0x4166b2, metalness: 0.54, roughness: 0.27,
        polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
      })))
      break
    }
    case 'books': {
      for (let n = 0; n < 5; n++) {
        function page(x, lift) {
          let term = 1, y = 1
          for (let k = 1; k <= n; k++) y += term *= x / k
          return V(x, y * lift * 0.76, (n - 2) * 0.46)
        }
        const ink = [ice, 0x4f8cff, pearl, gold, coral][n]
        for (let i = 0; i <= 96; i++) {
          const x = i / 48 - 1
          segment(page(x, 0), page(x, 1), ink, i % 8 ? 0.13 : 1)
        }
        for (let j = 0; j <= 16; j++) trace(80, t => page(2 * t - 1, j / 16), j === 16 ? pearl : ink)
        trace.weave(17, ink, .35, { join: 'open', accent: pearl })
      }
      break
    }
    case 'studio': {
      const corner = m => V(...[1, 2, 4].map(b => m & b ? 1 : -1))
      const loop = Array.from({ length: 8 }, (_, i) => corner(i ^ (i >> 1)))
      const directions = loop.map((p, i) => loop[(i + 1) % 8].clone().sub(p).normalize())
      const positions = [], normals = [], colors = [], indices = []
      const sides = 48
      const x = V(0, 1, 0), y = V(0, 0, 1) // first edge runs along +x
      for (let i = 0; i < 8; i++) {
        for (const b of [1, 2, 4]) {
          if (!(i & b)) segment(corner(i), corner(i ^ b), ice)
        }
        const d = directions[i], prev = directions.at(i - 1), next = directions[(i + 1) % 8]
        const ink = i % 2 ? coral : gold
        const color = new T.Color(ink)
        for (let j = 0; j < sides; j++) {
          const u = j * tau / sides
          const normal = x.clone().multiplyScalar(cos(u)).addScaledVector(y, sin(u))
          // Cut both tubes on the same angle bisector. Each cut is centred on a cube vertex.
          const offset = normal.clone().multiplyScalar(0.065)
          const a = loop[i].clone().add(offset).addScaledVector(d, -offset.dot(prev))
          const b = loop[(i + 1) % 8].clone().add(offset).addScaledVector(d, -offset.dot(next))
          positions.push(...a.toArray(), ...b.toArray())
          normals.push(...normal.toArray(), ...normal.toArray())
          colors.push(...color.toArray(), ...color.toArray())
          const p = 2 * (i * sides + j), q = 2 * (i * sides + (j + 1) % sides)
          indices.push(p, q, p + 1, p + 1, q, q + 1)
          if (j % 2 === 0) segment(a, b, ink, 0.2 + 0.8 * sin(u) ** 4)
        }
        // Reflect the cross section across the cut to continue each filament.
        const bisector = d.clone().add(next).normalize()
        x.reflect(bisector)
        y.reflect(bisector)
      }
      const tube = new T.BufferGeometry()
      tube.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
      tube.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
      tube.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
      tube.setIndex(indices)
      group.add(new T.Mesh(tube, new T.MeshStandardMaterial({
        vertexColors: true, metalness: 0.68, roughness: 0.24,
        polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
      })))
      break
    }
    case 'verification':
    case 'form-hopf': {
      const nested = id === 'form-hopf'
      for (let j = 0; j < 3; j++) {
        silk(nested ? 48 : 92, (u, v) => {
          const eta = nested ? 0.42 + 0.36 * j : PI / 2 - 0.96 + 0.05 * cos(v * tau)
          const a = u + (nested ? v * tau + j * 0.4 : j * tau / 3 + 0.48 * v)
          return V(cos(eta) * cos(a), sin(eta) * cos(u), cos(eta) * sin(a))
            .divideScalar(1 - (nested ? 0.97 : 1) * sin(eta) * sin(u))
        }, (nested ? [coral, gold, ice] : [0x7379ff, ice, 0x58f1b0])[j])
        if (!nested) trace.weave(93, [0x6269ff, 0x61dafc, 0x23db9a][j], .95, { every: 4 })
      }
      break
    }
    case 'outreach': {
      // Both rims and the lens lie on one sphere. Leave their crossings open
      // so that coincident sheets cannot compete for the same depth.
      const tilt = 34 * PI / 180, angle = 58 * PI / 180
      for (const sign of [-1, 1]) {
        silk(32, (u, v) => {
          const a = angle - 0.15 * v
          return V(sin(a) * cos(u), cos(a), sin(a) * sin(u)).applyAxisAngle(V(0, 0, 1), sign * tilt)
        }, sign > 0 ? 0xb589ff : ice)
      }
      const end = acos(cos(angle) / cos(tilt))
      silk(74, (u, v) => {
        const b = end * (u / PI - 1), a = (2 * v - 1) * (acos(cos(angle) / cos(b)) - tilt)
        return V(cos(b) * sin(a), cos(b) * cos(a), sin(b))
      }, gold)
      break
    }
    case 'publication': {
      const tips = [1.35, 0.99, 1.71, 1.2, 1.97, 1.36, 1.91, 1.14, 1.51].map((r, j) =>
        V(r * sin(j * 0.228 - 0.99), r * cos(j * 0.228 - 0.99), j % 2 ? -0.39 : 0.27))
      const root = V(0, 0, 0)
      for (let j = 1; j < tips.length; j++) {
        const a = tips[j - 1], b = tips[j]
        segment(a, b, gold)
        for (let k = 1; k <= 60; k++) {
          const f = k / 60
          segment(root, a.clone().lerp(b, f), j % 2 ? 0xff703f : pearl, 0.08 + 0.9 * f ** 4)
          segment(a.clone().multiplyScalar(f), b.clone().multiplyScalar(f), pearl, 0.12)
        }
      }
      for (const p of [tips[0], tips.at(-1)]) segment(root, p, gold)
      break
    }
    case 'review': {
      // Sixteen successive phases, drawn together like a long exposure.
      for (let k = 0; k < 16; k++) {
        const phase = k * 0.17
        silk(16, (u, v) => {
          const a = (v + k / 256) * PI
          const r = 1 + 0.18 * (sin(a) ** 3 * sin(3 * u - phase) + sin(a) * cos(a) * cos(phi * phase))
          return V(sin(a) * cos(u), cos(a), sin(a) * sin(u)).multiplyScalar(r)
        }, k < 8 ? 0x29cbb1 : 0x929aff)
      }
      break
    }
    case 'form-mobius':
      // Three half-turns carry strand i into count - i after one revolution.
      silk(168, (u, v) => {
        const w = 0.46 * (2 * v - 1), r = 1 + w * cos(1.5 * u)
        return V(r * cos(u), w * sin(1.5 * u), r * sin(u))
      }, 0xff8137, 240, (i, count) => Math.min(i, count - i))
      trace.weave(169, 0xee731e, .32, { join: 'reverse', every: 4 })
      break
    case 'form-plane':
      silk(156, (u, v) => {
        const a = v * PI / 2, h = sin(2 * a), c = cos(a) ** 2
        const d = 2 - 0.87 * sqrt(2) * sin(3 * u) * h
        return V(sqrt(2) * c * cos(2 * u) + cos(u) * h, 3 * c, sqrt(2) * c * sin(2 * u) - sin(u) * h)
          .divideScalar(d)
      }, 0xff7aba, 192)
      trace.weave(157, 0xf97596, .12, { accent: 0xffdcb8, every: 2 })
      break
    case 'form-klein':
      for (const side of [-1, 1]) {
        silk(90, (a, v) => {
          const u = v * tau, b = a * side / 2
          const r = 2 + cos(u / 2) * sin(b) - sin(u / 2) * sin(2 * b)
          return V(r * cos(u), sin(u / 2) * sin(b) + cos(u / 2) * sin(2 * b), r * sin(u))
        }, side === 1 ? coral : ice, 84)
      }
      break
    default: throw new RangeError('Unknown work ' + id)
  }
}
