export const schema = `
CREATE TABLE memory_entries (
  id INTEGER PRIMARY KEY, text TEXT NOT NULL, hud INTEGER NOT NULL DEFAULT 0 CHECK(hud IN (0,1))
) STRICT;
CREATE TABLE chat_messages (
  id INTEGER PRIMARY KEY, role TEXT NOT NULL CHECK(role IN ('user','assistant')), text TEXT NOT NULL,
  plan TEXT, day TEXT, added INTEGER NOT NULL DEFAULT 0 CHECK(added IN (0,1))
) STRICT;
CREATE TABLE schedule_events (
  id INTEGER PRIMARY KEY, day TEXT NOT NULL, time TEXT NOT NULL, title TEXT NOT NULL, icon TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0 CHECK(done IN (0,1)), source INTEGER REFERENCES chat_messages(id),
  UNIQUE(source,time,title)
) STRICT;
CREATE INDEX schedule_by_day_time ON schedule_events(day,time);
CREATE TABLE fitness_logs (
  id INTEGER PRIMARY KEY, day TEXT NOT NULL, time TEXT NOT NULL, title TEXT NOT NULL, kind TEXT NOT NULL,
  minutes INTEGER NOT NULL CHECK(minutes >= 0), steps INTEGER NOT NULL CHECK(steps >= 0),
  calories INTEGER NOT NULL CHECK(calories >= 0), miles REAL NOT NULL CHECK(miles >= 0)
) STRICT;
CREATE INDEX fitness_by_day ON fitness_logs(day);
CREATE TABLE transactions (
  id INTEGER PRIMARY KEY, day TEXT NOT NULL, title TEXT NOT NULL, category TEXT NOT NULL
  CHECK(category IN ('Income','Needs','Wants','Savings','Investments')),
  cents INTEGER NOT NULL, kind TEXT NOT NULL
) STRICT;
CREATE TABLE projects (
  id INTEGER PRIMARY KEY, title TEXT NOT NULL, progress INTEGER NOT NULL CHECK(progress BETWEEN 0 AND 100),
  icon TEXT NOT NULL, note TEXT NOT NULL, updated TEXT NOT NULL
) STRICT;
CREATE TABLE goals (
  id INTEGER PRIMARY KEY, title TEXT NOT NULL, progress INTEGER NOT NULL CHECK(progress BETWEEN 0 AND 100),
  icon TEXT NOT NULL, note TEXT NOT NULL, updated TEXT NOT NULL
) STRICT;
CREATE TABLE milestones (
  id INTEGER PRIMARY KEY, goal_id INTEGER NOT NULL REFERENCES goals(id), title TEXT NOT NULL,
  target INTEGER NOT NULL CHECK(target > 0), current INTEGER NOT NULL CHECK(current BETWEEN 0 AND target),
  icon TEXT NOT NULL
) STRICT;
CREATE TABLE project_updates (
  id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id), day TEXT NOT NULL,
  progress INTEGER NOT NULL CHECK(progress BETWEEN 0 AND 100)
) STRICT;
CREATE TABLE project_files (
  id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id),
  name TEXT NOT NULL, mime TEXT NOT NULL, bytes BLOB NOT NULL
) STRICT;
CREATE TABLE contacts (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL
  CHECK(category IN ('Friends','Family','Partner','Community')), status TEXT NOT NULL
  CHECK(status IN ('Online','Active','Offline')), recent TEXT NOT NULL, note TEXT NOT NULL
) STRICT;
CREATE TABLE contact_interactions (
  id INTEGER PRIMARY KEY, contact_id INTEGER NOT NULL REFERENCES contacts(id),
  kind TEXT NOT NULL, text TEXT NOT NULL, day TEXT NOT NULL
) STRICT;
CREATE TABLE smart_home_devices (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, value INTEGER NOT NULL,
  CHECK((id = 'thermostat' AND value BETWEEN 50 AND 90) OR (id <> 'thermostat' AND value IN (0,1)))
) STRICT;
CREATE TABLE notifications (
  id INTEGER PRIMARY KEY, category TEXT NOT NULL, text TEXT NOT NULL, recent TEXT NOT NULL,
  read INTEGER NOT NULL CHECK(read IN (0,1)), important INTEGER NOT NULL CHECK(important IN (0,1))
) STRICT;
CREATE TABLE preferences (name TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
CREATE TABLE bridge_receipts (
  name TEXT PRIMARY KEY, records INTEGER NOT NULL, imported TEXT NOT NULL
) STRICT;
CREATE TABLE bridge_imports (fingerprint TEXT PRIMARY KEY) STRICT;
`;
