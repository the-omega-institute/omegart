const { PI, cos, sin } = Math
const tau = 2 * PI

// Each pair is coprime. Every strand closes once, without retracing itself.
const windings = [[2, 3], [3, 5], [4, 7], [2, 5], [5, 6], [3, 7], [2, 9], [4, 5], [2, 7], [3, 4]]

function knot(k, a, b, c) {
  const [p, q] = windings[k]
  const radius = 0.36 + a * 0.012
  const lift = 0.38 + b * 0.018
  const spread = (0.65 + c * 0.024) / p
  return {
    title: ['潮结', 'Tidal Knot'],
    name: [`环面结 T(${p}, ${q})`, `Torus knot T(${p}, ${q})`],
    description: [
      `沿一根丝走，它绕中心孔 ${p} 圈，同时绕管身 ${q} 圈。这两个数互质，走完最后一圈才会回到起点。`,
      `Follow a strand around the hole ${p} times and around the tube ${q} times. The counts share no factor above one, so the strand only closes on the last turn.`,
    ],
    draw(T, group, trace) {
      for (let i = -36; i <= 36; i++) {
        const s = i / 36
        const dye = i % 12 === 0 ? 0xfff7c9 : i < 0 ? 0xff5940 : 0xffae53
        trace(72 * q, t => {
          const u = p * tau * t
          const v = q * tau * t + s * spread
          const r = 1 + radius * cos(v)
          return new T.Vector3(r * cos(u), lift * sin(v), r * sin(u))
        }, dye, t => 0.12 + 1.47 * cos(q * tau * t + s * 1.8) ** 4)
      }
      trace.mask(73, 3)
    },
  }
}

function loom(k, a, b, c) {
  const sides = k + 3
  const twist = (72 + 3 * a) * PI / 180
  const height = 0.52 + b * 0.024
  const taper = 0.57 + c * 0.016
  return {
    title: ['折光塔', 'Prism Loom'],
    name: [`${sides} 边直纹曲面`, `Ruled surface on ${sides}-gons`],
    description: [
      `上下两个 ${sides} 边形错开 ${72 + 3 * a}°。把对应边上的点用直线相连，成排的直线就织出了弯曲的腰身。`,
      `Turn the upper ${sides}-gon by ${72 + 3 * a}°. Straight threads joining matching points on the two rims weave a curved waist.`,
    ],
    draw(T, group, trace) {
      function corner(i, top) {
        const angle = tau * i / sides + (top ? twist : 0)
        const r = top ? taper : 1
        return new T.Vector3(r * cos(angle), top ? height : -height, r * sin(angle))
      }
      for (let i = 0; i < sides; i++) {
        const bottom = corner(i, false), nextBottom = corner(i + 1, false)
        const top = corner(i, true), nextTop = corner(i + 1, true)
        for (let j = 0; j < 72; j++) {
          const s = j / 72
          const from = bottom.clone().lerp(nextBottom, s)
          const to = top.clone().lerp(nextTop, s)
          trace(16, t => from.clone().lerp(to, t), j % 24 ? 0x62ffd7 : 0xeeffff,
            t => 0.07 + 1.25 * cos(PI * (t + s * 0.6)) ** 6)
        }
        // The other ruling connects adjacent generators at equal heights.
        for (let j = 0; j <= 32; j++) {
          const from = bottom.clone().lerp(top, j / 32)
          const to = nextBottom.clone().lerp(nextTop, j / 32)
          trace(1, t => from.clone().lerp(to, t), j % 8 ? 0x3285b8 : 0xffe4a8)
        }
      }
    },
  }
}

function shell(k, a, b, c) {
  const ribs = k + 3
  const growth = 1.9 + a * 0.07
  const aperture = 0.35 + b * 0.011
  const rise = 0.55 + c * 0.043
  return {
    title: ['回声室', 'Echo Chamber'],
    name: [`${ribs} 棱对数螺壳`, `Logarithmic shell with ${ribs} ribs`],
    description: [
      `看开口处的 ${ribs} 道棱。沿螺旋向外走，每转一整圈，开口就放大到原来的 ${growth.toFixed(2)} 倍。`,
      `Count the ${ribs} ribs at the lip. Each full turn outward scales the opening by a factor of ${growth.toFixed(2)}.`,
    ],
    draw(T, group, trace) {
      function point(turn, v) {
        const u = turn * tau
        const scale = growth ** turn
        const tube = aperture * (1 + 0.09 * cos(ribs * v))
        const r = scale * (1 + tube * cos(v))
        return new T.Vector3(r * cos(u), scale * (tube * sin(v) - rise), r * sin(u))
      }
      for (let i = 0; i < 120; i++) {
        const v = tau * i / 120
        trace(208, t => point(-4 * (1 - t) ** 2, v), 0xffa6d9,
          t => 0.14 + 1.15 * cos(ribs * v / 2) ** 4 * (0.3 + 0.7 * t))
      }
      for (let i = 0; i < 96; i++) {
        const turn = -4 * (i / 96) ** 2
        trace(144, t => point(turn, tau * t), i % 12 ? 0x9382ef : 0xffefbf,
          t => 0.24 + 0.86 * cos(PI * ribs * t) ** 4)
      }
      trace.mask(96)
    },
  }
}

