import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { PersistedWorkspace } from '@/features/workspace';

const DB_NAME = 'camera-calibration-lab';
const DB_VERSION = 1;
const WORKSPACE_KEY = 'current';

interface CalibrationDb extends DBSchema {
  kv: {
    key: string;
    value: PersistedWorkspace;
  };
}

let dbPromise: Promise<IDBPDatabase<CalibrationDb>> | null = null;

function getDb(): Promise<IDBPDatabase<CalibrationDb>> {
  dbPromise ??= openDB<CalibrationDb>(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
    },
  });
  return dbPromise;
}

export async function loadWorkspace(): Promise<PersistedWorkspace | null> {
  if (typeof indexedDB === 'undefined') return null;
  try {
    const db = await getDb();
    const stored = await db.get('kv', WORKSPACE_KEY);
    if (!stored || stored.version !== 1) return null;
    return stored;
  } catch {
    return null;
  }
}

export async function saveWorkspace(workspace: PersistedWorkspace): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const db = await getDb();
  await db.put('kv', workspace, WORKSPACE_KEY);
}

export async function clearStoredWorkspace(): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const db = await getDb();
  await db.delete('kv', WORKSPACE_KEY);
}
