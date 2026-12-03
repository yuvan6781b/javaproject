import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type {User} from 'firebase/auth';
import type {ComplaintEntry} from '../components/ComplaintForm';
import {auth, db} from './workspaceAuth';

export const ADMIN_EMAIL = 'yuvanshankar6781@gmail.com';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;
export async function testFirestoreConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export function isFacultyAdmin(user: User | null): boolean {
  return Boolean(user && user.emailVerified && user.email === ADMIN_EMAIL);
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || `CMP-${Date.now()}`;
}

function sanitizeRollNo(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_\-/ ]/g, '').trim().slice(0, 40) || 'UNKNOWN';
}

export function subscribeFirestoreComplaints(
  user: User,
  onData: (entries: ComplaintEntry[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = 'complaints';
  const colRef = collection(db, path);
  const q = isFacultyAdmin(user)
    ? query(colRef, orderBy('createdAt', 'desc'))
    : query(colRef, where('studentUid', '==', user.uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const rows: ComplaintEntry[] = snapshot.docs.map((snap) => {
        const d = snap.data();
        return {
          id: String(d.id || snap.id),
          date: String(d.date || ''),
          name: String(d.name || ''),
          rollNo: String(d.rollNo || ''),
          email: String(d.email || ''),
          department: String(d.department || ''),
          category: String(d.category || ''),
          location: String(d.location || 'Main Campus'),
          status:
            d.status === 'Resolved'
              ? 'Resolved'
              : d.status === 'In Review'
                ? 'In Review'
                : 'Open',
          message: String(d.message || ''),
          facultyRemarks: String(d.facultyRemarks || ''),
          assignedTo: String(d.assignedTo || ''),
          studentUid: String(d.studentUid || ''),
        };
      });
      rows.sort((a, b) => b.date.localeCompare(a.date));
      onData(rows);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createComplaintInFirestore(
  user: User,
  entry: ComplaintEntry
): Promise<void> {
  const id = sanitizeId(entry.id);
  const path = `complaints/${id}`;
  try {
    await setDoc(doc(db, 'complaints', id), {
      id,
      date: entry.date.slice(0, 40),
      name: entry.name.trim().slice(0, 100),
      rollNo: sanitizeRollNo(entry.rollNo),
      email: (entry.email || user.email || '').trim().slice(0, 120),
      department: entry.department.trim().slice(0, 80),
      category: entry.category.trim().slice(0, 80),
      location: (entry.location || 'Main Campus').trim().slice(0, 80),
      status: 'Open',
      message: entry.message.trim().slice(0, 1500),
      facultyRemarks: '',
      assignedTo: '',
      studentUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateComplaintInFirestore(
  id: string,
  patch: {
    status?: 'Open' | 'In Review' | 'Resolved';
    facultyRemarks?: string;
    assignedTo?: string;
  }
): Promise<void> {
  const cleanId = sanitizeId(id);
  const path = `complaints/${cleanId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.status !== undefined) {
    payload.status = patch.status;
  }
  if (patch.facultyRemarks !== undefined) {
    payload.facultyRemarks = patch.facultyRemarks.slice(0, 500);
  }
  if (patch.assignedTo !== undefined) {
    payload.assignedTo = patch.assignedTo.slice(0, 100);
  }

  try {
    await updateDoc(doc(db, 'complaints', cleanId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteComplaintInFirestore(id: string): Promise<void> {
  const cleanId = sanitizeId(id);
  const path = `complaints/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'complaints', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
