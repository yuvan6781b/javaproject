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

export interface NewComplaintInput {
  name: string;
  rollNo: string;
  email: string;
  department: string;
  category: string;
  location: string;
  message: string;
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

function isJsonResponse(res: Response | null): res is Response {
  if (!res || !res.ok) return false;
  const contentType = res.headers.get('content-type') || '';
  return contentType.includes('application/json');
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

export async function saveComplaintRecord(
  input: NewComplaintInput
): Promise<{entry: ComplaintEntry; entries: ComplaintEntry[]}> {
  try {
    const res = await fetch('/api/complaints', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(input),
    });
    if (isJsonResponse(res)) {
      const data = await res.json();
      await mirrorToLaptopDb(data.entries || []);
      await saveDraftToLaptopDb(null);
      return {entry: data.entry, entries: data.entries || []};
    }
  } catch {
    // Static hosting (e.g. GitHub Pages) falls back to IndexedDB
  }

  const now = new Date();
  const dateStr = now.toISOString().slice(0, 16).replace('T', ' ');
  const existing = await readFromLaptopDb();
  const nextNum = existing.length + 1;
  const entry: ComplaintEntry = {
    id: `CMP-${String(nextNum).padStart(3, '0')}-${now.getTime().toString().slice(-4)}`,
    date: dateStr,
    name: input.name,
    rollNo: input.rollNo,
    email: input.email,
    department: input.department,
    category: input.category,
    location: input.location || 'Main Campus',
    status: 'Open',
    message: input.message,
    facultyRemarks: '',
    assignedTo: '',
  };
  const updated = [entry, ...existing];
  await mirrorToLaptopDb(updated);
  await saveDraftToLaptopDb(null);
  return {entry, entries: updated};
}

export async function updateComplaintRecord(
  id: string,
  patch: {
    status?: 'Open' | 'In Review' | 'Resolved';
    facultyRemarks?: string;
    assignedTo?: string;
  }
): Promise<ComplaintEntry[]> {
  try {
    const res = await fetch(`/api/complaints/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(patch),
    });
    if (isJsonResponse(res)) {
      const data = await res.json();
      const entries: ComplaintEntry[] = data.entries || [];
      await mirrorToLaptopDb(entries);
      return entries;
    }
  } catch {
    // Fallback to local IndexedDB on static hosting
  }

  const existing = await readFromLaptopDb();
  const updated = existing.map((item) =>
    item.id === id ? {...item, ...patch} : item
  );
  await mirrorToLaptopDb(updated);
  return updated;
}

export async function deleteComplaintRecord(id: string): Promise<ComplaintEntry[]> {
  try {
    const res = await fetch(`/api/complaints/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (isJsonResponse(res)) {
      const data = await res.json();
      const entries: ComplaintEntry[] = data.entries || [];
      await mirrorToLaptopDb(entries);
      return entries;
    }
  } catch {
    // Fallback to local IndexedDB on static hosting
  }

  const existing = await readFromLaptopDb();
  const remaining = existing.filter((item) => item.id !== id);
  await mirrorToLaptopDb(remaining);
  return remaining;
}
