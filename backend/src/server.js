import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import * as store from './store.js';
import { signAdminToken, requireAdmin } from './auth.js';
import { rotationIndexForDate, memberForIndex, datesInMonth, isRotationDay, shiftCountForDate } from './rotation.js';
import { supabase, supabaseEnabled, SUPABASE_BUCKET } from './supabase.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOADS_DIR = process.env.UPLOADS_DIR || path.join(__dirname, '..', 'uploads');
if (!supabaseEnabled) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const app = express();
app.set('trust proxy', true); // so req.protocol is correct behind a host's HTTPS proxy (e.g. Render)
app.use(cors());
app.use(express.json());
if (!supabaseEnabled) app.use('/uploads', express.static(UPLOADS_DIR));

const PORT = process.env.PORT || 4000;

// ---------- member photo uploads ----------

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

const upload = multer({
  storage: supabaseEnabled
    ? multer.memoryStorage()
    : multer.diskStorage({
        destination: (req, file, cb) => cb(null, UPLOADS_DIR),
        filename: (req, file, cb) => {
          const ext = path.extname(file.originalname).toLowerCase();
          cb(null, `${crypto.randomUUID()}${ext}`);
        },
      }),
  limits: { fileSize: 3 * 1024 * 1024 }, // 3MB
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_IMAGE_TYPES.includes(file.mimetype)) {
      return cb(new Error('Only JPEG, PNG, WEBP, or GIF images are allowed'));
    }
    cb(null, true);
  },
});

app.post('/api/uploads', requireAdmin, (req, res) => {
  upload.single('photo')(req, res, async (err) => {
    if (err) return res.status(400).json({ error: err.message });
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

    if (supabaseEnabled) {
      const ext = path.extname(req.file.originalname).toLowerCase();
      const filename = `${crypto.randomUUID()}${ext}`;
      const { error } = await supabase.storage
        .from(SUPABASE_BUCKET)
        .upload(filename, req.file.buffer, { contentType: req.file.mimetype });
      if (error) return res.status(500).json({ error: `Supabase upload failed: ${error.message}` });
      const { data } = supabase.storage.from(SUPABASE_BUCKET).getPublicUrl(filename);
      return res.json({ url: data.publicUrl });
    }

    const url = `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`;
    res.json({ url });
  });
});

// Figures out who's assigned to a given date (whether by the natural
// rotation formula or because they were swapped in via a reschedule),
// plus that date's status. Every date has exactly one assignee — or none,
// if it's a weekend/holiday or before the roster's start date.
function buildDayInfo(dateStr, members, settings) {
  const rotationDay = isRotationDay(dateStr, settings.skip_weekends);
  if (!rotationDay || !members.length) {
    return { date: dateStr, assignment: null };
  }

  const allMembers = store.getMembers({ activeOnly: false });
  let member = null;

  const override = store.getOverride(dateStr);
  if (override) {
    member = allMembers.find((m) => m.id === override.member_id) || null;
  } else {
    const idx = rotationIndexForDate(dateStr, settings.start_date, settings.skip_weekends);
    if (idx !== null) {
      const shift = shiftCountForDate(dateStr, store.getShiftEventDates());
      member = memberForIndex(members, idx - shift);
    }
  }

  if (!member) return { date: dateStr, assignment: null };

  const statusRecord = store.getStatus(dateStr);

  return {
    date: dateStr,
    assignment: {
      member_id: member.id,
      member_name: member.name,
      member_photo_url: member.photo_url || null,
      status: statusRecord ? statusRecord.status : 'pending',
      note: statusRecord ? statusRecord.note : null,
      swapped_with: override ? override.swapped_with : null,
    },
  };
}

// ---------- auth ----------

app.post('/api/auth/login', (req, res) => {
  const { password } = req.body;
  const hash = store.getAdminPasswordHash();
  if (!hash || !bcrypt.compareSync(password || '', hash)) {
    return res.status(401).json({ error: 'Incorrect password' });
  }
  res.json({ token: signAdminToken() });
});

app.post('/api/auth/change-password', requireAdmin, (req, res) => {
  const { newPassword } = req.body;
  if (!newPassword || newPassword.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }
  store.setAdminPassword(newPassword);
  res.json({ ok: true });
});

app.get('/api/auth/verify', requireAdmin, (req, res) => {
  res.json({ ok: true });
});

// ---------- members ----------

app.get('/api/members', (req, res) => {
  const includeInactive = req.query.all === '1';
  res.json(store.getMembers({ activeOnly: !includeInactive }));
});

