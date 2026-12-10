// services/bee/beeAssistant.js
//
// The Bee: a Claude-powered companion that streams its reply and can call a
// few Learnda tools (find lessons, read the learner's progress, open a page).
// Page navigation happens in the browser, so open_page only records an action
// that the route forwards to the client when the reply is written.
const Anthropic = require('@anthropic-ai/sdk');
const { Op } = require('sequelize');
const models = require('../../models');
const logger = require('../../config/logger');
const { SYSTEM_PROMPT } = require('./beePrompt');
const { resolvePlacement } = require('../subjectAccessService');
const { getClassLevel, normalizeClassLevelCode } = require('../../config/educationStructure');

const MODEL = process.env.BEE_MODEL || 'claude-opus-5-5';
const MAX_TOOL_ROUNDS = 4;

let client;
const getClient = () => {
  if (!client) {
    const Client = Anthropic.default || Anthropic;
    client = new Client(); // reads ANTHROPIC_API_KEY
  }
  return client;
};

const isConfigured = () => Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);

// ---------------------------------------------------------------- tools

const TOOLS = [
  {
    name: 'search_lessons',
    description: 'Search published Learnda lessons by topic or title. Returns up to 8 lessons with their subject, class and the path that opens them. Use it before recommending or opening any lesson.',
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Topic or words from the lesson title, e.g. "fractions" or "water cycle".' },
        class_level: { type: 'string', description: 'Optional class code to limit results: KG1, KG2, B1-B6, JHS1-JHS3.' },
      },
      required: ['query'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_learner_snapshot',
    description: "The learner's name, class, streak, XP and lessons completed. Returns signed_in: false for guests.",
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'open_page',
    description: 'Open a Learnda page for the learner. The page opens once your reply finishes. Use only paths from the site map or a lesson path from search_lessons.',
    input_schema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'An app path starting with "/", e.g. "/practice" or "/learn/lesson/<id>".' },
        label: { type: 'string', description: 'Short name of the page for the button, e.g. "Practice" or the lesson title.' },
      },
      required: ['path', 'label'],
      additionalProperties: false,
    },
  },
];

// Paths the Bee may open. Anything else is refused, so a confused or steered
// model cannot send a child to an arbitrary URL.
const ALLOWED_PATHS = [
  /^\/$/,
  /^\/learn(\/[a-z0-9-]+)?(\?class=[A-Z0-9]+)?$/,
  /^\/learn\/lesson\/[A-Za-z0-9-]+$/,
  /^\/practice(\/[a-z0-9-]+)?$/,
  /^\/arena$/,
  /^\/resources(\/[a-z0-9-]+)?$/,
  /^\/(groups|progress|my-space|notifications|user-manual|seven-day-streak|invite-friends|contact|report|child-safety|privacy|terms|login|register|about|features|blog)$/,
  /^\/settings\/(profile|preferences)$/,
];
const isAllowedPath = (value) => typeof value === 'string' && value.length <= 200 && ALLOWED_PATHS.some((re) => re.test(value));

async function searchLessons({ query, class_level: classLevel }) {
  const words = String(query || '').trim().slice(0, 100);
  if (!words) return { lessons: [] };
  const like = { [Op.iLike]: `%${words.replace(/[%_\\]/g, (c) => `\\${c}`)}%` };
  const where = {
    status: 'published',
    [Op.or]: [{ title: like }, { description: like }, { tags: { [Op.contains]: [words.toLowerCase()] } }],
  };
  const code = normalizeClassLevelCode(classLevel);
  if (code) where.class_level_code = code;

  const lessons = await models.Lesson.findAll({
    where,
    attributes: ['id', 'title', 'class_level_code', 'lesson_number', 'learning_unit_id', 'description'],
    order: [['class_level_code', 'ASC'], ['lesson_number', 'ASC']],
    limit: 8,
  });
  const unitIds = [...new Set(lessons.map((l) => l.learning_unit_id).filter(Boolean))];
  const units = unitIds.length
    ? await models.LearningUnit.findAll({ where: { id: unitIds }, attributes: ['id', 'name', 'slug'] })
    : [];
  const unitById = new Map(units.map((u) => [u.id, u]));

  return {
    lessons: lessons.map((l) => ({
      title: l.title,
      subject: unitById.get(l.learning_unit_id)?.name || null,
      class: getClassLevel(l.class_level_code)?.label || l.class_level_code,
      summary: (l.description || '').slice(0, 160),
      path: `/learn/lesson/${l.id}`,
    })),
  };
}

async function learnerSnapshot(user) {
  if (!user?.id) return { signed_in: false };
  const [profile, progress] = await Promise.all([
    models.AcademicProfile.findOne({ where: { user_id: user.id } }),
    models.UserProgress.findOne({ where: { user_id: user.id } }),
  ]);
  const placement = resolvePlacement(profile);
  return {
    signed_in: true,
    first_name: String(user.full_name || '').split(' ')[0] || null,
    class: placement ? getClassLevel(placement.classLevel)?.label || placement.classLevel : null,
    class_code: placement?.classLevel || null,
    streak_days: progress?.streak ?? 0,
    xp: progress?.xp ?? 0,
    level: progress?.level ?? 1,
    lessons_completed: progress?.total_lessons_completed ?? 0,
    quizzes_completed: progress?.total_quizzes_completed ?? 0,
  };
}

