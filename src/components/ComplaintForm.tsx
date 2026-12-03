import React, {useEffect, useRef, useState} from 'react';
import type {User} from 'firebase/auth';
import {saveComplaintRecord, type TypingDraft} from '../lib/laptopDb';
import {createComplaintInFirestore} from '../lib/firestoreComplaints';

export interface ComplaintEntry {
  id: string;
  date: string;
  name: string;
  rollNo: string;
  email: string;
  department: string;
  category: string;
  location: string;
  status: 'Open' | 'In Review' | 'Resolved';
  message: string;
  facultyRemarks?: string;
  assignedTo?: string;
  studentUid?: string;
}

interface ComplaintFormProps {
  totalCount: number;
  openCount: number;
  resolvedCount: number;
  firebaseUser: User | null;
  onGoogleSignIn: () => Promise<void>;
  initialDraft: TypingDraft | null;
  onDraftChange: (draft: TypingDraft | null) => void;
  onSubmitted: (entry: ComplaintEntry, entries: ComplaintEntry[]) => void;
  onOpenFacultySheet: () => void;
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
  firebaseUser,
  onGoogleSignIn,
  initialDraft,
  onDraftChange,
  onSubmitted,
  onOpenFacultySheet,
}: ComplaintFormProps) {
  const [name, setName] = useState(initialDraft?.name || firebaseUser?.displayName || '');
  const [rollNo, setRollNo] = useState(initialDraft?.rollNo || '');
  const [email, setEmail] = useState(initialDraft?.email || firebaseUser?.email || '');
  const [department, setDepartment] = useState(initialDraft?.department || DEPARTMENTS[0]);
  const [category, setCategory] = useState(initialDraft?.category || CATEGORIES[0]);
  const [location, setLocation] = useState(initialDraft?.location || '');
  const [message, setMessage] = useState(initialDraft?.message || '');
  const [submitting, setSubmitting] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(initialDraft?.updatedAt || null);
  const [errorMsg, setErrorMsg] = useState('');
  const [lastSaved, setLastSaved] = useState<ComplaintEntry | null>(null);
  const hydratedRef = useRef(false);

  useEffect(() => {
    if (!hydratedRef.current && initialDraft) {
      hydratedRef.current = true;
      setName(initialDraft.name || firebaseUser?.displayName || '');
      setRollNo(initialDraft.rollNo || '');
      setEmail(initialDraft.email || firebaseUser?.email || '');
      setDepartment(initialDraft.department || DEPARTMENTS[0]);
      setCategory(initialDraft.category || CATEGORIES[0]);
      setLocation(initialDraft.location || '');
      setMessage(initialDraft.message || '');
      setDraftSavedAt(initialDraft.updatedAt || null);
    }
  }, [initialDraft, firebaseUser]);

  useEffect(() => {
    if (firebaseUser) {
      if (!name && firebaseUser.displayName) setName(firebaseUser.displayName);
      if (!email && firebaseUser.email) setEmail(firebaseUser.email);
    }
  }, [firebaseUser]);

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
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('application/json')) {
          const data = await res.json();
          setDraftSavedAt(data.draft?.updatedAt || draftPayload.updatedAt);
        } else {
          setDraftSavedAt(draftPayload.updatedAt);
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
      const data = await saveComplaintRecord({
        name: name.trim(),
        rollNo: rollNo.trim(),
        email: email.trim(),
        department,
        category,
        location: location.trim() || 'Main Campus',
        message: message.trim(),
      });

      if (firebaseUser && firebaseUser.emailVerified) {
        await createComplaintInFirestore(firebaseUser, data.entry);
      }

      setLastSaved(data.entry);
      onDraftChange(null);
      onSubmitted(data.entry, data.entries);
      setName(firebaseUser?.displayName || '');
      setRollNo('');
      setEmail(firebaseUser?.email || '');
      setLocation('');
      setMessage('');
      setDraftSavedAt(null);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to submit your complaint right now.'
      );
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

  async function handleSignInClick() {
    setSigningIn(true);
    setErrorMsg('');
    try {
      await onGoogleSignIn();
    } catch {
      setErrorMsg('Google sign-in was cancelled.');
    } finally {
      setSigningIn(false);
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
            Submit academic, hostel, laboratory, or campus facility grievances through the official
            online register. Submitted complaints flow directly into the Excel-style{' '}
            <span className="font-medium text-stone-900">Faculty Sheet</span> for staff review and
            resolution.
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
              <dt className="text-stone-500">Cloud sync status</dt>
              <dd className="font-medium text-stone-900">
                {firebaseUser ? 'Connected to Faculty Sheet' : 'Local Only (Sign in for Cloud)'}
              </dd>
            </div>
          </dl>

          {!firebaseUser && (
            <div className="mt-6 rounded-xl border border-[#E5E1D8] bg-white p-4">
              <p className="text-xs text-stone-600 leading-relaxed mb-3">
                Sign in with your college Google account so your complaint is delivered directly to
                the live Faculty Sheet across all devices.
              </p>
              <button
                type="button"
                disabled={signingIn}
                onClick={handleSignInClick}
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
                    {signingIn ? 'Signing in...' : 'Sign in with Google'}
                  </span>
                </div>
              </button>
            </div>
          )}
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
                      Complaint recorded and sent to Faculty Sheet
                    </p>
                    <p className="mt-1 text-xs text-emerald-900/80 font-mono tabular-nums">
                      {lastSaved.id} · {lastSaved.date} · {lastSaved.rollNo}
                    </p>
                    <div className="mt-3">
                      <button
                        type="button"
                        onClick={onOpenFacultySheet}
                        className="text-xs font-medium text-[#1E3A8A] underline underline-offset-4 hover:text-[#172554] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        View in Faculty Sheet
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
                  {submitting ? 'Submitting...' : 'Submit Complaint'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
