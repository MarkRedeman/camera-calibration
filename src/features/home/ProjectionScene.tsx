import { memo, useEffect, useMemo } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { DoubleSide, OrthographicCamera, Quaternion, SRGBColorSpace, Vector3 } from 'three';
import { Rotate3D, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/primitives';
import { isCheckerboardCellDark } from '@/features/targets/target';
import type { useOrbitView } from '@/lib/useOrbitView';
import { columns, rows, square, frame, project, type CameraModel, type ProjectedCorner } from './projection';

type Point = [number, number, number];
type Setup = { model: CameraModel; corner: ProjectedCorner };
const cyan = '#56defe';
const gold = '#ffc857';
const ink = '#112539';
const origin: Point = [0, 0, 0];

// World axes: camera looks along +X, its image right is +Z, down is −Y.
function world(point: ProjectedCorner): Point {
  return [point.Z, -point.Y, point.X];
}

function Wire({ points, color = cyan, opacity = 1 }: { points: Point[]; color?: string; opacity?: number }) {
  const data = new Float32Array(points.flat());
  return (
    <lineSegments>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[data, 3]} />
      </bufferGeometry>
      <lineBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} />
    </lineSegments>
  );
}

function Body({ position, size, color }: { position: Point; size: Point; color: string }) {
  return <mesh position={position}>
    <boxGeometry args={size} />
    <meshStandardMaterial color={color} roughness={0.62} />
  </mesh>;
}

const CameraBody = memo(function CameraBody() {
  return (
    <group>
      <Body position={[-52, 0, 0]} size={[32, 58, 87]} color="#42627f" />
      <Body position={[-52, 29, 0]} size={[33, 5, 88]} color="#9fbfd5" />
      <Body position={[-51, 34, -7]} size={[22, 10, 31]} color={ink} />
      <Body position={[-54, 0, 36]} size={[36, 56, 20]} color={ink} />
      <Body position={[-69, 0, -9]} size={[4, 42, 57]} color="#060d1d" />
      <Body position={[-71, 0, -9]} size={[1, 36, 51]} color="#155680" />
      <Body position={[-72, 14, 35]} size={[3, 4, 7]} color={cyan} />
      <mesh position={[-49, 34, 33]}><cylinderGeometry args={[7, 7, 5, 24]} /><meshStandardMaterial color="#b4d1e6" /></mesh>
      <mesh rotation={[0, 0, Math.PI / 2]} position={[-73, -4, 35]}><cylinderGeometry args={[6, 6, 3, 24]} /><meshStandardMaterial color="#94aabe" /></mesh>
      <Wire points={[-20, 0, 20].flatMap<Point>((offset) => [[-72, -2, offset - 9], [-72, 2, offset - 9], [-72, 0, offset - 11], [-72, 0, offset - 7]])} />
      {Array.from({ length: 12 }, (_, i) => (
        <mesh key={i} rotation={[0, 0, Math.PI / 2]} position={[-34.5 + i * 3, 0, 0]}>
          <cylinderGeometry args={[i % 2 ? 22 : 23, i % 2 ? 22 : 23, 3, 48]} />
          <meshStandardMaterial color={i === 9 ? cyan : i % 2 ? ink : '#36506a'} />
        </mesh>
      ))}
      <mesh position={[0.2, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
        <circleGeometry args={[17, 48]} /><meshBasicMaterial color="#05385a" />
      </mesh>
    </group>
  );
});

const Checkerboard = memo(function Checkerboard({ model, onSelect }: { model: CameraModel; onSelect: (index: number) => void }) {
  return (
    <group position={[model.distance, 0, 0]} rotation={[0, -model.tilt * Math.PI / 180, 0]}>
      <Body position={[2, 0, 0]} size={[4, rows * square + 14, columns * square + 14]} color="#e1f1fc" />
      <mesh rotation={[0, -Math.PI / 2, 0]} position={[-0.5, 0, 0]} onClick={({ uv, delta }) => {
        if (!uv || delta > 4) return;
        const col = Math.max(1, Math.min(columns - 1, Math.round(uv.x * columns)));
        const row = Math.max(1, Math.min(rows - 1, Math.round((1 - uv.y) * rows)));
        onSelect((row - 1) * (columns - 1) + col - 1);
      }}>
        <planeGeometry args={[columns * square, rows * square]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      {Array.from({ length: columns * rows }, (_, i) => {
        const col = i % columns;
        const row = Math.floor(i / columns);
        if (!isCheckerboardCellDark(col, row)) return null;
        return <Body key={i} position={[-0.2, (rows / 2 - row - 0.5) * square, (col + 0.5 - columns / 2) * square]}
          size={[0.4, square, square]} color="#091828" />;
      })}
    </group>
  );
});

// The ray intersects the ideal pinhole image. The gold segment shows the
// displacement to the distorted pixel seen in Camera view.
function drawImagePlane(model: CameraModel) {
  const canvas = document.createElement('canvas');
  canvas.width = frame.width;
  canvas.height = frame.height;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = cyan;
  ctx.globalAlpha = 0.14;
  ctx.fillRect(0, 0, frame.width, frame.height);

  const pinhole = { ...model, distortion: 0 };
  function fill(col: number, row: number, width: number, height: number) {
    ctx.beginPath();
    for (const [x, y] of [[0, 0], [width, 0], [width, height], [0, height]] as const) {
      const { u, v } = project(pinhole, col + x, row + y);
      ctx.lineTo(u, v);
    }
    ctx.fill();
  }
  const margin = 7 / square;
  ctx.globalAlpha = 0.68;
  ctx.fillStyle = '#e1f1fc';
  fill(-margin, -margin, columns + 2 * margin, rows + 2 * margin);
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = ink;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      if (isCheckerboardCellDark(col, row)) fill(col, row, 1, 1);
    }
  }
  return canvas;
}

const Projection = memo(function Projection({ model, corner }: Setup) {
  // A virtual plane in front of the camera keeps this pinhole diagram upright.
  const unit = 0.19;
  const d = unit * model.focal;
  const w = frame.width * unit / 2;
  const h = frame.height * unit / 2;
  const ideal: Point = [d, -corner.y * d, corner.x * d];
  const pixel: Point = [d, h - corner.v * unit, corner.u * unit - w];
  const ray = new Vector3(...world(corner));
  const rotation = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), ray.clone().normalize());
  const guides: Point[] = [];
  const image = useMemo(() => drawImagePlane(model), [model]);
  for (const y of [-h, h]) {
    guides.push([d, y, -w], [d, y, w]);
    for (const z of [-w, w]) guides.push(origin, [d, y, z]);
  }
  for (const z of [-w, w]) guides.push([d, -h, z], [d, h, z]);
  const rays: Point[] = [];
  for (const col of [0, columns]) {
    for (const row of [0, rows]) rays.push(origin, world(project(model, col, row)));
  }
  return (
    <>
      <Wire points={guides} opacity={0.9} />
      <Wire points={rays} opacity={0.32} />
      <mesh position={[d, 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[w * 2, h * 2]} />
        <meshBasicMaterial side={DoubleSide} transparent depthWrite={false}>
          <canvasTexture attach="map" args={[image]} colorSpace={SRGBColorSpace} />
        </meshBasicMaterial>
      </mesh>
      <mesh position={ray.clone().multiplyScalar(0.5)} quaternion={rotation}>
        <cylinderGeometry args={[0.75, 0.75, ray.length(), 10]} />
        <meshBasicMaterial color={gold} />
      </mesh>
      <Wire points={[ideal, pixel]} color={gold} />
      {[world(corner), pixel, origin].map((point, i) => (
        <mesh key={i} position={point} renderOrder={2}>
          <sphereGeometry args={[i === 2 ? 3 : 4.5, 20, 12]} />
          <meshBasicMaterial color={gold} transparent depthTest={false} />
        </mesh>
      ))}
    </>
  );
});

