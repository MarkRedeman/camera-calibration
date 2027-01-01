import { useState } from 'react';
import { FlipHorizontal2, FolderOpen, Trash2 } from 'lucide-react';
import { Dialog, ConfirmDialog } from '@/components/ui/dialog';
import { Button, EmptyState } from '@/components/ui/primitives';
import { useWorkspace } from '@/app/WorkspaceContext';
import type { CalibrationResult } from '@/domain/calibration';
import { calibrationFileName, calibrationJson } from '@/lib/calibration/export';
import { downloadText } from '@/lib/download';
import { formatNumber } from '@/lib/images';
import { targetLabel } from '@/domain/target';
import { CalibrationNameField } from '@/components/app/CalibrationNameField';

export function LibraryDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { workspace, dispatch } = useWorkspace();
  const [pendingDelete, setPendingDelete] = useState<CalibrationResult | null>(null);
  const calibrations = workspace.savedCalibrations;

  const openInCompare = (item: CalibrationResult) => {
    dispatch({
      type: 'setCompareCalibration',
      calibrationId: workspace.currentResult?.id === item.id ? null : item.id,
    });
    dispatch({ type: 'setStep', step: 'compare' });
    onClose();
  };

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        title="Calibration library"
        description="Saved on this device. Open one in Compare, export it, or remove it when it is no longer useful."
        size="lg"
      >
        {calibrations.length === 0 ? (
          <EmptyState icon={<FolderOpen className="size-5" aria-hidden />} title="No saved calibrations yet">
            Every successful solve is stored here automatically, together with its target, error and extrinsics.
          </EmptyState>
        ) : (
          <ul className="space-y-3">
            {calibrations.map((item) => {
              const isActive =
                (workspace.compareCalibrationId ?? workspace.currentResult?.id ?? calibrations[0]?.id) === item.id;
              const isCurrent = workspace.currentResult?.id === item.id;
              const reference = item.views.find((view) => view.imageId === item.referenceViewId);
              return (
                <li
                  key={item.id}
                  className={`rounded-lg border p-3.5 ${isActive ? 'border-signal-400/30 bg-signal-950/25' : 'border-signal-300/15 bg-ink-950/30'}`}
                >
                  <div className="flex flex-wrap items-start gap-3">
                    <div className="min-w-[12rem] flex-1">
                      <CalibrationNameField
                        value={item.name}
                        onCommit={(name) => dispatch({ type: 'renameCalibration', calibrationId: item.id, name })}
                        className="h-9 text-sm font-semibold"
                      />
                      <p className="mt-1.5 text-xs text-mist-500">
                        {new Date(item.createdAt).toLocaleString()} · {targetLabel(item.target)} · {item.model} model
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant={isActive ? 'secondary' : 'primary'}
                        size="sm"
                        icon={<FlipHorizontal2 className="size-3.5" aria-hidden />}
                        onClick={() => openInCompare(item)}
                      >
                        Compare
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => downloadText(calibrationJson(item), calibrationFileName(item.name, 'calibration.json'))}
                      >
                        Export
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        icon={<Trash2 className="size-3.5" aria-hidden />}
                        onClick={() => setPendingDelete(item)}
                        aria-label={`Delete ${item.name}`}
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-signal-300/10 pt-3 text-xs sm:grid-cols-4">
                    <div>
                      <dt className="text-mist-500">RMS error</dt>
                      <dd className="num mt-0.5 text-mist-200">{formatNumber(item.rmsReprojectionError, 3)} px</dd>
                    </div>
                    <div>
                      <dt className="text-mist-500">Views / corners</dt>
                      <dd className="num mt-0.5 text-mist-200">
                        {item.quality.viewsIncluded} / {item.quality.totalCorners}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-mist-500">Calibration frame</dt>
                      <dd className="num mt-0.5 text-mist-200">
                        {item.imageSize.width} × {item.imageSize.height} px
                      </dd>
                    </div>
                    <div>
                      <dt className="text-mist-500">World reference</dt>
                      <dd className="mt-0.5 truncate text-mist-200">
                        {reference ? `View ${item.views.indexOf(reference) + 1}` : 'Not pinned'}
                      </dd>
                    </div>
                  </dl>
                  <p className="mt-2 text-[0.68rem] text-mist-500">
                    {isCurrent ? 'Current workspace solve' : 'Saved calibration'} · OpenCV {item.engine.opencvVersion} (
                    {item.engine.variant === 'threaded' ? 'multi-threaded' : 'single-threaded'})
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </Dialog>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete this calibration?"
        description={`“${pendingDelete?.name ?? 'This calibration'}” will be removed from the library. If it is the current result, it is also cleared from the Calibrate step. Captured photos are not removed.`}
        confirmLabel="Delete calibration"
        onClose={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) dispatch({ type: 'deleteCalibration', calibrationId: pendingDelete.id });
          setPendingDelete(null);
        }}
      />
    </>
  );
}
