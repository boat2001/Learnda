// Never infer official teaching weeks from lesson numbers.
export function lessonSchedule(lesson) {
  const meta = lesson?.metadata || {};
  const schedule = meta.schedule || {};
  const rawTerm = schedule.term || meta.term || lesson?.term;
  const term = /^[123]$/.test(String(rawTerm)) ? `Term ${rawTerm}` : rawTerm;
  const positive = (value) => Number.isInteger(Number(value)) && Number(value) > 0 ? Number(value) : null;
  return {
    term: /^Term [123]$/.test(term || '') ? term : null,
    week: positive(schedule.week || meta.week),
    weekEnd: positive(schedule.week_end),
    day: positive(schedule.day || meta.day),
    verified: schedule.status === 'verified' && Boolean(schedule.source_url),
    source: /^https?:\/\//i.test(schedule.source_url || '') ? schedule.source_url : null,
  };
}

/** "Week 3", or "Weeks 3–5" when the source spreads the lesson over several weeks. */
export function weekLabel(lesson) {
  const { week, weekEnd } = lessonSchedule(lesson);
  if (!week) return '';
  return weekEnd && weekEnd > week ? `Weeks ${week}–${weekEnd}` : `Week ${week}`;
}

export function scheduleLabel(lesson) {
  const s = lessonSchedule(lesson);
  return [s.term || 'Term to be assigned', weekLabel(lesson) || 'Week to be assigned', s.day ? `Day ${s.day}` : ''].filter(Boolean).join(' · ');
}
