/** "Practice: Fractions" reads as "Fractions": the page already says it is practice. */
export const practiceTitle = (title) => String(title || '').replace(/^\s*practice\s*[:\-–]\s*/i, '').trim() || 'Practice';
