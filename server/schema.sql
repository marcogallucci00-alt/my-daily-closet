CREATE TABLE IF NOT EXISTS owners (
    id TEXT PRIMARY KEY,
    token_hash TEXT NOT NULL,
    seq INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    last_seen INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS records (
    owner TEXT NOT NULL,
    store TEXT NOT NULL,
    rid TEXT NOT NULL,
    part INTEGER NOT NULL DEFAULT 0,
    n INTEGER NOT NULL DEFAULT 1,
    updated_at INTEGER NOT NULL,
    deleted INTEGER NOT NULL DEFAULT 0,
    seq INTEGER NOT NULL,
    blob TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (owner, store, rid, part)
);
CREATE INDEX IF NOT EXISTS records_owner_seq ON records (owner, seq);

-- Migrazione da v1 (se la tabella esiste già senza last_seen):
-- ALTER TABLE owners ADD COLUMN last_seen INTEGER NOT NULL DEFAULT 0;
