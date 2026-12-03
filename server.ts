import express from 'express';
import fs from 'fs';
import path from 'path';
import {createServer as createViteServer} from 'vite';

const PORT = 3000;
const DB_JSON_FILE = path.resolve(process.cwd(), 'laptop_database.json');
const DB_TXT_FILE = path.resolve(process.cwd(), 'laptop_complaints_db.txt');
const DRAFT_FILE = path.resolve(process.cwd(), 'laptop_live_draft.json');
const DELIMITER = '----------------------------------------';

export interface ComplaintRecord {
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
}

export interface TypingDraft {
  name: string;
  rollNo: string;
  email: string;
  department: string;
  category: string;
  location: string;
  message: string;
  updatedAt: string;
}

function cleanLine(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/\r?\n/g, ' ')
    .replaceAll(DELIMITER, '')
    .trim()
    .slice(0, maxLength);
}

function normalizeStatus(value: unknown): 'Open' | 'In Review' | 'Resolved' {
  if (value === 'Resolved') return 'Resolved';
  if (value === 'In Review') return 'In Review';
  return 'Open';
}

function readRecords(): ComplaintRecord[] {
  if (fs.existsSync(DB_JSON_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(DB_JSON_FILE, 'utf-8'));
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // Fallback to empty array if file is malformed
    }
  }
  return [];
}

function formatRecordBlock(record: ComplaintRecord): string {
  return [
    `ID: ${record.id}`,
    `Date: ${record.date}`,
    `Name: ${record.name}`,
    `Roll No: ${record.rollNo}`,
    `Email: ${record.email}`,
    `Department: ${record.department}`,
    `Category: ${record.category}`,
    `Location: ${record.location}`,
    `Status: ${record.status}`,
    `Assigned To: ${record.assignedTo || ''}`,
    `Faculty Remarks: ${record.facultyRemarks || ''}`,
    `Complaint: ${record.message}`,
    DELIMITER,
    '',
  ].join('\n');
}

function writeAllRecords(records: ComplaintRecord[]): void {
  fs.writeFileSync(DB_JSON_FILE, JSON.stringify(records, null, 2), 'utf-8');
  const txtContent = records.slice().reverse().map(formatRecordBlock).join('');
  fs.writeFileSync(DB_TXT_FILE, txtContent, 'utf-8');
}