function FitScene({ distance, pitch }: { distance: number; pitch: number }) {
  const { camera, size, invalidate } = useThree();
  useEffect(() => {
    if (!(camera instanceof OrthographicCamera)) return;
    const verticalSpan = (distance + 150) * Math.abs(Math.sin(pitch)) + 140 * Math.cos(pitch);
    camera.zoom = Math.min(size.width / (distance + 155), size.height / Math.max(distance * 0.42 + 155, verticalSpan - 25));
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, distance, pitch, size, invalidate]);
  return null;
}

export function ProjectionScene({ model, corner, onSelect, view }: Setup & {
  onSelect: (index: number) => void;
  view: ReturnType<typeof useOrbitView>;
}) {
  if (!view.webglAvailable) return (
    <div className="flex flex-col justify-center gap-3 p-5 text-sm leading-6 text-ink-mid sm:p-8">
      <h3 className="text-lg font-semibold text-ink">Explore the camera view</h3>
      <p>The 3D setup needs WebGL 2. You can still select corners and adjust the simulated camera.</p>
      <p>Try setting the tilt and distortion to zero. Now move the sheet farther away, then increase the focal length. Can you make the squares the same size as before?</p>
    </div>
  );
  return (
    <div className="relative min-w-0 bg-paper/80">
      <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-2 px-4 pt-3 sm:px-5">
        <span className="inline-flex items-center gap-2 text-sm font-medium"><Rotate3D className="size-4 text-accent" aria-hidden />3D setup</span>
        <Button variant="ghost" size="sm" icon={<RotateCcw className="size-4" aria-hidden />} onClick={view.resetView}>Reset view</Button>
      </div>
      <div role="application" tabIndex={0} aria-label="3D camera, image plane and checkerboard. Drag or use arrow keys to rotate. Home resets the view."
        onKeyDown={view.handleKeyDown} onPointerDown={view.handlePointerDown} onPointerMove={view.handlePointerMove}
        onPointerUp={view.endDrag} onPointerCancel={view.endDrag} onDoubleClick={view.resetView}
        className={`h-[clamp(16rem,66vw,26rem)] touch-none outline-offset-[-3px] lg:h-full ${view.dragging ? 'cursor-grabbing' : 'cursor-grab'}`}>
        <Canvas orthographic camera={{ position: [0, 0, 900], near: 1, far: 2000 }} frameloop="demand" dpr={[1, 2]} gl={{ alpha: true, antialias: true }}>
          <FitScene distance={model.distance} pitch={view.pitch} />
          <ambientLight intensity={1.15} />
          <directionalLight position={[-200, 400, 250]} intensity={2.15} />
          <directionalLight position={[100, 80, -150]} intensity={1.5} color="#87caff" />
          <group position={[0, -12, 0]} rotation={[view.pitch, view.yaw, 0]}>
            <gridHelper args={[1400, 56, '#315775', '#183854']} position={[0, -82, 0]} />
            <group position={[-model.distance / 2, 0, 0]}>
              <CameraBody />
              <Checkerboard model={model} onSelect={onSelect} />
              <Projection model={model} corner={corner} />
            </group>
          </group>
        </Canvas>
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-between gap-2 bg-gradient-to-t from-paper/95 to-transparent px-4 pb-3 pt-7 text-xs text-ink-mid sm:px-5">
        <span>Drag or use arrow keys to orbit</span>
        <span className="inline-flex items-center gap-2"><span className="size-2.5 border border-accent bg-accent/30" />Image plane</span>
      </div>
    </div>
  );
}
