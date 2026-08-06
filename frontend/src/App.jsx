import { useEffect, useState, useCallback } from 'react';
import { api, getToken, clearToken } from './api.js';
import SingaraStamp from './components/SingaraStamp.jsx';
import Avatar from './components/Avatar.jsx';
import CalendarGrid from './components/CalendarGrid.jsx';
import DayModal from './components/DayModal.jsx';
import AdminLoginModal from './components/AdminLoginModal.jsx';
import AdminPanel from './components/AdminPanel.jsx';

function todayInfo() {
  const now = new Date();
  return {
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    dateStr: now.toISOString().slice(0, 10),
  };
}

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export default function App() {
  const [{ year, month }, setYM] = useState(() => {
    const t = todayInfo();
    return { year: t.year, month: t.month };
  });
  const [calendar, setCalendar] = useState(null);
  const [members, setMembers] = useState([]);
  const [settings, setSettings] = useState(null);
  const [isAdmin, setIsAdmin] = useState(!!getToken());
  const [selectedDate, setSelectedDate] = useState(null);
  const [showLogin, setShowLogin] = useState(false);
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    setLoadError('');
    try {
      const [cal, mems, sets] = await Promise.all([
        api.getCalendar(year, month),
        api.getMembers(isAdmin),
        api.getSettings(),
      ]);
      setCalendar(cal);
      setMembers(mems);
      setSettings(sets);
    } catch (e) {
      setLoadError(e.message);
    } finally {
      setLoading(false);
    }
  }, [year, month, isAdmin]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Verify stored token is still valid on load
  useEffect(() => {
    if (getToken()) {
      api.verify().catch(() => {
        clearToken();
        setIsAdmin(false);
      });
    }
  }, []);

  function changeMonth(delta) {
    setYM(({ year, month }) => {
      let m = month + delta;
      let y = year;
      if (m < 1) { m = 12; y -= 1; }
      if (m > 12) { m = 1; y += 1; }
      return { year: y, month: m };
    });
  }

  function goToday() {
    const t = todayInfo();
    setYM({ year: t.year, month: t.month });
  }

  function handleLoggedIn() {
    setIsAdmin(true);
    setShowLogin(false);
    loadAll();
  }

  function handleLogout() {
    clearToken();
    setIsAdmin(false);
    setShowAdminPanel(false);
    loadAll();
  }

  const t = todayInfo();
  const isViewingCurrentMonth = year === t.year && month === t.month;
  const todayDay = calendar && isViewingCurrentMonth
    ? calendar.days.find((d) => d.date === t.dateStr)
    : null;
  const todayAssignment = todayDay?.assignment || null;

  const selectedDayData = calendar && selectedDate
    ? calendar.days.find((d) => d.date === selectedDate)
    : null;

  return (
    <div className="app">
      <header className="app-header">
        <div className="brand">
          <img src="/singara.png" alt="Singara" style={{ width: 60, height: 60, objectFit: 'contain' }} />
          <div>
            <h1>ABD Singara Calendar</h1>
            <div className="tagline">Who's buying today?</div>
          </div>
        </div>
        <div className="header-actions">
          {isAdmin ? (
            <button className="btn small" onClick={() => setShowAdminPanel(true)}>Admin</button>
          ) : (
            <button className="btn ghost small" onClick={() => setShowLogin(true)}>Admin login</button>
          )}
        </div>
      </header>

      {loadError && (
        <p className="error-text">
          Couldn't reach the server ({loadError}). Is the backend running?
        </p>
      )}

      {loading && !loadError && (
        <div className="empty-state">
          <div className="singara-loader">
            <img src="/outline.png" alt="" className="outline" />
            <img src="/full.png" alt="" className="full" />
          </div>
          <h3>Loading the calendar…</h3>
          <p>If the site's been quiet a while, the server can take up to 20-30 seconds to wake up.</p>
        </div>
      )}{loading && !loadError && (
        <div className="empty-state">
          <div className="loading-spinner" />
          <h3>Loading the calendar…</h3>
          <p>If the site's been quiet a while, the server can take up to 20-30 seconds to wake up.</p>
        </div>
      )}

      {!loading && members.length === 0 && !loadError && (
        <div className="empty-state">
          <h3>No one's on the roster yet</h3>
          <p>{isAdmin ? 'Add your first team member from the Admin panel.' : 'Ask the admin to add the team to get started.'}</p>
          {isAdmin && <button className="btn primary" onClick={() => setShowAdminPanel(true)}>Open admin panel</button>}
        </div>
      )}

      {!loading && members.length > 0 && (
        <>
          <div className="today-banner">
            <div>
              <p className="eyebrow">Today · {new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}</p>
              {todayAssignment ? (
                <>
                  <p className="who">{todayAssignment.member_name} is up</p>
                  <p className="sub">Status: {todayAssignment.status}{todayAssignment.swapped_with ? ' · swapped' : ''}</p>
                </>
              ) : (
                <>
                  <p className="who">No duty today</p>
                  <p className="sub">Weekend, holiday, or before the roster's start date</p>
                </>
              )}
            </div>
            {todayAssignment && (
              <div className="banner-photo">
                <Avatar name={todayAssignment.member_name} photoUrl={todayAssignment.member_photo_url} size={80} ringColor="var(--paper)" />
                <span className="status-badge">
                  <SingaraStamp status={todayAssignment.status} size={20} />
                </span>
              </div>
            )}
          </div>

          <div className="calendar-nav">
            <button className="btn ghost small" onClick={() => changeMonth(-1)}>← Prev</button>
            <h2>{MONTH_NAMES[month - 1]} {year}</h2>
            <div style={{ display: 'flex', gap: 6 }}>
              <button className="btn ghost small" onClick={goToday}>Today</button>
              <button className="btn ghost small" onClick={() => changeMonth(1)}>Next →</button>
            </div>
          </div>

          {calendar && (
            <CalendarGrid
              year={year}
              month={month}
              days={calendar.days}
              onSelectDay={(date) => setSelectedDate(date)}
            />
          )}

          <div className="legend">
            <span className="legend-item"><SingaraStamp status="pending" size={16} /> Pending</span>
            <span className="legend-item"><SingaraStamp status="done" size={16} /> Done</span>
            <span className="legend-item"><SingaraStamp status="missed" size={16} /> Missed</span>
            <span className="legend-item"><SingaraStamp status="rescheduled" size={16} /> Rescheduled</span>
          </div>
        </>
      )}

      {selectedDate && (
        <DayModal
          date={selectedDate}
          dayData={selectedDayData}
          isAdmin={isAdmin}
          onClose={() => setSelectedDate(null)}
          onChanged={loadAll}
        />
      )}

      {showLogin && (
        <AdminLoginModal onClose={() => setShowLogin(false)} onLoggedIn={handleLoggedIn} />
      )}

      {showAdminPanel && settings && (
        <AdminPanel
          members={members}
          settings={settings}
          onClose={() => setShowAdminPanel(false)}
          onChanged={loadAll}
          onLogout={handleLogout}
        />
      )}
    </div>
  );
}
