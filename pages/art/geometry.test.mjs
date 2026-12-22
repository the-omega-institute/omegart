import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from '../../theme/viz/vendor/three.module.min.js'
import { works } from '../../static/art/catalog.js'
import { address, discovery, exhibition } from '../../static/art/discover.js'
import { sculpture } from '../../static/art/geometry.js'

const vector = (attribute, i) => new THREE.Vector3().fromBufferAttribute(attribute, i)
const lines = group => group.children.find(part => part.isLineSegments && part.geometry.userData.paths).geometry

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
    return circles
  })
  assert.deepEqual(samples[0], samples[1])
})

function shore(group) {
  const { attributes: { position, color }, userData: { paths } } = lines(group)
  assert.equal(paths.length, 169)
  const broken = []
  paths.forEach(({ first, steps }, i) => {
    const next = paths.at(-1 - i).first
    assert(vector(position, first + steps).distanceTo(vector(position, next)) < 1e-6, `strand ${i}`)
    if (vector(color, first + steps).distanceTo(vector(color, next)) > 1e-6) broken.push(i)
  })
  assert.equal(broken.length, 0, `colour breaks at ${broken.length} seams, including ${broken.slice(0, 3)}`)
  assert(vector(color, paths[32].first).z > 0.5, 'retain the pearl highlight')
  // Check the illuminated surface too. Its two ends meet with reversed
  // orientation, but the highlight and the grooves continue along the strip.
  const surface = group.children.find(part => part.isMesh).geometry.attributes
  const stride = paths[0].steps + 1
  for (let i = 0; i < surface.position.count; i += stride) {
    const j = surface.position.count - 1 - i
    assert(vector(surface.position, i).distanceTo(vector(surface.position, j)) < 1e-6)
    assert(vector(surface.normal, i).dot(vector(surface.normal, j)) < -0.999)
    assert(vector(surface.strand, i).dot(vector(surface.strand, j)) > 0.999)
    assert.equal(surface.uv.getX(i), surface.uv.getX(j))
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

function facets(group) {
  const vertices = closedSurface(group)
  assert.equal(vertices.size, 12)
  assert.deepEqual([...vertices.values()], Array(12).fill(5)) // 60 corners, 20 triangles
}

for (const invalid of [0, -1, 1.5, NaN, 1000000]) {
  assert.throws(() => discovery(invalid), RangeError)
}
assert.equal(new Set(works.map(w => w.id)).size, 16)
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
  if (work.id === 'form-mobius') await test('reversed shore seams', () => shore(group))
  if (work.id === 'studio') await test('eight joined turns', () => stroke(group))
  if (work.id === 'research') await test('twenty crystal facets', () => facets(group))
  for (const { geometry, material } of group.children) {
    for (const attribute of Object.values(geometry.attributes)) {
      assert(attribute.array.every(Number.isFinite), work.id)
    }
    if (geometry.index) assert(geometry.index.array.every(i => i < geometry.attributes.position.count), work.id)
    geometry.dispose()
    material.dispose()
  }
}
console.log('Checked 999999 distinct parameter addresses and', works.length + samples.length, 'sculptures')

const { at, position, size } = exhibition(works)
assert.equal(size, 1000015)
for (const id of ['bad', 'discover-0', 'discover-01', 'discover-1bad', 'discover-1000000']) {
  assert.equal(position(id), 0)
}
assert.equal(at(3).id, 'discover-1')
assert.equal(at(4).id, 'klein')
assert.equal(at(24).id, 'discover-8')
assert.equal(at(25).id, 'discover-9')
assert.equal(at(size).id, 'discover-999999')
for (const i of [...Array.from({ length: 25 }, (_, n) => n + 1), 29, 13078, size]) {
  assert.equal(position(at(i).id), i)
}
