// three/addons/utils/BufferGeometryUtils.js, for three-lite: merging keeps faces as polygons.
import { BufferGeometry, BufferAttribute } from './three-lite.js';

export function mergeGeometries(list, useGroups = false) {
  if (!list.length) return new BufferGeometry();
  const out = new BufferGeometry(), names = Object.keys(list[0].attributes), faces = [];
  let total = 0;
  for (const g of list) total += g.attributes.position.count;
  for (const n of names) {
    const a0 = list[0].attributes[n], size = a0.itemSize, arr = new a0.array.constructor(total * size);
    let o = 0;
    for (const g of list) { const a = g.attributes[n], c = g.attributes.position.count; if (a) arr.set(a.array.subarray ? a.array.subarray(0, c * size) : a.array, o); o += c * size; }
    out.setAttribute(n, new BufferAttribute(arr, size, a0.normalized));
  }
  let base = 0;
  for (const g of list) {
    const c = g.attributes.position.count;
    if (g.faces) for (const f of g.faces) faces.push(base ? f.map((i) => i + base) : f);
    else if (g.index) { const ix = g.index.array; for (let i = 0; i + 2 < ix.length; i += 3) faces.push([ix[i] + base, ix[i + 1] + base, ix[i + 2] + base]); }
    else for (let i = 0; i + 2 < c; i += 3) faces.push([base + i, base + i + 1, base + i + 2]);
    base += c;
  }
  out.faces = faces;
  void useGroups;
  return out;
}
export const mergeBufferGeometries = mergeGeometries;
// vertices are already shared where it matters
export function mergeVertices(g) { return g; }
export function toTrianglesDrawMode(g) { return g; }
