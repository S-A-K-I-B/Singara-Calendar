// Rotation engine: figures out, for any given date, whose turn it is
// based on the current active member list and the configured start date.

function toDate(str) {
  const [y, m, d] = str.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function fmt(date) {
  return date.toISOString().slice(0, 10);
}

function isWeekend(date) {
  const day = date.getUTCDay();
  return day === 5 || day === 6; // Friday, Saturday
}

/**
 * Returns true if `date` counts as a rotation day, given skipWeekends setting.
 */
export function isRotationDay(dateStr, skipWeekends) {
  const d = toDate(dateStr);
  if (skipWeekends && isWeekend(d)) return false;
  return true;
}

/**
 * Computes the 0-based rotation index for a given date, counting only
 * rotation days (workdays if skipWeekends) from startDate up to and
 * including dateStr. Returns null if dateStr is before startDate or is
 * not itself a rotation day.
 */
export function rotationIndexForDate(dateStr, startDateStr, skipWeekends) {
  if (dateStr < startDateStr) return null;
  if (!isRotationDay(dateStr, skipWeekends)) return null;

  let cursor = toDate(startDateStr);
  const target = toDate(dateStr);
  let index = 0;

  while (fmt(cursor) < fmt(target)) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    if (!skipWeekends || !isWeekend(cursor)) {
      index += 1;
    }
  }
  // If startDate itself isn't a rotation day (shouldn't normally happen
  // since we validate on save), nudge forward - but we trust startDate is valid.
  return index;
}

/**
 * Given an ordered list of active members and a rotation index, returns
 * the assigned member (wrapping around, and handling negative indices
 * safely since shifted rotations can theoretically produce them).
 * Returns null if there are no members.
 */
export function memberForIndex(members, index) {
  if (!members.length) return null;
  const n = members.length;
  const wrapped = ((index % n) + n) % n;
  return members[wrapped];
}

/**
 * Given a list of shift-event dates (YYYY-MM-DD strings) and a target date,
 * returns how many "missed day" shifts apply to that date. A shift event
 * recorded on date M delays every date strictly after M by one extra day —
 * i.e. whoever would have been due on M+1 is now due on M+2, and so on,
 * cascading forward until another shift event stacks another day on top.
 */
export function shiftCountForDate(dateStr, shiftEventDates) {
  return shiftEventDates.filter((eventDate) => eventDate < dateStr).length;
}

/**
 * Builds an array of all dates (YYYY-MM-DD) in a given month.
 */
export function datesInMonth(year, month) {
  // month is 1-based
  const dates = [];
  const d = new Date(Date.UTC(year, month - 1, 1));
  while (d.getUTCMonth() === month - 1) {
    dates.push(fmt(d));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return dates;
}

export { toDate, fmt, isWeekend };
