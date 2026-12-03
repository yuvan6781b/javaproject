import React, {useEffect, useRef, useState} from 'react';
import type {TypingDraft} from '../lib/laptopDb';

export interface ComplaintEntry {
  id: string;
  date: string;
  name: string;
  rollNo: string;
  email: string;
  department: string;
  category: string;
  location: string;
  status: 'Open' | 'Resolved';
  message: string;
}

interface ComplaintFormProps {
  totalCount: number;
  openCount: number;
  resolvedCount: number;
  initialDraft: TypingDraft | null;
  onDraftChange: (draft: TypingDraft | null) => void;
  onSubmitted: (entry: ComplaintEntry, entries: ComplaintEntry[]) => void;
  onOpenDatabase: () => void;
}

const DEPARTMENTS = [
  'Computer Science & Engineering',
  'Electronics & Communication',
  'Mechanical Engineering',
  'Civil Engineering',
  'Commerce & Management',
  'Science & Humanities',
];

const CATEGORIES = [
  'Hostel & Dining',
  'Classroom & Laboratory',
  'Library & Campus Wi-Fi',
  'Campus Transport',
  'Examination & Academic',
  'Administration & Facilities',
];

export function ComplaintForm({
  totalCount,
  openCount,
  resolvedCount,
  initialDraft,
  onDraftChange,
  onSubmitted,
  onOpenDatabase,
}: ComplaintFormProps) {
  const [name, setName] = useState(initialDraft?.name || '');
  const [rollNo, setRollNo] = useState(initialDraft?.rollNo || '');
  const [email, setEmail] = useState(initialDraft?.email || '');
  const [department, setDepartment] = useState(initialDraft?.department || DEPARTMENTS[0]);
  const [category, setCategory] = useState(initialDraft?.category || CATEGORIES[0]);
  const [location, setLocation] = useState(initialDraft?.location || '');
  const [message, setMessage] = useState(initialDraft?.message || '');
  const [submitting, setSubmitting] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(initialDraft?.updatedAt || null);
  const [errorMsg, setErrorMsg] = useState('');
  const [lastSaved, setLastSaved] = useState<ComplaintEntry | null>(null);
  const hydratedRef = useRef(false);

  // Sync if initialDraft loads asynchronously on startup
  useEffect(() => {
    if (!hydratedRef.current && initialDraft) {
      hydratedRef.current = true;
      setName(initialDraft.name || '');
      setRollNo(initialDraft.rollNo || '');
      setEmail(initialDraft.email || '');
      setDepartment(initialDraft.department || DEPARTMENTS[0]);
      setCategory(initialDraft.category || CATEGORIES[0]);
      setLocation(initialDraft.location || '');
      setMessage(initialDraft.message || '');
      setDraftSavedAt(initialDraft.updatedAt || null);
    }
  }, [initialDraft]);

  // Auto-save student typing in real time to local laptop database + server
  useEffect(() => {
    const hasTyped = Boolean(
      name.trim() || rollNo.trim() || email.trim() || location.trim() || message.trim()
    );

    const timer = window.setTimeout(async () => {
      if (!hasTyped) {
        onDraftChange(null);
        setDraftSavedAt(null);
        try {
          await fetch('/api/draft', {method: 'DELETE'});
        } catch {
          // ignore offline error
        }
        return;
      }

      const draftPayload: TypingDraft = {
        name,
        rollNo,
        email,
        department,
        category,
        location,
        message,
        updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      };

      setSavingDraft(true);
      onDraftChange(draftPayload);
      try {
        const res = await fetch('/api/draft', {
          method: 'PUT',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify(draftPayload),
        });
        if (res.ok) {
          const data = await res.json();
          setDraftSavedAt(data.draft?.updatedAt || draftPayload.updatedAt);
        }
      } catch {
        setDraftSavedAt(draftPayload.updatedAt);
      } finally {
        setSavingDraft(false);
      }
    }, 350);

    return () => window.clearTimeout(timer);
  }, [name, rollNo, email, department, category, location, message]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');

    if (!name.trim() || !rollNo.trim() || !message.trim()) {
      setErrorMsg('Please complete student name, roll number, and complaint description.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch('/api/complaints', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          name: name.trim(),
          rollNo: rollNo.trim(),
          email: email.trim(),
          department,
          category,
          location: location.trim() || 'Main Campus',
          message: message.trim(),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setErrorMsg(data.error || 'Could not record your complaint.');
        return;
      }

      setLastSaved(data.entry);
      onDraftChange(null);
      onSubmitted(data.entry, data.entries);
      setName('');
      setRollNo('');
      setEmail('');
      setLocation('');
      setMessage('');
      setDraftSavedAt(null);
    } catch {
      setErrorMsg('Unable to reach the local laptop database service.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReset() {
    setName('');
    setRollNo('');
    setEmail('');
    setDepartment(DEPARTMENTS[0]);
    setCategory(CATEGORIES[0]);
    setLocation('');
    setMessage('');
    setErrorMsg('');
    setDraftSavedAt(null);
    onDraftChange(null);
    try {
      await fetch('/api/draft', {method: 'DELETE'});
    } catch {
      // ignore
    }
  }

  return (
    <section className="mx-auto max-w-6xl px-6 py-10 md:py-14">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-5 animate-fade-slide-up">
          <p className="text-xs font-medium tracking-widest uppercase text-stone-500">
            Office of Student Affairs
          </p>
          <h1 className="mt-3 text-3xl font-medium tracking-tight text-stone-900 md:text-4xl [text-wrap:balance]">
            Student Grievance &amp; Complaint Portal
          </h1>
          <p className="mt-4 text-[15px] leading-relaxed text-stone-600">
            Every detail you type is automatically saved in real time and permanently recorded in
            your local database upon submission. All records remain accessible in the Complaint
            Database for review and PDF printing.
          </p>

          <dl className="mt-8 divide-y divide-[#E5E1D8] border-y border-[#E5E1D8]">
            <div className="flex items-baseline justify-between py-3.5 text-sm">
              <dt className="text-stone-500">Total logged cases</dt>
              <dd className="font-mono font-medium tabular-nums text-stone-900">{totalCount}</dd>
            </div>
            <div className="flex items-baseline justify-between py-3.5 text-sm">
              <dt className="text-stone-500">Open cases</dt>
              <dd className="font-mono font-medium tabular-nums text-stone-900">{openCount}</dd>
            </div>
            <div className="flex items-baseline justify-between py-3.5 text-sm">
              <dt className="text-stone-500">Resolved cases</dt>
              <dd className="font-mono font-medium tabular-nums text-stone-900">{resolvedCount}</dd>
            </div>
            <div className="flex items-baseline justify-between py-3.5 text-sm">
              <dt className="text-stone-500">Input capture</dt>
              <dd className="font-medium text-stone-900">Live Auto-Save Enabled</dd>
            </div>
          </dl>
        </div>

        <div className="lg:col-span-7 animate-fade-slide-up">
          <div className="rounded-xl border border-[#E5E1D8] bg-white p-6 md:p-8 shadow-sm">
            {lastSaved && (
              <div
                role="status"
                className="mb-6 rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 animate-success-pop"
              >
                <div className="flex items-start gap-3">
                  <svg
                    className="h-5 w-5 shrink-0 text-emerald-700 mt-0.5"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path className="animate-check-path" d="M5 13l4 4L19 7" />
                  </svg>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-emerald-950">
                      Complaint recorded in database
                    </p>
                    <p className="mt-1 text-xs text-emerald-900/80 font-mono tabular-nums">
                      {lastSaved.id} · {lastSaved.date} · {lastSaved.rollNo}
                    </p>
                    <div className="mt-3">
                      <button
                        type="button"
                        onClick={onOpenDatabase}
                        className="text-xs font-medium text-[#1E3A8A] underline underline-offset-4 hover:text-[#172554] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        View record in Complaint Database
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
              >
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="animate-stagger-1">
                <div className="flex items-baseline justify-between pb-2 border-b border-[#EFECE5]">
                  <h2 className="text-base font-semibold text-stone-900 font-sans">
                    01. Student Identification
                  </h2>
                  {(savingDraft || draftSavedAt) && (
                    <span className="text-xs text-stone-500 font-mono tabular-nums">
                      {savingDraft ? 'Saving input...' : `Input saved ${draftSavedAt}`}
                    </span>
                  )}
                </div>
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="student-name"
                      className="block text-sm font-medium text-stone-800 mb-1.5"
                    >
                      Full Name
                    </label>
                    <input
                      id="student-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Aarav Kumar"
                      className="form-field w-full rounded-lg border border-[#D6D1C7] bg-[#FCFBF9] px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="roll-number"
                      className="block text-sm font-medium text-stone-800 mb-1.5"
                    >
                      Roll / Register Number
                    </label>
                    <input
                      id="roll-number"
                      type="text"
                      required
                      value={rollNo}
                      onChange={(e) => setRollNo(e.target.value)}
                      placeholder="e.g. 23CS045"
                      className="form-field w-full rounded-lg border border-[#D6D1C7] bg-[#FCFBF9] px-3.5 py-2.5 text-sm font-mono text-stone-900 placeholder:font-sans placeholder:text-stone-400"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="student-email"
                      className="block text-sm font-medium text-stone-800 mb-1.5"
                    >
                      College Email
                    </label>
                    <input
                      id="student-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="student@college.edu"
                      className="form-field w-full rounded-lg border border-[#D6D1C7] bg-[#FCFBF9] px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="department"
                      className="block text-sm font-medium text-stone-800 mb-1.5"
                    >
                      Department
                    </label>
                    <select
                      id="department"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      className="form-field w-full rounded-lg border border-[#D6D1C7] bg-[#FCFBF9] px-3.5 py-2.5 text-sm text-stone-900"
                    >
                      {DEPARTMENTS.map((dept) => (
                        <option key={dept} value={dept}>
                          {dept}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="animate-stagger-2">
                <h2 className="text-base font-semibold text-stone-900 font-sans pb-2 border-b border-[#EFECE5]">
                  02. Grievance Details
                </h2>
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="category"
                      className="block text-sm font-medium text-stone-800 mb-1.5"
                    >
                      Category
                    </label>
                    <select
                      id="category"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="form-field w-full rounded-lg border border-[#D6D1C7] bg-[#FCFBF9] px-3.5 py-2.5 text-sm text-stone-900"
                    >
                      {CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="location"
                      className="block text-sm font-medium text-stone-800 mb-1.5"
                    >
                      Campus Block / Room
                    </label>
                    <input
                      id="location"
                      type="text"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="e.g. Hostel Block B, Room 204"
                      className="form-field w-full rounded-lg border border-[#D6D1C7] bg-[#FCFBF9] px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400"
                    />
                  </div>
                </div>

                <div className="mt-4 animate-stagger-3">
                  <label
                    htmlFor="complaint-message"
                    className="block text-sm font-medium text-stone-800 mb-1.5"
                  >
                    Detailed Description
                  </label>
                  <textarea
                    id="complaint-message"
                    rows={4}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Provide clear details of the issue and any relevant dates or locations..."
                    className="form-field w-full rounded-lg border border-[#D6D1C7] bg-[#FCFBF9] px-3.5 py-2.5 text-sm leading-relaxed text-stone-900 placeholder:text-stone-400"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EFECE5] animate-stagger-4">
                <button
                  type="button"
                  onClick={handleReset}
                  className="px-4 py-2.5 text-sm font-medium text-stone-600 hover:text-stone-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Reset Fields
                </button>

                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-press rounded-lg bg-[#1E3A8A] px-6 py-2.5 text-sm font-medium text-white hover:bg-[#172554] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {submitting ? 'Saving Record...' : 'Submit Complaint'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
