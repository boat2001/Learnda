import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FiAward,
  FiCheck,
  FiClipboard,
  FiGlobe,
  FiLock,
  FiShare2,
  FiUsers,
  FiX,
} from 'react-icons/fi';
import { FaWhatsapp, FaXTwitter, FaTelegram } from 'react-icons/fa6';
import FormModal from '../components/common/FormModal';
import ConfettiOverlay from '../components/gamification/ConfettiOverlay';
import ContributionAppeal from '../components/subscription/ContributionAppeal';
import ShareToStudyGroupModal from '../components/studyGroups/ShareToStudyGroupModal';
import ShareToCommunityModal from '../components/community/ShareToCommunityModal';
import { formatOrdinalRank } from '../utils/formatOrdinalRank';
import BeeAvatar from '../components/bee/BeeAvatar';
import '../components/bee/BeeAssistant.css';
import { Sk } from '../components/common/Skeletons';
import { useAuth } from '../hooks/useAuth';
import { useGamification } from '../hooks/useGamification';
import api, { resolveUploadUrl } from '../services/api';
import './learn/Learn.css';
import './PLS/PLS.css';
import ProgressLeaderboardDrawer from './ProgressLeaderboardDrawer';
import './Progress.css';
import { RANK_NAMES, RANK_COLORS, XP_THRESHOLDS } from '../data/rankConfig';
import { FEATURE_FLAGS } from '../config/featureFlags';

// ── constants ─────────────────────────────────────────────────────────────────
const RARITY_COLORS = {
  legendary: '#fab82c',
  epic: '#8b5cf6',
  rare: '#3b82f6',
  uncommon: '#10b981',
  common: '#94a3b8',
};

function xpForLevel(lvl) { return XP_THRESHOLDS[lvl - 1] ?? 0; }
function xpNextLevel(lvl) { return XP_THRESHOLDS[lvl] ?? XP_THRESHOLDS[XP_THRESHOLDS.length - 1]; }

function levelProgress(xp, level) {
  const base = xpForLevel(level);
  const next = xpNextLevel(level);
  return next > base ? Math.min(100, Math.round(((xp - base) / (next - base)) * 100)) : 100;
}

function resolveBadgeRarity(badge) {
  const fromCriteria = badge?.criteria && typeof badge.criteria === 'object' ? badge.criteria.rarity : null;
  if (fromCriteria && RARITY_COLORS[fromCriteria]) return fromCriteria;
  if (badge?.rarity && RARITY_COLORS[badge.rarity]) return badge.rarity;
  return 'common';
}

function formatEarnedDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  const now = new Date();
  const sameYear = d.getFullYear() === now.getFullYear();
  return d.toLocaleDateString('en', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}

function parseBadgeCriteria(badge) {
  const raw = badge?.criteria;
  if (raw == null) return {};
  if (typeof raw === 'object' && raw !== null && !Array.isArray(raw)) return raw;
  if (typeof raw === 'string') {
    try {
      const o = JSON.parse(raw);
      return typeof o === 'object' && o !== null ? o : {};
    } catch {
      return {};
    }
  }
  return {};
}

/** Display order on Progress: onboarding → streaks → levels → community → mastery → secrets. */
const BADGE_CATEGORY_ORDER = {
  first_lesson: 0,
  streak: 10,
  level: 20,
  first_contribution: 30,
  perfect_quizzes: 40,
  lessons_per_day: 50,
};

function badgeProgressionKey(badge) {
  const c = parseBadgeCriteria(badge);
  const type = typeof c?.type === 'string' ? c.type : '';
  const value = Number(c?.value);
  const tier = Number.isFinite(value) ? value : 0;
  const category = Object.prototype.hasOwnProperty.call(BADGE_CATEGORY_ORDER, type)
    ? BADGE_CATEGORY_ORDER[type]
    : 999;
  const name = String(badge?.name || '').toLowerCase();
  return [category, tier, name];
}

function compareBadgeProgression(a, b) {
  const ka = badgeProgressionKey(a);
  const kb = badgeProgressionKey(b);
  for (let i = 0; i < 3; i += 1) {
    if (ka[i] < kb[i]) return -1;
    if (ka[i] > kb[i]) return 1;
  }
  return 0;
}

// Kid-friendly names and a sticker colour for each rarity.
const RARITY_LOOKS = {
  common: { name: 'Everyday', emoji: '🙂' },
  uncommon: { name: 'Special', emoji: '✨' },
  rare: { name: 'Rare', emoji: '💎' },
  epic: { name: 'Super rare', emoji: '🌟' },
  legendary: { name: 'Legendary', emoji: '👑' },
};

// An emoji for each kind of badge, used when it has no picture of its own.
const BADGE_EMOJI = {
  first_lesson: '🎒',
  streak: '🔥',
  level: '🚀',
  first_contribution: '💡',
  perfect_quizzes: '💯',
  lessons_per_day: '⚡',
};

