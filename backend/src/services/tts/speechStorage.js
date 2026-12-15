// One shared recording (audio + word timings) per content hash. R2 survives
// deployments; a PostgreSQL advisory lock coordinates concurrent instances.
const { S3Client, GetObjectCommand, PutObjectCommand } = require('@aws-sdk/client-s3');

const configured = () => Boolean(process.env.R2_ENDPOINT && process.env.R2_BUCKET
  && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY);
let client;
const getClient = () => (client ||= new S3Client({
  endpoint: process.env.R2_ENDPOINT, region: 'auto', forcePathStyle: true,
  credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY },
}));
const keyFor = (hash, format) => `tts/v1/${hash}.${format}.json`;
let writableUntil = 0;
let writeCheck;

async function ensureWritable() {
  if (Date.now() < writableUntil) return;
  if (!writeCheck) {
    writeCheck = getClient().send(new PutObjectCommand({
      Bucket: process.env.R2_BUCKET, Key: 'tts/v1/.write-check',
      ContentType: 'text/plain', Body: 'Learnda shared speech storage',
    })).then(() => { writableUntil = Date.now() + 5 * 60 * 1000; })
      .finally(() => { writeCheck = null; });
  }
  return writeCheck;
}

async function read(hash, format) {
  if (!configured()) return null;
  try {
    const object = await getClient().send(new GetObjectCommand({ Bucket: process.env.R2_BUCKET, Key: keyFor(hash, format) }));
    const saved = JSON.parse(await object.Body.transformToString());
    if (!saved.audio) throw new Error('Saved speech is incomplete.');
    return { audio: Buffer.from(saved.audio, 'base64'), words: saved.words || null };
  } catch (error) {
    if (error.name === 'NoSuchKey' || error.$metadata?.httpStatusCode === 404) return null;
    // Never treat a storage outage as a cache miss and pay to regenerate it.
    throw error;
  }
}

async function write(hash, format, audio, words) {
  await getClient().send(new PutObjectCommand({
    Bucket: process.env.R2_BUCKET, Key: keyFor(hash, format), ContentType: 'application/json',
    Body: JSON.stringify({ audio: audio.toString('base64'), words }),
  }));
}

async function withLock(hash, generate) {
  const { sequelize } = require('../../models');
  return sequelize.transaction(async (transaction) => {
    await sequelize.query('SELECT pg_advisory_xact_lock(CAST(:key AS bigint))', {
      replacements: { key: BigInt.asIntN(64, BigInt(`0x${hash.slice(0, 16)}`)).toString() }, transaction,
    });
    return generate();
  });
}

module.exports = { configured, read, write, withLock, ensureWritable };
