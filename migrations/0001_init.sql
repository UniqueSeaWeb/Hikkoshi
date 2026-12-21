-- メンバー（「誰が」「担当」の選択肢）
CREATE TABLE members (
  id         INTEGER PRIMARY KEY,
  name       TEXT    NOT NULL UNIQUE,
  sort_order INTEGER NOT NULL DEFAULT 0
);

-- 手続きチェックリスト
CREATE TABLE tasks (
  id             INTEGER PRIMARY KEY,
  title          TEXT    NOT NULL,
  category       TEXT    NOT NULL DEFAULT '',
  assignee_id    INTEGER REFERENCES members(id),
  due_date       TEXT,                       -- YYYY-MM-DD
  after_marriage INTEGER NOT NULL DEFAULT 0, -- 入籍後にまとめて行う
  done           INTEGER NOT NULL DEFAULT 0,
  memo           TEXT    NOT NULL DEFAULT '',
  url            TEXT    NOT NULL DEFAULT '',
  created_at     TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at     TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- 費用
CREATE TABLE expenses (
  id         INTEGER PRIMARY KEY,
  payer_id   INTEGER NOT NULL REFERENCES members(id), -- 誰が
  item       TEXT    NOT NULL,                        -- 何に
  category   TEXT    NOT NULL DEFAULT '',
  amount     INTEGER NOT NULL,                        -- いくら（円。返金はマイナス）
  paid       INTEGER NOT NULL DEFAULT 0,              -- 支払い済み
  date       TEXT,                                    -- YYYY-MM-DD
  memo       TEXT    NOT NULL DEFAULT '',
  created_at TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_tasks_due ON tasks(due_date);
CREATE INDEX idx_expenses_payer ON expenses(payer_id);
