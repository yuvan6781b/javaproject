import {useState} from 'react';
import {Search, Trash2} from 'lucide-react';
import type {ComplaintEntry} from './ComplaintForm';
import type {TypingDraft} from '../lib/laptopDb';

interface DatabaseViewProps {
  entries: ComplaintEntry[];
  liveDraft: TypingDraft | null;
  loading: boolean;
  onCommitDraft: (draft: TypingDraft) => Promise<void>;
  onDiscardDraft: () => Promise<void>;
  onToggleStatus: (id: string, nextStatus: 'Open' | 'Resolved') => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onGoToForm: () => void;
}

type StatusFilter = 'all' | 'Open' | 'Resolved';

export function DatabaseView({
  entries,
  liveDraft,
  loading,
  onCommitDraft,
  onDiscardDraft,
  onToggleStatus,
  onDelete,
  onGoToForm,
}: DatabaseViewProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [committingDraft, setCommittingDraft] = useState(false);

  const openCount = entries.filter((e) => e.status === 'Open').length;
  const resolvedCount = entries.filter((e) => e.status === 'Resolved').length;

  const filtered = entries.filter((item) => {
    if (statusFilter !== 'all' && item.status !== statusFilter) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.rollNo.toLowerCase().includes(q) ||
      item.department.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      item.location.toLowerCase().includes(q) ||
      item.message.toLowerCase().includes(q) ||
      item.id.toLowerCase().includes(q)
    );
  });

  async function handleStatusChange(entry: ComplaintEntry) {
    setBusyId(entry.id);
    try {
      const next = entry.status === 'Open' ? 'Resolved' : 'Open';
      await onToggleStatus(entry.id, next);
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(id: string) {
    setBusyId(id);
    try {
      await onDelete(id);
    } finally {
      setBusyId(null);
    }
  }

  async function handleCommit() {
    if (!liveDraft) return;
    setCommittingDraft(true);
    try {
      await onCommitDraft(liveDraft);
    } finally {
      setCommittingDraft(false);
    }
  }

  return (
    <section className="mx-auto max-w-6xl px-6 py-10 md:py-14 animate-fade-slide-up">
      <div className="flex flex-col gap-5 border-b border-[#E5E1D8] pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-medium tracking-widest uppercase text-stone-500">
            Local Laptop Database
          </p>
          <h2 className="mt-2 text-2xl font-medium tracking-tight text-stone-900 md:text-3xl">
            Student Grievance Register
          </h2>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500 font-mono tabular-nums">
            <span>Total: {entries.length}</span>
            <span aria-hidden="true">·</span>
            <span>Open: {openCount}</span>
            <span aria-hidden="true">·</span>
            <span>Resolved: {resolvedCount}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-lg bg-[#EFECE5] p-1">
            {(['all', 'Open', 'Resolved'] as StatusFilter[]).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === tab
                    ? 'bg-white text-stone-900 shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {tab === 'all' ? 'All Records' : tab}
              </button>
            ))}
          </div>
        </div>
      </div>

      {liveDraft && (
        <div className="mt-6 rounded-xl border border-[#D6D1C7] bg-white p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                <span className="font-semibold text-stone-900">
                  Currently Typed Student Input (Auto-Saved)
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">Updated {liveDraft.updatedAt}</span>
              </div>
              <div className="text-sm text-stone-800">
                <span className="font-medium">{liveDraft.name || 'Unnamed Student'}</span>
                {liveDraft.rollNo && (
                  <span className="font-mono text-xs text-stone-500 ml-2">
                    ({liveDraft.rollNo})
                  </span>
                )}
                {liveDraft.department && (
                  <span className="text-stone-500"> · {liveDraft.department}</span>
                )}
                {liveDraft.category && (
                  <span className="text-[#1E3A8A]"> · {liveDraft.category}</span>
                )}
              </div>
              {liveDraft.message && (
                <p className="text-sm text-stone-700 leading-relaxed pt-1">
                  {liveDraft.message}
                </p>
              )}
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={onDiscardDraft}
                className="text-xs font-medium text-stone-500 hover:text-red-700 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Discard
              </button>
              <button
                type="button"
                disabled={committingDraft || !liveDraft.name.trim() || !liveDraft.rollNo.trim() || !liveDraft.message.trim()}
                onClick={handleCommit}
                className="btn-press rounded-lg bg-[#1E3A8A] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#172554] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {committingDraft ? 'Saving...' : 'Save to Register'}
              </button>
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <div className="mt-8 space-y-3">
          {[1, 2, 3].map((row) => (
            <div
              key={row}
              className="h-16 rounded-lg border border-[#E5E1D8] bg-white/70 animate-pulse"
            />
          ))}
        </div>
      ) : entries.length === 0 ? (
        <div className="mt-8 rounded-xl border border-[#E5E1D8] bg-white p-10 text-center">
          <p className="text-base font-medium text-stone-900">
            No submitted grievances in the register yet
          </p>
          <p className="mt-2 text-sm text-stone-600 max-w-md mx-auto">
            Student typing is auto-saved above as soon as they enter text, and completed forms
            appear in this register for tracking and PDF printing.
          </p>
          <button
            type="button"
            onClick={onGoToForm}
            className="btn-press mt-6 rounded-lg bg-[#1E3A8A] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#172554] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Open Complaint Form
          </button>
        </div>
      ) : (
        <div className="mt-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
            <div className="relative max-w-sm w-full">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by student, roll no, block, or ID..."
                className="form-field w-full rounded-lg border border-[#D6D1C7] bg-white pl-9 pr-3.5 py-2 text-sm text-stone-900 placeholder:text-stone-400"
              />
            </div>
            <p className="text-xs text-stone-500 font-mono tabular-nums">
              Showing {filtered.length} of {entries.length}
            </p>
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-xl border border-[#E5E1D8] bg-white p-8 text-center text-sm text-stone-600">
              No matching records found.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#E5E1D8] bg-white">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E1D8] bg-[#FCFBF9] text-xs font-medium text-stone-500">
                    <th className="py-3 px-4 whitespace-nowrap">Reference</th>
                    <th className="py-3 px-4 whitespace-nowrap">Student</th>
                    <th className="py-3 px-4 whitespace-nowrap">Department &amp; Category</th>
                    <th className="py-3 px-4">Complaint Description</th>
                    <th className="py-3 px-4 whitespace-nowrap">Status</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E1D8]">
                  {filtered.map((entry) => (
                    <tr key={entry.id} className="align-top hover:bg-[#FCFBF9] transition-colors">
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-mono text-xs font-medium tabular-nums text-stone-900">
                          {entry.id}
                        </div>
                        <div className="mt-0.5 font-mono text-xs tabular-nums text-stone-500">
                          {entry.date}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-stone-900 whitespace-nowrap">
                          {entry.name}
                        </div>
                        <div className="font-mono text-xs text-stone-500">{entry.rollNo}</div>
                        {entry.email && (
                          <div className="text-xs text-stone-500">{entry.email}</div>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="text-stone-900 whitespace-nowrap">{entry.department}</div>
                        <div className="text-xs text-[#1E3A8A] font-medium mt-0.5">
                          {entry.category}
                        </div>
                        <div className="text-xs text-stone-500 mt-0.5">{entry.location}</div>
                      </td>
                      <td className="py-3.5 px-4 text-stone-700 leading-relaxed min-w-[240px] max-w-md">
                        {entry.message}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          disabled={busyId === entry.id}
                          onClick={() => handleStatusChange(entry)}
                          className={`text-xs font-medium underline underline-offset-4 cursor-pointer whitespace-nowrap shrink-0 ${
                            entry.status === 'Resolved'
                              ? 'text-emerald-700 hover:text-emerald-900'
                              : 'text-amber-700 hover:text-amber-900'
                          }`}
                        >
                          {entry.status}
                        </button>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          disabled={busyId === entry.id}
                          onClick={() => handleDelete(entry.id)}
                          className="inline-flex items-center gap-1 text-xs text-stone-500 hover:text-red-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          aria-label={`Remove complaint ${entry.id}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
