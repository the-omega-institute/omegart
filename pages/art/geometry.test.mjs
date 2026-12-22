import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from '../../theme/viz/vendor/three.module.min.js'
import { works } from '../../static/art/catalog.js'
import { address, discovery, exhibition } from '../../static/art/discover.js'
import { sculpture } from '../../static/art/geometry.js'

const vector = (attribute, i) => new THREE.Vector3().fromBufferAttribute(attribute, i)
const mainLines = group => group.children.find(part => part.isLineSegments && part.geometry.userData.paths)
const lines = group => mainLines(group).geometry

function dispose(group) {
  for (const part of group.children) {
    part.geometry.dispose()
    part.material.dispose()
    // The occluded pass uses its parent's geometry.
    for (const pass of part.children) pass.material.dispose()
  }
}

function drawnPaths(group, id) {
  const batch = mainLines(group)
  assert(batch, 'missing parameter lines')
  const { index, drawRange, userData: { paths }, attributes: { position, strand, fibre } } = batch.geometry
  assert(index && paths.length, 'expected indexed parameter lines')
  if (id === 'hopf') assert.equal(paths.length, 275, '273 main fibres and two reference circles')
  const expected = paths.reduce((sum, path) => sum + path.steps, 0)
  assert.equal(position.count, expected + paths.length, 'unaccounted path samples')
  const count = Math.min(index.count - drawRange.start, drawRange.count)
  assert.equal(count, 2 * expected, `${id}: drawing ${count / 2} of ${expected} segments`)
  assert(batch.visible && batch.material.visible, 'hidden parameter lines')
  for (const pass of batch.children) assert(pass.geometry === batch.geometry, 'different back fibres')

  // A duplicate or cross-path connection can hide a missing segment at the same count.
  const drawn = new Uint8Array(position.count)
  for (let i = drawRange.start; i < drawRange.start + count; i += 2) {
    const a = index.getX(i), b = index.getX(i + 1)
    assert.equal(Math.abs(a - b), 1, 'segment skipped a sample')
    drawn[Math.min(a, b)] = 1
  }
  for (const { first, steps } of paths) {
    assert(steps > 0 && first + steps < position.count)
    for (let i = first; i < first + steps; i++) {
      if (!drawn[i]) assert.fail(`missing segment from sample ${i} to ${i + 1}`)
      drawn[i] = 0
    }
  }
  assert.equal(strand?.itemSize, 3, 'expected a tangent vector per sample')
  assert.equal(strand.count, position.count)
  assert.equal(fibre?.itemSize, 1, 'expected a fibre brightness scalar per sample')
  assert.equal(fibre.count, position.count)
  assert(fibre.array.every(value => value > 0), 'unlit fibre sample')
}

test('Entwined isolates the same two closed fibres in both renderers', () => {
  const samples = [false, true].map(projection => {
    const group = sculpture(THREE, works.find(w => w.id === 'hopf'), projection)
    const { attributes: { position }, userData: { paths } } = lines(group)
    const selected = paths.filter(p => p.highlight)
    assert.deepEqual(selected.map(p => p.highlight), [0xff4123, 0xfff8e9])
    const circles = selected.map(({ first, steps }) => {
      assert(vector(position, first).distanceTo(vector(position, first + steps)) < 1e-6)
      return position.array.slice(first * 3, (first + steps) * 3)
    })
    assert.notDeepEqual(circles[0], circles[1])
    dispose(group)
    return circles
  })
  assert.deepEqual(samples[0], samples[1])
})

