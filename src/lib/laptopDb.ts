import type {ComplaintEntry} from '../components/ComplaintForm';

export interface TypingDraft {
  name: string;
  rollNo: string;
  email: string;
  department: string;
  category: string;
  location: string;
  message: string;
  updatedAt: string;
}

const DB_NAME = 'CampusGrievanceLaptopDB';
const RECORDS_STORE = 'complaints';
const DRAFT_STORE = 'live_draft';
const DB_VERSION = 2;

function openLaptopDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(RECORDS_STORE)) {
        db.createObjectStore(RECORDS_STORE, {keyPath: 'id'});
      }
      if (!db.objectStoreNames.contains(DRAFT_STORE)) {
        db.createObjectStore(DRAFT_STORE, {keyPath: 'key'});
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function mirrorToLaptopDb(entries: ComplaintEntry[]): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  try {
    const db = await openLaptopDb();
    const tx = db.transaction(RECORDS_STORE, 'readwrite');
    const store = tx.objectStore(RECORDS_STORE);
    store.clear();
    for (const entry of entries) {
      store.put(entry);
    }
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore IndexedDB quota/private mode errors silently
  }
}

export async function readFromLaptopDb(): Promise<ComplaintEntry[]> {
  if (typeof indexedDB === 'undefined') return [];
  try {
    const db = await openLaptopDb();
    const tx = db.transaction(RECORDS_STORE, 'readonly');
    const store = tx.objectStore(RECORDS_STORE);
    const request = store.getAll();
    const items = await new Promise<ComplaintEntry[]>((resolve, reject) => {
      request.onsuccess = () => resolve((request.result as ComplaintEntry[]) || []);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return items.sort((a, b) => b.date.localeCompare(a.date));
  } catch {
    return [];
  }
}

export async function saveDraftToLaptopDb(draft: TypingDraft | null): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  try {
    const db = await openLaptopDb();
    const tx = db.transaction(DRAFT_STORE, 'readwrite');
    const store = tx.objectStore(DRAFT_STORE);
    if (!draft) {
      store.delete('active');
    } else {
      store.put({key: 'active', ...draft});
    }
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore IndexedDB errors
  }
}

export async function readDraftFromLaptopDb(): Promise<TypingDraft | null> {
  if (typeof indexedDB === 'undefined') return null;
  try {
    const db = await openLaptopDb();
    const tx = db.transaction(DRAFT_STORE, 'readonly');
    const store = tx.objectStore(DRAFT_STORE);
    const request = store.get('active');
    const item = await new Promise<(TypingDraft & {key?: string}) | undefined>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    if (!item) return null;
    const {key: _key, ...draft} = item;
    return draft;
  } catch {
    return null;
  }
}
