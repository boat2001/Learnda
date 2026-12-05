'use strict';
/**
 * Generates original lessons, practice sets and Arena items for topics in
 * curriculum/topic-map.json, grounded in the official documents downloaded by
 * collect_k12_sources.js. Drafts go to backend/content-drafts/k12/ for review
 * and import; nothing is written to the database here.
 *
 *   node src/scripts/generate_k12_content.js plan  --class=JHS1 --subject=mathematics [--limit=5]
 *   node src/scripts/generate_k12_content.js run   --class=JHS1 --subject=mathematics --limit=3
 *   node src/scripts/generate_k12_content.js batch-submit --level=JHS
 *   node src/scripts/generate_k12_content.js batch-collect --batch=<id>
 *
 * Filters: --level=JHS --class=JHS1 --subject=mathematics --topic=<topic id> --limit=N
 * Options: --model=<id> (default K12_CONTENT_MODEL or claude-opus-5-5)
 *          --effort=low|medium|high (default medium) --force --include-ghanaian
 *
 * `plan` makes no API calls: it writes the request packets and estimates cost.
 * Ghanaian-language subjects are skipped unless asked for: their lessons need
 * a named language and its orthography (see topic-map limitations).
 */
const fs = require('fs');
const path = require('path');
const { SCHOOL_SCHEMA, KG_SCHEMA } = require('./k12_content/schema');
const { SYSTEM, userPrompt } = require('./k12_content/prompt');
const { groundTopic } = require('./k12_content/grounding');
const { validateGenerated } = require('./k12_content/validate');

const BACKEND_ROOT = path.resolve(__dirname, '../..');
const TOPIC_MAP = path.resolve(BACKEND_ROOT, '../curriculum/topic-map.json');
const OUT_ROOT = path.join(BACKEND_ROOT, 'content-drafts', 'k12');
const DEFAULT_MODEL = 'claude-opus-5-5';
// Planning estimates (tokens). Output includes adaptive thinking at medium effort.
const ESTIMATE = { schoolOutput: 9000, kgOutput: 4000, charsPerToken: 3.6 };
const PRICES = { 'claude-opus-5-5': [4, 20], 'claude-sonnet-5-5': [2, 10], 'claude-haiku-5-5': [0.1, 0.5] }; // $ per MTok in/out

function loadEnv() {
  for (const name of ['.env', '.env.development.local', '.env.local', '.env.development']) {
    const envPath = path.join(BACKEND_ROOT, name);
    if (fs.existsSync(envPath)) require('dotenv').config({ path: envPath });
  }
}

function parseArgs(argv) {
  const args = { command: argv[0], effort: 'medium', force: false, includeGhanaian: false };
  for (const arg of argv.slice(1)) {
    const [key, value] = arg.replace(/^--/, '').split('=');
    if (key === 'force') args.force = true;
    else if (key === 'include-ghanaian') args.includeGhanaian = true;
    else args[key.replace(/-(\w)/g, (_, c) => c.toUpperCase())] = value;
  }
  args.model = args.model || process.env.K12_CONTENT_MODEL || DEFAULT_MODEL;
  args.limit = args.limit ? Number(args.limit) : Infinity;
  return args;
}

function selectTopics(args) {
  const map = JSON.parse(fs.readFileSync(TOPIC_MAP, 'utf8'));
  const selected = [];
  for (const offering of map.offerings) {
    // Only topics aligned to official standards have the indicators to teach.
    if (offering.sequence_status === 'proposed') continue;
    if (args.level && offering.level_group !== args.level.toUpperCase()) continue;
    if (args.class && offering.class_level_code !== args.class.toUpperCase()) continue;
    if (args.subject && offering.subject_slug !== args.subject) continue;
    if (!args.includeGhanaian && /^ghanaian_language/.test(offering.subject_slug)) continue;
    for (const topic of offering.topics) {
      if (args.topic && topic.id !== args.topic) continue;
      selected.push({ topic, offering });
      if (selected.length >= args.limit) return selected;
    }
  }
  return selected;
}

const draftPath = ({ topic, offering }) => path.join(OUT_ROOT, offering.level_group, offering.subject_slug, offering.class_level_code, `${topic.id}.json`);

function requestParams({ topic, offering }, grounding, args) {
  const kg = offering.level_group === 'KINDERGARTEN';
  return {
    model: args.model,
    max_tokens: 32000,
    // Identical for every request, so it is served from cache after the first.
    system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content: userPrompt(topic, offering, grounding) }],
    output_config: { effort: args.effort, format: { type: 'json_schema', schema: kg ? KG_SCHEMA : SCHOOL_SCHEMA } },
  };
}

