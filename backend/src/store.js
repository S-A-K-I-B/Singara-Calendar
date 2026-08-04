// A tiny, dependency-free data store backed by a single JSON file.
// This app's data volume is small (a handful of members, a few hundred
// day-records a year) so synchronous file read/write is simple, reliable,
// and — importantly — has zero native dependencies to compile, which
// matters a lot when deploying to constrained or minimal build environments.

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import bcrypt from 'bcryptjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, '..', 'data.json');

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function freshData() {
  const defaultPassword = process.env.INITIAL_ADMIN_PASSWORD || 'singara-admin';
  console.log('----------------------------------------------------------');
  console.log('No data file found — creating one with a default admin password.');
  console.log(`Default admin password: ${defaultPassword}`);
  console.log('Please log in and change it immediately (Admin > Change Password).');
  console.log('----------------------------------------------------------');
  return {
    members: [], // { id, name, photo_url, order_index, active }
    overrides: {}, // date -> { member_id, swapped_with } — set when two dates are swapped via reschedule
    statuses: {}, // date -> { status, note, updated_at } — one entry per date, for whoever is assigned there
    shift_events: [], // dates (YYYY-MM-DD) on which a "missed" cascaded the rotation forward by a day
    settings: { start_date: todayStr(), skip_weekends: true },
    admin: { password_hash: bcrypt.hashSync(defaultPassword, 10) },
    next_member_id: 1,
  };
}

let data;

function load() {
  if (!fs.existsSync(DATA_FILE)) {
    data = freshData();
    persist();
  } else {
    data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
    // Backward-compat: older data files won't have these fields yet.
    if (!Array.isArray(data.shift_events)) data.shift_events = [];
    if (!data.overrides) data.overrides = {};
    if (!data.statuses) data.statuses = {};
  }
}

function persist() {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

load();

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
