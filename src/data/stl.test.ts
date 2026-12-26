import { expect, test } from 'bun:test';
import { stlToGlb } from './stl';

function binary(triangles: number[][], header = '') {
  const stl = new ArrayBuffer(84 + triangles.length * 50), view = new DataView(stl);
  new Uint8Array(stl).set(new TextEncoder().encode(header));
  view.setUint32(80, triangles.length, true);
  triangles.forEach((triangle, i) => triangle.forEach((value, k) => view.setFloat32(96 + i * 50 + k * 4, value, true)));
  return stl;
}
function parts(glb: ArrayBuffer) {
  const view = new DataView(glb), length = view.getUint32(12, true);
  expect([view.getUint32(0, true), view.getUint32(8, true), glb.byteLength % 4]).toEqual([0x46546c67, glb.byteLength, 0]);
  return { json: JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, length))), points: [...new Float32Array(glb, 28 + length)] };
}
const one = [0, 0, 0, 10, 0, 0, 0, 20, 5];

test('a binary STL, also one that begins with "solid"', () => {
  for (const header of ['', 'solid part']) {
    const { json, points } = parts(stlToGlb(binary([one, one], header)));
    expect(points).toEqual([...one, ...one]);
    expect(json.accessors[0]).toMatchObject({ count: 6, min: [0, 0, 0], max: [10, 20, 5] });
  }
});
test('a text STL', () => {
  const text = 'solid part\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1e1 0 0\nvertex 0 20 5.0\nendloop\nendfacet\nendsolid part';
  expect(parts(stlToGlb(new TextEncoder().encode(text).buffer as ArrayBuffer)).points).toEqual(one);
});
test('broken triangles are left out, and what is not an STL is an error', () => {
  expect(parts(stlToGlb(binary([[NaN, ...one.slice(1)], one]))).points).toEqual(one);
  for (const wrong of ['', 'solid empty\nendsolid', '<!DOCTYPE html>', 'x'.repeat(200)]) expect(() => stlToGlb(new TextEncoder().encode(wrong).buffer as ArrayBuffer)).toThrow('Not an STL');
});