function shore(group) {
  const { attributes: { position, color, strand, fibre }, userData: { paths } } = lines(group)
  assert.equal(paths.length, 169)
  const broken = []
  paths.forEach(({ first, steps }, i) => {
    const next = paths.at(-1 - i).first
    assert(vector(position, first + steps).distanceTo(vector(position, next)) < 1e-6, `strand ${i}`)
    if (vector(color, first + steps).distanceTo(vector(color, next)) > 1e-6) broken.push(i)
    const tangent = vector(strand, first + steps)
    assert(tangent.distanceTo(vector(strand, next)) < 1e-6, `tangent break at strand ${i}`)
    const through = vector(position, next + 1).sub(vector(position, first + steps - 1)).normalize()
    assert(tangent.dot(through) > 0.999, `tangent off the curve at strand ${i}`)
    assert.equal(fibre.getX(first + steps), fibre.getX(next), `brightness break at strand ${i}`)
  })
  assert.equal(broken.length, 0, `colour breaks at ${broken.length} seams, including ${broken.slice(0, 3)}`)
  assert(vector(color, paths[32].first).z > 0.5, 'retain the pearl highlight')
  // The depth mesh may sample fewer rows, but its ends follow the same reversed seam.
  const mask = group.children.find(part => part.isMesh)
  assert(mask.visible && mask.material.depthWrite && !mask.material.colorWrite, 'expected depth-only strip')
  const { index, attributes: { position: surface } } = mask.geometry
  const stride = paths[0].steps + 1
  const rows = surface.count / stride
  assert(Number.isInteger(rows) && rows > 1)
  const used = new Set(index.array)
  for (let row = 0; row < rows; row++) {
    const i = row * stride, j = surface.count - 1 - i
    assert(used.has(i) && used.has(j), `unconnected depth seam at row ${row}`)
    assert(vector(surface, i).distanceTo(vector(surface, j)) < 1e-6)
    const path = paths[row * (paths.length - 1) / (rows - 1)]
    assert(vector(surface, i).distanceTo(vector(position, path.first)) < 1e-6)
  }
}

// Each directed triangle edge needs a mate even where a sharp normal splits a vertex.
function closedSurface(group) {
  const mesh = group.children.find(part => part.isMesh && part.material.isMeshStandardMaterial)
  assert(mesh, 'expected a lit surface')
  const { index, attributes: { position, normal } } = mesh.geometry
  const edges = new Set(), vertices = new Map()
  const count = index ? index.count : position.count
  for (let i = 0; i < count; i += 3) {
    const ids = [i, i + 1, i + 2].map(j => index ? index.getX(j) : j)
    const points = ids.map(j => vector(position, j))
    const face = THREE.Triangle.getNormal(...points, new THREE.Vector3())
    const keys = points.map(p => p.toArray().join(','))
    ids.forEach((id, j) => {
      assert(face.dot(vector(normal, id)) > 0.99, 'surface normal follows the triangle')
      const a = keys[j], b = keys[(j + 1) % 3]
      vertices.set(a, (vertices.get(a) || 0) + 1)
      const edge = a + '/' + b
      assert(!edges.has(edge), 'duplicate directed edge')
      edges.add(edge)
    })
  }
  for (const edge of edges) assert(edges.has(edge.split('/').reverse().join('/')), 'open joint ' + edge)
  return vertices
}

function stroke(group) {
  const { attributes: { position, color }, userData: { paths } } = lines(group)
  const starts = [], ends = [], stepsTaken = new Set()
  const corner = p => (p.x > 0 ? 1 : 0) + (p.y > 0 ? 2 : 0) + (p.z > 0 ? 4 : 0)
  for (const { first, steps } of paths) {
    if (color.getX(first) < color.getZ(first)) continue // cyan cube scaffold
    const a = vector(position, first), b = vector(position, first + steps)
    starts.push(a.toArray().join(','))
    ends.push(b.toArray().join(','))
    stepsTaken.add(corner(a) + '→' + corner(b))
  }
  assert.deepEqual(stepsTaken, new Set(['0→1', '1→3', '3→2', '2→6', '6→7', '7→5', '5→4', '4→0']))
  starts.sort()
  ends.sort()
  assert(starts.every((p, i) => p === ends[i]), 'each filament meets the next at every turn')
  closedSurface(group)
}

test('Pascal’s sail has a stitched cell at every odd entry and nowhere else', () => {
  const group = sculpture(THREE, works.find(w => w.id === 'pascal-sail'))
  const { attributes: { position }, userData: { paths } } = lines(group)
  // All strands of a stitch start at one apex. Recover the grid after fitting.
  const tips = paths.filter(p => p.steps > 1).map(p => vector(position, p.first))
  const bounds = new THREE.Box3().setFromPoints(tips)
  const grid = new Set()
  for (const tip of tips) {
    const n = 15 * (bounds.max.y - tip.y) / (bounds.max.y - bounds.min.y)
    const k = (n + 15 * tip.x / bounds.max.x) / 2
    assert(Math.abs(n - Math.round(n)) < 1e-5 && Math.abs(k - Math.round(k)) < 1e-5)
    grid.add([Math.round(n), Math.round(k)].join(','))
  }
  // The bits of k must be a subset of the bits of n for choose(n,k) to be odd.
  const expected = new Set()
  for (let n = 0; n < 16; n++) {
    for (let k = 0; k <= n; k++) if ((k & n) === k) expected.add([n, k].join(','))
  }
  assert.deepEqual(grid, expected)
  dispose(group)
})

