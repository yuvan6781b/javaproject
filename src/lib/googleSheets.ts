import type {ComplaintEntry} from '../components/ComplaintForm';

export interface SheetMetadata {
  spreadsheetId: string;
  title: string;
  sheetTitle: string;
  spreadsheetUrl: string;
}

const SHEET_HEADERS = [
  'Ref. ID',
  'Date',
  'Student Name',
  'Roll Number',
  'College Email',
  'Department',
  'Category',
  'Campus Block',
  'Status',
  'Complaint Details',
  'Assigned Staff',
  'Faculty Remarks',
];

export function extractSpreadsheetId(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) return match[1];
  return trimmed;
}

export async function createComplaintSpreadsheet(
  accessToken: string,
  title = 'Campus Grievance Database'
): Promise<SheetMetadata> {
  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: {title},
    }),
  });

  if (!createRes.ok) {
    const err = await createRes.json().catch(() => ({}));
    throw new Error(err?.error?.message || 'Unable to create Google Sheet.');
  }

  const created = await createRes.json();
  const spreadsheetId: string = created.spreadsheetId;
  const sheetTitle: string = created.sheets?.[0]?.properties?.title || 'Sheet1';
  const spreadsheetUrl: string =
    created.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}`;

  // Write header row to the dynamically discovered sheet tab
  const range = `${sheetTitle}!A1:L1`;
  const headerRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        range,
        majorDimension: 'ROWS',
        values: [SHEET_HEADERS],
      }),
    }
  );

  if (!headerRes.ok) {
    const err = await headerRes.json().catch(() => ({}));
    throw new Error(err?.error?.message || 'Created spreadsheet, but failed to write headers.');
  }

  return {
    spreadsheetId,
    title: created.properties?.title || title,
    sheetTitle,
    spreadsheetUrl,
  };
}

export async function fetchSpreadsheetInfo(
  accessToken: string,
  rawIdOrUrl: string
): Promise<SheetMetadata> {
  const spreadsheetId = extractSpreadsheetId(rawIdOrUrl);
  if (!spreadsheetId) {
    throw new Error('Please enter a valid Google Sheet URL or ID.');
  }

  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties.title`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || 'Could not access that Google Sheet.');
  }

  const data = await res.json();
  const sheetTitle: string = data.sheets?.[0]?.properties?.title;
  if (!sheetTitle) {
    throw new Error('No worksheet tabs found in that Google Sheet.');
  }

  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title || 'Connected Sheet',
    sheetTitle,
    spreadsheetUrl:
      data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${data.spreadsheetId}`,
  };
}

export async function readComplaintsFromSheet(
  accessToken: string,
  meta: SheetMetadata
): Promise<ComplaintEntry[]> {
  const range = `${meta.sheetTitle}!A1:L1000`;
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(meta.spreadsheetId)}/values/${encodeURIComponent(range)}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || 'Unable to read rows from Google Sheets.');
  }

  const data = await res.json();
  const rows: string[][] = Array.isArray(data.values) ? data.values : [];
  if (rows.length === 0) return [];

  // Skip header row if first cell matches our header label
  const startIndex = rows[0]?.[0] === 'Ref. ID' || rows[0]?.[0] === 'ID' ? 1 : 0;

  const entries: ComplaintEntry[] = [];
  for (let i = startIndex; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length === 0 || (!row[0] && !row[2] && !row[9])) continue;
    entries.push({
      id: row[0] || `SHEET-${i}`,
      date: row[1] || '',
      name: row[2] || '',
      rollNo: row[3] || '',
      email: row[4] || '',
      department: row[5] || '',
      category: row[6] || '',
      location: row[7] || 'Main Campus',
      status:
        row[8] === 'Resolved'
          ? 'Resolved'
          : row[8] === 'In Review'
            ? 'In Review'
            : 'Open',
      message: row[9] || '',
      assignedTo: row[10] || '',
      facultyRemarks: row[11] || '',
    });
  }
  return entries;
}

export async function syncComplaintsToSheet(
  accessToken: string,
  meta: SheetMetadata,
  entries: ComplaintEntry[]
): Promise<void> {
  const clearRange = `${meta.sheetTitle}!A1:L1000`;
  const clearRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(meta.spreadsheetId)}/values/${encodeURIComponent(clearRange)}:clear`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
    }
  );

  if (!clearRes.ok) {
    const err = await clearRes.json().catch(() => ({}));
    throw new Error(err?.error?.message || 'Unable to clear existing Google Sheet range.');
  }

  const rows = [
    SHEET_HEADERS,
    ...entries.map((e) => [
      e.id,
      e.date,
      e.name,
      e.rollNo,
      e.email,
      e.department,
      e.category,
      e.location,
      e.status,
      e.message,
      e.assignedTo || '',
      e.facultyRemarks || '',
    ]),
  ];

  const writeRange = `${meta.sheetTitle}!A1:L${rows.length}`;
  const writeRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(meta.spreadsheetId)}/values/${encodeURIComponent(writeRange)}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        range: writeRange,
        majorDimension: 'ROWS',
        values: rows,
      }),
    }
  );

  if (!writeRes.ok) {
    const err = await writeRes.json().catch(() => ({}));
    throw new Error(err?.error?.message || 'Unable to write complaint records to Google Sheet.');
  }
}
