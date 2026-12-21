import assert from 'node:assert/strict'
import * as THREE from '../../theme/viz/vendor/three.module.min.js'
import { works } from '../../static/art/catalog.js'
import { address, discovery } from '../../static/art/discover.js'
import { sculpture } from '../../static/art/geometry.js'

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
  for (const { geometry, material } of group.children) {
    assert(geometry.attributes.position.array.every(Number.isFinite), work.id)
    geometry.dispose()
    material.dispose()
  }
}
console.log('Checked 999999 distinct parameter addresses and', works.length + samples.length, 'sculptures')
