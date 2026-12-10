/**
 * Repairs profile photo links saved with R2's private endpoint address
 * (https://<account>.r2.cloudflarestorage.com/<bucket>/uploads/<name>).
 * Browsers cannot load those without credentials, so the photos showed as
 * initials. Each one is rewritten to the address that works:
 *   - $R2_PUBLIC_URL/uploads/<name> when a public bucket URL is set, or
 *   - /uploads/<name>, which the backend streams from R2 (see app.js).
 *
 * Covers users.avatar_url and photos on unfinished registrations
 * (registration_sessions.metadata.avatar_url).
 *
 * Dry run by default: it lists what it would change and checks each photo
 * still exists in R2. Nothing is written without --apply.
 *
 *   node src/scripts/repair_avatar_urls.js           # report only
 *   node src/scripts/repair_avatar_urls.js --apply   # write the fixes
 */
const PRIVATE_R2_HOST = /(^|\.)r2\.cloudflarestorage\.com$/i;
const SAFE_NAME = /^[A-Za-z0-9._-]+$/;

/**
 * The working URL for a saved photo URL, or null if it does not need fixing.
 * `endpoint` is R2_ENDPOINT (a custom endpoint also counts as private).
 */
function repairedAvatarUrl(url, { publicBase = '', endpoint = '' } = {}) {
  if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return null;
  let parsed;
  try { parsed = new URL(url); } catch { return null; }

  let endpointHost = '';
  try { endpointHost = endpoint ? new URL(endpoint).host.toLowerCase() : ''; } catch { endpointHost = ''; }
  const isPrivate = PRIVATE_R2_HOST.test(parsed.hostname) || (endpointHost && parsed.host.toLowerCase() === endpointHost);
  if (!isPrivate) return null;

  // Path style: /<bucket>/uploads/<name>; virtual-hosted style: /uploads/<name>.
  const match = decodeURIComponent(parsed.pathname).match(/\/uploads\/([^/]+)$/);
  if (!match || !SAFE_NAME.test(match[1])) return null;

  const base = String(publicBase || '').replace(/\/$/, '');
  return base ? `${base}/uploads/${match[1]}` : `/uploads/${match[1]}`;
}

async function objectExists(r2Client, name) {
  if (!r2Client) return null; // cannot tell
  const { HeadObjectCommand } = require('@aws-sdk/client-s3');
  try {
    await r2Client.send(new HeadObjectCommand({ Bucket: process.env.R2_BUCKET, Key: `uploads/${name}` }));
    return true;
  } catch (error) {
    const status = error?.$metadata?.httpStatusCode;
    if (status === 404 || error?.name === 'NotFound' || error?.name === 'NoSuchKey') return false;
    throw error;
  }
}

async function main() {
  require('../config/loadEnv').loadEnv();
  const { Client } = require('pg');
  const apply = process.argv.includes('--apply');
  const options = { publicBase: process.env.R2_PUBLIC_URL, endpoint: process.env.R2_ENDPOINT };

  let r2Client = null;
  try { ({ r2Client } = require('../config/upload')); } catch { r2Client = null; }

  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL is not set.');
    process.exit(1);
  }
  const client = new Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
  await client.connect();

  const candidates = [];
  const users = await client.query(
    "SELECT id, avatar_url FROM users WHERE avatar_url ILIKE 'http%' AND avatar_url ILIKE '%/uploads/%'"
  );
  for (const row of users.rows) {
    const next = repairedAvatarUrl(row.avatar_url, options);
    if (next) candidates.push({ table: 'users', id: row.id, from: row.avatar_url, to: next });
  }

  const hasSessions = await client.query("SELECT to_regclass('public.registration_sessions') AS t");
  if (hasSessions.rows[0]?.t) {
    const sessions = await client.query(
      "SELECT id, metadata->>'avatar_url' AS avatar_url FROM registration_sessions WHERE metadata->>'avatar_url' ILIKE 'http%'"
    );
    for (const row of sessions.rows) {
      const next = repairedAvatarUrl(row.avatar_url, options);
      if (next) candidates.push({ table: 'registration_sessions', id: row.id, from: row.avatar_url, to: next });
    }
  }

  console.log(`Found ${candidates.length} photo link(s) to repair${apply ? '' : ' (dry run: add --apply to write)'}.`);
  console.log(options.publicBase ? `New links use ${options.publicBase}/uploads/...` : 'New links use /uploads/... served by the backend from R2.');

  let fixed = 0;
  let missing = 0;
  for (const item of candidates) {
    const name = item.to.split('/uploads/')[1];
    const exists = await objectExists(r2Client, name);
    const note = exists === false ? '  [not found in R2: left as is]' : exists === null ? '  [R2 not configured here: not checked]' : '';
    console.log(`${item.table} ${item.id}\n  ${item.from}\n  -> ${item.to}${note}`);
    if (exists === false) { missing += 1; continue; }
    if (!apply) continue;
    if (item.table === 'users') {
      await client.query('UPDATE users SET avatar_url = $1 WHERE id = $2 AND avatar_url = $3', [item.to, item.id, item.from]);
    } else {
      await client.query(
        "UPDATE registration_sessions SET metadata = jsonb_set(metadata, '{avatar_url}', to_jsonb($1::text)) WHERE id = $2",
        [item.to, item.id]
      );
    }
    fixed += 1;
  }

  console.log(apply
    ? `Done: ${fixed} repaired, ${missing} skipped because the photo is gone from R2.`
    : `Dry run: ${candidates.length - missing} would be repaired, ${missing} would be skipped. Run again with --apply.`);
  await client.end();
}

if (require.main === module) {
  main().catch((error) => {
    console.error('Repair failed:', error.message);
    process.exit(1);
  });
}

module.exports = { repairedAvatarUrl };
