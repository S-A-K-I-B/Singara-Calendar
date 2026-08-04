const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';
const TOKEN_KEY = 'singara_admin_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}
export function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}
export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

async function request(path, { method = 'GET', body, auth = false } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth) {
    const token = getToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
  }
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && auth) clearToken();
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

async function uploadPhoto(file) {
  const token = getToken();
  const formData = new FormData();
  formData.append('photo', file);
  const res = await fetch(`${BASE_URL}/api/uploads`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData, // no Content-Type header — the browser sets the multipart boundary itself
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) clearToken();
    throw new Error(data.error || `Upload failed (${res.status})`);
  }
  return data; // { url }
}

export const api = {
  login: (password) => request('/api/auth/login', { method: 'POST', body: { password } }),
  changePassword: (newPassword) =>
    request('/api/auth/change-password', { method: 'POST', body: { newPassword }, auth: true }),
  verify: () => request('/api/auth/verify', { auth: true }),

  getMembers: (all = false) => request(`/api/members${all ? '?all=1' : ''}`),
  addMember: (name, photo_url) => request('/api/members', { method: 'POST', body: { name, photo_url }, auth: true }),
  updateMember: (id, patch) => request(`/api/members/${id}`, { method: 'PUT', body: patch, auth: true }),
  removeMember: (id) => request(`/api/members/${id}`, { method: 'DELETE', auth: true }),
  reorderMembers: (orderedIds) =>
    request('/api/members/reorder', { method: 'PUT', body: { orderedIds }, auth: true }),
  uploadPhoto,

  getSettings: () => request('/api/settings'),
  updateSettings: (patch) => request('/api/settings', { method: 'PUT', body: patch, auth: true }),

  getCalendar: (year, month) => request(`/api/calendar?year=${year}&month=${month}`),
  getDay: (date) => request(`/api/calendar/${date}`),
  setStatus: (date, status, note) =>
    request(`/api/calendar/${date}/status`, { method: 'PUT', body: { status, note }, auth: true }),
  reschedule: (date, to_date, note) =>
    request(`/api/calendar/${date}/reschedule`, { method: 'POST', body: { to_date, note }, auth: true }),
  undoReschedule: (date) =>
    request(`/api/calendar/${date}/undo-reschedule`, { method: 'POST', auth: true }),
};
