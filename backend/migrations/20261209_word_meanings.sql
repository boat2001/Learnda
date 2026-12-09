-- Word meanings for the lesson player: a learner taps a big word and sees
-- what it means, its word class, an example and how it splits into syllables.
-- One row per (word, subject|reading band); written on first lookup.
--
-- Idempotent. Also created on first use by services/glossary/wordMeaning.js,
-- so production does not need DB_SYNC for it.

CREATE TABLE IF NOT EXISTS word_meanings (
  id UUID PRIMARY KEY,
  word VARCHAR(48) NOT NULL,
  context_key VARCHAR(96) NOT NULL,
  headword VARCHAR(48) NOT NULL,
  word_class VARCHAR(24),
  meaning TEXT NOT NULL,
  example TEXT,
  syllables VARCHAR(96),
  source VARCHAR(16) NOT NULL DEFAULT 'claude',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS word_meanings_word_context_unique ON word_meanings (word, context_key);