function saddle(k, a, b, c) {
  const folds = k + 2
  const inner = 0.05 + a * 0.015
  const rim = 1.1 + b * 0.035
  const ripple = 0.045 + c * 0.006
  return {
    title: ['风褶', 'Wind Folds'],
    name: [`${folds} 重 Enneper 曲面`, `${folds}-fold Enneper surface`],
    description: [
      `绕着中央的小孔走一圈，边缘升起又落下 ${folds} 次。曲面上每一点沿两个主方向的弯曲恰好相互抵消。`,
      `The rim rises and falls ${folds} times around the central opening. At each point the two principal curvatures cancel exactly.`,
    ],
    draw(T, group, trace) {
      // Generalized Enneper immersion with Gauss map z^(folds-1).
      // Trim the parameter domain, keeping the underlying minimal surface.
      function point(t, u) {
        const wave = cos(folds * u)
        const outer = (rim + ripple * wave) ** (1 / (folds - 1))
        const r = inner + t * (outer - inner)
        const m = 2 * folds - 1
        const h = r ** m / m
        return new T.Vector3(r * cos(u) - h * cos(m * u),
          2 * r ** folds * wave / folds, r * sin(u) + h * sin(m * u))
      }
      for (let i = 0; i <= 90; i++) {
        const s = 1 - (1 - i / 90) ** 1.6
        trace(36 * folds, t => point(s, tau * t), i % 15 ? 0x83cbff : 0xfff8df,
          t => 0.11 + 1.35 * cos(PI * folds * t + s * 1.8) ** 4)
      }
      trace.mask(91, 2)
      for (let i = 0; i < 144; i++) {
        trace(56, t => point(t, tau * i / 144), 0xff8969, t => 0.08 + 0.76 * t ** 4)
      }
    },
  }
}

// Family order and the discover-N identifiers belong to the published geometry.
const families = [
  { base: 'TORUSKNOT', draw: knot },
  { base: 'RULED', draw: loom },
  { base: 'SHELL', draw: shell },
  { base: 'ENNEPER', draw: saddle },
]
const variants = 250000
const offset = 134400
const limit = 999999
const structureCode = /^([A-Z]+)-(\d{6})$/

export function address(n) {
  if (!Number.isInteger(n) || n < 1 || n > limit) throw new RangeError('Expected an integer from 1 to 999999')
  const index = Math.floor((n - 1) / 4)
  // Coprime stride permutes all 250000 tuples of sizes 10 × 25 × 25 × 40.
  return { familyIndex: (n - 1) % 4, rank: (offset + index * 154337) % variants, index }
}

export function discovery(n) {
  const { familyIndex, rank } = address(n)
  const { base, draw } = families[familyIndex]
  const work = draw(rank % 10, Math.floor(rank / 10) % 25, Math.floor(rank / 250) % 25, Math.floor(rank / 6250))
  const code = base + '-' + String(rank + 1).padStart(6, '0')
  return { id: `discover-${n}`, code, familyIndex, ...work }
}

// Walk in suffix order across the four families. ENNEPER-230064 (the fourth
// entry of row 230064) was never published, so it does not occupy a slot.
const unpublished = 230064 * 4

function orderedDiscovery(order) {
  const i = order < unpublished ? order - 1 : order
  const rank = Math.floor(i / 4)
  // Recover the original geometry ID: 154337 × 168273 ≡ 1 (mod 250000).
  const index = ((rank - offset + variants) * 168273) % variants
  return discovery(4 * index + i % 4 + 1)
}

// Keep catalogue order separate from identity. Only the named works need a map.
export function exhibition(works) {
  const slots = new Map()
  const ids = new Set()
  for (const [i, { id, code }] of works.entries()) {
    const match = typeof code === 'string' && structureCode.exec(code)
    if (typeof id !== 'string' || !/^[a-z][a-z0-9-]*$/.test(id) || id.startsWith('discover-') ||
        !match || match[2] === '000000' || families.some(f => f.base === match[1]) ||
        slots.has(code) || ids.has(id)) {
      throw new RangeError(`Invalid or duplicate catalogue entry: ${id} (${code})`)
    }
    ids.add(id)
    slots.set(code, i + 1 + Math.floor(i / 2))
  }

  // After every pair of named works, show one variation. Then continue the series.
  const pairs = Math.floor(works.length / 2)
  const size = works.length + limit
  function at(i) {
    if (!Number.isInteger(i) || i < 1 || i > size) throw new RangeError('Invalid exhibition slot')
    if (i > works.length + pairs) return orderedDiscovery(i - works.length)
    return i % 3 === 0 ? orderedDiscovery(i / 3) : works[i - 1 - Math.floor(i / 3)]
  }

  function position(key) {
    if (typeof key !== 'string') return 0
    const code = key.toUpperCase()
    if (slots.has(code)) return slots.get(code)
    const match = structureCode.exec(code)
    if (!match) return 0
    const lane = families.findIndex(f => f.base === match[1])
    const rank = Number(match[2]) - 1
    if (lane < 0 || rank < 0 || rank >= variants) return 0
    const entry = 4 * rank + lane + 1
    if (entry === unpublished) return 0
    const order = entry < unpublished ? entry : entry - 1
    return order <= pairs ? 3 * order : works.length + order
  }

  return { size, at, position }
}
