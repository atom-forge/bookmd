/**
 * Converts an STL model (binary or text) to a GLB, which the 3D viewer can show. An STL has only triangles, usually in
 * millimetres with Z pointing up; the GLB says how to turn and scale them, and gives them one neutral colour. It has no
 * normals, so the viewer shades every face flat, as it is.
 */
export function stlToGlb(stl: ArrayBuffer): ArrayBuffer {
  const points = trianglesOf(stl), low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < points.length; i++) {
    low[i % 3] = Math.min(low[i % 3], points[i]);
    high[i % 3] = Math.max(high[i % 3], points[i]);
  }
  const text = JSON.stringify({
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, rotation: [-Math.SQRT1_2, 0, 0, Math.SQRT1_2], scale: [0.001, 0.001, 0.001] }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }],
    // Files in the wild often have some faces the wrong way round, so both sides are drawn.
    materials: [{ doubleSided: true, pbrMetallicRoughness: { baseColorFactor: [0.42, 0.47, 0.53, 1], metallicFactor: 0.1, roughnessFactor: 0.55 } }],
    accessors: [{ bufferView: 0, componentType: 5126, count: points.length / 3, type: 'VEC3', min: low, max: high }],
    bufferViews: [{ buffer: 0, byteLength: points.byteLength }], buffers: [{ byteLength: points.byteLength }]
  });
  const json = new TextEncoder().encode(text.padEnd(Math.ceil(text.length / 4) * 4));
  const glb = new ArrayBuffer(28 + json.length + points.byteLength), view = new DataView(glb);
  // Header, then the JSON and the binary chunk, each with its length and type.
  [0x46546c67, 2, glb.byteLength, json.length, 0x4e4f534a].forEach((value, i) => view.setUint32(i * 4, value, true));
  new Uint8Array(glb, 20).set(json);
  view.setUint32(20 + json.length, points.byteLength, true);
  view.setUint32(24 + json.length, 0x004e4942, true);
  new Float32Array(glb, 28 + json.length).set(points);
  return glb;
}

/** Nine coordinates for every triangle; broken triangles are left out. */
function trianglesOf(stl: ArrayBuffer): Float32Array {
  const view = new DataView(stl), size = stl.byteLength, count = size >= 84 ? view.getUint32(80, true) : 0;
  // A binary file may also begin with "solid", as a text one does, so its length decides.
  const exact = count > 0 && size === 84 + count * 50;
  const isText = !exact && /^\s*solid\b/i.test(new TextDecoder().decode(new Uint8Array(stl, 0, Math.min(size, 80))));
  const points: number[] | Float32Array = isText ? [] : new Float32Array(size >= 84 + count * 50 ? count * 9 : 0);
  let used = 0;
  const add = (triangle: number[]) => { if (triangle.every(Number.isFinite)) for (const value of triangle) points[used++] = value; };
  if (isText) {
    const numbers = [...new TextDecoder().decode(stl).matchAll(/\bvertex\s+(\S+)\s+(\S+)\s+(\S+)/gi)].flatMap(match => [Number(match[1]), Number(match[2]), Number(match[3])]);
    for (let i = 0; i + 9 <= numbers.length; i += 9) add(numbers.slice(i, i + 9));
  }
  else for (let i = 0; i < points.length / 9; i++) add(Array.from({ length: 9 }, (_, k) => view.getFloat32(96 + i * 50 + k * 4, true)));
  if (!used) throw new Error('Not an STL model');
  return points instanceof Float32Array ? points.subarray(0, used) : Float32Array.from(points);
}
