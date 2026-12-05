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
    day: positive(schedule.day || meta.day),
    verified: schedule.status === 'verified' && Boolean(schedule.source_url),
    source: /^https?:\/\//i.test(schedule.source_url || '') ? schedule.source_url : null,
  };
}

export function scheduleLabel(lesson) {
  const s = lessonSchedule(lesson);
  return [s.term || 'Term to be assigned', s.week ? `Week ${s.week}` : 'Week to be assigned', s.day ? `Day ${s.day}` : ''].filter(Boolean).join(' · ');
}
