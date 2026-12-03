import {useEffect, useState} from 'react';
import {Printer} from 'lucide-react';
import {ComplaintForm, type ComplaintEntry} from './components/ComplaintForm';
import {DatabaseView} from './components/DatabaseView';
import {DataWorkspace} from './components/DataWorkspace';
import {JavaCodeView} from './components/JavaCodeView';
import {PrintReport} from './components/PrintReport';
import {
  mirrorToLaptopDb,
  readDraftFromLaptopDb,
  readFromLaptopDb,
  saveDraftToLaptopDb,
  type TypingDraft,
} from './lib/laptopDb';

type ActiveTab = 'form' | 'database' | 'workspace' | 'java';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('form');
  const [entries, setEntries] = useState<ComplaintEntry[]>([]);
  const [liveDraft, setLiveDraft] = useState<TypingDraft | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let ignore = false;
    async function loadDatabase() {
      try {
        const [localEntries, localDraft, serverRes] = await Promise.all([
          readFromLaptopDb(),
          readDraftFromLaptopDb(),
          fetch('/api/complaints').catch(() => null),
        ]);

        let serverEntries: ComplaintEntry[] = [];
        let serverDraft: TypingDraft | null = null;
        if (serverRes && serverRes.ok) {
          const data = await serverRes.json();
          serverEntries = data.entries || [];
          serverDraft = data.draft || null;
        }

        const mergedMap = new Map<string, ComplaintEntry>();
        for (const item of serverEntries) mergedMap.set(item.id, item);
        for (const item of localEntries) {
          if (!mergedMap.has(item.id)) mergedMap.set(item.id, item);
        }
        const merged = Array.from(mergedMap.values()).sort((a, b) =>
          b.date.localeCompare(a.date)
        );

        if (localEntries.length > 0 && merged.length > serverEntries.length) {
          fetch('/api/complaints/sync', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({entries: merged}),
          }).catch(() => {});
        }

        const resolvedDraft = serverDraft || localDraft;
        if (!ignore) {
          setEntries(merged);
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

  function handleDraftChange(draft: TypingDraft | null) {
    setLiveDraft(draft);
    saveDraftToLaptopDb(draft);
  }

  function handleSubmitted(_entry: ComplaintEntry, nextEntries: ComplaintEntry[]) {
    setEntries(nextEntries);
    setLiveDraft(null);
    mirrorToLaptopDb(nextEntries);
    saveDraftToLaptopDb(null);
  }

  async function handleCommitDraft(draft: TypingDraft) {
    const res = await fetch('/api/complaints', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        name: draft.name.trim(),
        rollNo: draft.rollNo.trim(),
        email: draft.email.trim(),
        department: draft.department,
        category: draft.category,
        location: draft.location.trim() || 'Main Campus',
        message: draft.message.trim(),
      }),
    });
    if (res.ok) {
      const data = await res.json();
      const nextEntries: ComplaintEntry[] = data.entries || [];
      setEntries(nextEntries);
      setLiveDraft(null);
      await mirrorToLaptopDb(nextEntries);
      await saveDraftToLaptopDb(null);
    }
  }

  async function handleDiscardDraft() {
    setLiveDraft(null);
    await saveDraftToLaptopDb(null);
    await fetch('/api/draft', {method: 'DELETE'}).catch(() => {});
  }

  async function handleImportFromWorkspace(imported: ComplaintEntry[]) {
    const mergedMap = new Map<string, ComplaintEntry>();
    for (const item of entries) mergedMap.set(item.id, item);
    for (const item of imported) {
      if (!mergedMap.has(item.id)) mergedMap.set(item.id, item);
    }
    const merged = Array.from(mergedMap.values()).sort((a, b) =>
      b.date.localeCompare(a.date)
    );
    const res = await fetch('/api/complaints/sync', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({entries: merged}),
    });
    if (res.ok) {
      const data = await res.json();
      const nextEntries: ComplaintEntry[] = data.entries || merged;
      setEntries(nextEntries);
      await mirrorToLaptopDb(nextEntries);
    }
  }

  async function handleToggleStatus(id: string, nextStatus: 'Open' | 'Resolved') {
    const res = await fetch(`/api/complaints/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({status: nextStatus}),
    });
    if (res.ok) {
      const data = await res.json();
      const nextEntries: ComplaintEntry[] = data.entries || [];
      setEntries(nextEntries);
      mirrorToLaptopDb(nextEntries);
    }
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/complaints/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      const data = await res.json();
      const nextEntries: ComplaintEntry[] = data.entries || [];
      setEntries(nextEntries);
      mirrorToLaptopDb(nextEntries);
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
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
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
              Submit Complaint
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('database')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                activeTab === 'database'
                  ? 'border-[#1E3A8A] text-stone-900'
                  : 'border-transparent hover:text-stone-900'
              }`}
            >
              Complaint Database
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
            initialDraft={liveDraft}
            onDraftChange={handleDraftChange}
            onSubmitted={handleSubmitted}
            onOpenDatabase={() => setActiveTab('database')}
          />
        )}

        {activeTab === 'database' && (
          <DatabaseView
            entries={entries}
            liveDraft={liveDraft}
            loading={loading}
            onCommitDraft={handleCommitDraft}
            onDiscardDraft={handleDiscardDraft}
            onToggleStatus={handleToggleStatus}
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
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-5 text-xs text-stone-500">
          <span>Campus Grievance Desk · Office of Student Affairs</span>
          <span>Local Laptop Database &amp; Google Sheets Workspace</span>
        </div>
      </footer>
    </div>
  );
}
