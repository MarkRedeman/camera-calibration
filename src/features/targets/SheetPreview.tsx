import { useEffect } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { PerspectiveCamera } from 'three';
import { Rotate3D, RotateCcw } from 'lucide-react';
import { isCharuco, isCheckerboardCellDark, squareColumns, squareRows } from '@/features/targets/target';
import type { CheckerboardSpec, TargetSpec } from '@/features/targets/target';
import type { SheetGeometry, StlSheetOptions } from '@/lib/sheets/geometry';
import type { PdfSheetOptions } from '@/lib/sheets/pdf';
import { PAPER_SIZES_MM, pageSizeMm } from '@/lib/sheets/pdf';
import { boardHeightMm, boardWidthMm } from '@/features/targets/target';
import { cn } from '@/lib/cn';
import { useOrbitView } from '@/lib/useOrbitView';

function PatternSquares({ spec }: { spec: CheckerboardSpec }) {
  const cols = squareColumns(spec);
  const rows = squareRows(spec);
  return (
    <div
      className="grid h-full w-full overflow-hidden rounded-[2px]"
      style={{ gridTemplateColumns: `repeat(${cols}, 1fr)`, gridTemplateRows: `repeat(${rows}, 1fr)` }}
      aria-hidden
    >
      {Array.from({ length: cols * rows }, (_, index) => {
        const col = index % cols;
        const row = Math.floor(index / cols);
        return (
          <div
            key={index}
            style={{ backgroundColor: isCheckerboardCellDark(col, row) ? '#0a0a0c' : '#f7f7f4' }}
          />
        );
      })}
    </div>
  );
}

export function PdfPagePreview({
  spec,
  options,
  charucoImageUrl,
}: {
  spec: TargetSpec;
  options: PdfSheetOptions;
  charucoImageUrl?: string | null;
}) {
  const page = pageSizeMm(options.paper, options.orientation);
  const boardW = boardWidthMm(spec);
  const boardH = boardHeightMm(spec);
  const quiet = Math.max(0, options.quietBorderMm);
  const widthPct = (boardW / page.width) * 100;
  const heightPct = (boardH / page.height) * 100;
  const aspect = page.width / page.height;

  return (
    <div className="flex w-full flex-col items-center gap-3 py-2">
      <div
        className="relative w-full overflow-hidden rounded-md bg-white shadow-xl ring-1 ring-black/10 transition-[max-width,aspect-ratio] duration-300"
        style={{ aspectRatio: `${aspect}`, maxWidth: `${aspect * 18}rem` }}
        role="img"
        aria-label={
          isCharuco(spec)
            ? `Preview: ${PAPER_SIZES_MM[options.paper].label} ${options.orientation} sheet with ${spec.squaresX} by ${spec.squaresY} ChArUco squares`
            : `Preview: ${PAPER_SIZES_MM[options.paper].label} ${options.orientation} sheet with ${spec.innerCols} by ${spec.innerRows} checkerboard inner corners`
        }
      >
        <div
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-[54%] shadow-[0_0_0_1px_rgba(0,0,0,0.08)]"
          style={{ width: `${widthPct}%`, height: `${heightPct}%` }}
        >
          {isCharuco(spec) ? (
            charucoImageUrl ? (
              <img src={charucoImageUrl} alt="" aria-hidden className="h-full w-full object-fill" draggable={false} />
            ) : (
              <div className="grid h-full w-full place-items-center bg-white text-xs text-neutral-700">
                ChArUco preview unavailable
              </div>
            )
          ) : (
            <PatternSquares spec={spec} />
          )}
        </div>
        <div className="absolute bottom-[4%] left-[6%] right-[6%]">
          <div className="flex items-center gap-2">
            <div className="h-[3px] flex-1 bg-neutral-900" />
            <span className="text-[0.5rem] font-semibold tracking-wide text-neutral-600">100 mm scale bar</span>
          </div>
          <div className="mt-1.5 h-[3px] w-2/3 rounded-full bg-neutral-300" />
          <div className="mt-1 h-[3px] w-1/2 rounded-full bg-neutral-200" />
        </div>
        <div className="absolute inset-0 ring-1 ring-inset ring-black/5" />
      </div>
      <p className="text-xs text-ink-mute">{PAPER_SIZES_MM[options.paper].label} · {options.orientation} · {quiet} mm white margin</p>
    </div>
  );
}

function CameraRig({ distance }: { distance: number }) {
  const { camera, invalidate } = useThree();

  useEffect(() => {
    if (camera instanceof PerspectiveCamera) {
      camera.position.set(0, 0, distance);
      camera.lookAt(0, 0, 0);
      camera.updateProjectionMatrix();
      invalidate();
    }
  }, [camera, distance, invalidate]);

  return null;
}

function PlateBase({ geometry, base }: { geometry: SheetGeometry; base: string }) {
  return (
    <mesh position={[0, 0, -geometry.baseThicknessMm / 2]}>
      <boxGeometry args={[geometry.totalWidthMm, geometry.totalHeightMm, geometry.baseThicknessMm]} />
      <meshStandardMaterial color={base} roughness={0.74} metalness={0.03} />
    </mesh>
  );
}

function PlateSquares({
  geometry,
  light,
  dark,
}: {
  geometry: SheetGeometry;
  light: string;
  dark: string;
}) {
  return (
    <>
      {geometry.squares.map((square, index) => {
        const x = square.xMm + square.sizeMm / 2 - geometry.totalWidthMm / 2;
        const y = geometry.totalHeightMm / 2 - (square.yMm + square.sizeMm / 2);
        const depth = square.raised ? geometry.padReliefMm : 0.06;
        return (
          <mesh key={index} position={[x, y, depth / 2]}>
            <boxGeometry args={[square.sizeMm, square.sizeMm, depth]} />
            <meshStandardMaterial color={square.dark ? dark : light} roughness={0.62} metalness={0.04} />
          </mesh>
        );
      })}
    </>
  );
}