const badgeEmoji = (criteria) => BADGE_EMOJI[criteria?.type] || '🏅';

/** How to win a badge, in words a child can follow. */
function formatHowToEarn(criteria) {
  const value = Number(criteria?.value);
  const n = Number.isFinite(value) ? value : null;
  switch (criteria?.type) {
    case 'streak':
      return n != null
        ? `Learn something every day for ${n} days in a row. If you miss a day, the count starts again, so keep your fire going!`
        : 'Learn something every day, without missing a day.';
    case 'level':
      return n != null
        ? `Collect stars from lessons and practice until you become ${/^[aeiou]/i.test(RANK_NAMES[n] || '') ? 'an' : 'a'} ${RANK_NAMES[n] || `rank ${n} learner`}.`
        : 'Collect stars from lessons and practice to move up the ranks.';
    case 'first_lesson':
      return 'Finish your very first lesson. Any lesson counts!';
    case 'first_contribution':
      return 'Share an idea or a resource with Learnda, and have the team say yes to it.';
    case 'perfect_quizzes':
      return n != null
        ? `Get every question right in ${n} different practice sets. Take your time and check your answers!`
        : 'Get every question right in your practice sets.';
    case 'lessons_per_day':
      return n != null
        ? `Finish ${n} lessons in one day.`
        : 'Finish lots of lessons in one day.';
    default:
      return 'Keep learning and practising. This badge appears by itself when you are ready!';
  }
}

/**
 * How close the learner is to a badge, when we can tell from what we know:
 * streaks, ranks and first lessons. Others return null (no bar).
 */
function badgeProgress(criteria, { streak, level, lessons }) {
  const target = Number(criteria?.value);
  switch (criteria?.type) {
    case 'streak':
      return Number.isFinite(target) && target > 0 ? { have: Math.min(streak, target), need: target, unit: 'days' } : null;
    case 'level':
      return Number.isFinite(target) && target > 0 ? { have: Math.min(level, target), need: target, unit: 'ranks' } : null;
    case 'first_lesson':
      return { have: Math.min(lessons, 1), need: 1, unit: 'lesson' };
    default:
      return null;
  }
}

/** The medal itself: a coin with the badge's picture or emoji, on ribbons. */
function Medal({ badge, earned, size = 'md' }) {
  const [iconFailed, setIconFailed] = useState(false);
  const iconSrc = badge.icon_url ? resolveUploadUrl(badge.icon_url) : '';
  return (
    <span className={`pgb-medal pgb-medal--${size}${earned ? ' is-earned' : ' is-locked'}`} aria-hidden="true">
      <span className="pgb-medal__ribbon pgb-medal__ribbon--left" />
      <span className="pgb-medal__ribbon pgb-medal__ribbon--right" />
      <span className="pgb-medal__coin">
        {iconSrc && !iconFailed
          ? <img src={iconSrc} alt="" loading="lazy" decoding="async" onError={() => setIconFailed(true)} />
          : <span className="pgb-medal__emoji">{badgeEmoji(parseBadgeCriteria(badge))}</span>}
      </span>
      {!earned && <span className="pgb-medal__lock">🔒</span>}
    </span>
  );
}

function ProgressBar({ progress, small }) {
  if (!progress) return null;
  const pct = Math.round((progress.have / progress.need) * 100);
  return (
    <span className={`pgb-progress${small ? ' pgb-progress--small' : ''}`}>
      <span className="pgb-progress__track"><span className="pgb-progress__fill" style={{ width: `${pct}%` }} /></span>
      <span className="pgb-progress__text">{progress.have}/{progress.need}{small ? '' : ` ${progress.unit}`}</span>
    </span>
  );
}

