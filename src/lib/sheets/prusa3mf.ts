import { strToU8, zipSync } from 'fflate';
import type { TargetSpec } from '@/features/targets/target';
import { isCharuco } from '@/features/targets/target';
import type { SheetGeometry } from './geometry';
import { buildStlTriangles, type Triangle, type Vec3 } from './stl';

interface IndexedMesh {
  vertices: Vec3[];
  triangles: Array<[number, number, number]>;
}

function cleanNumber(value: number): string {
  const rounded = Math.round(value * 10000) / 10000;
  return Object.is(rounded, -0) ? '0' : String(rounded);
}

function vertexKey(vertex: Vec3): string {
  return `${cleanNumber(vertex.x)},${cleanNumber(vertex.y)},${cleanNumber(vertex.z)}`;
}

function indexTriangles(triangles: readonly Triangle[]): IndexedMesh {
  const vertices: Vec3[] = [];
  const indices = new Map<string, number>();
  const indexed: Array<[number, number, number]> = [];

  const vertexIndex = (vertex: Vec3): number => {
    const key = vertexKey(vertex);
    const existing = indices.get(key);
    if (existing !== undefined) return existing;
    const next = vertices.length;
    vertices.push(vertex);
    indices.set(key, next);
    return next;
  };

  for (const triangle of triangles) {
    indexed.push([vertexIndex(triangle.a), vertexIndex(triangle.b), vertexIndex(triangle.c)]);
  }
  return { vertices, triangles: indexed };
}

function xmlEscape(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

interface VolumeRange {
  name: string;
  extruder: 1 | 2;
  firstId: number;
  lastId: number;
}

function modelXml(mesh: IndexedMesh, objectName: string): string {
  const vertices = mesh.vertices
    .map(
      (vertex) =>
        `     <vertex x="${cleanNumber(vertex.x)}" y="${cleanNumber(vertex.y)}" z="${cleanNumber(vertex.z)}"/>`,
    )
    .join('\n');
  const triangles = mesh.triangles
    .map(([v1, v2, v3]) => `     <triangle v1="${v1}" v2="${v2}" v3="${v3}"/>`)
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:slic3rpe="http://schemas.slic3r.org/3mf/2017/06">
 <metadata name="slic3rpe:Version3mf">1</metadata>
 <metadata name="Title">${xmlEscape(objectName)}</metadata>
 <metadata name="Application">Camera Calibration Lab</metadata>
 <resources>
  <object id="1" type="model" name="${xmlEscape(objectName)}">
   <mesh>
    <vertices>
${vertices}
    </vertices>
    <triangles>
${triangles}
    </triangles>
   </mesh>
  </object>
 </resources>
 <build>
  <item objectid="1" transform="1 0 0 0 1 0 0 0 1 0 0 0" printable="1"/>
 </build>
</model>
`;
}

function modelConfigXml(objectName: string, volumes: readonly VolumeRange[]): string {
  const volumeXml = volumes
    .map(
      (volume) => `  <volume firstid="${volume.firstId}" lastid="${volume.lastId}">
   <metadata type="volume" key="name" value="${xmlEscape(volume.name)}"/>
   <metadata type="volume" key="volume_type" value="ModelPart"/>
   <metadata type="volume" key="extruder" value="${volume.extruder}"/>
   <mesh edges_fixed="0" degenerate_facets="0" facets_removed="0" facets_reversed="0" backwards_edges="0"/>
  </volume>`,
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<config>
 <object id="1" instances_count="1">
  <metadata type="object" key="name" value="${xmlEscape(objectName)}"/>
  <metadata type="object" key="extruder" value="0"/>
${volumeXml}
 </object>
</config>
`;
}

const CONTENT_TYPES_XML = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
 <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
 <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>
</Types>
`;

const RELATIONSHIPS_XML = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
 <Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>
</Relationships>
`;

/**
 * Build a PrusaSlicer project (.3mf) that assigns the flat substrate to
 * extruder 1 and the raised pattern to extruder 2.
 *
 * PrusaSlicer reads per-volume extruders from Metadata/Slic3r_PE_model.config,
 * using firstid/lastid triangle ranges into the single mesh in 3D/3dmodel.model.
 */
export function generatePrusaSlicer3mf(geometry: SheetGeometry): Uint8Array {
  const baseTriangles = buildStlTriangles(geometry, 'base');
  const padTriangles = buildStlTriangles(geometry, 'pads');
  const triangles = [...baseTriangles, ...padTriangles];
  const mesh = indexTriangles(triangles);

  const volumes: VolumeRange[] = [
    {
      name: 'Base',
      extruder: 1,
      firstId: 0,
      lastId: Math.max(0, baseTriangles.length - 1),
    },
  ];
  if (padTriangles.length > 0) {
    volumes.push({
      name: 'Raised pattern',
      extruder: 2,
      firstId: baseTriangles.length,
      lastId: triangles.length - 1,
    });
  }

  const objectName = 'Calibration plate';
  return zipSync(
    {
      '[Content_Types].xml': strToU8(CONTENT_TYPES_XML),
      '_rels/.rels': strToU8(RELATIONSHIPS_XML),
      '3D/3dmodel.model': strToU8(modelXml(mesh, objectName)),
      'Metadata/Slic3r_PE_model.config': strToU8(modelConfigXml(objectName, volumes)),
    },
    { level: 6 },
  );
}

export function prusaSlicer3mfFileName(spec: TargetSpec): string {
  if (isCharuco(spec)) {
    return `charuco_${spec.squaresX}x${spec.squaresY}_${spec.squareSizeMm}mm_${spec.markerSizeMm}mm_2color_prusaslicer.3mf`;
  }
  return `checkerboard_${spec.innerCols}x${spec.innerRows}_${spec.squareSizeMm}mm_2color_prusaslicer.3mf`;
}
