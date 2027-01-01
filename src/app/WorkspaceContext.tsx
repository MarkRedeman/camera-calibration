import { createContext, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import { createEmptyWorkspace, type PersistedWorkspace, type WorkspaceAction } from '@/features/workspace';
import { DEFAULT_TARGET_SPEC, validateTargetSpec } from '@/features/targets/target';
import { DEFAULT_SHEET_OPTIONS, validSheetOptions } from '@/features/targets/boardSettings';
import { loadWorkspace, saveWorkspace } from '@/lib/storage/db';
import { errorMessage } from '@/lib/errors';
import {
  activeCompareCalibration,
  currentIncludedImages,
  isCurrentResultStale,
  isStepId,
  workspaceReducer,
} from './workspaceReducer';

interface WorkspaceContextValue {
  workspace: PersistedWorkspace;
  dispatch: (action: WorkspaceAction) => void;
  hydrated: boolean;
  includedImages: ReturnType<typeof currentIncludedImages>;
  stale: boolean;
  compareCalibration: ReturnType<typeof activeCompareCalibration>;
  storageWarning: string | null;
  dismissStorageWarning: () => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

function isPersistedWorkspace(value: unknown): value is PersistedWorkspace {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<PersistedWorkspace>;
  return (
    candidate.version === 1 &&
    Array.isArray(candidate.images) &&
    Array.isArray(candidate.savedCalibrations) &&
    Array.isArray(candidate.excludedIds) &&
    !!candidate.targetSpec &&
    typeof candidate.targetSpec === 'object' &&
    typeof (candidate.targetSpec as { kind?: unknown }).kind === 'string'
  );
}

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [workspace, dispatch] = useReducer(workspaceReducer, undefined, createEmptyWorkspace);
  const [hydrated, setHydrated] = useState(false);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const saveTimer = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadWorkspace().then((stored) => {
      if (cancelled) return;
      if (stored && isPersistedWorkspace(stored)) {
        const spec = stored.targetSpec ?? DEFAULT_TARGET_SPEC;
        // Drop a persisted target that is no longer valid after a schema update.
        const safeSpec = validateTargetSpec(spec).length === 0 ? spec : DEFAULT_TARGET_SPEC;
        const storedStep = (stored as { step?: string }).step;
        const step = storedStep && isStepId(storedStep) ? storedStep : 'sheet';
        dispatch({
          type: 'hydrate',
          workspace: {
            ...stored,
            targetSpec: safeSpec,
            sheetOptions: validSheetOptions(stored.sheetOptions) ? stored.sheetOptions : DEFAULT_SHEET_OPTIONS,
            step,
          },
        });
      }
      setHydrated(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      void saveWorkspace(workspace).catch((error: unknown) => {
        const message = errorMessage(error, String(error));
        setStorageWarning(
          `This workspace could not be saved locally (${message}). It still works in this tab, but may be lost on reload.`,
        );
      });
    }, 350);
    return () => {
      if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
    };
  }, [workspace, hydrated]);

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      workspace,
      dispatch,
      hydrated,
      includedImages: currentIncludedImages(workspace),
      stale: isCurrentResultStale(workspace),
      compareCalibration: activeCompareCalibration(workspace),
      storageWarning,
      dismissStorageWarning: () => setStorageWarning(null),
    }),
    [workspace, hydrated, storageWarning],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceContextValue {
  const context = useContext(WorkspaceContext);
  if (!context) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return context;
}
