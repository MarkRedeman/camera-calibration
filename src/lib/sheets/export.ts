import type { Triangle } from './stl';

export interface ParsedStl {
  triangleCount: number;
  min: [number, number, number];
  max: [number, number, number];
  triangles: Triangle[];
}

/** Minimal binary STL reader used by tests and geometry verification. */
export function parseBinaryStl(bytes: Uint8Array): ParsedStl {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const triangleCount = view.getUint32(80, true);
  if (bytes.byteLength !== 84 + triangleCount * 50) {
    throw new Error('Not a valid binary STL: byte length does not match triangle count.');
  }
  const triangles: Triangle[] = [];
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  let offset = 84;
  for (let i = 0; i < triangleCount; i += 1) {
    const normal = {
      x: view.getFloat32(offset, true),
      y: view.getFloat32(offset + 4, true),
      z: view.getFloat32(offset + 8, true),
    };
    offset += 12;
    const vertices = [] as Array<{ x: number; y: number; z: number }>;
    for (let v = 0; v < 3; v += 1) {
      const x = view.getFloat32(offset, true);
      const y = view.getFloat32(offset + 4, true);
      const z = view.getFloat32(offset + 8, true);
      offset += 12;
      vertices.push({ x, y, z });
      const values = [x, y, z] as const;
      for (let axis = 0; axis < 3; axis += 1) {
        min[axis] = Math.min(min[axis]!, values[axis]!);
        max[axis] = Math.max(max[axis]!, values[axis]!);
      }
    }
    offset += 2;
    triangles.push({ normal, a: vertices[0]!, b: vertices[1]!, c: vertices[2]! });
  }
  return { triangleCount, min, max, triangles };
}

/**
 * Checks that every edge is used an even number of times. Separate closed
 * boxes use each edge twice; diagonally touching pads in the combined STL
 * share corner edges four times, which is still boundary-free.
 */
export function verifyClosedMesh(triangles: readonly Triangle[]): { closed: boolean; edges: number; boundaryEdges: number } {
  const edgeUse = new Map<string, number>();
  const keyOf = (p: { x: number; y: number; z: number }) =>
    `${p.x.toFixed(4)},${p.y.toFixed(4)},${p.z.toFixed(4)}`;
  const addEdge = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => {
    const ka = keyOf(a);
    const kb = keyOf(b);
    const key = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
    edgeUse.set(key, (edgeUse.get(key) ?? 0) + 1);
  };
  for (const t of triangles) {
    addEdge(t.a, t.b);
    addEdge(t.b, t.c);
    addEdge(t.c, t.a);
  }
  let boundaryEdges = 0;
  for (const count of edgeUse.values()) {
    // Each closed box contributes two triangles per edge. In the combined STL,
    // diagonally adjacent raised pads touch along a vertical corner edge, so
    // that edge is shared by four triangles (two from each pad). Even counts
    // still mean there is no open boundary; odd counts would be unclosed.
    if (count % 2 !== 0) boundaryEdges += 1;
  }
  return { closed: boundaryEdges === 0, edges: edgeUse.size, boundaryEdges };
}
