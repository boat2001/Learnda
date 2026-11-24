// Small display helpers shared by the Arena pages.
import { MdBolt, MdFunctions, MdPsychology, MdQuiz, MdRule, MdShuffle } from 'react-icons/md';

export const ROUND_ICONS = {
  mixed: MdShuffle, general: MdQuiz, speed: MdBolt, true_false: MdRule, problem: MdFunctions, riddle: MdPsychology,
};

export function formatCountdown(ms) {
  if (ms === null || ms === undefined) return '';
  const minutes = Math.max(0, Math.round(ms / 60000));
  const hours = Math.floor(minutes / 60);
  if (hours >= 1) return `${hours} h ${minutes % 60} min`;
  return minutes <= 1 ? 'a minute' : `${minutes} min`;
}

export function modeLabel(match) {
  if (match.mode === 'daily') return 'Daily Challenge';
  if (match.mode === 'challenge') return 'Friend challenge';
  return match.round_name && match.round ? match.round_name : 'Quick match';
}

export function pointsLabel(points) {
  if (points > 0) return `+${points}`;
  if (points < 0) return `−${Math.abs(points)}`;
  return '0';
}
