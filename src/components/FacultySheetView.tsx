import {useMemo, useState} from 'react';
import {ArrowUpDown, Search, Trash2} from 'lucide-react';
import type {User} from 'firebase/auth';
import type {ComplaintEntry} from './ComplaintForm';
import type {TypingDraft} from '../lib/laptopDb';
import {isFacultyAdmin} from '../lib/firestoreComplaints';

interface FacultySheetViewProps {
  entries: ComplaintEntry[];
  liveDraft: TypingDraft | null;
  loading: boolean;
  firebaseUser: User | null;
  onGoogleSignIn: () => Promise<void>;
  onCommitDraft: (draft: TypingDraft) => Promise<void>;
  onDiscardDraft: () => Promise<void>;
  onUpdateRow: (
    id: string,
    patch: {
      status?: 'Open' | 'In Review' | 'Resolved';
      facultyRemarks?: string;
      assignedTo?: string;
    }
  ) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onGoToForm: () => void;
}

type StatusFilter = 'all' | 'Open' | 'In Review' | 'Resolved';
type SortField = 'date' | 'name' | 'department' | 'status';

export function FacultySheetView({
  entries,
  liveDraft,
  loading,
  firebaseUser,
  onGoogleSignIn,
  onCommitDraft,
  onDiscardDraft,
  onUpdateRow,
  onDelete,
  onGoToForm,
}: FacultySheetViewProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [deptFilter, setDeptFilter] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('date');
  const [sortAsc, setSortAsc] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [committingDraft, setCommittingDraft] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  const [draftEdits, setDraftEdits] = useState<
    Record<string, {assignedTo?: string; facultyRemarks?: string}>
  >({});

  const openCount = entries.filter((e) => e.status === 'Open').length;
  const reviewCount = entries.filter((e) => e.status === 'In Review').length;
  const resolvedCount = entries.filter((e) => e.status === 'Resolved').length;

  const departments = useMemo(() => {
    const set = new Set<string>();
    for (const e of entries) {
      if (e.department) set.add(e.department);
    }
    return Array.from(set).sort();
  }, [entries]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = entries.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (deptFilter !== 'all' && item.department !== deptFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.rollNo.toLowerCase().includes(q) ||
        item.department.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q) ||
        item.message.toLowerCase().includes(q) ||
        (item.facultyRemarks || '').toLowerCase().includes(q) ||
        (item.assignedTo || '').toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q)
      );
    });

    return list.sort((a, b) => {
      const av = String(a[sortField] || '').toLowerCase();
      const bv = String(b[sortField] || '').toLowerCase();
      const cmp = av.localeCompare(bv);
      return sortAsc ? cmp : -cmp;
    });
  }, [entries, statusFilter, deptFilter, query, sortField, sortAsc]);

  function handleSort(field: SortField) {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
  }

  async function handleStatusSelect(id: string, nextStatus: 'Open' | 'In Review' | 'Resolved') {
    setBusyId(id);
    try {
      await onUpdateRow(id, {status: nextStatus});
    } finally {
      setBusyId(null);
    }
  }

  async function handleCellCommit(
    entry: ComplaintEntry,
    field: 'assignedTo' | 'facultyRemarks'
  ) {
    const pendingVal = draftEdits[entry.id]?.[field];
    if (pendingVal === undefined) return;
    const currentVal = entry[field] || '';
    if (pendingVal.trim() === currentVal.trim()) return;

    setBusyId(entry.id);
    try {
      await onUpdateRow(entry.id, {[field]: pendingVal.trim()});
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

  async function handleCommitDraft() {
    if (!liveDraft) return;
    setCommittingDraft(true);
    try {
      await onCommitDraft(liveDraft);
    } finally {
      setCommittingDraft(false);
    }
  }

  async function handleSignIn() {
    setSigningIn(true);
    try {
      await onGoogleSignIn();
    } finally {
      setSigningIn(false);
    }
  }

  const facultySignedIn = isFacultyAdmin(firebaseUser);

  return (
    <section className="mx-auto max-w-[1400px] px-6 py-8 md:py-10 animate-fade-slide-up">
      <div className="flex flex-col gap-4 border-b border-[#E5E1D8] pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium tracking-widest uppercase text-stone-500">
            Staff &amp; Faculty Spreadsheet View
          </p>
          <h2 className="mt-1.5 text-2xl font-medium tracking-tight text-stone-900 md:text-3xl">
            Faculty Complaint Sheet
          </h2>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500 font-mono tabular-nums">
            <span>Rows: {entries.length}</span>
            <span aria-hidden="true">·</span>
            <span>Open: {openCount}</span>
            <span aria-hidden="true">·</span>
            <span>In Review: {reviewCount}</span>
            <span aria-hidden="true">·</span>
            <span>Resolved: {resolvedCount}</span>
            <span aria-hidden="true">·</span>
            <span className="font-sans text-stone-700">
              {facultySignedIn
                ? 'Live Cloud Sync (All Students)'
                : firebaseUser
                  ? `Signed in (${firebaseUser.email})`
                  : 'Local Database Mode'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {!firebaseUser && (
            <button
              type="button"
              disabled={signingIn}
              onClick={handleSignIn}
              className="gsi-material-button"
            >
              <div className="gsi-material-button-state" />
              <div className="gsi-material-button-content-wrapper">
                <div className="gsi-material-button-icon">
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    style={{display: 'block'}}
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                    <path fill="none" d="M0 0h48v48H0z" />
                  </svg>
                </div>
                <span className="gsi-material-button-contents">
                  {signingIn ? 'Signing in...' : 'Faculty Sign In (Live Sync)'}
                </span>
              </div>
            </button>
          )}
        </div>
      </div>

      {/* Spreadsheet Filter Bar */}
      <div className="mt-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-72 max-w-full">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter rows by name, roll, dept, note..."
              className="form-field w-full rounded-lg border border-[#D6D1C7] bg-white pl-9 pr-3 py-2 text-xs text-stone-900 placeholder:text-stone-400"
            />
          </div>

          <select
            aria-label="Filter by Department"
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="form-field rounded-lg border border-[#D6D1C7] bg-white px-3 py-2 text-xs text-stone-800"
          >
            <option value="all">All Departments</option>
            {departments.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-[#EFECE5] p-1 self-start lg:self-auto">
          {(['all', 'Open', 'In Review', 'Resolved'] as StatusFilter[]).map((tab) => (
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
              {tab === 'all' ? 'All Rows' : tab}
            </button>
          ))}
        </div>
      </div>

      {liveDraft && (
        <div className="mt-5 rounded-lg border border-[#D6D1C7] bg-white px-4 py-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-xs text-stone-700 min-w-0">
            <span className="font-semibold text-stone-900">Live Student Input: </span>
            <span className="font-medium">{liveDraft.name || 'Typing...'}</span>
            {liveDraft.rollNo && <span className="font-mono ml-1.5">({liveDraft.rollNo})</span>}
            {liveDraft.message && <span className="ml-2 text-stone-600">— {liveDraft.message}</span>}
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
              disabled={
                committingDraft ||
                !liveDraft.name.trim() ||
                !liveDraft.rollNo.trim() ||
                !liveDraft.message.trim()
              }
              onClick={handleCommitDraft}
              className="btn-press rounded-md bg-[#1E3A8A] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#172554] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {committingDraft ? 'Adding...' : 'Add Row to Sheet'}
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="mt-6 space-y-2">
          {[1, 2, 3, 4].map((row) => (
            <div
              key={row}
              className="h-12 rounded border border-[#E5E1D8] bg-white/70 animate-pulse"
            />
          ))}
        </div>
      ) : entries.length === 0 ? (
        <div className="mt-8 rounded-xl border border-[#E5E1D8] bg-white p-10 text-center">
          <p className="text-base font-medium text-stone-900">
            No student complaint rows in the sheet yet
          </p>
          <p className="mt-2 text-sm text-stone-600 max-w-md mx-auto">
            {firebaseUser
              ? 'Once a student submits a complaint, it will appear immediately as a row in this Excel-style sheet.'
              : 'Sign in with your faculty Google account above to load live student submissions, or submit a complaint from the Student Form.'}
          </p>
          <button
            type="button"
            onClick={onGoToForm}
            className="btn-press mt-6 rounded-lg bg-[#1E3A8A] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#172554] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Open Student Form
          </button>
        </div>
      ) : (
        <div className="mt-5 overflow-x-auto rounded-lg border border-[#C9C3B8] bg-white shadow-sm">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              {/* Excel Column Letter Strip */}
              <tr className="bg-[#EFECE5] text-[11px] font-mono text-stone-500 text-center border-b border-[#C9C3B8]">
                <th className="w-10 border-r border-[#C9C3B8] py-1 font-normal">#</th>
                <th className="border-r border-[#C9C3B8] py-1 font-normal">A</th>
                <th className="border-r border-[#C9C3B8] py-1 font-normal">B</th>
                <th className="border-r border-[#C9C3B8] py-1 font-normal">C</th>
                <th className="border-r border-[#C9C3B8] py-1 font-normal">D</th>
                <th className="border-r border-[#C9C3B8] py-1 font-normal">E</th>
                <th className="border-r border-[#C9C3B8] py-1 font-normal">F</th>
                <th className="border-r border-[#C9C3B8] py-1 font-normal">G</th>
                <th className="border-r border-[#C9C3B8] py-1 font-normal">H</th>
                <th className="border-r border-[#C9C3B8] py-1 font-normal">I</th>
                <th className="border-r border-[#C9C3B8] py-1 font-normal">J</th>
                <th className="border-r border-[#C9C3B8] py-1 font-normal">K</th>
                <th className="py-1 font-normal">L</th>
              </tr>

              {/* Column Headers with Sort Buttons */}
              <tr className="bg-[#F8F6F1] text-stone-800 font-semibold border-b border-[#C9C3B8]">
                <th className="border-r border-[#D6D1C7] py-2.5 px-2 text-center font-mono">
                  Row
                </th>
                <th className="border-r border-[#D6D1C7] py-2.5 px-3 whitespace-nowrap">
                  Ref. ID
                </th>
                <th className="border-r border-[#D6D1C7] py-2.5 px-3 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort('date')}
                    className="inline-flex items-center gap-1 hover:text-[#1E3A8A] cursor-pointer"
                  >
                    Date
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="border-r border-[#D6D1C7] py-2.5 px-3 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort('name')}
                    className="inline-flex items-center gap-1 hover:text-[#1E3A8A] cursor-pointer"
                  >
                    Student Name
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="border-r border-[#D6D1C7] py-2.5 px-3 whitespace-nowrap">
                  Roll No.
                </th>
                <th className="border-r border-[#D6D1C7] py-2.5 px-3 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort('department')}
                    className="inline-flex items-center gap-1 hover:text-[#1E3A8A] cursor-pointer"
                  >
                    Department
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="border-r border-[#D6D1C7] py-2.5 px-3 whitespace-nowrap">
                  Category
                </th>
                <th className="border-r border-[#D6D1C7] py-2.5 px-3 whitespace-nowrap">
                  Location
                </th>
                <th className="border-r border-[#D6D1C7] py-2.5 px-3 min-w-[220px]">
                  Complaint Details
                </th>
                <th className="border-r border-[#D6D1C7] py-2.5 px-3 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort('status')}
                    className="inline-flex items-center gap-1 hover:text-[#1E3A8A] cursor-pointer"
                  >
                    Status
                    <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="border-r border-[#D6D1C7] py-2.5 px-3 whitespace-nowrap min-w-[130px]">
                  Assigned Staff
                </th>
                <th className="border-r border-[#D6D1C7] py-2.5 px-3 whitespace-nowrap min-w-[180px]">
                  Faculty Remarks
                </th>
                <th className="py-2.5 px-2.5 text-center whitespace-nowrap">Del</th>
              </tr>
            </thead>

            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={13} className="py-8 text-center text-stone-500">
                    No matching rows found in the sheet.
                  </td>
                </tr>
              ) : (
                filtered.map((entry, idx) => {
                  const assignedVal =
                    draftEdits[entry.id]?.assignedTo ?? entry.assignedTo ?? '';
                  const remarksVal =
                    draftEdits[entry.id]?.facultyRemarks ?? entry.facultyRemarks ?? '';

                  return (
                    <tr
                      key={entry.id}
                      className="align-top even:bg-[#FAF9F6] hover:bg-[#EEF2FF]/45 border-b border-[#D6D1C7] last:border-b-0"
                    >
                      <td className="border-r border-[#D6D1C7] bg-[#F8F6F1] py-2.5 px-2 text-center font-mono tabular-nums text-stone-500">
                        {idx + 1}
                      </td>
                      <td className="border-r border-[#D6D1C7] py-2.5 px-3 font-mono tabular-nums whitespace-nowrap text-stone-800">
                        {entry.id}
                      </td>
                      <td className="border-r border-[#D6D1C7] py-2.5 px-3 font-mono tabular-nums whitespace-nowrap text-stone-600">
                        {entry.date}
                      </td>
                      <td className="border-r border-[#D6D1C7] py-2.5 px-3 font-medium text-stone-900 whitespace-nowrap">
                        <div>{entry.name}</div>
                        {entry.email && (
                          <div className="font-normal text-[11px] text-stone-500">
                            {entry.email}
                          </div>
                        )}
                      </td>
                      <td className="border-r border-[#D6D1C7] py-2.5 px-3 font-mono whitespace-nowrap text-stone-700">
                        {entry.rollNo}
                      </td>
                      <td className="border-r border-[#D6D1C7] py-2.5 px-3 whitespace-nowrap text-stone-800">
                        {entry.department}
                      </td>
                      <td className="border-r border-[#D6D1C7] py-2.5 px-3 whitespace-nowrap text-[#1E3A8A] font-medium">
                        {entry.category}
                      </td>
                      <td className="border-r border-[#D6D1C7] py-2.5 px-3 whitespace-nowrap text-stone-600">
                        {entry.location}
                      </td>
                      <td className="border-r border-[#D6D1C7] py-2.5 px-3 leading-relaxed text-stone-800 min-w-[220px] max-w-sm">
                        {entry.message}
                      </td>
                      <td className="border-r border-[#D6D1C7] py-2 px-2 whitespace-nowrap">
                        <select
                          aria-label={`Status for ${entry.id}`}
                          disabled={busyId === entry.id}
                          value={entry.status}
                          onChange={(e) =>
                            handleStatusSelect(
                              entry.id,
                              e.target.value as 'Open' | 'In Review' | 'Resolved'
                            )
                          }
                          className={`rounded border border-[#D6D1C7] bg-white px-2 py-1 text-xs font-medium cursor-pointer ${
                            entry.status === 'Resolved'
                              ? 'text-emerald-700'
                              : entry.status === 'In Review'
                                ? 'text-[#1E3A8A]'
                                : 'text-amber-700'
                          }`}
                        >
                          <option value="Open">Open</option>
                          <option value="In Review">In Review</option>
                          <option value="Resolved">Resolved</option>
                        </select>
                      </td>
                      <td className="border-r border-[#D6D1C7] p-1">
                        <input
                          type="text"
                          aria-label={`Assigned staff for ${entry.id}`}
                          value={assignedVal}
                          onChange={(e) =>
                            setDraftEdits((prev) => ({
                              ...prev,
                              [entry.id]: {...prev[entry.id], assignedTo: e.target.value},
                            }))
                          }
                          onBlur={() => handleCellCommit(entry, 'assignedTo')}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              (e.target as HTMLInputElement).blur();
                            }
                          }}
                          placeholder="Assign..."
                          className="w-full rounded px-2 py-1 text-xs bg-transparent focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#1E3A8A]"
                        />
                      </td>
                      <td className="border-r border-[#D6D1C7] p-1">
                        <input
                          type="text"
                          aria-label={`Faculty remarks for ${entry.id}`}
                          value={remarksVal}
                          onChange={(e) =>
                            setDraftEdits((prev) => ({
                              ...prev,
                              [entry.id]: {...prev[entry.id], facultyRemarks: e.target.value},
                            }))
                          }
                          onBlur={() => handleCellCommit(entry, 'facultyRemarks')}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              (e.target as HTMLInputElement).blur();
                            }
                          }}
                          placeholder="Add staff note..."
                          className="w-full rounded px-2 py-1 text-xs bg-transparent focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#1E3A8A]"
                        />
                      </td>
                      <td className="py-2 px-2 text-center whitespace-nowrap">
                        <button
                          type="button"
                          disabled={busyId === entry.id}
                          onClick={() => handleDelete(entry.id)}
                          className="inline-flex items-center justify-center p-1 text-stone-400 hover:text-red-700 transition-colors cursor-pointer"
                          aria-label={`Delete row ${entry.id}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
