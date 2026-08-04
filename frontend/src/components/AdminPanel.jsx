import { useState } from 'react';
import { api } from '../api.js';
import Avatar from './Avatar.jsx';

export default function AdminPanel({ members, settings, onClose, onChanged, onLogout }) {
  const [newName, setNewName] = useState('');
  const [newPhotoUrl, setNewPhotoUrl] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [startDate, setStartDate] = useState(settings.start_date);
  const [skipWeekends, setSkipWeekends] = useState(settings.skip_weekends);
  const [newPassword, setNewPassword] = useState('');
  const [pwMessage, setPwMessage] = useState('');
  const [editingPhotoId, setEditingPhotoId] = useState(null);
  const [editingPhotoValue, setEditingPhotoValue] = useState('');

  const activeCount = members.filter((m) => m.active).length;

  async function addMember(e) {
    e.preventDefault();
    if (!newName.trim()) return;
    setBusy(true);
    setError('');
    try {
      await api.addMember(newName.trim(), newPhotoUrl.trim() || undefined);
      setNewName('');
      setNewPhotoUrl('');
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function removeMember(id) {
    setBusy(true);
    setError('');
    try {
      await api.removeMember(id);
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function move(id, direction) {
    const active = members.filter((m) => m.active).sort((a, b) => a.order_index - b.order_index);
    const idx = active.findIndex((m) => m.id === id);
    const swapWith = idx + direction;
    if (swapWith < 0 || swapWith >= active.length) return;
    const ids = active.map((m) => m.id);
    [ids[idx], ids[swapWith]] = [ids[swapWith], ids[idx]];
    setBusy(true);
    try {
      await api.reorderMembers(ids);
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function startEditPhoto(member) {
    setEditingPhotoId(member.id);
    setEditingPhotoValue(member.photo_url || '');
  }

  async function savePhoto(id) {
    setBusy(true);
    setError('');
    try {
      await api.updateMember(id, { photo_url: editingPhotoValue.trim() || null });
      setEditingPhotoId(null);
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveSettings(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.updateSettings({ start_date: startDate, skip_weekends: skipWeekends });
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function changePassword(e) {
    e.preventDefault();
    setPwMessage('');
    if (newPassword.length < 6) {
      setPwMessage('Password must be at least 6 characters');
      return;
    }
    setBusy(true);
    try {
      await api.changePassword(newPassword);
      setNewPassword('');
      setPwMessage('Password updated.');
    } catch (err) {
      setPwMessage(err.message);
    } finally {
      setBusy(false);
    }
  }

  const activeSorted = members.filter((m) => m.active).sort((a, b) => a.order_index - b.order_index);
  const inactive = members.filter((m) => !m.active);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 480 }}>
        <h3>Admin settings</h3>

        <div className="admin-panel-section">
          <h4>Team ({activeCount}/10)</h4>
          {activeSorted.map((m, i) => (
            <div key={m.id}>
              <div className="member-row">
                <span className="order-badge">{i + 1}</span>
                <button
                  type="button"
                  onClick={() => startEditPhoto(m)}
                  title="Edit photo"
                  style={{ background: 'none', border: 'none', padding: 0 }}
                >
                  <Avatar name={m.name} photoUrl={m.photo_url} size={28} />
                </button>
                <span className="member-name">{m.name}</span>
                <button className="btn ghost small" disabled={busy || i === 0} onClick={() => move(m.id, -1)}>↑</button>
                <button className="btn ghost small" disabled={busy || i === activeSorted.length - 1} onClick={() => move(m.id, 1)}>↓</button>
                <button className="btn danger small" disabled={busy} onClick={() => removeMember(m.id)}>Remove</button>
              </div>
              {editingPhotoId === m.id && (
                <div style={{ display: 'flex', gap: 6, padding: '6px 0 10px 26px' }}>
                  <input
                    type="text"
                    placeholder="Photo URL (leave blank for initials)"
                    value={editingPhotoValue}
                    onChange={(e) => setEditingPhotoValue(e.target.value)}
                    style={{ flex: 1, padding: '6px 8px', border: '1.5px solid var(--line-strong)', borderRadius: 6, fontSize: '0.8rem' }}
                  />
                  <button className="btn small" disabled={busy} onClick={() => savePhoto(m.id)}>Save</button>
                  <button className="btn ghost small" onClick={() => setEditingPhotoId(null)}>Cancel</button>
                </div>
              )}
            </div>
          ))}
          {activeSorted.length === 0 && (
            <p style={{ fontSize: '0.85rem', color: 'var(--ink-soft)' }}>No members yet — add your first one below.</p>
          )}

          <form onSubmit={addMember} style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}>
            <input
              type="text"
              placeholder="New member name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              disabled={activeCount >= 10 || busy}
              style={{ padding: '8px 10px', border: '1.5px solid var(--line-strong)', borderRadius: 8 }}
            />
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                type="text"
                placeholder="Photo URL (optional)"
                value={newPhotoUrl}
                onChange={(e) => setNewPhotoUrl(e.target.value)}
                disabled={activeCount >= 10 || busy}
                style={{ flex: 1, padding: '8px 10px', border: '1.5px solid var(--line-strong)', borderRadius: 8 }}
              />
              <button className="btn primary small" type="submit" disabled={activeCount >= 10 || busy}>Add</button>
            </div>
          </form>
          {activeCount >= 10 && <p style={{ fontSize: '0.78rem', color: 'var(--brick)' }}>Team is capped at 10 active members.</p>}

          {inactive.length > 0 && (
            <details style={{ marginTop: 10 }}>
              <summary style={{ fontSize: '0.8rem', color: 'var(--ink-soft)', cursor: 'pointer' }}>
                Removed members ({inactive.length})
              </summary>
              {inactive.map((m) => (
                <div className="member-row" key={m.id}>
                  <Avatar name={m.name} photoUrl={m.photo_url} size={24} />
                  <span className="member-name" style={{ color: 'var(--ink-soft)' }}>{m.name}</span>
                  <button
                    className="btn ghost small"
                    disabled={busy || activeCount >= 10}
                    onClick={async () => { await api.updateMember(m.id, { active: true }); onChanged(); }}
                  >
                    Restore
                  </button>
                </div>
              ))}
            </details>
          )}
        </div>

        <div className="admin-panel-section">
          <h4>Rotation settings</h4>
          <form onSubmit={saveSettings}>
            <div className="field">
              <label htmlFor="start-date">Roster start date</label>
              <input id="start-date" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div className="field" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                id="skip-weekends"
                type="checkbox"
                checked={skipWeekends}
                onChange={(e) => setSkipWeekends(e.target.checked)}
                style={{ width: 'auto' }}
              />
              <label htmlFor="skip-weekends" style={{ margin: 0 }}>Skip weekends (Fri/Sat)</label>
            </div>
            <button className="btn primary small" type="submit" disabled={busy}>Save settings</button>
          </form>
        </div>

        <div className="admin-panel-section">
          <h4>Change admin password</h4>
          <form onSubmit={changePassword}>
            <div className="field">
              <label htmlFor="new-password">New password</label>
              <input id="new-password" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
            </div>
            <button className="btn small" type="submit" disabled={busy}>Update password</button>
            {pwMessage && <p style={{ fontSize: '0.8rem', marginTop: 6 }}>{pwMessage}</p>}
          </form>
        </div>

        {error && <div className="error-text">{error}</div>}

        <div className="close-row" style={{ justifyContent: 'space-between' }}>
          <button className="btn ghost small" onClick={onLogout}>Log out</button>
          <button className="btn small" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
}