function BadgeDetailModal({ detail, onClose, displayName }) {
  const badge = detail?.badge;
  if (!detail || !badge) return null;

  const { earned, earnedAt, progress } = detail;
  const earnedDateStr = earnedAt ? formatEarnedDate(earnedAt) : '';
  const criteria = parseBadgeCriteria(badge);
  const rarity = resolveBadgeRarity(badge);
  const rarityColor = RARITY_COLORS[rarity] || RARITY_COLORS.common;
  const look = RARITY_LOOKS[rarity] || RARITY_LOOKS.common;
  const standFor = String(badge.description || '').trim() || 'A badge for growing on your learning adventure.';
  const bonus = Number(badge.xp_reward) || 0;
  const left = progress ? progress.need - progress.have : null;

  return (
    <FormModal
      isOpen
      onClose={onClose}
      title={badge.name || 'Badge'}
      modalClassName={`pg-badge-detail-modal pgb-modal${earned ? ' is-earned' : ' is-locked'}`}
      modalStyle={{ '--badge-rarity': rarityColor }}
    >
      <div className="pgb-modal__body">
        <div className="pgb-modal__stage">
          {earned && (
            <span className="pgb-confetti" aria-hidden="true">
              {Array.from({ length: 14 }, (_, i) => (
                <i key={i} style={{ '--x': `${(i % 7) * 15 - 45}%`, '--d': `${i * 70}ms`, '--c': `var(--brand-${['amber', 'orange', 'blue', 'green'][i % 4]})` }} />
              ))}
            </span>
          )}
          <Medal badge={badge} earned={earned} size="lg" />
        </div>

        <div className="pgb-modal__tags">
          <span className="pgb-tag pgb-tag--rarity"><span aria-hidden="true">{look.emoji}</span>{look.name}</span>
          {earned
            ? <span className="pgb-tag pgb-tag--won"><FiCheck aria-hidden="true" />{earnedDateStr ? `Won ${earnedDateStr}` : 'Won!'}</span>
            : <span className="pgb-tag pgb-tag--locked"><FiLock aria-hidden="true" />Not won yet</span>}
        </div>

        {earned ? (
          <div className="pgb-ribbon">
            <span className="pgb-ribbon__label">Proudly won by</span>
            <strong className="pgb-ribbon__name">{displayName}</strong>
            <span className="pgb-ribbon__cheer">You did it! 🎉</span>
          </div>
        ) : (
          <div className="pgb-cheer">
            <span className="pgb-cheer__bee" aria-hidden="true"><BeeAvatar size={56} mood="speaking" /></span>
            <div className="pgb-cheer__bubble">
              <strong>{left != null && left > 0 ? `Only ${left} ${left === 1 ? progress.unit.replace(/s$/, '') : progress.unit} to go!` : 'You can win this one!'}</strong>
              {progress && <ProgressBar progress={progress} />}
            </div>
          </div>
        )}

        <section className="pgb-block pgb-block--what">
          <h3><span aria-hidden="true">🌟</span> What it means</h3>
          <p>{standFor}</p>
        </section>
        <section className="pgb-block pgb-block--how">
          <h3><span aria-hidden="true">🎯</span> {earned ? 'How you won it' : 'How to win it'}</h3>
          <p>{formatHowToEarn(criteria)}</p>
        </section>
        {bonus > 0 && (
          <p className="pgb-bonus">
            <span aria-hidden="true">⭐</span>
            <span>{earned ? 'You got' : 'Win it and get'} <strong>{bonus.toLocaleString()} bonus {bonus === 1 ? 'star' : 'stars'}</strong>{earned ? ' for this badge!' : '!'}</span>
          </p>
        )}
      </div>
    </FormModal>
  );
}

// ── sub-components ────────────────────────────────────────────────────────────
const STREAK_GOALS = [3, 7, 14, 21, 30, 60, 100];

const articleFor = (word) => (/^[aeiou]/i.test(word) ? 'an' : 'a');

/** One big number on a coloured sticker; a button when it opens something. */
function NumberSticker({ emoji, value, label, tone, onClick }) {
  const body = (
    <>
      <span className="pgx-sticker__emoji" aria-hidden="true">{emoji}</span>
      <strong>{typeof value === 'number' ? value.toLocaleString() : value}</strong>
      <span>{label}</span>
    </>
  );
  return (
    <li className={`pgx-sticker pgx-tone--${tone}`}>
      {onClick ? <button type="button" className="pgx-sticker__inner" onClick={onClick}>{body}</button> : <div className="pgx-sticker__inner">{body}</div>}
    </li>
  );
}

function BadgeItem({ badge, earned, earnedAt, progress, onOpenDetails }) {
  const rarity = resolveBadgeRarity(badge);
  const rarityColor = RARITY_COLORS[rarity] || RARITY_COLORS.common;
  const look = RARITY_LOOKS[rarity] || RARITY_LOOKS.common;
  const label = badge.name || 'Badge';
  const earnedDateStr = earnedAt ? formatEarnedDate(earnedAt) : '';

  return (
    <button
      type="button"
      className={`pgb-card ${earned ? 'is-earned' : 'is-locked'}`}
      style={{ '--badge-rarity': rarityColor }}
      onClick={() => onOpenDetails({ badge, earned, earnedAt, progress })}
      aria-haspopup="dialog"
      aria-label={
        earned
          ? `${label}, won${earnedDateStr ? ` on ${earnedDateStr}` : ''}. Open for details.`
          : `${label}, not won yet${progress ? `, ${progress.have} of ${progress.need} ${progress.unit}` : ''}. Open to see how to win it.`
      }
    >
      {earned && <span className="pgb-card__shine" aria-hidden="true" />}
      <span className="pgb-card__rarity" aria-hidden="true">{look.emoji} {look.name}</span>
      <Medal badge={badge} earned={earned} />
      <span className="pgb-card__name">{label}</span>
      {earned
        ? <span className="pgb-card__won">{earnedDateStr ? `Won ${earnedDateStr}` : 'Won!'}</span>
        : progress ? <ProgressBar progress={progress} small /> : <span className="pgb-card__todo">Not yet</span>}
    </button>
  );
}