app.post('/api/members', requireAdmin, (req, res) => {
  const { name, photo_url } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ error: 'Name is required' });
  if (store.getActiveMemberCount() >= 10) {
    return res.status(400).json({ error: 'Team is capped at 10 active members' });
  }
  res.json(store.addMember(name, photo_url));
});

app.put('/api/members/:id', requireAdmin, (req, res) => {
  const { name, active, photo_url } = req.body;
  const existing = store.getMembers({ activeOnly: false }).find((m) => m.id === Number(req.params.id));
  if (!existing) return res.status(404).json({ error: 'Member not found' });

  if (active === true && !existing.active && store.getActiveMemberCount() >= 10) {
    return res.status(400).json({ error: 'Team is capped at 10 active members' });
  }

  const updated = store.updateMember(req.params.id, { name, active, photo_url });
  res.json(updated);
});

app.delete('/api/members/:id', requireAdmin, (req, res) => {
  store.removeMember(req.params.id);
  res.json({ ok: true });
});

app.put('/api/members/reorder', requireAdmin, (req, res) => {
  const { orderedIds } = req.body;
  if (!Array.isArray(orderedIds)) return res.status(400).json({ error: 'orderedIds must be an array' });
  res.json(store.reorderMembers(orderedIds));
});

// ---------- settings ----------

app.get('/api/settings', (req, res) => {
  res.json(store.getSettings());
});

app.put('/api/settings', requireAdmin, (req, res) => {
  res.json(store.updateSettings(req.body));
});

// ---------- calendar ----------

app.get('/api/calendar', (req, res) => {
  const year = parseInt(req.query.year, 10);
  const month = parseInt(req.query.month, 10);
  if (!year || !month) return res.status(400).json({ error: 'year and month query params required' });

  const members = store.getMembers();
  const settings = store.getSettings();
  const dates = datesInMonth(year, month);
  const days = dates.map((d) => buildDayInfo(d, members, settings));
  res.json({ year, month, days });
});

app.get('/api/calendar/:date', (req, res) => {
  res.json(buildDayInfo(req.params.date, store.getMembers(), store.getSettings()));
});

app.put('/api/calendar/:date/status', requireAdmin, (req, res) => {
  const { status, note } = req.body;
  const date = req.params.date;
  if (!['pending', 'done', 'missed'].includes(status)) {
    return res.status(400).json({ error: 'status must be pending, done, or missed' });
  }
  const settings = store.getSettings();
  const before = buildDayInfo(date, store.getMembers(), settings);
  if (!before.assignment) {
    return res.status(400).json({ error: 'No one is assigned on this date' });
  }
  store.setStatus(date, status, note);
  res.json(buildDayInfo(date, store.getMembers(), settings));
});

// Reschedule = swap: whoever is currently due on `date` trades places with
// whoever is currently due on `to_date`. Both dates end up with exactly
// one assignee and are flagged "rescheduled".
app.post('/api/calendar/:date/reschedule', requireAdmin, (req, res) => {
  const { to_date, note } = req.body;
  const date = req.params.date;
  if (!to_date) return res.status(400).json({ error: 'to_date is required' });
  if (to_date === date) return res.status(400).json({ error: 'Pick a different date to swap with' });

  const members = store.getMembers();
  const settings = store.getSettings();
  const dayA = buildDayInfo(date, members, settings);
  const dayB = buildDayInfo(to_date, members, settings);

  if (!dayA.assignment) return res.status(400).json({ error: 'No one is assigned on the original date' });
  if (!dayB.assignment) return res.status(400).json({ error: 'No one is assigned on the target date to swap with' });

  store.swapDates(date, dayA.assignment.member_id, to_date, dayB.assignment.member_id, note);
  res.json(buildDayInfo(date, store.getMembers(), settings));
});

// Undo a swap: reverts both dates back to their naturally-computed assignee.
app.post('/api/calendar/:date/undo-reschedule', requireAdmin, (req, res) => {
  const date = req.params.date;
  const override = store.getOverride(date);
  if (!override) return res.status(400).json({ error: 'This date is not part of a reschedule' });
  store.undoSwap(date);
  res.json(buildDayInfo(date, store.getMembers(), store.getSettings()));
});

app.get('/api/health', (req, res) => res.json({ ok: true }));

store.init().then(() => {
  app.listen(PORT, () => {
    console.log(`Singara Calendar API listening on http://localhost:${PORT}`);
  });
}).catch((err) => {
  console.error('Failed to start: could not initialize the data store.');
  console.error(err.message);
  process.exit(1);
});
