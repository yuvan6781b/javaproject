import {useEffect, useMemo, useState} from 'react';
import {ExternalLink, RefreshCw, Upload} from 'lucide-react';
import type {User} from 'firebase/auth';
import type {ComplaintEntry} from './ComplaintForm';
import {
  createComplaintSpreadsheet,
  fetchSpreadsheetInfo,
  readComplaintsFromSheet,
  syncComplaintsToSheet,
  type SheetMetadata,
} from '../lib/googleSheets';
import {getAccessToken, googleSignIn, initAuth, logoutGoogle} from '../lib/workspaceAuth';

interface DataWorkspaceProps {
  entries: ComplaintEntry[];
  onImportEntries: (imported: ComplaintEntry[]) => Promise<void>;
}

const SAVED_SHEET_KEY = 'campus_grievance_sheet_id';

export function DataWorkspace({entries, onImportEntries}: DataWorkspaceProps) {
  const [user, setUser] = useState<User | null>(null);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [sheetMeta, setSheetMeta] = useState<SheetMetadata | null>(null);
  const [sheetRows, setSheetRows] = useState<ComplaintEntry[]>([]);
  const [sheetUrlInput, setSheetUrlInput] = useState('');

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');
  const [confirmSyncOpen, setConfirmSyncOpen] = useState(false);

  useEffect(() => {
    const unsubscribe = initAuth(
      (authedUser, token) => {
        setUser(authedUser);
        setNeedsAuth(false);
        const savedId = localStorage.getItem(SAVED_SHEET_KEY);
        if (savedId && !sheetMeta) {
          connectExistingSheet(token, savedId, true);
        }
      },
      (knownUser) => {
        setUser(knownUser);
        setNeedsAuth(true);
      }
    );
    return () => unsubscribe();
  }, []);

  async function handleGoogleLogin() {
    setErrorMsg('');
    setNoticeMsg('');
    setIsLoggingIn(true);
    try {
      const result = await googleSignIn();
      if (result) {
        setUser(result.user);
        setNeedsAuth(false);
        const savedId = localStorage.getItem(SAVED_SHEET_KEY);
        if (savedId) {
          await connectExistingSheet(result.accessToken, savedId, true);
        }
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Google sign-in was cancelled or failed.';
      setErrorMsg(message);
    } finally {
      setIsLoggingIn(false);
    }
  }

  async function handleLogout() {
    await logoutGoogle();
    setUser(null);
    setNeedsAuth(true);
    setSheetMeta(null);
    setSheetRows([]);
    setNoticeMsg('');
  }

  async function connectExistingSheet(
    tokenOverride?: string,
    idOverride?: string,
    silent = false
  ) {
    const token = tokenOverride || getAccessToken();
    const target = idOverride || sheetUrlInput;
    if (!token) {
      setNeedsAuth(true);
      return;
    }
    if (!target.trim()) {
      if (!silent) setErrorMsg('Paste a Google Sheet URL or Spreadsheet ID.');
      return;
    }

    setBusyAction('connecting');
    setErrorMsg('');
    try {
      const meta = await fetchSpreadsheetInfo(token, target);
      const rows = await readComplaintsFromSheet(token, meta);
      localStorage.setItem(SAVED_SHEET_KEY, meta.spreadsheetId);
      setSheetMeta(meta);
      setSheetRows(rows);
      setSheetUrlInput('');
      if (!silent) {
        setNoticeMsg(`Connected to "${meta.title}" (${meta.sheetTitle}).`);
      }
    } catch (err: unknown) {
      if (!silent) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to connect spreadsheet.');
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCreateNewSheet() {
    const token = getAccessToken();
    if (!token) {
      setNeedsAuth(true);
      return;
    }
    setBusyAction('creating');
    setErrorMsg('');
    setNoticeMsg('');
    try {
      const meta = await createComplaintSpreadsheet(token, 'Campus Grievance Database');
      localStorage.setItem(SAVED_SHEET_KEY, meta.spreadsheetId);
      setSheetMeta(meta);
      setSheetRows([]);
      setNoticeMsg(`Created Google Sheet "${meta.title}" in your Google Workspace.`);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create Google Sheet.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleRefreshFromSheet() {
    const token = getAccessToken();
    if (!token || !sheetMeta) {
      setNeedsAuth(true);
      return;
    }
    setBusyAction('refreshing');
    setErrorMsg('');
    setNoticeMsg('');
    try {
      const rows = await readComplaintsFromSheet(token, sheetMeta);
      setSheetRows(rows);
      if (rows.length > 0) {
        await onImportEntries(rows);
      }
      setNoticeMsg(`Loaded ${rows.length} record(s) from "${sheetMeta.title}".`);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to read from Google Sheet.');
    } finally {
      setBusyAction(null);
    }
  }

  async function executeConfirmedSync() {
    const token = getAccessToken();
    if (!token || !sheetMeta) {
      setConfirmSyncOpen(false);
      setNeedsAuth(true);
      return;
    }

    setConfirmSyncOpen(false);
    setBusyAction('syncing');
    setErrorMsg('');
    setNoticeMsg('');
    try {
      await syncComplaintsToSheet(token, sheetMeta, entries);
      const updatedRows = await readComplaintsFromSheet(token, sheetMeta);
      setSheetRows(updatedRows);
      setNoticeMsg(
        `Synced ${entries.length} complaint record(s) to "${sheetMeta.title}" (${sheetMeta.sheetTitle}).`
      );
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to sync records to Google Sheet.');
    } finally {
      setBusyAction(null);
    }
  }

  const departmentStats = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of entries) {
      const key = item.department || 'Unspecified';
      map.set(key, (map.get(key) || 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [entries]);

  const openCount = entries.filter((e) => e.status === 'Open').length;
  const resolvedCount = entries.filter((e) => e.status === 'Resolved').length;

  return (
    <section className="mx-auto max-w-6xl px-6 py-10 md:py-14 animate-fade-slide-up">
      <div className="flex flex-col gap-4 border-b border-[#E5E1D8] pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-medium tracking-widest uppercase text-stone-500">
            Google Workspace Receiver
          </p>
          <h2 className="mt-2 text-2xl font-medium tracking-tight text-stone-900 md:text-3xl">
            Complaint Data Workspace
          </h2>
          <p className="mt-1.5 text-sm text-stone-600 max-w-2xl">
            Receive and review the student complaint database inside a live Google Sheets
            spreadsheet, and monitor department-level complaint distribution.
          </p>
        </div>

        {!needsAuth && user && (
          <div className="flex items-center gap-4 text-xs text-stone-600">
            <span className="truncate max-w-[220px]">{user.email}</span>
            <button
              type="button"
              onClick={handleLogout}
              className="font-medium text-stone-800 underline underline-offset-4 hover:text-stone-950 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        )}
      </div>

      {/* 4-Column Operational Metrics Strip */}
      <dl className="grid grid-cols-2 gap-6 border-b border-[#E5E1D8] py-6 sm:grid-cols-4">
        <div>
          <dt className="text-xs text-stone-500">Local Database Records</dt>
          <dd className="mt-1 text-2xl font-mono font-medium tabular-nums text-stone-900">
            {entries.length}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-stone-500">Open Complaints</dt>
          <dd className="mt-1 text-2xl font-mono font-medium tabular-nums text-stone-900">
            {openCount}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-stone-500">Resolved Complaints</dt>
          <dd className="mt-1 text-2xl font-mono font-medium tabular-nums text-stone-900">
            {resolvedCount}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-stone-500">Google Sheet Rows</dt>
          <dd className="mt-1 text-2xl font-mono font-medium tabular-nums text-stone-900">
            {sheetMeta ? sheetRows.length : 0}
          </dd>
        </div>
      </dl>

      {errorMsg && (
        <div
          role="alert"
          className="mt-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {errorMsg}
        </div>
      )}

      {noticeMsg && (
        <div
          role="status"
          className="mt-6 rounded-lg border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-sm text-emerald-900"
        >
          {noticeMsg}
        </div>
      )}

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
        {/* Left: Google Sheets Workspace Connection & Receiver Controls */}
        <div className="lg:col-span-7 rounded-xl border border-[#E5E1D8] bg-white p-6">
          <h3 className="text-base font-semibold text-stone-900">
            Google Sheets Database Receiver
          </h3>

          {needsAuth ? (
            <div className="mt-4 space-y-4">
              <p className="text-sm leading-relaxed text-stone-600">
                Sign in with your Google account to create or connect a Google Sheets spreadsheet
                that receives your student complaint records.
              </p>

              <button
                type="button"
                disabled={isLoggingIn}
                onClick={handleGoogleLogin}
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
                    {isLoggingIn ? 'Connecting Google...' : 'Sign in with Google'}
                  </span>
                </div>
              </button>
            </div>
          ) : (
            <div className="mt-4 space-y-5">
              {!sheetMeta ? (
                <div className="space-y-4">
                  <p className="text-sm text-stone-600">
                    Create a dedicated spreadsheet in Google Sheets or paste an existing sheet URL
                    to receive the complaint database.
                  </p>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handleCreateNewSheet}
                      className="btn-press rounded-lg bg-[#1E3A8A] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#172554] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {busyAction === 'creating'
                        ? 'Creating Sheet...'
                        : 'Create New Complaint Sheet'}
                    </button>
                  </div>

                  <div className="pt-4 border-t border-[#EFECE5]">
                    <label
                      htmlFor="sheet-url"
                      className="block text-xs font-medium text-stone-700 mb-1.5"
                    >
                      Or connect an existing Google Sheet URL / ID
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="sheet-url"
                        type="text"
                        value={sheetUrlInput}
                        onChange={(e) => setSheetUrlInput(e.target.value)}
                        placeholder="https://docs.google.com/spreadsheets/d/..."
                        className="form-field flex-1 rounded-lg border border-[#D6D1C7] bg-[#FCFBF9] px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400"
                      />
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => connectExistingSheet()}
                        className="rounded-lg border border-[#D6D1C7] bg-white px-4 py-2 text-sm font-medium text-stone-800 hover:bg-stone-50 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {busyAction === 'connecting' ? 'Connecting...' : 'Connect'}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="flex flex-col gap-2 border-b border-[#EFECE5] pb-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-sm font-semibold text-stone-900">{sheetMeta.title}</p>
                      <p className="text-xs text-stone-500 font-mono">
                        Worksheet: {sheetMeta.sheetTitle} · {sheetRows.length} rows
                      </p>
                    </div>

                    <div className="flex items-center gap-4 text-xs font-medium">
                      <a
                        href={sheetMeta.spreadsheetUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#1E3A8A] hover:underline whitespace-nowrap shrink-0"
                      >
                        Open Sheet
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          localStorage.removeItem(SAVED_SHEET_KEY);
                          setSheetMeta(null);
                          setSheetRows([]);
                        }}
                        className="text-stone-500 hover:text-stone-900 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Switch Sheet
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => setConfirmSyncOpen(true)}
                      className="btn-press inline-flex items-center gap-2 rounded-lg bg-[#1E3A8A] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#172554] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Upload className="h-4 w-4" />
                      {busyAction === 'syncing'
                        ? 'Sending to Sheet...'
                        : 'Send Database to Google Sheet'}
                    </button>

                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handleRefreshFromSheet}
                      className="inline-flex items-center gap-2 rounded-lg border border-[#D6D1C7] bg-white px-4 py-2.5 text-sm font-medium text-stone-800 hover:bg-stone-50 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <RefreshCw className="h-4 w-4" />
                      {busyAction === 'refreshing' ? 'Reading...' : 'Refresh from Sheet'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Department Breakdown */}
        <div className="lg:col-span-5 rounded-xl border border-[#E5E1D8] bg-white p-6">
          <h3 className="text-base font-semibold text-stone-900">Department Distribution</h3>
          {departmentStats.length === 0 ? (
            <p className="mt-4 text-sm text-stone-500">
              Department metrics will populate as soon as complaints are added to the database.
            </p>
          ) : (
            <div className="mt-4 space-y-3.5">
              {departmentStats.map(([dept, count]) => {
                const pct = Math.round((count / Math.max(entries.length, 1)) * 100);
                return (
                  <div key={dept}>
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="font-medium text-stone-800 truncate pr-3">{dept}</span>
                      <span className="font-mono tabular-nums text-stone-500 shrink-0">
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full rounded-full bg-[#EFECE5] overflow-hidden">
                      <div
                        className="h-full bg-[#1E3A8A] transition-all duration-300"
                        style={{width: `${pct}%`}}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Connected Google Sheet Live Preview Table */}
      {sheetMeta && (
        <div className="mt-8 rounded-xl border border-[#E5E1D8] bg-white overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#E5E1D8] bg-[#FCFBF9] px-5 py-3.5">
            <span className="text-sm font-semibold text-stone-900">
              Received Rows in Google Sheet ({sheetMeta.title})
            </span>
            <span className="text-xs font-mono tabular-nums text-stone-500">
              {sheetRows.length} {sheetRows.length === 1 ? 'row' : 'rows'}
            </span>
          </div>

          {sheetRows.length === 0 ? (
            <div className="p-8 text-center text-sm text-stone-600">
              No complaint rows in this Google Sheet yet. Click{' '}
              <span className="font-medium text-stone-900">Send Database to Google Sheet</span> above
              to push your complaint records.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E1D8] bg-[#FCFBF9] text-xs font-medium text-stone-500">
                    <th className="py-2.5 px-4 whitespace-nowrap">Ref. ID</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Student</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Department</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Category</th>
                    <th className="py-2.5 px-4">Complaint</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E1D8]">
                  {sheetRows.map((row) => (
                    <tr key={row.id} className="align-top">
                      <td className="py-3 px-4 font-mono text-xs tabular-nums whitespace-nowrap text-stone-800">
                        {row.id}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-medium text-stone-900">{row.name}</div>
                        <div className="font-mono text-xs text-stone-500">{row.rollNo}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-stone-700 whitespace-nowrap">
                        {row.department}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#1E3A8A] font-medium whitespace-nowrap">
                        {row.category}
                      </td>
                      <td className="py-3 px-4 text-xs text-stone-700 leading-relaxed max-w-md">
                        {row.message}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium whitespace-nowrap text-stone-800">
                        {row.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Explicit Confirmation Modal Before Updating Google Sheets */}
      {confirmSyncOpen && sheetMeta && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-sync-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-[#E5E1D8] bg-white p-6 shadow-lg animate-success-pop">
            <h3 id="confirm-sync-title" className="text-lg font-semibold text-stone-900">
              Update Google Sheet?
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-stone-600">
              This will update worksheet <span className="font-mono text-stone-900">{sheetMeta.sheetTitle}</span> in{' '}
              <span className="font-medium text-stone-900">&quot;{sheetMeta.title}&quot;</span> with{' '}
              <span className="font-mono font-medium tabular-nums text-stone-900">
                {entries.length}
              </span>{' '}
              complaint record(s) from your database, replacing existing rows in range{' '}
              <span className="font-mono text-stone-800">A1:J</span>.
            </p>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmSyncOpen(false)}
                className="rounded-lg border border-[#D6D1C7] bg-white px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeConfirmedSync}
                className="btn-press rounded-lg bg-[#1E3A8A] px-4 py-2 text-sm font-medium text-white hover:bg-[#172554] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Confirm &amp; Update Sheet
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
