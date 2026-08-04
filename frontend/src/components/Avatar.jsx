import { useState } from 'react';

const PALETTE = ['#A63D2F', '#4F7A52', '#6B5B95', '#C6841F', '#2B6E7A', '#8C4A6B'];

function colorForName(name) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return PALETTE[Math.abs(hash) % PALETTE.length];
}

function initials(name) {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function Avatar({ name = '?', photoUrl, size = 40, ringColor }) {
  const [failed, setFailed] = useState(false);
  const showImage = photoUrl && !failed;

  const style = {
    width: size,
    height: size,
    borderRadius: '50%',
    flexShrink: 0,
    border: `2px solid ${ringColor || 'var(--ink)'}`,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    background: showImage ? 'var(--paper-raised)' : colorForName(name),
    color: 'var(--paper-raised)',
    fontFamily: 'var(--font-display)',
    fontWeight: 700,
    fontSize: size * 0.38,
  };

  if (showImage) {
    return (
      <div style={style}>
        <img
          src={photoUrl}
          alt={name}
          onError={() => setFailed(true)}
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
        />
      </div>
    );
  }

  return <div style={style}>{initials(name)}</div>;
}
