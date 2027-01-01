import { describe, expect, test } from '@rstest/core';
import { strFromU8, unzipSync } from 'fflate';
import { DEFAULT_CHARUCO_SPEC } from '@/features/targets/target';
import { DEFAULT_STL_OPTIONS, buildSheetGeometry } from '@/lib/sheets/geometry';
import { buildStlTriangles } from '@/lib/sheets/stl';
import { generatePrusaSlicer3mf, prusaSlicer3mfFileName } from '@/lib/sheets/prusa3mf';

const SPEC = { kind: 'checkerboard' as const, innerCols: 8, innerRows: 5, squareSizeMm: 20 };

function volumeMetadata(volume: Element): Record<string, string> {
  return Object.fromEntries(
    Array.from(volume.querySelectorAll('metadata')).map((meta) => [meta.getAttribute('key') ?? '', meta.getAttribute('value') ?? '']),
  );
}

describe('PrusaSlicer 2-color 3MF', () => {
  const geometry = buildSheetGeometry(SPEC, { ...DEFAULT_STL_OPTIONS, borderMm: 10, baseThicknessMm: 4, padReliefMm: 0.4 });

  test('packages one mesh with base on extruder 1 and raised pattern on extruder 2', () => {
    const bytes = generatePrusaSlicer3mf(geometry);
    const archive = unzipSync(bytes);
    expect(Object.keys(archive).sort()).toEqual(
      [
        '3D/3dmodel.model',
        '[Content_Types].xml',
        'Metadata/Slic3r_PE_model.config',
        '_rels/.rels',
      ].sort(),
    );

    const model = strFromU8(archive['3D/3dmodel.model']!);
    const config = strFromU8(archive['Metadata/Slic3r_PE_model.config']!);
    const combined = buildStlTriangles(geometry, 'combined');
    const base = buildStlTriangles(geometry, 'base');
    const pads = buildStlTriangles(geometry, 'pads');

    expect(model).toContain('unit="millimeter"');
    expect((model.match(/<triangle /g) ?? []).length).toBe(combined.length);

    const xml = new DOMParser().parseFromString(config, 'application/xml');
    expect(xml.querySelector('parsererror')).toBeNull();
    const object = xml.querySelector('object');
    expect(object?.getAttribute('instances_count')).toBe('1');
    const volumes = Array.from(xml.querySelectorAll('object > volume'));
    expect(volumes).toHaveLength(2);

    expect(volumes[0]?.getAttribute('firstid')).toBe('0');
    expect(volumes[0]?.getAttribute('lastid')).toBe(String(base.length - 1));
    expect(volumeMetadata(volumes[0]!)).toMatchObject({ name: 'Base', extruder: '1', volume_type: 'ModelPart' });

    expect(volumes[1]?.getAttribute('firstid')).toBe(String(base.length));
    expect(volumes[1]?.getAttribute('lastid')).toBe(String(combined.length - 1));
    expect(volumeMetadata(volumes[1]!)).toMatchObject({ name: 'Raised pattern', extruder: '2' });
    expect(pads.length).toBeGreaterThan(0);
  });

  test('file names identify the target and PrusaSlicer 2-color variant', () => {
    expect(prusaSlicer3mfFileName(SPEC)).toBe('checkerboard_8x5_20mm_2color_prusaslicer.3mf');
    expect(prusaSlicer3mfFileName(DEFAULT_CHARUCO_SPEC)).toBe('charuco_6x4_30mm_22.5mm_2color_prusaslicer.3mf');
  });
});
