import { useState } from 'react';
import { FlipHorizontal2, FolderOpen, Trash2 } from 'lucide-react';
import { tv } from 'tailwind-variants';
import { Dialog, ConfirmDialog } from '@/components/ui/dialog';
import { Button, EmptyState } from '@/components/ui/primitives';
import { useWorkspace } from '@/app/WorkspaceContext';
import type { CalibrationResult } from '@/features/calibrate/calibration';
import { calibrationFileName, calibrationJson } from '@/lib/calibration/export';
import { downloadText } from '@/lib/download';
import { formatNumber } from '@/lib/format';
import { targetLabel } from '@/features/targets/target';
import { CalibrationNameField } from '@/components/app/CalibrationNameField';

const libraryItem = tv({
  base: 'rounded-xl border p-4',
  variants: {
    active: {
      true: 'border-ink/35 bg-surface',
      false: 'border-line/70 bg-paper/40',
    },
  },
  defaultVariants: {
    active: false,
  },
});

function LibraryItemStats({ item, referenceLabel }: { item: CalibrationResult; referenceLabel: string }) {
  return (
    <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-line/50 pt-3 text-xs sm:grid-cols-4">
      <div>
        <dt className="text-ink-faint">RMS error</dt>
        <dd className="num mt-0.5 text-ink-soft">{formatNumber(item.rmsReprojectionError, 3)} px</dd>
      </div>
      <div>
        <dt className="text-ink-faint">Views / corners</dt>
        <dd className="num mt-0.5 text-ink-soft">
          {item.quality.viewsIncluded} / {item.quality.totalCorners}
        </dd>
      </div>
      <div>
        <dt className="text-ink-faint">Calibration frame</dt>
        <dd className="num mt-0.5 text-ink-soft">
          {item.imageSize.width} × {item.imageSize.height} px
        </dd>
      </div>
      <div>
        <dt className="text-ink-faint">World reference</dt>
        <dd className="mt-0.5 truncate text-ink-soft">{referenceLabel}</dd>
      </div>
    </dl>
  );
}

function LibraryItem({
  item,
  isActive,
  isCurrent,
  onCompare,
  onExport,
  onDelete,
  onRename,
}: {
  item: CalibrationResult;
  isActive: boolean;
  isCurrent: boolean;
  onCompare: () => void;
  onExport: () => void;
  onDelete: () => void;
  onRename: (name: string) => void;
}) {
  const reference = item.views.find((view) => view.imageId === item.referenceViewId);
  const referenceLabel = reference ? `View ${item.views.indexOf(reference) + 1}` : 'Not pinned';

  return (
    <li className={libraryItem({ active: isActive })}>
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 basis-full sm:min-w-[12rem] sm:flex-1">
          <CalibrationNameField value={item.name} onCommit={onRename} className="h-9 text-sm font-semibold" />
          <p className="mt-1.5 text-xs text-ink-faint">
            {new Date(item.createdAt).toLocaleString()} · {targetLabel(item.target)} · {item.model} model
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant={isActive ? 'secondary' : 'primary'}
            size="sm"
            icon={<FlipHorizontal2 className="size-3.5" aria-hidden />}
            onClick={onCompare}
          >
            Compare
          </Button>
          <Button variant="secondary" size="sm" onClick={onExport}>
            Export
          </Button>
          <Button
            variant="danger"
            size="sm"
            icon={<Trash2 className="size-3.5" aria-hidden />}
            onClick={onDelete}
            aria-label={`Delete ${item.name}`}
          >
            Delete
          </Button>
        </div>
      </div>
      <LibraryItemStats item={item} referenceLabel={referenceLabel} />
      <p className="mt-2 text-xs text-ink-faint">
        {isCurrent ? 'Current calibration' : 'Saved calibration'}
      </p>
    </li>
  );
}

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
            Each calibration is saved here automatically with the sheet dimensions, error and board positions.
          </EmptyState>
        ) : (
          <ul className="space-y-3">
            {calibrations.map((item) => {
              const isActive =
                (workspace.compareCalibrationId ?? workspace.currentResult?.id ?? calibrations[0]?.id) === item.id;
              const isCurrent = workspace.currentResult?.id === item.id;
              return (
                <LibraryItem
                  key={item.id}
                  item={item}
                  isActive={isActive}
                  isCurrent={isCurrent}
                  onCompare={() => openInCompare(item)}
                  onExport={() =>
                    downloadText(calibrationJson(item), calibrationFileName(item.name, 'calibration.json'))
                  }
                  onDelete={() => setPendingDelete(item)}
                  onRename={(name) =>
                    dispatch({ type: 'renameCalibration', calibrationId: item.id, name })
                  }
                />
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
