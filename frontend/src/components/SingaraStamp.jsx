// The signature visual motif of the app: every duty is represented as a
// triangular singara. Its fill state IS the status — golden-brown and
// steaming = done, empty outline = pending, torn edge = missed,
// dashed outline = rescheduled elsewhere.

export default function SingaraStamp({ status = 'pending', size = 28 }) {
  const common = { width: size, height: size, viewBox: '0 0 40 40', xmlns: 'http://www.w3.org/2000/svg' };

  if (status === 'done') {
    return (
      <svg {...common} aria-label="Done">
        <path d="M20 5 L35 33 L5 33 Z" fill="var(--marigold)" stroke="var(--ink)" strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M13 22 L18 27 L28 15" fill="none" stroke="var(--paper)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (status === 'missed') {
    return (
      <svg {...common} aria-label="Missed">
        <path d="M20 5 L35 33 L5 33 Z" fill="var(--paper)" stroke="var(--brick)" strokeWidth="1.5" strokeLinejoin="round" strokeDasharray="0" />
        <path d="M22 30 L28 22 L18 24 L24 16" fill="none" stroke="var(--brick)" strokeWidth="0" />
        <line x1="12" y1="14" x2="27" y2="29" stroke="var(--brick)" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="27" y1="14" x2="12" y2="29" stroke="var(--brick)" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (status === 'rescheduled') {
    return (
      <svg {...common} aria-label="Rescheduled">
        <path d="M20 5 L35 33 L5 33 Z" fill="var(--paper)" stroke="var(--rescheduled)" strokeWidth="1.8" strokeLinejoin="round" strokeDasharray="4 3" />
        <path d="M14 24 a7 7 0 1 1 2 5" fill="none" stroke="var(--rescheduled)" strokeWidth="2" strokeLinecap="round" />
        <path d="M13 24 L14 29 L19 27 Z" fill="var(--rescheduled)" />
      </svg>
    );
  }
  // pending
  return (
    <svg {...common} aria-label="Pending">
      <path d="M20 5 L35 33 L5 33 Z" fill="none" stroke="var(--line)" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}