function writeDraft(item, grounding, generated, meta) {
  const { errors, copied } = validateGenerated(generated, item.topic, item.offering, grounding);
  const file = draftPath(item);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const { offering, topic } = item;
  const draft = {
    schema_version: 1,
    kind: offering.level_group === 'KINDERGARTEN' ? 'kg_lesson' : 'topic_bundle',
    topic_id: topic.id,
    context: {
      level_group: offering.level_group,
      class_level_code: offering.class_level_code,
      subject_slug: offering.subject_slug,
      subject_name: offering.subject_name,
      learning_unit_key: offering.learning_unit_key,
      term: offering.term,
      topic_title: topic.title,
      content_standard_code: topic.content_standard_code,
      indicator_codes: topic.indicator_codes,
      variant: topic.variant || null,
    },
    status: errors.length || copied.length ? 'needs_review' : 'draft',
    validation: { errors, copied_runs: copied },
    grounding_sources: [grounding.curriculum, ...grounding.passages].filter(Boolean).map((g) => ({ title: g.title, url: g.url })),
    generation: { ...meta, generated_at: new Date().toISOString() },
    generated,
  };
  fs.writeFileSync(file, `${JSON.stringify(draft, null, 2)}\n`);
  return draft;
}

function parseResponse(message) {
  if (message.stop_reason === 'refusal') throw new Error(`refused (${message.stop_details?.category || 'no category'})`);
  if (message.stop_reason === 'max_tokens') throw new Error('hit max_tokens; output incomplete');
  const text = message.content.find((block) => block.type === 'text')?.text;
  if (!text) throw new Error('no text block in response');
  return JSON.parse(text);
}

async function cmdPlan(items, args) {
  const [inPrice, outPrice] = PRICES[args.model] || PRICES[DEFAULT_MODEL];
  let inputTokens = 0;
  let outputTokens = 0;
  const packetDir = path.join(OUT_ROOT, '_packets');
  fs.mkdirSync(packetDir, { recursive: true });
  let noGrounding = 0;
  for (const item of items) {
    const grounding = groundTopic(item.topic, item.offering);
    if (!grounding.curriculum && !grounding.passages.length) noGrounding += 1;
    const params = requestParams(item, grounding, args);
    inputTokens += params.messages[0].content.length / ESTIMATE.charsPerToken;
    outputTokens += item.offering.level_group === 'KINDERGARTEN' ? ESTIMATE.kgOutput : ESTIMATE.schoolOutput;
    fs.writeFileSync(path.join(packetDir, `${item.topic.id}.json`), JSON.stringify({ ...params, system: '(SYSTEM prompt, cached)' }, null, 2));
  }
  const systemTokens = SYSTEM.length / ESTIMATE.charsPerToken;
  const cost = (inputTokens * inPrice + outputTokens * outPrice + systemTokens * inPrice) / 1e6;
  console.log(`${items.length} topics; model ${args.model}, effort ${args.effort}`);
  console.log(`~${Math.round(inputTokens / 1000)}K input tokens, ~${Math.round(outputTokens / 1000)}K output tokens (estimate)`);
  console.log(`~$${cost.toFixed(2)} one request at a time; ~$${(cost / 2).toFixed(2)} via the Batches API`);
  if (noGrounding) console.log(`${noGrounding} topics have no grounding excerpts (curriculum statements only).`);
  console.log(`Request packets: ${path.relative(BACKEND_ROOT, packetDir)}`);
}

function client() {
  const Anthropic = require('@anthropic-ai/sdk');
  return new Anthropic();
}

async function cmdRun(items, args) {
  const api = client();
  let done = 0;
  for (const item of items) {
    if (!args.force && fs.existsSync(draftPath(item))) continue;
    const grounding = groundTopic(item.topic, item.offering);
    try {
      const message = await api.messages.stream(requestParams(item, grounding, args)).finalMessage();
      const generated = parseResponse(message);
      const draft = writeDraft(item, grounding, generated, { model: args.model, effort: args.effort, usage: message.usage, mode: 'single' });
      done += 1;
      console.log(`[${done}/${items.length}] ${draft.status.padEnd(12)} ${item.topic.id}${draft.validation.errors.length ? ` (${draft.validation.errors.length} issues)` : ''}`);
    } catch (error) {
      console.error(`  failed ${item.topic.id}: ${error.message}`);
    }
  }
}

