import { Settings2 } from 'lucide-react';
import { Button } from '@/components/ui/primitives';
import { isCheckerboard, isCheckerboardCellDark, squareColumns, squareRows, targetKindLabel, targetSummary, type TargetSpec } from '@/features/targets/target';
import { useCharucoSheetPreview } from '@/features/targets/useCharucoSheetPreview';
import type { UseVisionEngineResult } from '@/lib/opencv/useVisionEngine';

function SheetPattern({ spec, engine }: { spec: TargetSpec; engine: UseVisionEngineResult }) {
  const { activePreview } = useCharucoSheetPreview(spec, engine);
  const cols = squareColumns(spec);
  const rows = squareRows(spec);
  return (
    <svg viewBox={`-0.55 -0.55 ${cols + 1.1} ${rows + 1.1}`} className="h-16 w-20 shrink-0 drop-shadow-md sm:h-20 sm:w-28" aria-hidden>
      <rect x="-0.55" y="-0.55" width={cols + 1.1} height={rows + 1.1} rx="0.15" fill="white" />
      {isCheckerboard(spec) ? Array.from({ length: cols * rows }, (_, i) => {
        const x = i % cols;
        const y = Math.floor(i / cols);
        return isCheckerboardCellDark(x, y) && <rect key={i} x={x} y={y} width="1" height="1" />;
      }) : activePreview && <image width={cols} height={rows} href={activePreview.url} />}
    </svg>
  );
}

export function SheetCheck({ spec, name, engine, onChange, hasPhotos, busy }: {
  spec: TargetSpec;
  name: string;
  engine: UseVisionEngineResult;
  onChange: () => void;
  hasPhotos: boolean;
  busy: boolean;
}) {
  const summary = targetSummary(spec);
  return (
    <section data-testid="capture-target" aria-label="Calibration sheet" className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 rounded-xl border border-accent-bright/40 bg-accent-soft/55 p-3 sm:grid-cols-[auto_1fr_auto] sm:gap-x-6 sm:px-6">
      <SheetPattern spec={spec} engine={engine} />
      <div className="min-w-0">
        {name !== 'My checkerboard' && name !== 'My ChArUco board' && <p className="break-words text-sm text-ink-mid">{name}</p>}
        <h2 className="font-semibold sm:text-lg">{targetKindLabel(spec)}{isCheckerboard(spec) && ` · ${squareColumns(spec)} × ${squareRows(spec)} squares`}</h2>
        <p className="mt-1 text-sm text-accent">{summary.primary} · {summary.secondary}</p>
        {!hasPhotos && <p className="mt-1 hidden text-sm text-ink-mid sm:block">If this matches your printed sheet, you’re ready. Otherwise, change the sheet before adding photos.</p>}
      </div>
      <div className="flex items-center justify-between gap-1 max-sm:col-span-2">
        <span className="text-sm text-ink-mid sm:hidden">Different sheet?</span>
        <Button className="max-sm:px-2" variant="secondary" disabled={busy} icon={<Settings2 className="size-4" aria-hidden />} onClick={onChange}>Change sheet</Button>
      </div>
    </section>
  );
}