function readDraft(): TypingDraft | null {
  if (!fs.existsSync(DRAFT_FILE)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(DRAFT_FILE, 'utf-8')) as TypingDraft;
    if (!parsed || typeof parsed !== 'object') return null;
    const hasContent = Boolean(
      parsed.name?.trim() ||
        parsed.rollNo?.trim() ||
        parsed.email?.trim() ||
        parsed.location?.trim() ||
        parsed.message?.trim()
    );
    return hasContent ? parsed : null;
  } catch {
    return null;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({limit: '128kb'}));

  app.get('/api/complaints', (_req, res) => {
    try {
      const entries = readRecords();
      const draft = readDraft();
      res.json({entries, draft});
    } catch (error) {
      console.error('Failed to read local database:', error);
      res.status(500).json({error: 'Unable to read local database'});
    }
  });

  app.post('/api/complaints/sync', (req, res) => {
    try {
      const incoming = Array.isArray(req.body?.entries) ? req.body.entries : [];
      const current = readRecords();
      const byId = new Map<string, ComplaintRecord>();
      for (const item of current) {
        if (item?.id) byId.set(item.id, item);
      }
      for (const item of incoming) {
        if (item?.id && !byId.has(item.id)) {
          byId.set(item.id, {
            id: cleanLine(item.id, 64),
            date: cleanLine(item.date, 40),
            name: cleanLine(item.name, 100),
            rollNo: cleanLine(item.rollNo, 40),
            email: cleanLine(item.email, 120),
            department: cleanLine(item.department, 80),
            category: cleanLine(item.category, 80),
            location: cleanLine(item.location, 80) || 'Main Campus',
            status: normalizeStatus(item.status),
            message: cleanLine(item.message, 1500),
            facultyRemarks: cleanLine(item.facultyRemarks, 500),
            assignedTo: cleanLine(item.assignedTo, 100),
          });
        }
      }
      const merged = Array.from(byId.values()).sort((a, b) =>
        b.date.localeCompare(a.date)
      );
      writeAllRecords(merged);
      res.json({entries: merged});
    } catch (error) {
      console.error('Failed to sync database:', error);
      res.status(500).json({error: 'Unable to sync database'});
    }
  });

  app.post('/api/complaints', (req, res) => {
    try {
      const name = cleanLine(req.body?.name, 100);
      const rollNo = cleanLine(req.body?.rollNo, 40);
      const email = cleanLine(req.body?.email, 120);
      const department = cleanLine(req.body?.department, 80);
      const category = cleanLine(req.body?.category, 80);
      const location = cleanLine(req.body?.location, 80) || 'Main Campus';
      const message = cleanLine(req.body?.message, 1500);

      if (!name || !rollNo || !department || !category || !message) {
        res.status(400).json({error: 'Please complete all required form fields.'});
        return;
      }

      const now = new Date();
      const dateStr = now.toISOString().slice(0, 16).replace('T', ' ');
      const existing = readRecords();
      const nextNum = existing.length + 1;
      const id = `CMP-${String(nextNum).padStart(3, '0')}-${now.getTime().toString().slice(-4)}`;

      const record: ComplaintRecord = {
        id,
        date: dateStr,
        name,
        rollNo,
        email,
        department,
        category,
        location,
        status: 'Open',
        message,
        facultyRemarks: '',
        assignedTo: '',
      };

      const updated = [record, ...existing];
      writeAllRecords(updated);
      if (fs.existsSync(DRAFT_FILE)) {
        fs.unlinkSync(DRAFT_FILE);
      }

      res.status(201).json({entry: record, entries: updated});
    } catch (error) {
      console.error('Failed to save complaint:', error);
      res.status(500).json({error: 'Unable to save complaint to local database'});
    }
  });

  app.put('/api/draft', (req, res) => {
    try {
      const draft: TypingDraft = {
        name: cleanLine(req.body?.name, 100),
        rollNo: cleanLine(req.body?.rollNo, 40),
        email: cleanLine(req.body?.email, 120),
        department: cleanLine(req.body?.department, 80),
        category: cleanLine(req.body?.category, 80),
        location: cleanLine(req.body?.location, 80),
        message: cleanLine(req.body?.message, 1500),
        updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      };

      const hasContent = Boolean(
        draft.name || draft.rollNo || draft.email || draft.location || draft.message
      );

      if (!hasContent) {
        if (fs.existsSync(DRAFT_FILE)) fs.unlinkSync(DRAFT_FILE);
        res.json({draft: null});
        return;
      }

      fs.writeFileSync(DRAFT_FILE, JSON.stringify(draft, null, 2), 'utf-8');
      res.json({draft});
    } catch (error) {
      console.error('Failed to autosave typing draft:', error);
      res.status(500).json({error: 'Unable to autosave draft'});
    }
  });

  app.delete('/api/draft', (_req, res) => {
    try {
      if (fs.existsSync(DRAFT_FILE)) {
        fs.unlinkSync(DRAFT_FILE);
      }
      res.json({draft: null});
    } catch (error) {
      console.error('Failed to clear draft:', error);
      res.status(500).json({error: 'Unable to clear draft'});
    }
  });

  app.patch('/api/complaints/:id', (req, res) => {
    try {
      const targetId = req.params.id;
      const current = readRecords();
      const updated = current.map((item) => {
        if (item.id !== targetId) return item;
        return {
          ...item,
          status:
            req.body?.status !== undefined ? normalizeStatus(req.body.status) : item.status,
          facultyRemarks:
            req.body?.facultyRemarks !== undefined
              ? cleanLine(req.body.facultyRemarks, 500)
              : item.facultyRemarks || '',
          assignedTo:
            req.body?.assignedTo !== undefined
              ? cleanLine(req.body.assignedTo, 100)
              : item.assignedTo || '',
        };
      });
      writeAllRecords(updated);
      res.json({entries: updated});
    } catch (error) {
      console.error('Failed to update complaint:', error);
      res.status(500).json({error: 'Unable to update complaint'});
    }
  });

  app.delete('/api/complaints/:id', (req, res) => {
    try {
      const targetId = req.params.id;
      const current = readRecords();
      const remaining = current.filter((item) => item.id !== targetId);
      writeAllRecords(remaining);
      res.json({entries: remaining});
    } catch (error) {
      console.error('Failed to delete complaint:', error);
      res.status(500).json({error: 'Unable to update local database'});
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
