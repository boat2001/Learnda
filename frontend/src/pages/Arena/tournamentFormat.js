// Display helpers for class tournaments.

/** "today at 4:00 pm" / "tomorrow at 7:00 pm" / "Sat at 4:00 pm", in the viewer's time. */
export function finalTimeLabel(startsAt, now = new Date()) {
  const start = new Date(startsAt);
  const time = start.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const day = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((day(start) - day(now)) / 86400000);
  if (diffDays === 0) return `today at ${time}`;
  if (diffDays === 1) return `tomorrow at ${time}`;
  return `${start.toLocaleDateString([], { weekday: 'short' })} at ${time}`;
}

/** Seconds left as m:ss. */
export function clock(ms) {
  const total = Math.max(0, Math.ceil((ms || 0) / 1000));
  const minutes = Math.floor(total / 60);
  return `${minutes}:${String(total % 60).padStart(2, '0')}`;
}

/** Points, or stars for Kindergarten. */
export const scoreLabel = (score, gentle) => (gentle ? `${score} ★` : `${Number(score || 0).toLocaleString()} pts`);
