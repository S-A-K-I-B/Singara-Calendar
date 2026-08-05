// A tiny data store. By default it's backed by a single local JSON file —
// fine for local dev, but wiped on every restart on free hosting tiers.
// If SUPABASE_URL and SUPABASE_KEY are set, it stores the same data as one
// row in a Supabase Postgres table instead, which survives restarts.

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';
import { supabase, supabaseEnabled } from './supabase.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, '..', 'data.json');
const SUPABASE_TABLE = process.env.SUPABASE_TABLE || 'app_state';

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function freshData() {
  const defaultPassword = process.env.INITIAL_ADMIN_PASSWORD || 'singara-admin';
  console.log('----------------------------------------------------------');
  console.log('No existing data found — creating a fresh store with a default admin password.');
  console.log(`Default admin password: ${defaultPassword}`);
  console.log('Please log in and change it immediately (Admin > Change Password).');
  console.log('----------------------------------------------------------');
  return {
    members: [],
    overrides: {},
    statuses: {},
    shift_events: [],
    settings: { start_date: todayStr(), skip_weekends: true },
    admin: { password_hash: bcrypt.hashSync(defaultPassword, 10) },
    next_member_id: 1,
  };
}

function normalize(loaded) {
  if (!Array.isArray(loaded.shift_events)) loaded.shift_events = [];
  if (!loaded.overrides) loaded.overrides = {};
  if (!loaded.statuses) loaded.statuses = {};
  return loaded;
}

let data;

export async function init() {
  if (supabaseEnabled) {
    const { data: rows, error } = await supabase.from(SUPABASE_TABLE).select('data').eq('id', 1).maybeSingle();
    if (error) throw new Error(`Supabase load failed: ${error.message}`);
    if (!rows) {
      data = freshData();
      await persist();
    } else {
      data = normalize(rows.data);
    }
    console.log('Data store: Supabase (persists across restarts)');
  } else {
    if (!fs.existsSync(DATA_FILE)) {
      data = freshData();
      persist();
    } else {
      data = normalize(JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8')));
    }
    console.log(`Data store: local file (${DATA_FILE}) — wiped on restart on most free hosting tiers`);
  }
}

function persist() {
  if (supabaseEnabled) {
    return supabase
      .from(SUPABASE_TABLE)
      .upsert({ id: 1, data, updated_at: new Date().toISOString() })
      .then(({ error }) => {
        if (error) console.error('Supabase save failed:', error.message);
      });
  }
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

// ---------- members ----------

export function getMembers({ activeOnly = true } = {}) {
  const list = activeOnly ? data.members.filter((m) => m.active) : data.members;
  return [...list].sort((a, b) => a.order_index - b.order_index || a.id - b.id);
}

export function getActiveMemberCount() {
  return data.members.filter((m) => m.active).length;
}

export function addMember(name, photoUrl) {
  const maxOrder = data.members.reduce((max, m) => Math.max(max, m.order_index), -1);
  const member = {
    id: data.next_member_id++,
    name: name.trim(),
    photo_url: photoUrl ? photoUrl.trim() : null,
    order_index: maxOrder + 1,
    active: true,
    created_at: new Date().toISOString(),
  };
  data.members.push(member);
  persist();
  return member;
}

export function updateMember(id, patch) {
  const member = data.members.find((m) => m.id === Number(id));
  if (!member) return null;
  if (patch.name !== undefined) member.name = patch.name;
  if (patch.active !== undefined) member.active = patch.active;
  if (patch.photo_url !== undefined) member.photo_url = patch.photo_url ? patch.photo_url.trim() : null;
  persist();
  return member;
}

export function removeMember(id) {
  const member = data.members.find((m) => m.id === Number(id));
  if (member) member.active = false;
  persist();
}

export function reorderMembers(orderedIds) {
  orderedIds.forEach((id, index) => {
    const member = data.members.find((m) => m.id === Number(id));
    if (member) member.order_index = index;
  });
  persist();
  return getMembers();
}

// ---------- settings ----------

export function getSettings() {
  return { ...data.settings };
}

export function updateSettings(patch) {
  if (patch.start_date) data.settings.start_date = patch.start_date;
  if (patch.skip_weekends !== undefined) data.settings.skip_weekends = !!patch.skip_weekends;
  persist();
  return getSettings();
}

// ---------- per-date assignment overrides (set by a reschedule swap) ----------

export function getOverride(date) {
  return data.overrides[date] || null;
}

export function clearOverride(date) {
  delete data.overrides[date];
}

// Undoes a swap entirely: clears the override on `date` AND on whichever
// date it's paired with, and resets both back to a plain "pending" status
// (since the assignee there is about to change back to the natural one).
export function undoSwap(date) {
  const o = getOverride(date);
  if (!o) return;
  const partner = o.swapped_with;
  clearOverride(date);
  clearOverride(partner);
  setStatus(date, 'pending', null);
  setStatus(partner, 'pending', null);
  persist();
}

// Swaps the assignment of two dates: whoever is due on dateA moves to
// dateB and vice versa. Both dates end up with exactly one assignee
// (memberB on dateA, memberA on dateB) and are flagged "rescheduled".
export function swapDates(dateA, memberIdA, dateB, memberIdB, note) {
  // If either date is already part of a different swap, undo that first
  // so we never leave a dangling half-swap behind.
  const existingA = getOverride(dateA);
  if (existingA) undoSwap(dateA);
  const existingB = getOverride(dateB);
  if (existingB) undoSwap(dateB);

  data.overrides[dateA] = { member_id: Number(memberIdB), swapped_with: dateB };
  data.overrides[dateB] = { member_id: Number(memberIdA), swapped_with: dateA };

  setStatus(dateA, 'rescheduled', note ?? null);
  setStatus(dateB, 'rescheduled', note ?? null);

  persist();
}

// ---------- per-date status ----------

export function getStatus(date) {
  return data.statuses[date] || null;
}

export function setStatus(date, status, note) {
  const previous = getStatus(date);
  const previousStatus = previous ? previous.status : null;

  data.statuses[date] = {
    status,
    note: note ?? null,
    updated_at: new Date().toISOString(),
  };

  // Marking a day "missed" cascades the whole rotation forward by a day
  // from this point on. Undoing that (switching away from "missed")
  // removes the cascade again, so a misclick is easy to correct.
  if (status === 'missed' && previousStatus !== 'missed') {
    addShiftEvent(date);
  } else if (previousStatus === 'missed' && status !== 'missed') {
    removeShiftEvent(date);
  }

  persist();
  return data.statuses[date];
}

// ---------- rotation shift events ----------

export function getShiftEventDates() {
  return [...data.shift_events];
}

export function addShiftEvent(date) {
  if (!data.shift_events.includes(date)) {
    data.shift_events.push(date);
    persist();
  }
}

export function removeShiftEvent(date) {
  const idx = data.shift_events.indexOf(date);
  if (idx !== -1) {
    data.shift_events.splice(idx, 1);
    persist();
  }
}

// ---------- admin ----------

export function getAdminPasswordHash() {
  return data.admin.password_hash;
}

export function setAdminPassword(newPassword) {
  data.admin.password_hash = bcrypt.hashSync(newPassword, 10);
  persist();
}
