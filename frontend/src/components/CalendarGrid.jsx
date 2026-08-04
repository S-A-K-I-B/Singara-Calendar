import SingaraStamp from './SingaraStamp.jsx';
import Avatar from './Avatar.jsx';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function todayStr() {
  const d = new Date();
  return d.toISOString().slice(0, 10);
}

export default function CalendarGrid({ year, month, days, onSelectDay }) {
  if (!days || !days.length) return null;

  const firstDate = new Date(Date.UTC(year, month - 1, 1));
  const leadingBlanks = firstDate.getUTCDay(); // 0 = Sunday

  const cells = [];
  for (let i = 0; i < leadingBlanks; i++) {
    cells.push(<div className="day-cell empty" key={`blank-${i}`} />);
  }

  const today = todayStr();

  days.forEach((day) => {
    const dayNum = parseInt(day.date.slice(8, 10), 10);
    const isToday = day.date === today;
    const a = day.assignment;

    cells.push(
      <button
        type="button"
        key={day.date}
        className={`day-cell${isToday ? ' today' : ''}${a ? ` status-${a.status}` : ''}`}
        onClick={() => onSelectDay(day.date)}
      >
        <span className="day-number">{dayNum}</span>

        {a && (
          <div className="day-person">
            <Avatar name={a.member_name} photoUrl={a.member_photo_url} size={30} />
            <span className="assignee">{a.member_name}</span>
          </div>
        )}

        {a && (
          <span className="stamp-row">
            <SingaraStamp status={a.status} size={16} />
          </span>
        )}
      </button>,
    );
  });

  return (
    <div>
      <div className="calendar-grid" style={{ marginBottom: 4 }}>
        {WEEKDAYS.map((w) => (
          <div className="weekday-label" key={w}>{w}</div>
        ))}
      </div>
      <div className="calendar-grid">{cells}</div>
    </div>
  );
}
