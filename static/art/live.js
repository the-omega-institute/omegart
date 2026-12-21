const { cos, sin, PI, sqrt, acos } = Math
const tau = 2 * PI
const pearl = 0xfff5d7, ice = 0x80eeff, coral = 0xff5837, gold = 0xffbc50
const phi = (1 + sqrt(5)) / 2

export function live(T, group, trace, id) {
  const V = (x, y, z) => new T.Vector3(x, y, z)
  const segment = (a, b, color, gain = 1) => trace(1, t => a.clone().lerp(b, t), color, () => gain)
  // Alternate polished edges and finer striations across a single chart.
  function silk(count, sample, color, steps = 144) {
    for (let i = 0; i <= count; i++) {
      const v = i / count
      trace(steps, t => sample(tau * t, v), i % 32 ? color : pearl,
        t => i % 16 ? 0.075 + 0.74 * cos(t * tau + 3 * v) ** 6 : 1)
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
            j === 0 ? pearl : i % 2 ? ice : 0x7473ff, 0.05 + 0.95 * cos(j / 7 + k) ** 6))
        }
      }
      shell.dispose()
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
      }
      break
    }
    case 'studio': {
      const corner = m => V(...[1, 2, 4].map(b => m & b ? 1 : -1))
      const gray = i => i ^ (i >> 1)
      for (let i = 0; i < 8; i++) {
        for (const b of [1, 2, 4]) {
          if (!(i & b)) segment(corner(i), corner(i ^ b), ice)
        }
        const a = corner(gray(i)), b = corner(gray((i + 1) % 8))
        const x = a.clone().cross(b).normalize(), y = a.clone().add(b).normalize()
        for (let j = 0; j < 48; j++) {
          const u = j * tau / 48
          const shift = x.clone().multiplyScalar(0.065 * cos(u)).addScaledVector(y, 0.065 * sin(u))
          segment(a.clone().add(shift), b.clone().add(shift), i % 2 ? coral : gold, 0.25 + 0.75 * sin(u) ** 4)
        }
      }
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
      }
      break
    }
    case 'outreach': {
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
      silk(168, (u, v) => {
        const w = 0.46 * (2 * v - 1), r = 1 + w * cos(1.5 * u)
        return V(r * cos(u), w * sin(1.5 * u), r * sin(u))
      }, 0xff8137, 240)
      break
    case 'form-plane':
      silk(156, (u, v) => {
        const a = v * PI / 2, h = sin(2 * a), c = cos(a) ** 2
        const d = 2 - 0.87 * sqrt(2) * sin(3 * u) * h
        return V(sqrt(2) * c * cos(2 * u) + cos(u) * h, 3 * c, sqrt(2) * c * sin(2 * u) - sin(u) * h)
          .divideScalar(d)
      }, 0xff7aba, 192)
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
