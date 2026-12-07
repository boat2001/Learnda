-- Learnda learner access: device-remembered accounts, Learnda IDs and PINs.
--
-- How students get in (Ghana):
--   * Registration collects the student's name, school, class, photo and
--     interests, and the parent's name and phone (verified by SMS).
--   * Class 4 and above create a 4-digit PIN and get a memorable Learnda ID
--     (first name + 4 digits, e.g. ama4821). Younger classes have no PIN.
--   * Each device remembers its accounts (device_credentials); a student taps
--     their photo and, from Class 4, enters their PIN.
--   * On a new device: Learnda ID + PIN (Class 4+), or the parent's phone +
--     an SMS code (anyone; also resets a forgotten PIN).
-- Email and Google sign-in are untouched and stay available behind a switch.
--
-- Idempotent: safe to run more than once. Also applied at startup when
-- RUN_STARTUP_MAINTENANCE is on (models/index.js ensureLearnerAccessSchema).

ALTER TABLE users ADD COLUMN IF NOT EXISTS learner_id VARCHAR(32);
ALTER TABLE users ADD COLUMN IF NOT EXISTS sign_in_method VARCHAR(20) NOT NULL DEFAULT 'password';
ALTER TABLE users ADD COLUMN IF NOT EXISTS pin_hash TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS pin_failed_attempts SMALLINT NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS pin_locked_until TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS guardian_name VARCHAR(120);
ALTER TABLE users ADD COLUMN IF NOT EXISTS guardian_phone VARCHAR(20);
ALTER TABLE users ADD COLUMN IF NOT EXISTS interests JSONB NOT NULL DEFAULT '[]';

CREATE UNIQUE INDEX IF NOT EXISTS users_learner_id_unique ON users (learner_id) WHERE learner_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS users_guardian_phone_idx ON users (guardian_phone) WHERE guardian_phone IS NOT NULL;

-- One row per (account, device) the account is remembered on. The device keeps
-- the raw token; only its SHA-256 is stored here.
CREATE TABLE IF NOT EXISTS device_credentials (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash    CHAR(64) NOT NULL UNIQUE,
  device_id     VARCHAR(64),
  label         VARCHAR(120),
  last_used_at  TIMESTAMPTZ,
  revoked_at    TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS device_credentials_user_idx ON device_credentials (user_id);

-- SMS codes sent to a parent's phone, to register a child or find accounts.
CREATE TABLE IF NOT EXISTS phone_verifications (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone         VARCHAR(20) NOT NULL,
  purpose       VARCHAR(20) NOT NULL,
  code_hash     CHAR(64) NOT NULL,
  attempts      SMALLINT NOT NULL DEFAULT 0,
  expires_at    TIMESTAMPTZ NOT NULL,
  verified_at   TIMESTAMPTZ,
  proof_hash    CHAR(64) UNIQUE,
  proof_expires_at TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS phone_verifications_phone_idx ON phone_verifications (phone, purpose, created_at DESC);
