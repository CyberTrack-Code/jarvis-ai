export const schemaV2 = `
ALTER TABLE memory_entries ADD COLUMN semantic_key TEXT;
ALTER TABLE memory_entries ADD COLUMN confidence REAL NOT NULL DEFAULT 1 CHECK(confidence BETWEEN 0 AND 1);
ALTER TABLE memory_entries ADD COLUMN tags TEXT NOT NULL DEFAULT '[]';
ALTER TABLE memory_entries ADD COLUMN updated TEXT NOT NULL DEFAULT '';
ALTER TABLE memory_entries ADD COLUMN supersedes INTEGER REFERENCES memory_entries(id);
ALTER TABLE memory_entries ADD COLUMN active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1));
CREATE UNIQUE INDEX memory_current_key ON memory_entries(semantic_key) WHERE active=1 AND semantic_key IS NOT NULL;
CREATE TABLE agent_turns (
  run TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES chat_messages(id),
  assistant_id INTEGER NOT NULL UNIQUE REFERENCES chat_messages(id),
  status TEXT NOT NULL CHECK(status IN ('running','finished','stopped','error'))
) STRICT;
CREATE TABLE agent_tools (
  id INTEGER PRIMARY KEY, run TEXT NOT NULL REFERENCES agent_turns(run), ordinal INTEGER NOT NULL,
  name TEXT NOT NULL, args TEXT NOT NULL, receipt TEXT NOT NULL, status TEXT NOT NULL
  CHECK(status IN ('done','proposed','declined','failed')),
  expires INTEGER,
  UNIQUE(run,ordinal)
) STRICT;
CREATE TABLE hud_cards (
  id INTEGER PRIMARY KEY, detail TEXT NOT NULL, urgent INTEGER NOT NULL CHECK(urgent IN (0,1)),
  published TEXT NOT NULL
) STRICT;
INSERT INTO preferences(name,value) VALUES ('agentProvider','auto'),('weatherCity',''),('weatherNext','0');
`;
