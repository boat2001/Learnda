// Count each published lesson once, regardless of repeated engagement events.
function summarizeLessonProgress(lessons, engagements) {
  const progress = new Map();
  for (const event of engagements) {
    const value = event.action === 'complete' || event.metadata?.completed ? 100
      : Math.max(0, Math.min(100, Number(event.progress_percentage ?? event.metadata?.progress_percentage) || 0));
    progress.set(event.content_id, Math.max(progress.get(event.content_id) || 0, value));
  }
  const completed = lessons.filter((lesson) => progress.get(lesson.id) >= 100).length;
  return { total: lessons.length, completed, percentage: lessons.length ? Math.round(lessons.reduce((sum, lesson) => sum + (progress.get(lesson.id) || 0), 0) / lessons.length) : 0 };
}

async function loadClassProgress(models, userId, classLevel, unitIds) {
  const lessons = unitIds.length ? await models.Lesson.findAll({
    where: { class_level_code: classLevel, status: 'published', learning_unit_id: unitIds }, attributes: ['id', 'learning_unit_id'], raw: true,
  }) : [];
  const engagements = lessons.length ? await models.ContentEngagement.findAll({
    where: { user_id: userId, content_id: lessons.map((l) => l.id) },
    attributes: ['content_id', 'action', 'progress_percentage', 'metadata'], raw: true,
  }) : [];
  return {
    overall: summarizeLessonProgress(lessons, engagements),
    subjects: new Map(unitIds.map((id) => [id, summarizeLessonProgress(lessons.filter((l) => l.learning_unit_id === id), engagements)])),
  };
}
module.exports = { summarizeLessonProgress, loadClassProgress };
