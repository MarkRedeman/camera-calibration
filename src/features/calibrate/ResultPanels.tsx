import { AlertTriangle, Check, Info, Pin, PinOff } from 'lucide-react';
import type { CalibrationResult, CalibrationViewResult } from '@/features/calibrate/calibration';
import type { CapturedImage } from '@/features/capture/capture';
import { Alert, Badge, Button, Panel } from '@/components/ui/primitives';
import { useObjectUrl } from '@/lib/useObjectUrl';
import { diagonalFovDeg, horizontalFovDeg, verticalFovDeg, median } from '@/lib/calibration/math';
import { formatCompactNumber as fmt } from '@/lib/format';
import { cn } from '@/lib/cn';

export const DISTORTION_SYMBOLS: Record<'standard' | 'rational', string[]> = {
  standard: ['k₁', 'k₂', 'p₁', 'p₂', 'k₃'],
  rational: ['k₁', 'k₂', 'p₁', 'p₂', 'k₃', 'k₄', 'k₅', 'k₆'],
};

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
          <h3 className="text-lg font-semibold tracking-[-0.02em]">Camera matrix & lens model</h3>
          <p className="mt-1 text-xs text-ink-faint">Intrinsics for the calibration frame</p>
        </div>
        <Badge tone={result.model === 'rational' ? 'amber' : 'signal'}>{result.model}</Badge>
      </div>

      <div className="overflow-x-auto rounded-xl border border-line/70 preview-well p-2 sm:p-4">
        <div className="grid grid-cols-3 gap-x-2 gap-y-2 font-mono text-xs text-ink sm:gap-x-5 sm:text-sm">
          {result.cameraMatrixRows.flat().map((value, index) => (
            <span key={index} className={index === 1 || index === 3 || index === 6 || index === 7 ? 'text-ink-faint' : ''}>
              {index === 0 ? 'fx' : index === 2 ? 'cx' : index === 4 ? 'fy' : index === 5 ? 'cy' : index === 8 ? '1' : '0'}
              <span className="ml-2 text-ink-mute">=</span>{' '}
              <span className="font-semibold max-sm:block">
                {index === 1 || index === 3 || index === 6 || index === 7 ? '0' : index === 8 ? '1' : fmt(value, 3)}
              </span>
            </span>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-x-6 gap-y-1.5 border-t border-line/50 pt-3 text-xs text-ink-mute">
        <span>
          <span className="text-ink-faint">Focal</span>{' '}
          <span className="num text-ink-soft">
            {fmt(fx ?? 0, 1)} / {fmt(fy ?? 0, 1)} px
          </span>
        </span>
        <span>
          <span className="text-ink-faint">Principal point</span>{' '}
          <span className="num text-ink-soft">
            ({fmt(cx ?? 0, 1)}, {fmt(cy ?? 0, 1)}) px
          </span>
        </span>
        <span>
          <span className="text-ink-faint">FOV</span>{' '}
          <span className="num text-ink-soft">
            {fmt(hFov, 1)}° × {fmt(vFov, 1)}°
          </span>{' '}
          <span className="text-ink-faint">· diag {fmt(dFov, 1)}°</span>
        </span>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs font-medium text-ink-mid">Distortion coefficients</p>
          <span className="text-xs text-ink-faint">
            {barrel ? 'barrel (k₁ < 0)' : 'pincushion (k₁ > 0)'}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {symbols.map((symbol, index) => (
            <div key={symbol} className="rounded-lg border border-line/70 bg-paper/50 px-3 py-2">
              <span className="mr-2 font-mono text-xs text-accent">{symbol}</span>
              <span className="num text-sm text-ink">{fmt(result.distortionCoefficients[index] ?? 0, 6)}</span>
            </div>
          ))}
        </div>
        <p className="text-xs leading-5 text-ink-faint">
          Values belong to the {result.imageSize.width} × {result.imageSize.height} px calibration frame. Scale focal
          length and principal point if you use another resolution.
        </p>
      </div>
    </Panel>
  );
}

function ViewThumb({ image }: { image: CapturedImage | undefined }) {
  const url = useObjectUrl(image?.blob);
  return (
    <span className="block size-11 shrink-0 overflow-hidden rounded-lg border border-line/70 bg-black">
      {url && <img src={url} alt="" className="h-full w-full object-cover" draggable={false} />}
    </span>
  );
}

function ViewErrorRow({
  image,
  index,
  view,
  excluded,
  outlier,
  disabled,
  onToggle,
}: {
  image: CapturedImage;
  index: number;
  view: CalibrationViewResult | undefined;
  excluded: boolean;
  outlier: boolean;
  disabled?: boolean;
  onToggle: (imageId: string) => void;
}) {
  return (
    <li
      className={cn(
        'flex items-center gap-3 rounded-md border px-2.5 py-2 transition-colors',
        excluded
          ? 'border-line/50 bg-paper/20 opacity-60'
          : outlier
            ? 'border-warn/25 bg-warn/[0.04]'
            : 'border-line/60 bg-paper/35',
      )}
    >
      <ViewThumb image={image} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-ink">
          <span className="num mr-1.5 text-xs text-ink-faint">{String(index + 1).padStart(2, '0')}</span>
          {image.name}
        </p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-faint">
          {view ? (
            <>
              <span className={cn('num font-medium', outlier ? 'text-warn' : 'text-ink-mid')}>
                {fmt(view.rmsErrorPx, 3)} px
              </span>
              <span>
                · {fmt(view.distanceMm, 0)} mm away · {fmt(view.tiltDeg, 1)}° tilt
              </span>
              {outlier && <span className="font-semibold text-warn">outlier</span>}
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
          <h3 className="text-lg font-semibold tracking-[-0.02em]">Per-view reprojection error</h3>
          <p className="mt-1 text-xs text-ink-faint">Exclude genuinely blurred or badly lit views, then solve again.</p>
        </div>
        <span className="text-xs text-ink-faint">median {fmt(med, 2)} px</span>
      </div>
      <ul className="space-y-1.5">
        {images.map((image, index) => {
          const excluded = excludedIds.includes(image.id);
          const view = byId.get(image.id);
          const outlier = Boolean(view && outlierIds.has(view.imageId) && !excluded);
          return (
            <ViewErrorRow
              key={image.id}
              image={image}
              index={index}
              view={view}
              excluded={excluded}
              outlier={outlier}
              disabled={disabled}
              onToggle={onToggle}
            />
          );
        })}
      </ul>
    </Panel>
  );
}

type ImageLookup = Map<string, { image: CapturedImage; index: number }>;

function ExtrinsicsTable({
  result,
  byId,
  referenceViewId,
  onSetReference,
  disabled,
}: {
  result: CalibrationResult;
  byId: ImageLookup;
  referenceViewId: string | null;
  onSetReference: (imageId: string | null) => void;
  disabled?: boolean;
}) {
  return (
    <div className="scrollbar-thin overflow-x-auto">
      <table className="w-full min-w-[58rem] border-separate border-spacing-0 text-left text-xs">
        <thead>
          <tr className="text-xs font-medium text-ink-faint">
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
                  'border-t border-line/50 align-middle',
                  isRef ? 'bg-accent-soft/30' : 'hover:bg-paper-deep/50',
                )}
              >
                <td className="max-w-[12rem] px-3 py-2.5">
                  <span className="flex items-center gap-2">
                    <ViewThumb image={meta?.image} />
                    <span className="min-w-0">
                      <span className="block truncate text-[0.78rem] font-medium text-ink">
                        {String((meta?.index ?? 0) + 1).padStart(2, '0')} · {meta?.image.name ?? 'View'}
                      </span>
                      {isRef && (
                        <Badge tone="signal" className="mt-1 px-1.5 py-0.5 text-xs">
                          Reference
                        </Badge>
                      )}
                    </span>
                  </span>
                </td>
                <td className="num whitespace-nowrap px-3 py-2.5 text-ink-soft">
                  ({view.rvec.map((v) => fmt(v, 3)).join(', ')})
                </td>
                <td className="num whitespace-nowrap px-3 py-2.5 text-ink-soft">
                  ({view.tvec.map((v) => fmt(v, 1)).join(', ')})
                </td>
                <td className="num whitespace-nowrap px-3 py-2.5 text-ink-soft">
                  ({view.cameraCenter.map((v) => fmt(v, 1)).join(', ')})
                </td>
                <td className="num whitespace-nowrap px-3 py-2.5 text-right text-ink-soft">
                  {fmt(view.distanceMm, 0)} mm
                </td>
                <td className="num whitespace-nowrap px-3 py-2.5 text-right text-ink-soft">
                  {fmt(view.tiltDeg, 1)}°
                </td>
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
  );
}

function PinnedReferenceCard({
  reference,
  viewName,
}: {
  reference: CalibrationViewResult;
  viewName: string;
}) {
  return (
    <div className="grid gap-3 rounded-xl border border-line/70 bg-paper/50 p-4 sm:grid-cols-2">
      <div>
        <p className="text-xs font-medium text-accent">Pinned reference · camera in board frame</p>
        <p className="mt-2 text-xs leading-5 text-ink-mute">
          With the sheet fixed where it was in <span className="text-ink-soft">{viewName}</span>, this is the camera
          pose <span className="font-mono text-ink-mid">[Rᵀ | −Rᵀt]</span> in that world frame.
        </p>
        <p className="mt-2 text-xs leading-5 text-ink-mute">
          Use it for measurements or projections on the sheet plane, to register another camera that saw the same
          placement, or as a datum for a repeatable rig. Use this pose in the code examples on Compare.
        </p>
        <p className="mt-2 text-xs leading-5 text-ink-faint">
          The pose comes from one photo, so its out-of-plane distance is the least certain component for a flat sheet.
          For better accuracy, average repeated placements externally.
        </p>
        <div className="mt-2 space-y-1 font-mono text-xs text-ink-soft">
          <p>C = ({reference.cameraCenter.map((v) => fmt(v, 1)).join(', ')}) mm</p>
        </div>
      </div>
      <RotationGrid rotation={referenceForCameraRotation(reference)} />
    </div>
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
  const byId: ImageLookup = new Map(images.map((image, index) => [image.id, { image, index }]));
  const reference = result.views.find((view) => view.imageId === referenceViewId);

  return (
    <Panel className="space-y-4">
      <div>
        <h3 className="text-lg font-semibold tracking-[-0.02em]">Where the board was in each photo</h3>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-ink-mute">
          One rigid pose per view: <span className="text-ink-soft">rvec</span> and{' '}
          <span className="text-ink-soft">tvec</span> move the board into camera coordinates, in millimetres, and each
          view already has its own pose. Pinning declares the sheet’s placement in one photo as the world frame, giving
          a single camera extrinsic for that placement. It does not change the lens fit or intrinsics, and undistortion
          never needs it; when the camera moves freely, a pin is only a labelling convention.
        </p>
      </div>

      <ExtrinsicsTable
        result={result}
        byId={byId}
        referenceViewId={referenceViewId}
        onSetReference={onSetReference}
        disabled={disabled}
      />

      {reference ? (
        <PinnedReferenceCard
          reference={reference}
          viewName={byId.get(reference.imageId)?.image.name ?? 'this view'}
        />
      ) : (
        <p className="rounded-xl border border-line/70 bg-paper/45 px-4 py-3 text-xs leading-5 text-ink-faint">
          Pin a view when a fixed camera looks at a work surface or fixture and the sheet sits in a repeatable reference
          position, when registering multiple cameras that photographed the same sheet placement, or to give a
          repeatable rig a datum. Choose a view where the sheet is large in frame and, if the setup allows, slightly
          tilted: the out-of-plane distance is the least certain part of a single-view pose.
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
        <span key={index} className="rounded-lg border border-line/70 bg-surface px-2.5 py-2 text-center text-ink-soft">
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
