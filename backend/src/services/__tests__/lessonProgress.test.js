const { summarizeLessonProgress } = require('../lessonProgress');

describe('class lesson progress', () => {
  it('counts completed lessons once and includes partial progress only within the class', () => {
    expect(summarizeLessonProgress([{ id: 'a' }, { id: 'b' }, { id: 'c' }], [
      { content_id: 'a', action: 'complete' },
      { content_id: 'a', progress_percentage: 10 },
      { content_id: 'b', progress_percentage: 50 },
      { content_id: 'outside-class', action: 'complete' },
    ])).toEqual({ total: 3, completed: 1, percentage: 50 });
  });

  it('handles empty classes and bounds imported progress', () => {
    expect(summarizeLessonProgress([], [])).toEqual({ total: 0, completed: 0, percentage: 0 });
    expect(summarizeLessonProgress([{ id: 'a' }, { id: 'b' }], [
      { content_id: 'a', progress_percentage: 500 },
      { content_id: 'b', progress_percentage: -30 },
    ])).toEqual({ total: 2, completed: 1, percentage: 50 });
  });
});
