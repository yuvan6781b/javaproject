import type {ComplaintEntry} from './ComplaintForm';

interface PrintReportProps {
  entries: ComplaintEntry[];
}

export function PrintReport({entries}: PrintReportProps) {
  const printedAt = new Date().toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

  const openCount = entries.filter((e) => e.status === 'Open').length;
  const resolvedCount = entries.filter((e) => e.status === 'Resolved').length;

  return (
    <div className="hidden print:block bg-white text-black p-2">
      <div className="border-b-2 border-stone-900 pb-4 flex items-end justify-between">
        <div>
          <p className="text-[11px] uppercase tracking-widest text-stone-600">
            Office of Student Affairs · Grievance Redressal Cell
          </p>
          <h1 className="mt-1 text-2xl font-display font-semibold text-stone-950">
            Campus Grievance Desk — Official Complaint Register
          </h1>
        </div>
        <div className="text-right text-xs text-stone-700 font-mono tabular-nums">
          <p>Printed: {printedAt}</p>
          <p>
            Total: {entries.length} · Open: {openCount} · Resolved: {resolvedCount}
          </p>
        </div>
      </div>

      {entries.length === 0 ? (
        <div className="mt-8 border border-stone-300 p-6 text-sm text-stone-700">
          No student complaints are currently recorded in the local laptop database.
        </div>
      ) : (
        <table className="mt-6 w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-stone-900 bg-stone-100">
              <th className="py-2 px-2.5 font-semibold">Ref. ID</th>
              <th className="py-2 px-2.5 font-semibold">Date</th>
              <th className="py-2 px-2.5 font-semibold">Student / Roll No.</th>
              <th className="py-2 px-2.5 font-semibold">Dept. &amp; Category</th>
              <th className="py-2 px-2.5 font-semibold">Complaint Details</th>
              <th className="py-2 px-2.5 font-semibold">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-300">
            {entries.map((entry) => (
              <tr key={entry.id} className="align-top break-inside-avoid">
                <td className="py-2.5 px-2.5 font-mono whitespace-nowrap tabular-nums">
                  {entry.id}
                </td>
                <td className="py-2.5 px-2.5 font-mono whitespace-nowrap tabular-nums">
                  {entry.date}
                </td>
                <td className="py-2.5 px-2.5">
                  <div className="font-medium text-stone-950">{entry.name}</div>
                  <div className="font-mono text-[11px] text-stone-600">{entry.rollNo}</div>
                  {entry.email && (
                    <div className="text-[11px] text-stone-600">{entry.email}</div>
                  )}
                </td>
                <td className="py-2.5 px-2.5">
                  <div className="font-medium">{entry.department}</div>
                  <div className="text-stone-700">{entry.category}</div>
                  <div className="text-[11px] text-stone-600">{entry.location}</div>
                </td>
                <td className="py-2.5 px-2.5 leading-relaxed text-stone-900">
                  {entry.message}
                </td>
                <td className="py-2.5 px-2.5 font-medium whitespace-nowrap">
                  {entry.status}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div className="mt-14 pt-6 border-t border-stone-300 grid grid-cols-2 gap-12 text-xs text-stone-700">
        <div>
          <div className="h-10" />
          <div className="border-t border-stone-500 pt-1.5 w-56">
            Grievance Cell Coordinator Signature
          </div>
        </div>
        <div className="flex flex-col items-end">
          <div className="h-10" />
          <div className="border-t border-stone-500 pt-1.5 w-56 text-right">
            Dean of Student Affairs / Principal
          </div>
        </div>
      </div>
    </div>
  );
}