test('Fibonacci bloom has three, five and eight distinct petal tips from the centre out', () => {
  const group = sculpture(THREE, works.find(w => w.id === 'fibonacci-bloom'))
  const { attributes: { position }, userData: { paths } } = lines(group)
  const rings = new Map()
  for (const { first, steps } of paths) {
    const tip = vector(position, first + steps)
    const radius = Math.round(Math.hypot(tip.x, tip.y) * 1e5)
    if (!rings.has(radius)) rings.set(radius, new Set())
    rings.get(radius).add(Math.round(Math.atan2(tip.y, tip.x) * 1e5))
  }
  const radii = [...rings.keys()].sort((a, b) => a - b)
  assert.deepEqual(radii.map(r => rings.get(r).size), [3, 5, 8])
  dispose(group)
})

test('Chebyshev ribbon separates the two strands at all three projected crossings', () => {
  const group = sculpture(THREE, works.find(w => w.id === 'chebyshev-weave'))
  const { attributes: { position }, userData: { paths } } = lines(group)
  const { first, steps } = paths[(paths.length - 1) / 2]
  // At angles kπ/12, T3 and T4 agree in pairs but T5 changes sign.
  const sample = k => vector(position, first + k * steps / 12)
  for (const [a, b] of [[1, 7], [2, 10], [5, 11]]) {
    const p = sample(a), q = sample(b)
    assert(Math.hypot(p.x - q.x, p.y - q.y) < 1e-6)
    assert(p.z * q.z < 0 && Math.abs(p.z - q.z) > 0.2)
  }
  dispose(group)
})

function facets(group) {
  const vertices = closedSurface(group)
  assert.equal(vertices.size, 12)
  assert.deepEqual([...vertices.values()], Array(12).fill(5)) // 60 corners, 20 triangles
}

for (const invalid of [0, -1, 1.5, NaN, 1000000]) {
  assert.throws(() => discovery(invalid), RangeError)
}
const seen = new Uint8Array(1000000)
for (let n = 1; n <= 999999; n++) {
  const i = n - 1
  const { familyIndex, rank } = address(n)
  assert.equal(familyIndex, i % 4)
  assert.equal(rank, (134400 + Math.floor(i / 4) * 154337) % 250000)
  const slot = familyIndex * 250000 + rank
  assert.equal(seen[slot], 0)
  seen[slot] = 1
}
const samples = [1, 2, 3, 4, 5, 27, 93, 999996, 999997, 999998, 999999].map(discovery)
assert.equal(new Set(samples.slice(0, 4).map(w => w.name[0])).size, 4)
for (const work of [...works, ...samples]) {
  const group = sculpture(THREE, work)
  const box = new THREE.Box3().setFromObject(group, true)
  const size = box.getSize(new THREE.Vector3())
  for (const axis of size.toArray()) assert(axis > 0 && axis <= 2.00001, work.id)
  await test(`${work.id} draws every parameter segment`, () => drawnPaths(group, work.id))
  if (work.id === 'form-mobius') await test('reversed shore seams', () => shore(group))
  if (work.id === 'studio') await test('eight joined turns', () => stroke(group))
  if (work.id === 'research') await test('twenty crystal facets', () => facets(group))
  for (const { geometry } of group.children) {
    for (const attribute of Object.values(geometry.attributes)) {
      assert(attribute.array.every(Number.isFinite), work.id)
    }
    if (geometry.index) assert(geometry.index.array.every(i => i < geometry.attributes.position.count), work.id)
  }
  dispose(group)
}
console.log('Checked 999999 distinct parameter addresses and', works.length + samples.length, 'sculptures')

