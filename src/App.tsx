import {useEffect, useMemo, useState} from 'react';
import {Printer} from 'lucide-react';
import type {User} from 'firebase/auth';
import {ComplaintForm, type ComplaintEntry} from './components/ComplaintForm';
import {FacultySheetView} from './components/FacultySheetView';
import {DataWorkspace} from './components/DataWorkspace';
import {JavaCodeView} from './components/JavaCodeView';
import {PrintReport} from './components/PrintReport';
import {
  deleteComplaintRecord,
  mirrorToLaptopDb,
  readDraftFromLaptopDb,
  readFromLaptopDb,
  saveComplaintRecord,
  saveDraftToLaptopDb,
  updateComplaintRecord,
  type TypingDraft,
} from './lib/laptopDb';
import {googleSignIn, onFirebaseAuthChange} from './lib/workspaceAuth';
import {
  createComplaintInFirestore,
  deleteComplaintInFirestore,
  subscribeFirestoreComplaints,
  testFirestoreConnection,
  updateComplaintInFirestore,
} from './lib/firestoreComplaints';

type ActiveTab = 'form' | 'sheet' | 'workspace' | 'java';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('form');
  const [localEntries, setLocalEntries] = useState<ComplaintEntry[]>([]);
  const [cloudEntries, setCloudEntries] = useState<ComplaintEntry[]>([]);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [liveDraft, setLiveDraft] = useState<TypingDraft | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    testFirestoreConnection();
  }, []);

  // Load local laptop DB & server DB
  useEffect(() => {
    let ignore = false;
    async function loadDatabase() {
      try {
        const [localRows, localDraft, serverRes] = await Promise.all([
          readFromLaptopDb(),
          readDraftFromLaptopDb(),
          fetch('/api/complaints').catch(() => null),
        ]);

        let serverEntries: ComplaintEntry[] = [];
        let serverDraft: TypingDraft | null = null;
        const serverContentType = serverRes?.headers.get('content-type') || '';
        if (serverRes && serverRes.ok && serverContentType.includes('application/json')) {
          const data = await serverRes.json();
          serverEntries = data.entries || [];
          serverDraft = data.draft || null;
        }

        const mergedMap = new Map<string, ComplaintEntry>();
        for (const item of serverEntries) mergedMap.set(item.id, item);
        for (const item of localRows) {
          if (!mergedMap.has(item.id)) mergedMap.set(item.id, item);
        }
        const merged = Array.from(mergedMap.values()).sort((a, b) =>
          b.date.localeCompare(a.date)
        );

        if (
          serverRes?.ok &&
          serverContentType.includes('application/json') &&
          localRows.length > 0 &&
          merged.length > serverEntries.length
        ) {
          fetch('/api/complaints/sync', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({entries: merged}),
          }).catch(() => {});
        }

        const resolvedDraft = serverDraft || localDraft;
        if (!ignore) {
          setLocalEntries(merged);
          setLiveDraft(resolvedDraft);
          await mirrorToLaptopDb(merged);
          if (resolvedDraft) {
            await saveDraftToLaptopDb(resolvedDraft);
          }
        }
      } finally {
        if (!ignore) setLoading(false);
      }
    }
    loadDatabase();
    return () => {
      ignore = true;
    };
  }, []);

  // Subscribe to Firestore complaints when authenticated
  useEffect(() => {
    let unsubSnapshot: (() => void) | null = null;
    const unsubAuth = onFirebaseAuthChange((user) => {
      setFirebaseUser(user);
      if (unsubSnapshot) {
        unsubSnapshot();
        unsubSnapshot = null;
      }
      if (user && user.emailVerified) {
        unsubSnapshot = subscribeFirestoreComplaints(
          user,
          (rows) => {
            setCloudEntries(rows);
          },
          (err) => {
            console.error('Firestore subscription error:', err.message);
          }
        );
      } else {
        setCloudEntries([]);
      }
    });

    return () => {
      unsubAuth();
      if (unsubSnapshot) unsubSnapshot();
    };
  }, []);

  // Combined entries: cloud entries take priority by ID, merged with local laptop entries
  const entries = useMemo(() => {
    const map = new Map<string, ComplaintEntry>();
    for (const item of cloudEntries) map.set(item.id, item);
    for (const item of localEntries) {
      if (!map.has(item.id)) map.set(item.id, item);
    }
    return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [cloudEntries, localEntries]);

  async function handleGoogleSignIn() {
    await googleSignIn();
  }

  function handleDraftChange(draft: TypingDraft | null) {
    setLiveDraft(draft);
    saveDraftToLaptopDb(draft);
  }

  function handleSubmitted(_entry: ComplaintEntry, nextEntries: ComplaintEntry[]) {
    setLocalEntries(nextEntries);
    setLiveDraft(null);
    mirrorToLaptopDb(nextEntries);
    saveDraftToLaptopDb(null);
  }

  async function handleCommitDraft(draft: TypingDraft) {
    const result = await saveComplaintRecord({
      name: draft.name.trim(),
      rollNo: draft.rollNo.trim(),
      email: draft.email.trim(),
      department: draft.department,
      category: draft.category,
      location: draft.location.trim() || 'Main Campus',
      message: draft.message.trim(),
    });
    if (firebaseUser && firebaseUser.emailVerified) {
      await createComplaintInFirestore(firebaseUser, result.entry);
    }
    setLocalEntries(result.entries);
    setLiveDraft(null);
  }

  async function handleDiscardDraft() {
    setLiveDraft(null);
    await saveDraftToLaptopDb(null);
    await fetch('/api/draft', {method: 'DELETE'}).catch(() => {});
  }

  async function handleImportFromWorkspace(imported: ComplaintEntry[]) {
    const mergedMap = new Map<string, ComplaintEntry>();
    for (const item of localEntries) mergedMap.set(item.id, item);
    for (const item of imported) {
      if (!mergedMap.has(item.id)) mergedMap.set(item.id, item);
    }
    const merged = Array.from(mergedMap.values()).sort((a, b) =>
      b.date.localeCompare(a.date)
    );
    try {
      const res = await fetch('/api/complaints/sync', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({entries: merged}),
      });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        const nextEntries: ComplaintEntry[] = data.entries || merged;
        setLocalEntries(nextEntries);
        await mirrorToLaptopDb(nextEntries);
        return;
      }
    } catch {
      // Static fallback below
    }
    setLocalEntries(merged);
    await mirrorToLaptopDb(merged);
  }

  async function handleUpdateRow(
    id: string,
    patch: {
      status?: 'Open' | 'In Review' | 'Resolved';
      facultyRemarks?: string;
      assignedTo?: string;
    }
  ) {
    const nextLocal = await updateComplaintRecord(id, patch);
    setLocalEntries(nextLocal);
    if (firebaseUser && firebaseUser.emailVerified && cloudEntries.some((c) => c.id === id)) {
      await updateComplaintInFirestore(id, patch);
    }
  }

  async function handleDelete(id: string) {
    const nextLocal = await deleteComplaintRecord(id);
    setLocalEntries(nextLocal);
    if (firebaseUser && firebaseUser.emailVerified && cloudEntries.some((c) => c.id === id)) {
      await deleteComplaintInFirestore(id);
    }
  }

  function handlePrintPdf() {
    window.print();
  }

  const openCount = entries.filter((e) => e.status === 'Open').length;
  const resolvedCount = entries.filter((e) => e.status === 'Resolved').length;

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] text-[#1C1917] print:bg-white">
      <header className="border-b border-[#E5E1D8] bg-white/85 backdrop-blur-sm sticky top-0 z-20 print:hidden">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-8 px-6 py-4">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('form');
            }}
            className="font-display text-lg font-semibold tracking-tight text-stone-900 whitespace-nowrap shrink-0"
          >
            Campus Grievance Desk
          </a>

          <nav className="flex items-center gap-6 text-sm font-medium text-stone-600 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('form')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                activeTab === 'form'
                  ? 'border-[#1E3A8A] text-stone-900'
                  : 'border-transparent hover:text-stone-900'
              }`}
            >
              Student Form
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('sheet')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                activeTab === 'sheet'
                  ? 'border-[#1E3A8A] text-stone-900'
                  : 'border-transparent hover:text-stone-900'
              }`}
            >
              Faculty Sheet
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('workspace')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                activeTab === 'workspace'
                  ? 'border-[#1E3A8A] text-stone-900'
                  : 'border-transparent hover:text-stone-900'
              }`}
            >
              Data Workspace
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('java')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                activeTab === 'java'
                  ? 'border-[#1E3A8A] text-stone-900'
                  : 'border-transparent hover:text-stone-900'
              }`}
            >
              Java &amp; CSS Code
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handlePrintPdf}
              className="btn-press inline-flex items-center gap-2 rounded-lg bg-[#1E3A8A] px-4 py-2 text-xs font-medium text-white hover:bg-[#172554] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              Print as PDF
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 print:hidden">
        {activeTab === 'form' && (
          <ComplaintForm
            totalCount={entries.length}
            openCount={openCount}
            resolvedCount={resolvedCount}
            firebaseUser={firebaseUser}
            onGoogleSignIn={handleGoogleSignIn}
            initialDraft={liveDraft}
            onDraftChange={handleDraftChange}
            onSubmitted={handleSubmitted}
            onOpenFacultySheet={() => setActiveTab('sheet')}
          />
        )}

        {activeTab === 'sheet' && (
          <FacultySheetView
            entries={entries}
            liveDraft={liveDraft}
            loading={loading}
            firebaseUser={firebaseUser}
            onGoogleSignIn={handleGoogleSignIn}
            onCommitDraft={handleCommitDraft}
            onDiscardDraft={handleDiscardDraft}
            onUpdateRow={handleUpdateRow}
            onDelete={handleDelete}
            onGoToForm={() => setActiveTab('form')}
          />
        )}

        {activeTab === 'workspace' && (
          <DataWorkspace
            entries={entries}
            onImportEntries={handleImportFromWorkspace}
          />
        )}

        {activeTab === 'java' && <JavaCodeView />}
      </main>

      <PrintReport entries={entries} />

      <footer className="border-t border-[#E5E1D8] bg-[#FAF8F5] print:hidden">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-4 px-6 py-5 text-xs text-stone-500">
          <span>Campus Grievance Desk · Office of Student Affairs</span>
          <span>Faculty Excel Sheet &amp; Cloud Database</span>
        </div>
      </footer>
    </div>
  );
}