async function runTool(block, { user, actions }) {
  const input = block.input && typeof block.input === 'object' ? block.input : {};
  switch (block.name) {
    case 'search_lessons':
      return searchLessons(input);
    case 'get_learner_snapshot':
      return learnerSnapshot(user);
    case 'open_page': {
      if (!isAllowedPath(input.path)) {
        return { error: 'That path is not a Learnda page you can open. Use the site map or search_lessons.' };
      }
      actions.push({ type: 'navigate', path: input.path, label: String(input.label || 'Open').slice(0, 80) });
      return { ok: true, note: 'The page will open when your reply finishes.' };
    }
    default:
      return { error: `Unknown tool ${block.name}` };
  }
}

// ---------------------------------------------------------------- context

const clip = (value, max) => String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);

/** Describes the learner's screen for the model. All fields come from the client and are capped. */
function describePage(context = {}) {
  const lines = [];
  if (context.path) lines.push(`Path: ${clip(context.path, 200)}`);
  if (context.title) lines.push(`Page: ${clip(context.title, 200)}`);
  if (context.subject) lines.push(`Subject: ${clip(context.subject, 100)}`);
  if (context.classLevel) lines.push(`Class: ${clip(context.classLevel, 20)}`);
  if (context.lessonTitle) lines.push(`Lesson: ${clip(context.lessonTitle, 200)}`);
  if (context.stepKind) lines.push(`Step type: ${clip(context.stepKind, 30)}`);
  if (context.assessment) lines.push('The learner is answering a question right now. Guide, do not give the answer.');
  if (context.stepText) lines.push(`On screen:\n${clip(context.stepText, 3000)}`);
  return lines.join('\n');
}

/** Turns the client's chat history into API messages. Only text survives. */
function buildMessages(history, context) {
  const turns = (Array.isArray(history) ? history : [])
    .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .slice(-16)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));
  while (turns.length && turns[0].role !== 'user') turns.shift();
  const last = turns[turns.length - 1];
  if (!last || last.role !== 'user') return null;

  const page = describePage(context);
  if (page) {
    last.content = [
      { type: 'text', text: `<page_context>\n${page}\n</page_context>` },
      { type: 'text', text: last.content },
    ];
  }
  return turns;
}

// ---------------------------------------------------------------- chat

/**
 * Streams one Bee reply. `emit` receives {type:'text', text} deltas; the
 * resolved value carries the navigation actions to run afterwards.
 */
async function chat({ history, context, user, emit, signal }) {
  const messages = buildMessages(history, context);
  if (!messages) {
    const error = new Error('Send a message for Learnda Bee.');
    error.status = 400;
    throw error;
  }

  const actions = [];
  const useFallbacks = process.env.BEE_REFUSAL_FALLBACK !== 'off';

  for (let round = 0; round <= MAX_TOOL_ROUNDS; round += 1) {
    const params = {
      model: MODEL,
      max_tokens: 16000,
      system: SYSTEM_PROMPT,
      tools: TOOLS,
      // Chat replies are short; low effort keeps the Bee quick to answer.
      output_config: { effort: 'low' },
      cache_control: { type: 'ephemeral' },
      messages,
      // On the last round, answer with what we have instead of calling more tools.
      ...(round === MAX_TOOL_ROUNDS ? { tool_choice: { type: 'none' } } : {}),
    };
    const stream = useFallbacks
      ? getClient().beta.messages.stream({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }, { signal })
      : getClient().messages.stream(params, { signal });

    stream.on('text', (delta) => emit({ type: 'text', text: delta }));
    const message = await stream.finalMessage();

    if (message.stop_reason === 'refusal') {
      emit({ type: 'text', text: "Let's keep to learning. What would you like help with in your lessons?" });
      break;
    }
    if (message.stop_reason !== 'tool_use') break;

    // Keep the assistant turn exactly as returned (thinking blocks included).
    messages.push({ role: 'assistant', content: message.content });
    const toolUses = message.content.filter((b) => b.type === 'tool_use');
    const results = await Promise.all(toolUses.map(async (block) => {
      try {
        const output = await runTool(block, { user, actions });
        return { type: 'tool_result', tool_use_id: block.id, content: JSON.stringify(output) };
      } catch (error) {
        logger.error(`Bee tool ${block.name} failed:`, error);
        return { type: 'tool_result', tool_use_id: block.id, content: 'The tool failed. Carry on without it.', is_error: true };
      }
    }));
    messages.push({ role: 'user', content: results });
    // Separate the text before and after the tool calls.
    emit({ type: 'text', text: ' ' });
  }

  return { actions };
}

module.exports = { chat, isConfigured, isAllowedPath, buildMessages, MODEL };
