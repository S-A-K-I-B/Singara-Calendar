import { useState } from 'react';
import { api } from '../api.js';
import Avatar from './Avatar.jsx';

const MAX_PHOTO_BYTES = 3 * 1024 * 1024;

export default function AdminPanel({ members, settings, onClose, onChanged, onLogout }) {
  const [newName, setNewName] = useState('');
  const [newPhotoUrl, setNewPhotoUrl] = useState(null); // set once the picked file finishes uploading
  const [uploadingNew, setUploadingNew] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [startDate, setStartDate] = useState(settings.start_date);
  const [skipWeekends, setSkipWeekends] = useState(settings.skip_weekends);
  const [newPassword, setNewPassword] = useState('');
  const [pwMessage, setPwMessage] = useState('');
  const [uploadingMemberId, setUploadingMemberId] = useState(null);

  const activeCount = members.filter((m) => m.active).length;

  function validatePhotoFile(file) {
    if (!file) return null;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      return 'Please choose a JPEG, PNG, WEBP, or GIF image';
    }
    if (file.size > MAX_PHOTO_BYTES) {
      return 'Image is too large — please pick one under 3MB';
    }
    return null;
  }

  async function handleNewPhotoSelect(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const problem = validatePhotoFile(file);
    if (problem) {
      setError(problem);
      e.target.value = '';
      return;
    }
    setError('');
    setUploadingNew(true);
    try {
      const { url } = await api.uploadPhoto(file);
      setNewPhotoUrl(url);
    } catch (err) {
      setError(err.message);
    } finally {
      setUploadingNew(false);
    }
  }

  async function addMember(e) {
    e.preventDefault();
    if (!newName.trim()) return;
    setBusy(true);
    setError('');
    try {
      await api.addMember(newName.trim(), newPhotoUrl || undefined);
      setNewName('');
      setNewPhotoUrl(null);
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

  async function handleMemberPhotoSelect(memberId, e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const problem = validatePhotoFile(file);
    if (problem) {
      setError(problem);
      e.target.value = '';
      return;
    }
    setError('');
    setUploadingMemberId(memberId);
    try {
      const { url } = await api.uploadPhoto(file);
      await api.updateMember(memberId, { photo_url: url });
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setUploadingMemberId(null);
      e.target.value = '';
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
            <div key={m.id} className="member-row">
              <span className="order-badge">{i + 1}</span>
              <label
                title="Click to change photo"
                style={{ cursor: 'pointer', position: 'relative', display: 'inline-block' }}
              >
                <Avatar name={m.name} photoUrl={m.photo_url} size={28} />
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={(e) => handleMemberPhotoSelect(m.id, e)}
                  disabled={uploadingMemberId === m.id}
                  style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer', width: 28, height: 28 }}
                />
              </label>
              <span className="member-name">
                {m.name}
                {uploadingMemberId === m.id && <span style={{ fontSize: '0.7rem', color: 'var(--ink-soft)', marginLeft: 6 }}>uploading…</span>}
              </span>
              <button className="btn ghost small" disabled={busy || i === 0} onClick={() => move(m.id, -1)}>↑</button>
              <button className="btn ghost small" disabled={busy || i === activeSorted.length - 1} onClick={() => move(m.id, 1)}>↓</button>
              <button className="btn danger small" disabled={busy} onClick={() => removeMember(m.id)}>Remove</button>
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
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <Avatar name={newName || '?'} photoUrl={newPhotoUrl} size={32} />
              <label className="btn ghost small" style={{ cursor: 'pointer' }}>
                {uploadingNew ? 'Uploading…' : newPhotoUrl ? 'Change photo' : 'Add photo (optional)'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={handleNewPhotoSelect}
                  disabled={activeCount >= 10 || busy || uploadingNew}
                  style={{ display: 'none' }}
                />
              </label>
              <button className="btn primary small" type="submit" disabled={activeCount >= 10 || busy || uploadingNew} style={{ marginLeft: 'auto' }}>
                Add
              </button>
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
