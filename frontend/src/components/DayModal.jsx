import { useState } from 'react';
import SingaraStamp from './SingaraStamp.jsx';
import Avatar from './Avatar.jsx';
import { api } from '../api.js';

const STATUS_LABELS = {
  pending: 'Pending',
  done: 'Done',
  missed: 'Missed',
  rescheduled: 'Rescheduled',
};

function formatDate(dateStr) {
  const d = new Date(dateStr + 'T00:00:00Z');
  return d.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
}

export default function DayModal({ date, dayData, isAdmin, onClose, onChanged }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showReschedule, setShowReschedule] = useState(false);
  const [toDate, setToDate] = useState('');
  const [note, setNote] = useState('');

  if (!dayData) return null;
  const a = dayData.assignment;

  async function handleStatus(status) {
    setBusy(true);
    setError('');
    try {
      await api.setStatus(date, status);
      onChanged();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleReschedule() {
    if (!toDate) {
      setError('Pick a date to swap with first');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await api.reschedule(date, toDate, note);
      setShowReschedule(false);
      setToDate('');
      setNote('');
      onChanged();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleUndoReschedule() {
    setBusy(true);
    setError('');
    try {
      await api.undoReschedule(date);
      onChanged();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>Singara duty</h3>
        <div className="modal-date">{formatDate(date)}</div>

        {!a && (
          <p style={{ color: 'var(--ink-soft)', fontSize: '0.88rem' }}>
            No one is on duty this day (weekend, or before the roster's start date).
          </p>
        )}

        {a && (
          <div className="assignment-block">
            <div className="name-row">
              <Avatar name={a.member_name} photoUrl={a.member_photo_url} size={28} />
              <SingaraStamp status={a.status} size={22} />
              <span>{a.member_name}</span>
            </div>

            {a.swapped_with && (
              <div className="note-text">
                Swapped with {formatDate(a.swapped_with)}
              </div>
            )}
            {a.note && <div className="note-text">{a.note}</div>}

            {isAdmin ? (
              <>
                <div className="status-buttons">
                  {['pending', 'done', 'missed'].map((s) => (
                    <button
                      key={s}
                      className={`btn small${a.status === s ? ' primary' : ' ghost'}`}
                      disabled={busy}
                      onClick={() => handleStatus(s)}
                    >
                      {STATUS_LABELS[s]}
                    </button>
                  ))}
                  {a.swapped_with ? (
                    <button className="btn small ghost" disabled={busy} onClick={handleUndoReschedule}>
                      Undo swap
                    </button>
                  ) : (
                    <button
                      className={`btn small${showReschedule ? ' primary' : ' ghost'}`}
                      disabled={busy}
                      onClick={() => setShowReschedule(!showReschedule)}
                    >
                      Reschedule
                    </button>
                  )}
                </div>

                {showReschedule && (
                  <div style={{ marginTop: 10 }}>
                    <p style={{ fontSize: '0.78rem', color: 'var(--ink-soft)', marginTop: 0 }}>
                      Swaps this day's duty with another day's — whoever is due
                      on the date you pick will trade places with {a.member_name}.
                    </p>
                    <div className="field">
                      <label htmlFor="to-date">Swap with date</label>
                      <input id="to-date" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
                    </div>
                    <div className="field">
                      <label htmlFor="note">Reason (optional)</label>
                      <input id="note" type="text" placeholder="e.g. on leave" value={note} onChange={(e) => setNote(e.target.value)} />
                    </div>
                    <button className="btn primary small" disabled={busy} onClick={handleReschedule}>
                      Confirm swap
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div style={{ fontSize: '0.8rem', color: 'var(--ink-soft)' }}>Status: {STATUS_LABELS[a.status]}</div>
            )}
          </div>
        )}

        {error && <div className="error-text">{error}</div>}

        <div className="close-row">
          <button className="btn ghost small" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
