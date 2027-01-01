import { AlertTriangle, Check, Info, Pin, PinOff } from 'lucide-react';
import type { CalibrationResult, CalibrationViewResult } from '@/domain/calibration';
import type { CapturedImage } from '@/domain/capture';
import { Alert, Badge, Button, Panel } from '@/components/ui/primitives';
import { useObjectUrl } from '@/lib/useObjectUrl';
import { diagonalFovDeg, horizontalFovDeg, verticalFovDeg, median } from '@/lib/calibration/math';
import { cn } from '@/lib/cn';

export const DISTORTION_SYMBOLS: Record<'standard' | 'rational', string[]> = {
  standard: ['k₁', 'k₂', 'p₁', 'p₂', 'k₃'],
  rational: ['k₁', 'k₂', 'p₁', 'p₂', 'k₃', 'k₄', 'k₅', 'k₆'],
};

function fmt(value: number, digits = 5): string {
  if (!Number.isFinite(value)) return '—';
  if (value !== 0 && (Math.abs(value) < 1e-4 || Math.abs(value) >= 1e6)) return value.toExponential(3);
  const fixed = value.toFixed(digits);
  if (digits === 0) return fixed;
  return fixed.includes('.') ? fixed.replace(/0+$/, '').replace(/\.$/, '') : fixed;
}

