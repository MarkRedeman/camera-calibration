import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { PerspectiveCamera } from 'three';
import { Rotate3D, RotateCcw } from 'lucide-react';
import { isCharuco, isCheckerboardCellDark, squareColumns, squareRows } from '@/domain/target';
import type { CheckerboardSpec, TargetSpec } from '@/domain/target';
import type { SheetGeometry, StlSheetOptions } from '@/lib/sheets/geometry';
import type { PdfSheetOptions } from '@/lib/sheets/pdf';
import { PAPER_SIZES_MM, pageSizeMm } from '@/lib/sheets/pdf';
import { boardHeightMm, boardWidthMm } from '@/domain/target';
import { cn } from '@/lib/cn';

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
    <div className="flex w-full justify-center rounded-[4px] border border-[#f7f7f4]/20 bg-[#02182f]/65 p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] sm:p-5">
      <div
        className="relative w-full max-w-[min(100%,30rem)] overflow-hidden rounded-[4px] bg-white shadow-[0_24px_60px_-24px_rgba(0,0,0,0.95)] ring-1 ring-black/20"
        style={{ aspectRatio: `${aspect}` }}
        role="img"
        aria-label={
          isCharuco(spec)
            ? `Preview of a ${PAPER_SIZES_MM[options.paper].label} ${options.orientation} sheet with a ${spec.squaresX} by ${spec.squaresY} ChArUco board`
            : `Preview of a ${PAPER_SIZES_MM[options.paper].label} ${options.orientation} sheet with a ${spec.innerCols} by ${spec.innerRows} checkerboard`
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
              <div className="grid h-full w-full place-items-center bg-white font-mono text-[0.6rem] uppercase tracking-[0.12em] text-neutral-400">
                Rendering AprilTag board…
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
        <div className="absolute -bottom-24 left-1/2 -translate-x-1/2 text-[0.65rem] text-mist-500">
          {quiet} mm quiet border
        </div>
      </div>
    </div>
  );
}

const INITIAL_PITCH = -0.55;
const INITIAL_YAW = 0.55;
const PITCH_LIMIT = 1.35;
const ROTATE_STEP = 0.12;

function clampPitch(value: number): number {
  return Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, value));
}

function detectWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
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
      <directionalLight position={[-140, -90, 110]} intensity={0.75} color="#8ce8ff" />
      <group rotation={[pitch, yaw, 0]}>
        <mesh position={[0, 0, -geometry.baseThicknessMm / 2]}>
          <boxGeometry args={[geometry.totalWidthMm, geometry.totalHeightMm, geometry.baseThicknessMm]} />
          <meshStandardMaterial color={base} roughness={0.74} metalness={0.03} />
        </mesh>
        {geometry.squares.length > 0
          ? geometry.squares.map((square, index) => {
              const x = square.xMm + square.sizeMm / 2 - geometry.totalWidthMm / 2;
              const y = geometry.totalHeightMm / 2 - (square.yMm + square.sizeMm / 2);
              const depth = square.raised ? geometry.padReliefMm : 0.06;
              return (
                <mesh key={index} position={[x, y, depth / 2]}>
                  <boxGeometry args={[square.sizeMm, square.sizeMm, depth]} />
                  <meshStandardMaterial
                    color={square.dark ? dark : light}
                    roughness={0.62}
                    metalness={0.04}
                  />
                </mesh>
              );
            })
          : geometry.raisedRects.map((rect, index) => {
              const x = rect.xMm + rect.widthMm / 2 - geometry.totalWidthMm / 2;
              const y = geometry.totalHeightMm / 2 - (rect.yMm + rect.heightMm / 2);
              return (
                <mesh key={index} position={[x, y, geometry.padReliefMm / 2]}>
                  <boxGeometry args={[rect.widthMm, rect.heightMm, geometry.padReliefMm]} />
                  <meshStandardMaterial color={dark} roughness={0.62} metalness={0.04} />
                </mesh>
              );
            })}
      </group>
    </>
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
  const [pitch, setPitch] = useState(INITIAL_PITCH);
  const [yaw, setYaw] = useState(INITIAL_YAW);
  const [dragging, setDragging] = useState(false);
  const [webglAvailable] = useState(detectWebGL);
  const dragRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);

  const resetView = () => {
    setPitch(INITIAL_PITCH);
    setYaw(INITIAL_YAW);
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    setDragging(true);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    drag.x = event.clientX;
    drag.y = event.clientY;
    setYaw((current) => current + dx * 0.008);
    setPitch((current) => clampPitch(current + dy * 0.008));
  };

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragging(false);
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setYaw((current) => current - ROTATE_STEP);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      setYaw((current) => current + ROTATE_STEP);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setPitch((current) => clampPitch(current - ROTATE_STEP));
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      setPitch((current) => clampPitch(current + ROTATE_STEP));
    } else if (event.key === 'Home' || event.key === '0') {
      event.preventDefault();
      resetView();
    }
  };

  const maxDim = Math.max(geometry.totalWidthMm, geometry.totalHeightMm);
  const cameraDistance = maxDim * 2.2;

  if (!webglAvailable) {
    return (
      <div className="flex min-h-64 items-center justify-center rounded-lg border border-signal-400/25 blueprint-well p-6 text-center text-xs leading-5 text-mist-400">
        Interactive 3D preview is unavailable in this browser. The STL files still download normally.
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-signal-400/30 blueprint-well p-3 sm:p-4">
      <div className="relative overflow-hidden rounded-[4px] border border-signal-300/20 bg-[#02182f]/80">
        <div
          role="application"
          tabIndex={0}
          aria-label={`Interactive 3D plate preview, ${geometry.totalWidthMm} by ${geometry.totalHeightMm} millimetres with ${isCharuco(spec) ? 'raised ChArUco pattern' : 'raised checkerboard pads'}. Drag or use the arrow keys to rotate.`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onDoubleClick={resetView}
          onKeyDown={handleKeyDown}
          className={cn(
            'relative h-64 touch-none select-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-signal-300 sm:h-72',
            dragging ? 'cursor-grabbing' : 'cursor-grab',
          )}
        >
          <Canvas
            frameloop="demand"
            dpr={[1, 2]}
            gl={{ alpha: true, antialias: true }}
            camera={{ position: [0, 0, cameraDistance], fov: 32, near: 1, far: cameraDistance * 8 }}
            fallback={
              <div className="grid h-full place-items-center px-6 text-center text-xs text-mist-400">
                Interactive 3D preview is unavailable in this browser.
              </div>
            }
          >
            <CameraRig distance={cameraDistance} />
            <PlateModel geometry={geometry} options={options} pitch={pitch} yaw={yaw} />
          </Canvas>
        </div>
        <span className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-[3px] border border-signal-300/25 bg-ink-950/70 px-2 py-1 font-mono text-[0.58rem] uppercase tracking-[0.14em] text-signal-300 backdrop-blur">
          <Rotate3D className="size-3" aria-hidden /> Drag to rotate
        </span>
        <button
          type="button"
          onClick={resetView}
          className="absolute right-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-[3px] border border-signal-300/25 bg-ink-950/75 px-2 py-1 font-mono text-[0.58rem] uppercase tracking-[0.1em] text-mist-300 backdrop-blur transition-colors hover:border-signal-300/50 hover:text-mist-100"
        >
          <RotateCcw className="size-3" aria-hidden /> Reset view
        </button>
        <span className="pointer-events-none absolute bottom-2.5 left-3 font-mono text-[0.56rem] uppercase tracking-[0.12em] text-mist-500">
          Arrow keys rotate · double-click resets
        </span>
      </div>
    </div>
  );
}
