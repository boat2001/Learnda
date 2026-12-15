# Reading voices and shared recordings

Store voice credentials only in the backend environment. For local development,
use `backend/.env.development.local`. Configure the same settings on the hosted
backend when deploying.

```dotenv
TTS_PROVIDER=elevenlabs
ELEVENLABS_API_KEY=
ELEVENLABS_VOICE_ID=
# Optional explicit African default; takes precedence over ELEVENLABS_VOICE_ID.
ELEVENLABS_AFRICAN_VOICE_ID=
# Optional curated voice IDs and catalogue size (default 16, maximum 40).
ELEVENLABS_VOICE_IDS=
ELEVENLABS_VOICE_LIMIT=16

R2_ENDPOINT=https://YOUR_ACCOUNT_ID.r2.cloudflarestorage.com
R2_BUCKET=YOUR_BUCKET_NAME
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
```

The ElevenLabs key needs Text to Speech access and Voices Read (`voices_read`).
The R2 credentials need Object Read & Write for the selected bucket. A public
bucket or `R2_PUBLIC_URL` is not required: the backend serves the saved audio.
The existing PostgreSQL connection coordinates first-time generation across
backend instances using transaction-scoped advisory locks; no new table is needed.

Set the default ID to an African voice available to your ElevenLabs account.
Learners initially use that voice. Explicit selections persist on their device.
Twi continues using Khaya and its separate language settings.

Voice accent, age and gender labels come from ElevenLabs. The catalogue keeps
different regional/age/gender groups represented before filling duplicate types.
Add eligible voices to My Voices to make more variants available; filters never
invent accents or ages that the account does not offer. African American accents
remain under American, distinct from African regional accents.

## How reuse works

Recordings are addressed by a hash of the provider, model, actual voice ID and
normalized text. Lesson passages are saved as reusable chunks, not personalized
per-user files. Each chunk is stored with its word timings in one R2 object under
`tts/v1/`. Other users and backend instances read the same object. Browser audio
responses are also immutable/cacheable.

Only an uncached chunk is synthesized. A different voice, model or edited passage
needs a separate first recording. Identical text can be shared across lessons.
Older local recordings are promoted to R2 without regenerating them. Missing word
timings alone never trigger another synthesis call.

A shared database lock and a second cache check prevent simultaneous backend
instances from paying for the same first recording. R2 errors are propagated,
rather than treated as cache misses. In development, without R2, local disk remains
available. On Vercel, new synthesis requires R2 so recordings cannot silently live
only in disposable instance storage.

R2 storage/reads, bandwidth and first-time synthesis can still incur costs. There
is no claim of exactly-once billing during a provider/network failure: if synthesis
succeeds but saving fails, a later retry can need another generation.

## Verification

After restarting the backend, `/api/tts/status` should show `provider: elevenlabs`;
`/api/tts/voices` should return the configured default and other offered voices.
Request the same passage and voice twice: `ensureSpeech` reports `cached: false`
for the first generation and `cached: true` thereafter. An independent backend
instance should return the same hash and a cache hit.

Run the focused checks with:

```sh
npx jest src/services/__tests__/ttsCache.test.js src/services/__tests__/speechStorage.test.js src/services/__tests__/voiceCatalogue.test.js --runInBand
```