export function IntrinsicsPanel({ result }: { result: CalibrationResult }) {
  const [fx, , cx, , fy, cy] = result.cameraMatrix;
  const k1 = result.distortionCoefficients[0] ?? 0;
  const symbols = DISTORTION_SYMBOLS[result.distortionModel];
  const hFov = horizontalFovDeg(fx ?? 0, result.imageSize.width);
  const vFov = verticalFovDeg(fy ?? 0, result.imageSize.height);
  const dFov = diagonalFovDeg(fx ?? 0, fy ?? 0, result.imageSize.width, result.imageSize.height);
  const barrel = k1 < 0;

  return (
    <Panel className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Intrinsics</p>
          <h3 className="mt-1 text-lg font-semibold tracking-[-0.02em]">Camera matrix & lens model</h3>
        </div>
        <Badge tone={result.model === 'rational' ? 'amber' : 'signal'}>{result.model}</Badge>
      </div>

      <div className="overflow-x-auto rounded-lg border border-signal-300/15 blueprint-well p-4">
        <div className="grid min-w-[15rem] grid-cols-3 gap-x-5 gap-y-1.5 font-mono text-sm text-mist-100">
          {result.cameraMatrixRows.flat().map((value, index) => (
            <span key={index} className={index === 1 || index === 3 || index === 6 || index === 7 ? 'text-mist-500' : ''}>
              {index === 0 ? 'fx' : index === 2 ? 'cx' : index === 4 ? 'fy' : index === 5 ? 'cy' : index === 8 ? '1' : '0'}
              <span className="ml-2 text-mist-400">=</span>{' '}
              <span className="font-semibold">{index === 1 || index === 3 || index === 6 || index === 7 ? '0' : index === 8 ? '1' : fmt(value, 3)}</span>
            </span>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-signal-300/15 bg-ink-950/35 px-3.5 py-3">
          <p className="eyebrow">Focal length</p>
          <p className="num mt-1 text-sm text-mist-100">
            {fmt(fx ?? 0, 1)} <span className="text-mist-500">/</span> {fmt(fy ?? 0, 1)} <span className="text-xs text-mist-400">px</span>
          </p>
        </div>
        <div className="rounded-lg border border-signal-300/15 bg-ink-950/35 px-3.5 py-3">
          <p className="eyebrow">Principal point</p>
          <p className="num mt-1 text-sm text-mist-100">
            ({fmt(cx ?? 0, 1)}, {fmt(cy ?? 0, 1)}) <span className="text-xs text-mist-400">px</span>
          </p>
        </div>
        <div className="rounded-lg border border-signal-300/15 bg-ink-950/35 px-3.5 py-3">
          <p className="eyebrow">Pinhole FOV</p>
          <p className="num mt-1 text-sm text-mist-100">
            {fmt(hFov, 1)}° <span className="text-mist-500">×</span> {fmt(vFov, 1)}°
          </p>
          <p className="mt-0.5 text-[0.68rem] text-mist-500">diagonal {fmt(dFov, 1)}° before distortion</p>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <p className="eyebrow">Distortion coefficients</p>
          <span className="text-[0.68rem] text-mist-500">
            {barrel ? 'k₁ < 0 → barrel' : 'k₁ > 0 → pincushion'} · pixel units normalized
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {symbols.map((symbol, index) => (
            <div key={symbol} className="rounded-md border border-signal-300/15 bg-ink-950/35 px-3 py-2">
              <span className="mr-2 font-mono text-xs text-signal-300">{symbol}</span>
              <span className="num text-sm text-mist-100">{fmt(result.distortionCoefficients[index] ?? 0, 6)}</span>
            </div>
          ))}
        </div>
        <p className="text-xs leading-5 text-mist-500">
          Order: <span className="font-mono text-mist-400">[{result.distortionModel === 'standard' ? 'k1, k2, p1, p2, k3' : 'k1, k2, p1, p2, k3, k4, k5, k6'}]</span>. Matrix and
          coefficients refer to a {result.imageSize.width} × {result.imageSize.height} px canonical frame; scale fx, fy, cx, cy when
          changing resolution.
        </p>
      </div>
    </Panel>
  );
}

function ViewThumb({ image }: { image: CapturedImage | undefined }) {
  const url = useObjectUrl(image?.blob);
  return (
    <span className="block size-11 shrink-0 overflow-hidden rounded-lg border border-signal-300/20 bg-black">
      {url && <img src={url} alt="" className="h-full w-full object-cover" draggable={false} />}
    </span>
  );
}

export function ViewErrorPanel({
  images,
  result,
  excludedIds,
  onToggle,
  disabled,
}: {
  images: CapturedImage[];
  result: CalibrationResult;
  excludedIds: string[];
  onToggle: (imageId: string) => void;
  disabled?: boolean;
}) {
  const byId = new Map(result.views.map((view) => [view.imageId, view]));
  const med = median(result.views.map((view) => view.rmsErrorPx));
  const outlierIds = new Set(
    result.views
      .filter((view) => view.rmsErrorPx > Math.max(med * 2.5, med + 0.75, result.rmsReprojectionError * 2, 1))
      .map((view) => view.imageId),
  );

  return (
    <Panel className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="eyebrow">Views</p>
          <h3 className="mt-1 text-lg font-semibold tracking-[-0.02em]">Per-view reprojection error</h3>
        </div>
        <span className="text-xs text-mist-500">median {fmt(med, 2)} px</span>
      </div>
      <p className="text-xs leading-5 text-mist-500">
        A view’s value is its RMS corner error in pixels. Excluding a bad photo and solving again can lower the overall
        error — only exclude views that are genuinely blurred, badly lit or mismatched.
      </p>
      <ul className="space-y-1.5">
        {images.map((image, index) => {
          const excluded = excludedIds.includes(image.id);
          const view = byId.get(image.id);
          const outlier = view && outlierIds.has(view.imageId) && !excluded;
          return (
            <li
              key={image.id}
              className={cn(
                'flex items-center gap-3 rounded-md border px-2.5 py-2 transition-colors',
                excluded ? 'border-signal-300/10 bg-ink-950/20 opacity-60' : outlier ? 'border-amber-glow/25 bg-amber-glow/[0.04]' : 'border-signal-300/15 bg-ink-950/35',
              )}
            >
              <ViewThumb image={image} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-mist-100">
                  <span className="num mr-1.5 text-xs text-mist-500">{String(index + 1).padStart(2, '0')}</span>
                  {image.name}
                </p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-mist-500">
                  {view ? (
                    <>
                      <span className={cn('num font-medium', outlier ? 'text-amber-glow' : 'text-mist-300')}>{fmt(view.rmsErrorPx, 3)} px</span>
                      <span>· {fmt(view.distanceMm, 0)} mm away · {fmt(view.tiltDeg, 1)}° tilt</span>
                      {outlier && <span className="font-semibold text-amber-glow">outlier</span>}
                    </>
                  ) : excluded ? (
                    <span>Excluded from the solve</span>
                  ) : (
                    <span>Not in the last solve — re-solve to include</span>
                  )}
                </p>
              </div>
              <Button
                variant={excluded ? 'secondary' : 'ghost'}
                size="sm"
                onClick={() => onToggle(image.id)}
                disabled={disabled}
                aria-label={`${excluded ? 'Include' : 'Exclude'} view ${index + 1} in calibration`}
              >
                {excluded ? 'Include' : 'Exclude'}
              </Button>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

export function ExtrinsicsPanel({
  result,
  images,
  referenceViewId,
  onSetReference,
  disabled,
}: {
  result: CalibrationResult;
  images: CapturedImage[];
  referenceViewId: string | null;
  onSetReference: (imageId: string | null) => void;
  disabled?: boolean;
}) {
  const byId = new Map(images.map((image, index) => [image.id, { image, index }]));
  const reference = result.views.find((view) => view.imageId === referenceViewId);

  return (
    <Panel className="space-y-4">
      <div>
        <p className="eyebrow">Extrinsics</p>
        <h3 className="mt-1 text-lg font-semibold tracking-[-0.02em]">Where the board was in each photo</h3>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-mist-400">
          Calibration gives one rigid pose per view. <span className="text-mist-200">rvec, tvec</span> move points from
          board coordinates into camera coordinates: this is the board’s pose in the camera frame. Its inverse is the
          camera’s pose relative to the board, with centre <span className="font-mono text-xs text-mist-300">C = −Rᵀt</span>.
          Translations are in millimetres because you entered the square size in millimetres.
        </p>
      </div>

      <div className="scrollbar-thin overflow-x-auto">
        <table className="w-full min-w-[58rem] border-separate border-spacing-0 text-left text-xs">
          <thead>
            <tr className="text-[0.65rem] uppercase tracking-[0.12em] text-mist-500">
              <th className="px-3 py-2 font-medium">View</th>
              <th className="px-3 py-2 font-medium">rvec (rad)</th>
              <th className="px-3 py-2 font-medium">tvec (mm)</th>
              <th className="px-3 py-2 font-medium">Camera centre in board frame (mm)</th>
              <th className="px-3 py-2 text-right font-medium">Distance</th>
              <th className="px-3 py-2 text-right font-medium">Tilt</th>
              <th className="px-3 py-2 text-right font-medium">World ref</th>
            </tr>
          </thead>
          <tbody>
            {result.views.map((view) => {
              const meta = byId.get(view.imageId);
              const isRef = view.imageId === referenceViewId;
              return (
                <tr
                  key={view.imageId}
                  className={cn(
                    'border-t border-signal-300/10 align-middle',
                    isRef ? 'bg-signal-950/30' : 'hover:bg-white/[0.025]',
                  )}
                >
                  <td className="max-w-[12rem] px-3 py-2.5">
                    <span className="flex items-center gap-2">
                      <ViewThumb image={meta?.image} />
                      <span className="min-w-0">
                        <span className="block truncate text-[0.78rem] font-medium text-mist-100">
                          {String((meta?.index ?? 0) + 1).padStart(2, '0')} · {meta?.image.name ?? 'View'}
                        </span>
                        {isRef && <Badge tone="signal" className="mt-1 px-1.5 py-0.5 text-[0.55rem]">Reference</Badge>}
                      </span>
                    </span>
                  </td>
                  <td className="num whitespace-nowrap px-3 py-2.5 text-mist-200">
                    ({view.rvec.map((v) => fmt(v, 3)).join(', ')})
                  </td>
                  <td className="num whitespace-nowrap px-3 py-2.5 text-mist-200">
                    ({view.tvec.map((v) => fmt(v, 1)).join(', ')})
                  </td>
                  <td className="num whitespace-nowrap px-3 py-2.5 text-mist-200">
                    ({view.cameraCenter.map((v) => fmt(v, 1)).join(', ')})
                  </td>
                  <td className="num whitespace-nowrap px-3 py-2.5 text-right text-mist-200">{fmt(view.distanceMm, 0)} mm</td>
                  <td className="num whitespace-nowrap px-3 py-2.5 text-right text-mist-200">{fmt(view.tiltDeg, 1)}°</td>
                  <td className="px-3 py-2.5 text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={isRef ? <PinOff className="size-3.5" aria-hidden /> : <Pin className="size-3.5" aria-hidden />}
                      onClick={() => onSetReference(isRef ? null : view.imageId)}
                      disabled={disabled}
                      aria-label={isRef ? 'Unpin world reference view' : 'Pin view as world reference'}
                    >
                      {isRef ? 'Unpin' : 'Pin'}
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {reference ? (
        <div className="grid gap-3 rounded-lg border border-signal-400/20 bg-signal-950/25 p-4 sm:grid-cols-2">
          <div>
            <p className="eyebrow text-signal-300">Pinned reference · camera in board frame</p>
            <p className="mt-2 text-xs leading-5 text-mist-400">
              With the sheet fixed where it was in <span className="text-mist-200">{byId.get(reference.imageId)?.image.name ?? 'this view'}</span>,
              this is the camera extrinsics <span className="font-mono text-mist-300">[Rᵀ | −Rᵀt]</span> relative to that world frame.
            </p>
            <div className="mt-2 space-y-1 font-mono text-xs text-mist-200">
              <p>C = ({reference.cameraCenter.map((v) => fmt(v, 1)).join(', ')}) mm</p>
            </div>
          </div>
          <RotationGrid rotation={referenceForCameraRotation(reference)} />
        </div>
      ) : (
        <p className="rounded-lg border border-signal-300/15 bg-ink-950/35 px-4 py-3 text-xs leading-5 text-mist-500">
          Pin a view to define a world frame. The camera pose for that view then becomes a single extrinsic relative to
          the pinned sheet placement; changing the pin does not change the lens fit.
        </p>
      )}
    </Panel>
  );
}

function referenceForCameraRotation(view: CalibrationViewResult): number[] {
  // R_camera_in_board = R_board_in_camera^T
  const R = view.rotation;
  return [R[0]!, R[3]!, R[6]!, R[1]!, R[4]!, R[7]!, R[2]!, R[5]!, R[8]!];
}

function RotationGrid({ rotation }: { rotation: number[] }) {
  return (
    <div className="grid grid-cols-3 gap-2 self-center font-mono text-xs">
      {rotation.map((value, index) => (
        <span key={index} className="rounded-lg border border-signal-300/15 bg-ink-950/35 px-2.5 py-2 text-center text-mist-200">
          {fmt(value, 4)}
        </span>
      ))}
    </div>
  );
}

export function WarningsList({ result }: { result: CalibrationResult }) {
  if (result.quality.warnings.length === 0) {
    return (
      <Alert tone="success" icon={<Check className="size-4" />} title="No quality warnings">
        Reprojection error and view coverage are within the recommended range. Still check the before/after comparison
        for straight lines before relying on the result.
      </Alert>
    );
  }
  return (
    <div className="space-y-2.5">
      {result.quality.warnings.map((warning) => (
        <Alert
          key={warning.code}
          tone={warning.severity === 'error' ? 'danger' : warning.severity === 'warning' ? 'warning' : 'info'}
          icon={warning.severity === 'info' ? <Info className="size-4" /> : <AlertTriangle className="size-4" />}
          title={warning.title}
        >
          {warning.detail}
        </Alert>
      ))}
    </div>
  );
}