function PlateRaisedRects({ geometry, dark }: { geometry: SheetGeometry; dark: string }) {
  return (
    <>
      {geometry.raisedRects.map((rect, index) => {
        const x = rect.xMm + rect.widthMm / 2 - geometry.totalWidthMm / 2;
        const y = geometry.totalHeightMm / 2 - (rect.yMm + rect.heightMm / 2);
        return (
          <mesh key={index} position={[x, y, geometry.padReliefMm / 2]}>
            <boxGeometry args={[rect.widthMm, rect.heightMm, geometry.padReliefMm]} />
            <meshStandardMaterial color={dark} roughness={0.62} metalness={0.04} />
          </mesh>
        );
      })}
    </>
  );
}

function PlateModel({
  geometry,
  options,
  pitch,
  yaw,
}: {
  geometry: SheetGeometry;
  options: StlSheetOptions;
  pitch: number;
  yaw: number;
}) {
  const { invalidate } = useThree();

  useEffect(() => {
    invalidate();
  }, [invalidate, pitch, yaw, geometry, options]);

  const inverted = geometry.invertParity;
  const light = inverted ? '#1d1f22' : '#e8e8e3';
  const dark = inverted ? '#f1f1ec' : '#17191c';
  const base = inverted ? '#0f1114' : '#d7d7d0';

  return (
    <>
      <ambientLight intensity={0.85} />
      <directionalLight position={[90, 130, 190]} intensity={2.3} />
      <directionalLight position={[-140, -90, 110]} intensity={0.75} color="#f2c8b8" />
      <group rotation={[pitch, yaw, 0]}>
        <PlateBase geometry={geometry} base={base} />
        {geometry.squares.length > 0 ? (
          <PlateSquares geometry={geometry} light={light} dark={dark} />
        ) : (
          <PlateRaisedRects geometry={geometry} dark={dark} />
        )}
      </group>
    </>
  );
}

function PreviewHint() {
  return (
    <span className="pointer-events-none absolute left-2 top-3 inline-flex items-center gap-1.5 rounded-full border border-line/70 bg-surface/85 px-2 py-1 text-xs font-medium text-ink-mute backdrop-blur">
      <Rotate3D className="size-3" aria-hidden /> Drag to rotate
    </span>
  );
}

function PreviewKeyHint() {
  return (
    <span className="pointer-events-none absolute bottom-2.5 left-3 text-xs text-ink-faint pointer-coarse:hidden">
      Arrow keys rotate · double-click resets
    </span>
  );
}

export function StlPlatePreview({
  spec,
  options,
  geometry,
}: {
  spec: TargetSpec;
  options: StlSheetOptions;
  geometry: SheetGeometry;
}) {
  const view = useOrbitView();

  const maxDim = Math.max(geometry.totalWidthMm, geometry.totalHeightMm);
  const cameraDistance = maxDim * 2.2;

  if (!view.webglAvailable) {
    return (
      <div className="flex min-h-64 items-center justify-center rounded-xl border border-line/70 preview-well p-6 text-center text-xs leading-5 text-ink-mute">
        Interactive 3D preview is unavailable in this browser. The STL files still download normally.
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-line/70 preview-well p-3 sm:p-4">
      <div className="relative overflow-hidden rounded-lg border border-line/70 bg-paper-deep/60">
        <div
          role="application"
          tabIndex={0}
          aria-label={`Interactive 3D plate preview, ${geometry.totalWidthMm} by ${geometry.totalHeightMm} millimetres with ${isCharuco(spec) ? 'raised ChArUco pattern' : 'raised checkerboard pads'}. Drag or use the arrow keys to rotate.`}
          onPointerDown={view.handlePointerDown}
          onPointerMove={view.handlePointerMove}
          onPointerUp={view.endDrag}
          onPointerCancel={view.endDrag}
          onDoubleClick={view.resetView}
          onKeyDown={view.handleKeyDown}
          className={cn(
            'relative h-64 touch-none select-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent sm:h-72',
            view.dragging ? 'cursor-grabbing' : 'cursor-grab',
          )}
        >
          <Canvas
            frameloop="demand"
            dpr={[1, 2]}
            gl={{ alpha: true, antialias: true }}
            camera={{ position: [0, 0, cameraDistance], fov: 32, near: 1, far: cameraDistance * 8 }}
            fallback={
              <div className="grid h-full place-items-center px-6 text-center text-xs text-ink-mute">
                Interactive 3D preview is unavailable in this browser.
              </div>
            }
          >
            <CameraRig distance={cameraDistance} />
            <PlateModel geometry={geometry} options={options} pitch={view.pitch} yaw={view.yaw} />
          </Canvas>
        </div>
        <PreviewHint />
        <button
          type="button"
          onClick={view.resetView}
          className="absolute right-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-full border border-line/70 bg-surface/85 px-2.5 py-1 text-[0.7rem] font-medium text-ink-soft backdrop-blur transition-colors hover:border-ink/30 hover:text-ink"
        >
          <RotateCcw className="size-3" aria-hidden /> <span className="max-sm:sr-only">Reset view</span>
        </button>
        <PreviewKeyHint />
      </div>
    </div>
  );
}