async function cmdBatchSubmit(items, args) {
  const requests = [];
  const topics = {};
  for (const item of items) {
    if (!args.force && fs.existsSync(draftPath(item))) continue;
    const grounding = groundTopic(item.topic, item.offering);
    requests.push({ custom_id: item.topic.id, params: requestParams(item, grounding, args) });
    topics[item.topic.id] = { level: item.offering.level_group, class: item.offering.class_level_code, subject: item.offering.subject_slug };
  }
  if (!requests.length) { console.log('Nothing to submit.'); return; }
  const batch = await client().messages.batches.create({ requests });
  const record = path.join(OUT_ROOT, '_batches', `${batch.id}.json`);
  fs.mkdirSync(path.dirname(record), { recursive: true });
  fs.writeFileSync(record, JSON.stringify({ id: batch.id, model: args.model, effort: args.effort, submitted_at: new Date().toISOString(), topics }, null, 2));
  console.log(`Submitted batch ${batch.id} with ${requests.length} topics. Collect with: batch-collect --batch=${batch.id}`);
}

async function cmdBatchCollect(args) {
  const record = JSON.parse(fs.readFileSync(path.join(OUT_ROOT, '_batches', `${args.batch}.json`), 'utf8'));
  const api = client();
  const batch = await api.messages.batches.retrieve(args.batch);
  if (batch.processing_status !== 'ended') {
    console.log(`Batch ${args.batch} is ${batch.processing_status}:`, batch.request_counts);
    return;
  }
  const map = JSON.parse(fs.readFileSync(TOPIC_MAP, 'utf8'));
  const byId = new Map(map.offerings.flatMap((offering) => offering.topics.map((topic) => [topic.id, { topic, offering }])));
  const tally = {};
  // Results arrive in any order; key by custom_id.
  for await (const result of await api.messages.batches.results(args.batch)) {
    const item = byId.get(result.custom_id);
    let status = result.result.type;
    if (item && status === 'succeeded') {
      try {
        const grounding = groundTopic(item.topic, item.offering);
        const generated = parseResponse(result.result.message);
        status = writeDraft(item, grounding, generated, { model: record.model, effort: record.effort, usage: result.result.message.usage, mode: 'batch', batch_id: args.batch }).status;
      } catch (error) {
        status = `invalid (${error.message})`;
      }
    }
    tally[status] = (tally[status] || 0) + 1;
  }
  console.log(`Batch ${args.batch}:`, tally);
}

// Validates and files content written outside the API (e.g. in a Claude Code
// session) exactly as API output would be: --topic=<id> --file=<generated.json>
function cmdIngest(args) {
  const [item] = selectTopics({ ...args, limit: 1, includeGhanaian: true });
  if (!item) throw new Error(`Unknown topic ${args.topic}`);
  const generated = JSON.parse(fs.readFileSync(args.file, 'utf8'));
  const draft = writeDraft(item, groundTopic(item.topic, item.offering), generated, { model: args.author || 'claude-code-session', mode: 'in_session' });
  console.log(`${draft.status} ${item.topic.id}`);
  [...draft.validation.errors, ...draft.validation.copied_runs.map((run) => `copied: "${run}"`)].forEach((e) => console.log(`  - ${e}`));
}

// Adds (or replaces) only the Arena items of an existing draft, keeping its
// lesson and practice: --topic=<id> --file=<{"arena": [...]}>. Used for the
// Kindergarten tournament, whose drafts were written before KG had an Arena.
function cmdIngestArena(args) {
  const [item] = selectTopics({ ...args, limit: 1, includeGhanaian: true });
  if (!item) throw new Error(`Unknown topic ${args.topic}`);
  const file = draftPath(item);
  if (!fs.existsSync(file)) throw new Error(`No draft for ${args.topic} yet; ingest the topic first.`);
  const existing = JSON.parse(fs.readFileSync(file, 'utf8'));
  const { arena } = JSON.parse(fs.readFileSync(args.file, 'utf8'));
  if (!Array.isArray(arena)) throw new Error('The file must be {"arena": [...]}.');
  const generated = { ...existing.generated, arena };
  const draft = writeDraft(item, groundTopic(item.topic, item.offering), generated, {
    ...(existing.generation || {}),
    model: args.author || existing.generation?.model || 'claude-code-session',
    mode: 'in_session',
  });
  console.log(`${draft.status} ${item.topic.id} (arena: ${arena.length})`);
  [...draft.validation.errors, ...draft.validation.copied_runs.map((run) => `copied: "${run}"`)].forEach((e) => console.log(`  - ${e}`));
}

async function main() {
  loadEnv();
  const args = parseArgs(process.argv.slice(2));
  if (args.command === 'batch-collect') return cmdBatchCollect(args);
  if (args.command === 'ingest') return cmdIngest(args);
  if (args.command === 'ingest-arena') return cmdIngestArena(args);
  const items = selectTopics(args);
  if (!items.length) throw new Error('No topics match the filters.');
  if (args.command === 'plan') return cmdPlan(items, args);
  if (args.command === 'run') return cmdRun(items, args);
  if (args.command === 'batch-submit') return cmdBatchSubmit(items, args);
  throw new Error(`Unknown command "${args.command}" (plan | run | batch-submit | batch-collect)`);
}

main().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
