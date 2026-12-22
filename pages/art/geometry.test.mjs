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
