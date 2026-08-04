import { useState } from 'react';
import { api, setToken } from '../api.js';

export default function AdminLoginModal({ onClose, onLoggedIn }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { token } = await api.login(password);
      setToken(token);
      onLoggedIn();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 360 }}>
        <h3>Admin login</h3>
        <p style={{ fontSize: '0.85rem', color: 'var(--ink-soft)', marginTop: 0 }}>
          Only the roster admin can mark duties or edit the team.
        </p>
        <form onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="admin-password">Password</label>
            <input
              id="admin-password"
              type="password"
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          {error && <div className="error-text">{error}</div>}
          <div className="close-row" style={{ justifyContent: 'space-between' }}>
            <button type="button" className="btn ghost small" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn primary small" disabled={busy}>
              {busy ? 'Checking…' : 'Log in'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