// A published code must keep resolving to its original sculpture
// even if the curator moves it or inserts another work before it.
const published = {
  hopf: 'HOPF-000001',
  'form-hopf': 'HOPF-000002',
  verification: 'HOPF-000003',
  'arc-cell': 'SPHERICAL-000001',
  klein: 'KLEIN-000001',
  'form-klein': 'KLEIN-000002',
  'golden-breath': 'GOLDEN-000001',
  review: 'GOLDEN-000002',
  direction: 'BLOCH-000001',
  research: 'ICOSA-000001',
  books: 'TAYLOR-000001',
  studio: 'GRAY-000001',
  outreach: 'CAPS-000001',
  publication: 'TRIDISK-000001',
  'form-mobius': 'MOBIUS-000001',
  'form-plane': 'PROJECTIVE-000001',
  'pascal-sail': 'PASCAL-000001',
  'fibonacci-bloom': 'FIBONACCI-000001',
  'chebyshev-weave': 'CHEBYSHEV-000001',
}
test('each structure starts at 000001 and follows its own published order', () => {
  const { at } = exhibition(works)
  const last = new Map()
  for (let i = 1; i <= works.length + Math.floor(works.length / 2); i++) {
    const [base, suffix] = at(i).code.split('-')
    const next = (last.get(base) ?? 0) + 1
    assert.equal(suffix, String(next).padStart(6, '0'), base)
    last.set(base, next)
  }
  assert.equal(last.get('HOPF'), 3)
})

test('codes survive reordering and independent acquisitions in the same release', () => {
  assert.deepEqual(Object.fromEntries(works.map(w => [w.id, w.code])), published)
  const extra = [
    { id: 'another-sail', code: 'PASCAL-000002' },
    { id: 'another-bloom', code: 'FIBONACCI-000002' },
    { id: 'new-base', code: 'NEWBASE-000001' },
  ]
  for (const catalogue of [works, [...extra, ...works.toReversed()]]) {
    const { at, position, size } = exhibition(catalogue)
    assert.equal(size, catalogue.length + 999999)
    for (const [id, code] of Object.entries(published)) {
      const slot = position(code)
      assert.ok(slot > 0, id)
      assert.equal(position(code.toLowerCase()), slot)
      assert.equal(at(slot).id, id)
      assert.equal(at(slot).code, code)
    }
    for (const entry of catalogue) assert.equal(at(position(entry.code)), entry)
    for (let n = 1; n <= 999999; n++) {
      const base = ['TORUSKNOT', 'RULED', 'SHELL', 'ENNEPER'][(n - 1) % 4]
      const { rank } = address(n)
      const code = base + '-' + String(rank + 1).padStart(6, '0')
      // Count published entries before this code. Only ENNEPER-230064 is absent.
      const order = rank * 4 + (n - 1) % 4 + 1 - Number(rank >= 230064)
      const slot = order <= Math.floor(catalogue.length / 2) ? 3 * order : catalogue.length + order
      assert.equal(position(code), slot, code)
      if (catalogue === works) {
        const work = at(slot)
        assert.equal(work.code, code)
        assert.equal(work.id, 'discover-' + n)
      }
    }
    assert.equal(at(position('SHELL-230064') + 1).code, 'TORUSKNOT-230065')
    assert.equal(at(size).code, 'ENNEPER-250000')
  }
})

test('unassigned codes and malformed links do not resolve', () => {
  const { position, at, size } = exhibition(works)
  for (const slot of [0, size + 1]) assert.throws(() => at(slot), RangeError)
  for (const id of ['klein', '017', '1000009', 'discover-9', 'discover-0', 'discover-01', 'discover-1bad', 'discover-1000000',
    '000', '999999', '001x', '1.5', '-1', '1e2', '1000000', '2000000', '', null, 1,
    'HOPF-000000', 'PASCAL-0000010', 'FIBONACCI-1', 'TORUSKNOT-000000', 'SHELL-250001',
    'ENNEPER-230064', 'SHELL-100001x', 'MISSING-000001']) {
    assert.equal(position(id), 0, String(id))
  }
})

test('reject ambiguous catalogue entries', () => {
  const code = 'PASCAL-000002'
  for (const entry of [{ id: 'hopf', code }, { id: 'x', code: 'HOPF-000001' },
    { id: 'discover-5', code }, { id: '120', code }, { id: 'x' }, { code },
    { id: 'x', code: 'pascal-1' }, { id: 'x', code: 'SHELL-000001' },
    { id: 'x', code: 'HOPF-000000' }]) {
    assert.throws(() => exhibition([...works, entry]), RangeError)
  }
})
