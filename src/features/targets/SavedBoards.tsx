import { useState } from 'react';
import { Bookmark, Trash2 } from 'lucide-react';
import { useWorkspace } from '@/app/WorkspaceContext';
import { ConfirmDialog } from '@/components/ui/dialog';
import { SelectField, TextField } from '@/components/ui/forms';
import { Alert, Button } from '@/components/ui/primitives';
import { newId } from '@/lib/images';
import { PRINTER_BEDS } from '@/lib/sheets/geometry';
import { matchesBoard, validBoard } from './boardSettings';
import { targetKindLabel, targetSummary, type SavedTarget } from './target';

// Small, named snapshots are saved immediately, independently of photo autosave.
const STORAGE_KEY = 'camera-calibration-lab:boards:v1';

function readBoards(): SavedTarget[] | null {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(data) && data.every(validBoard) ? data : null;
  } catch {
    return null;
  }
}

export function SavedBoards({ invalid, onApply }: { invalid: boolean; onApply: (board: SavedTarget) => void }) {
  const { workspace, dispatch } = useWorkspace();
  const { targetSpec: spec, sheetOptions: options, targetName } = workspace;
  const [boards, setBoards] = useState(readBoards);
  const [draft, setDraft] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<SavedTarget | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const name = draft?.trim() ?? '';
  const existing = boards?.find((board) => board.name.toLowerCase() === name.toLowerCase());
  const active = boards?.find((board) => board.name === targetName && matchesBoard(board, spec, options));
  const summary = targetSummary(spec);
  const format = options.printMode === 'plate'
    ? PRINTER_BEDS.find((bed) => bed.id === options.bedId)?.label
    : `${options.pdf.paper.toUpperCase()} ${options.pdf.orientation}`;

  function write(next: SavedTarget[], message: string) {
    try {
      const latest = readBoards();
      if (!latest || JSON.stringify(latest) !== JSON.stringify(boards)) {
        setBoards(latest);
        setError('Saved boards changed in another tab. Review the list and try again.');
        return false;
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setBoards(next);
      setNotice(message);
      setError('');
      setDraft(null);
      return true;
    } catch {
      setError('Couldn’t save changes. Check that this browser allows site storage and has space available.');
      return false;
    }
  }

  function save() {
    if (!boards || invalid || !name) return;
    const now = Date.now();
    const board: SavedTarget = {
      ...options, spec, name, id: existing?.id ?? newId('board'),
      createdAt: existing?.createdAt ?? now, updatedAt: now,
    };
    if (write([board, ...boards.filter((item) => item.id !== board.id)], `Saved “${name}” in this browser.`)) {
      dispatch({ type: 'setTarget', spec, name });
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Sheet pattern</h2>
        {draft === null && <Button variant="secondary" size="sm" icon={<Bookmark className="size-4" aria-hidden />}
          disabled={invalid || !boards} onClick={() => {
            setDraft(boards?.some((board) => board.name === targetName) ? targetName : '');
            setNotice('');
            setError('');
          }}>Save board</Button>}
      </div>
      {draft !== null ? (
        <form className="space-y-3 rounded-xl border border-line bg-paper/50 p-4" onSubmit={(event) => { event.preventDefault(); save(); }}>
          <TextField label="Board name" maxLength={80} placeholder="e.g. Workshop plate" value={draft} onValueChange={setDraft}
            hint="Saves the pattern and print settings in this browser. Photos are kept separately." />
          <p className="text-sm leading-5 text-ink-mid">{targetKindLabel(spec)} · {summary.primary} · {summary.secondary}<br />{format}</p>
          {existing && <p className="text-sm text-warn">This will replace “{existing.name}”. Enter a different name to save a copy.</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={() => setDraft(null)}>Cancel</Button>
            <Button type="submit" disabled={!name || invalid}>{existing ? 'Update board' : 'Save'}</Button>
          </div>
        </form>
      ) : boards && boards.length > 0 && (
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <SelectField label="Saved boards" value={active?.id ?? ''} onValueChange={(id) => {
              const board = boards.find((item) => item.id === id);
              if (board) { setNotice(''); onApply(board); }
            }}>
              <option disabled value="">Load a saved board…</option>
              {boards.map((board) => <option key={board.id} value={board.id}>{board.name}</option>)}
            </SelectField>
          </div>
          {active && <Button variant="ghost" aria-label={`Delete saved board ${active.name}`} title="Delete saved board"
            onClick={() => setDeleting(active)}><Trash2 className="size-4" aria-hidden /></Button>}
        </div>
      )}
      {notice && active && <p className="break-words text-sm text-accent" role="status">{notice}</p>}
      {(!boards || error) && <Alert tone="warning">{error || 'Saved boards are unavailable in this browser. You can still set up your sheet.'}</Alert>}
      <ConfirmDialog open={!!deleting} title="Delete saved board?" confirmLabel="Delete board"
        description={`Remove “${deleting?.name}” from this browser? The current sheet, photos and calibrations will stay as they are.`}
        onClose={() => setDeleting(null)} onConfirm={() => {
          if (boards && deleting) write(boards.filter((board) => board.id !== deleting.id), '');
        }} />
    </div>
  );
}