// ── main page ─────────────────────────────────────────────────────────────────
export default function Progress() {
  const { user } = useAuth();
  const firstName = useMemo(() => {
    const raw = String(user?.full_name || user?.name || 'there').trim();
    if (!raw) return 'there';
    return raw.split(/\s+/)[0] || 'there';
  }, [user?.full_name, user?.name]);

  const badgeDisplayName = useMemo(() => {
    const raw = String(user?.full_name || user?.name || '').trim();
    return raw || 'Learner';
  }, [user?.full_name, user?.name]);

  const {
    xp,
    level,
    streak,
    badges,
    earnedBadges,
    loading: gamLoading,
    leaderboardRank,
    refreshProgress,
    refreshBadges,
    refreshLeaderboard,
  } = useGamification();

  const [stats, setStats] = useState(null);
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [badgeDetail, setBadgeDetail] = useState(null);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [spotlightWins, setSpotlightWins] = useState([]);
  const [pgConfettiActive, setPgConfettiActive] = useState(false);
  const pgConfettiShownRef = useRef(false);

  // Achievement share state
  const [achShareAward, setAchShareAward] = useState(null);
  const [achSgOpen, setAchSgOpen] = useState(false);
  const [achCmOpen, setAchCmOpen] = useState(false);
  const [achCopied, setAchCopied] = useState(false);

  const achSharePayload = useMemo(() => {
    if (!achShareAward) return null;
    const isStudent = achShareAward.award_type === 'student';
    const rankText = achShareAward.rank_of > 0
      ? `1st of ${Number(achShareAward.rank_of).toLocaleString()} ${isStudent ? 'students' : 'contributors'}`
      : 'Spotlight winner';
    return {
      kind: 'achievement',
      title: isStudent ? 'Student of the Week' : 'Contributor of the Month',
      subtitle: rankText,
      url: typeof window !== 'undefined' ? `${window.location.origin}/home` : '/home',
    };
  }, [achShareAward]);

  const handleAchSocialShare = async (award, platform) => {
    const isStudent = award.award_type === 'student';
    const rank = award.rank_of > 0
      ? `1st of ${Number(award.rank_of).toLocaleString()} ${isStudent ? 'students' : 'contributors'}`
      : 'top';
    const text = isStudent
      ? `I just won Student of the Week on Learnda! 🏆 ${rank} this week. Let's celebrate together.`
      : `I'm Contributor of the Month on Learnda! ⭐ ${rank} this month. Let's celebrate together.`;
    const url = typeof window !== 'undefined' ? `${window.location.origin}/home` : '/home';
    const full = `${text}\n${url}`;

    if (platform === 'native') {
      try { await navigator.share({ title: isStudent ? 'Student of the Week' : 'Contributor of the Month', text, url }); } catch { /* cancelled */ }
    } else if (platform === 'copy') {
      try {
        await navigator.clipboard.writeText(full);
        setAchCopied(true);
        setTimeout(() => setAchCopied(false), 2000);
      } catch { /* ignore */ }
    } else {
      const links = {
        whatsapp: `https://wa.me/?text=${encodeURIComponent(full)}`,
        twitter: `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`,
        telegram: `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`,
      };
      if (links[platform]) window.open(links[platform], '_blank', 'noopener,noreferrer');
    }
  };

  const openLeaderboard = () => setLeaderboardOpen(true);
  const closeLeaderboard = () => setLeaderboardOpen(false);

  useEffect(() => {
    refreshProgress();
    refreshBadges();
    refreshLeaderboard('global', 'weekly');
  }, [refreshProgress, refreshBadges, refreshLeaderboard]);

  useEffect(() => {
    let cancelled = false;
    let confettiTimer = null;
    Promise.all([
      api.gamification.getProgress().catch(() => null),
      api.gamification.getOverview().catch(() => null),
      api.gamification.getSpotlights().catch(() => null),
    ]).then(([prog, ov, spots]) => {
      if (cancelled) return;
      if (prog?.success) setStats(prog);
      if (ov?.success) setOverview(ov);
      if (spots?.success && user?.id) {
        const wins = [];
        if (spots.student?.user_id && String(spots.student.user_id) === String(user.id)) wins.push(spots.student);
        if (spots.contributor?.user_id && String(spots.contributor.user_id) === String(user.id)) wins.push(spots.contributor);
        setSpotlightWins(wins);
        if (wins.length > 0 && !pgConfettiShownRef.current) {
          pgConfettiShownRef.current = true;
          confettiTimer = window.setTimeout(() => { if (!cancelled) setPgConfettiActive(true); }, 600);
        }
      }
    }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; if (confettiTimer) window.clearTimeout(confettiTimer); };
  }, [user?.id]);

  const earnedMap = useMemo(() => {
    const map = {};
    earnedBadges.forEach((eb) => {
      const id = eb.badge_id != null ? String(eb.badge_id) : '';
      if (id) map[id] = eb.earned_at;
    });
    return map;
  }, [earnedBadges]);

  const progressBadges = useMemo(() => (Array.isArray(badges) ? badges : []), [badges]);

  const earnedBadgeCount = useMemo(
    () => progressBadges.filter((b) => earnedMap[String(b.id)] != null).length,
    [progressBadges, earnedMap],
  );

  const sortedBadges = useMemo(
    () => [...progressBadges].sort(compareBadgeProgression),
    [progressBadges],
  );

  const progressSnapshot = stats?.success ? stats : null;
  const displayXp = progressSnapshot != null
    ? (Number(progressSnapshot.xp ?? progressSnapshot.currentXP ?? 0) || 0)
    : xp;
  const displayLevel = progressSnapshot != null
    ? (Number(progressSnapshot.level ?? 1) || 1)
    : level;
  const displayStreak = progressSnapshot != null
    ? (Number(progressSnapshot.streak ?? 0) || 0)
    : streak;

  const levelProgressPct = Number(
    progressSnapshot?.progress_percentage ?? progressSnapshot?.progressPercentage ?? 0,
  ) || 0;
  const xpInCurrentLevel = Number(progressSnapshot?.xp_in_current_level ?? 0) || 0;
  const xpForNextLevel = Number(progressSnapshot?.xp_for_next_level ?? 0) || 0;
  const nextLevelThresholdXp = Number(progressSnapshot?.next_level_xp ?? 0) || 0;

  const totalLessons = stats?.total_lessons_completed ?? 0;
  const totalQuizzes = stats?.total_quizzes_completed ?? 0;
  const groupsJoined = overview?.groups_joined ?? 0;
  const networkActivenessScore = overview?.network_activeness_score ?? 0;
  const communityPosts = overview?.community_posts ?? 0;
  const communityReplies = overview?.community_replies ?? 0;
  const communityScore = overview?.community_engagement_score ?? 0;
  const filesViewed = overview?.files_viewed ?? 0;
  const filesDownloaded = overview?.files_downloaded ?? 0;

  const rankLabel = formatOrdinalRank(leaderboardRank);
  const rankSub = leaderboardRank != null
    ? 'Your position among all learners ranked by total stars (same order as the leaderboard).'
    : 'Earn stars from lessons and practice to appear on the leaderboard.';

  const levelRowReady = progressSnapshot != null || !gamLoading;
  const streakRowReady = progressSnapshot != null || !gamLoading;

  // The rank road: how far along the current rank, and stars still to go.
  const hasServerBand = xpForNextLevel > 0;
  const rankPct = Math.min(100, Math.max(0, Math.round(hasServerBand ? levelProgressPct : levelProgress(displayXp, displayLevel))));
  const starsToNext = hasServerBand
    ? Math.max(0, xpForNextLevel - xpInCurrentLevel)
    : Math.max(0, xpNextLevel(displayLevel) - displayXp);
  const atMaxRank = displayLevel >= RANK_NAMES.length - 1;
  const rankName = RANK_NAMES[displayLevel] || RANK_NAMES[1];
  const nextRankName = RANK_NAMES[displayLevel + 1] || rankName;
  const rankColor = RANK_COLORS[displayLevel] || RANK_COLORS[1];
  const nextStreakGoal = STREAK_GOALS.find((goal) => goal > displayStreak) ?? null;

  const cheer = displayStreak >= 3
    ? `You are on fire, ${firstName}!`
    : totalLessons > 0
      ? `Great work, ${firstName}!`
      : `Let’s get started, ${firstName}!`;

  return (
    <div className="learn-redesign pls-page pg-page pgx-page">
      <ConfettiOverlay active={pgConfettiActive} mode="fireworks" onDone={() => setPgConfettiActive(false)} />
      <div className={`pg-progress-layout ${leaderboardOpen ? 'pg-progress-layout--open' : ''}`}>
        <div className="pg-progress-main">
          {/* The Bee cheers the learner on, with their rank, stars and streak */}
          <section className="pgx-hero" aria-label="My progress">
            <span className="pgx-hero__bee" aria-hidden="true"><BeeAvatar size={92} mood="speaking" /></span>
            <div className="pgx-hero__copy">
              <p className="pgx-hero__cheer">{cheer}</p>
              <h1 className="pgx-hero__title">My Progress</h1>
              <ul className="pgx-hero__chips" aria-label="At a glance">
                <li className="pgx-chip" style={{ '--chip': rankColor }}><span aria-hidden="true">🏅</span>{rankName}</li>
                <li className="pgx-chip pgx-chip--stars"><span aria-hidden="true">⭐</span>{displayXp.toLocaleString()} {displayXp === 1 ? 'star' : 'stars'}</li>
                <li className="pgx-chip pgx-chip--streak"><span aria-hidden="true">🔥</span>{displayStreak} {displayStreak === 1 ? 'day' : 'days'} in a row</li>
              </ul>
            </div>
            <button
              type="button"
              className={`pgx-board${leaderboardOpen ? ' is-open' : ''}`}
              onClick={() => setLeaderboardOpen((open) => !open)}
              aria-expanded={leaderboardOpen}
              aria-controls="pg-leaderboard-drawer"
              title={rankSub}
            >
              <span className="pgx-board__cup" aria-hidden="true">🏆</span>
              <span className="pgx-board__copy">
                <span>Leaderboard</span>
                <strong>{rankLabel}</strong>
              </span>
            </button>
          </section>

          {/* Rank journey: every rank as a stepping stone */}
          <section className="pgx-card pgx-journey" aria-labelledby="pgx-journey-title">
            <div className="pgx-card__head">
              <h2 id="pgx-journey-title">My rank journey</h2>
              {levelRowReady && (
                <span className="pgx-card__note">
                  {atMaxRank ? 'You reached the top! 🎉' : `⭐ ${starsToNext.toLocaleString()} more ${starsToNext === 1 ? 'star' : 'stars'} to become ${articleFor(nextRankName)} ${nextRankName}!`}
                </span>
              )}
            </div>
            {!levelRowReady ? (
              <Sk w="100%" h="5.5rem" />
            ) : (
              <>
                <ol className="pgx-stones">
                  {RANK_NAMES.slice(1).map((name, index) => {
                    const rank = index + 1;
                    const state = rank < displayLevel ? 'done' : rank === displayLevel ? 'now' : 'soon';
                    return (
                      <li key={name} className={`pgx-stone is-${state}`} style={{ '--stone': RANK_COLORS[rank] }} aria-current={state === 'now' ? 'step' : undefined}>
                        <span className="pgx-stone__dot" aria-hidden="true">{state === 'done' ? '✓' : state === 'now' ? '★' : rank}</span>
                        <span className="pgx-stone__name">{name}</span>
                      </li>
                    );
                  })}
                </ol>
                {!atMaxRank && (
                  <div className="pgx-bar" role="progressbar" aria-valuenow={rankPct} aria-valuemin={0} aria-valuemax={100} aria-label={`On the way to ${nextRankName}: ${rankPct}%`}>
                    <span className="pgx-bar__fill" style={{ width: `${rankPct}%`, '--fill': rankColor }} />
                    <span className="pgx-bar__label">{rankName} → {nextRankName} · {rankPct}%</span>
                  </div>
                )}
              </>
            )}
          </section>

          {/* Streak */}
          <section className="pgx-card pgx-streak" aria-label="Learning streak">
            {!streakRowReady ? <Sk w="100%" h="4rem" /> : (
              <>
                <div className="pgx-streak__count">
                  <span className="pgx-streak__flame" aria-hidden="true">🔥</span>
                  <strong>{displayStreak}</strong>
                  <span>{displayStreak === 1 ? 'day' : 'days'} in a row</span>
                </div>
                <div className="pgx-streak__goal">
                  {nextStreakGoal ? (
                    <>
                      <ol className="pgx-flames" aria-hidden="true">
                        {Array.from({ length: Math.min(nextStreakGoal, 14) }, (_, i) => (
                          <li key={i} className={i < Math.round(displayStreak / nextStreakGoal * Math.min(nextStreakGoal, 14)) ? 'is-lit' : ''} />
                        ))}
                      </ol>
                      <span>{nextStreakGoal - displayStreak} more {nextStreakGoal - displayStreak === 1 ? 'day' : 'days'} to reach {nextStreakGoal} days!</span>
                    </>
                  ) : <span>Every streak goal reached. Amazing! 🌟</span>}
                  <small>Learn something every day to keep your fire going.</small>
                </div>
              </>
            )}
          </section>

          {/* My numbers */}
          <section className="pgx-numbers-section" aria-labelledby="pgx-numbers-title">
            <h2 id="pgx-numbers-title" className="pgx-title">My numbers</h2>
            {loading ? (
              <div className="pgx-numbers">{[1, 2, 3, 4].map((i) => <Sk key={i} w="100%" h="7.5rem" className="sk--tile" />)}</div>
            ) : (
              <ul className="pgx-numbers">
                <NumberSticker emoji="📚" value={totalLessons} label="lessons finished" tone="blue" />
                <NumberSticker emoji="✏️" value={totalQuizzes} label="practice sets done" tone="green" />
                <NumberSticker emoji="🏅" value={`${earnedBadgeCount}/${progressBadges.length || 0}`} label="badges won" tone="amber" />
                <NumberSticker emoji="🏆" value={rankLabel} label="on the leaderboard" tone="orange" onClick={openLeaderboard} />
                {FEATURE_FLAGS.studyGroups && <NumberSticker emoji="👥" value={groupsJoined} label="study groups" tone="blue" />}
                {FEATURE_FLAGS.community && <NumberSticker emoji="💬" value={communityPosts + communityReplies} label="posts and replies" tone="green" />}
              </ul>
            )}
            {!loading && (
              <details className="pgx-grownups">
                <summary>More numbers for grown-ups</summary>
                <dl>
                  <div><dt>Stars in this rank</dt><dd>{xpInCurrentLevel.toLocaleString()}{xpForNextLevel > 0 ? ` of ${xpForNextLevel.toLocaleString()}` : ''}</dd></div>
                  <div><dt>Total stars for the next rank</dt><dd>{nextLevelThresholdXp > 0 ? nextLevelThresholdXp.toLocaleString() : '—'}</dd></div>
                  <div><dt>Lessons and materials opened</dt><dd>{filesViewed.toLocaleString()}</dd></div>
                  <div><dt>Saved or downloaded</dt><dd>{filesDownloaded.toLocaleString()}</dd></div>
                  {FEATURE_FLAGS.studyGroups && <div><dt>Study group activity score</dt><dd>{networkActivenessScore.toLocaleString()}</dd></div>}
                  {FEATURE_FLAGS.community && <div><dt>Community score</dt><dd>{communityScore.toLocaleString()}</dd></div>}
                </dl>
              </details>
            )}
          </section>

      {/* Badges */}
      <section className="pg-section" aria-label="Badges">
        <div className="pg-section-title pgx-badges-head">
          <h2 className="pgx-title">My badges</h2>
          <span className="pg-badge-count">
            {earnedBadgeCount} of {progressBadges.length} won · tap one to see how to win it
          </span>
        </div>

        {gamLoading && progressBadges.length === 0 ? (
          <div className="pg-badge-grid">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="pg-shimmer pg-shimmer--badge" />
            ))}
          </div>
        ) : progressBadges.length === 0 ? (
          <div className="pg-empty">
            <FiAward className="pg-empty__icon" />
            <p>No badges available yet. Keep learning to unlock them!</p>
          </div>
        ) : (
          <div className="pg-badge-grid pgb-grid">
            {sortedBadges.map((badge) => (
              <BadgeItem
                key={badge.id}
                badge={badge}
                earned={earnedMap[String(badge.id)] != null}
                earnedAt={earnedMap[String(badge.id)]}
                progress={badgeProgress(parseBadgeCriteria(badge), { streak: displayStreak, level: displayLevel, lessons: totalLessons })}
                onOpenDetails={setBadgeDetail}
              />
            ))}
          </div>
        )}
      </section>

      {/* Spotlight Achievements — shown only to the current winner */}
      {spotlightWins.length > 0 ? (
        <section className="pg-section pg-achievement-section" aria-label="Achievements">
          <div className="pg-section-title">
            <h2>Achievements</h2>
          </div>
          <div className="pg-achievement-list">
            {spotlightWins.map((award) => {
              const isStudent = award.award_type === 'student';
              return (
                <div key={award.award_id} className={`pg-achievement-card pg-achievement-card--${award.award_type}`}>
                  {/* Decorative background layers */}
                  <div className="pg-achievement-card__bg" aria-hidden="true" />
                  <div className="pg-achievement-card__shimmer" aria-hidden="true" />
                  <div className="pg-achievement-card__stars" aria-hidden="true">
                    <span className="pg-achievement-star">★</span>
                    <span className="pg-achievement-star">✦</span>
                    <span className="pg-achievement-star">★</span>
                    <span className="pg-achievement-star">✦</span>
                    <span className="pg-achievement-star">★</span>
                    <span className="pg-achievement-star">✦</span>
                  </div>

                  {/* Top ribbon */}
                  <div className="pg-achievement-card__ribbon" aria-hidden="true">
                    <span className="pg-achievement-card__ribbon-star">★</span>
                    <span className="pg-achievement-card__ribbon-text">{award.badge_label}</span>
                    <span className="pg-achievement-card__ribbon-star">★</span>
                  </div>

                  {/* Main content row */}
                  <div className="pg-achievement-card__inner">
                    {/* Medallion */}
                    <div className="pg-achievement-card__medallion">
                      <div className="pg-achievement-card__medallion-ring" />
                      <div className="pg-achievement-card__medallion-icon" role="img" aria-label={isStudent ? 'Trophy' : 'Star'}>
                        {isStudent ? '🏆' : '⭐'}
                      </div>
                    </div>

                    {/* Text body */}
                    <div className="pg-achievement-card__body">
                      <p className="pg-achievement-card__crown">🎉 Congratulations — you won!</p>
                      <h3 className="pg-achievement-card__title">
                        {isStudent ? 'Student of the Week' : 'Contributor of the Month'}
                      </h3>
                      <p className="pg-achievement-card__desc">
                        {isStudent
                          ? 'You finished 1st on the weekly stars leaderboard.'
                          : 'You led contributor impact this month.'}
                      </p>
                      {award.rank_of > 0 ? (
                        <p className="pg-achievement-card__rank">
                          1st of {Number(award.rank_of).toLocaleString()} {isStudent ? 'students' : 'contributors'}
                        </p>
                      ) : null}

                      {/* Stats row */}
                      <div className="pg-achievement-card__stats">
                        {award.achievement_label ? (
                          <div className="pg-achievement-card__score-wrap">
                            <span className="pg-achievement-card__score-value">{award.achievement_label}</span>
                            <span className="pg-achievement-card__score-label">
                              {isStudent ? 'weekly stars' : 'contributor score'}
                            </span>
                          </div>
                        ) : null}
                        <span className="pg-achievement-card__period">
                          {isStudent ? 'This Week' : 'This Month'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Share sheet */}
                  {achShareAward?.award_id === award.award_id ? (
                    <div className="pg-achievement-card__share-sheet">
                      <div className="pg-achievement-card__share-header">
                        <span>Share your achievement</span>
                        <button
                          type="button"
                          className="pg-achievement-card__share-close"
                          onClick={() => setAchShareAward(null)}
                          aria-label="Close share panel"
                        >
                          <FiX />
                        </button>
                      </div>
                      <div className="pg-achievement-card__share-targets">
                        {FEATURE_FLAGS.studyGroups && (
                          <button
                            type="button"
                            className="pg-achievement-card__share-target"
                            onClick={() => { setAchSgOpen(true); setAchShareAward(null); }}
                          >
                            <FiUsers aria-hidden />
                            <span>Study Group</span>
                          </button>
                        )}
                        {FEATURE_FLAGS.community && (
                          <button
                            type="button"
                            className="pg-achievement-card__share-target"
                            onClick={() => { setAchCmOpen(true); setAchShareAward(null); }}
                          >
                            <FiGlobe aria-hidden />
                            <span>Community</span>
                          </button>
                        )}
                        <button
                          type="button"
                          className="pg-achievement-card__share-target pg-achievement-card__share-target--wa"
                          onClick={() => handleAchSocialShare(award, 'whatsapp')}
                        >
                          <FaWhatsapp aria-hidden />
                          <span>WhatsApp</span>
                        </button>
                        <button
                          type="button"
                          className="pg-achievement-card__share-target pg-achievement-card__share-target--x"
                          onClick={() => handleAchSocialShare(award, 'twitter')}
                        >
                          <FaXTwitter aria-hidden />
                          <span>X</span>
                        </button>
                        <button
                          type="button"
                          className="pg-achievement-card__share-target pg-achievement-card__share-target--tg"
                          onClick={() => handleAchSocialShare(award, 'telegram')}
                        >
                          <FaTelegram aria-hidden />
                          <span>Telegram</span>
                        </button>
                        {typeof navigator !== 'undefined' && navigator.share ? (
                          <button
                            type="button"
                            className="pg-achievement-card__share-target"
                            onClick={() => handleAchSocialShare(award, 'native')}
                          >
                            <FiShare2 aria-hidden />
                            <span>Share</span>
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className="pg-achievement-card__share-target"
                          onClick={() => handleAchSocialShare(award, 'copy')}
                        >
                          {achCopied ? <FiCheck aria-hidden /> : <FiClipboard aria-hidden />}
                          <span>{achCopied ? 'Copied!' : 'Copy link'}</span>
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {/* Share trigger button */}
                  <button
                    type="button"
                    className="pg-achievement-card__share-btn"
                    onClick={() => setAchShareAward(achShareAward?.award_id === award.award_id ? null : award)}
                    aria-expanded={achShareAward?.award_id === award.award_id}
                    aria-label="Share this achievement"
                  >
                    <FiShare2 aria-hidden />
                    Share your achievement
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

          <section className="pg-contribution-appeal-section" aria-label="Support Learnda">
            <ContributionAppeal showPlansCta />
          </section>

        </div>

        {leaderboardOpen ? (
          <button
            type="button"
            className="pg-lb-backdrop"
            aria-label="Close leaderboard"
            onClick={closeLeaderboard}
          />
        ) : null}

        <div className="pg-lb-drawer-wrap">
          <aside
            id="pg-leaderboard-drawer"
            className="pg-lb-drawer"
            aria-hidden={!leaderboardOpen}
          >
            <ProgressLeaderboardDrawer
              open={leaderboardOpen}
              onClose={closeLeaderboard}
              userId={user?.id}
            />
          </aside>
        </div>
      </div>

      <BadgeDetailModal
        detail={badgeDetail}
        displayName={badgeDisplayName}
        onClose={() => setBadgeDetail(null)}
      />

      <ShareToStudyGroupModal
        open={achSgOpen}
        onClose={() => setAchSgOpen(false)}
        sharePayload={achSharePayload}
      />
      <ShareToCommunityModal
        open={achCmOpen}
        onClose={() => setAchCmOpen(false)}
        sharePayload={achSharePayload}
      />
    </div>
  );
}
