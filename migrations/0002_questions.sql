-- 持ち主の許可 2026-11-28。名前・IP は持たない。
-- 二択 (問い・A・B・締め切り) と票の数は、ログインした誰でも読める。誰がどちらに入れたかは本人と集計にしか使わない。

CREATE TABLE profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  agreed_version INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE questions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  a TEXT NOT NULL,
  b TEXT NOT NULL,
  closes_at INTEGER NOT NULL,
  decided TEXT CHECK (decided IN ('a', 'b')),
  hidden INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX questions_user ON questions(user_id, created_at);
CREATE INDEX questions_closes ON questions(closes_at);

CREATE TABLE votes (
  question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  choice TEXT NOT NULL CHECK (choice IN ('a', 'b')),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (question_id, user_id)
);
CREATE INDEX votes_user ON votes(user_id, created_at);

CREATE TABLE reports (
  question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (question_id, user_id)
);
CREATE INDEX reports_user ON reports(user_id, created_at);

CREATE TABLE actions (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX actions_user ON actions(user_id, created_at);
