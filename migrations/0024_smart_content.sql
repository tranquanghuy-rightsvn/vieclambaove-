-- Nút "Chuyển sang Smart content" ở Tin tức (worker/smart.js)
-- posts.content luôn là bản đang hiện trên website; origin = bản gốc người viết soạn ('' = bài không dùng Smart content, hoặc không có bản gốc)
ALTER TABLE posts ADD COLUMN origin TEXT NOT NULL DEFAULT '';
-- Mỗi lần nhờ AI chuyển / sửa: giữ kết quả (phiên bản) và số tiền đã tiêu, để tính chi phí AI theo từng bài
CREATE TABLE smart_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id INTEGER,                         -- NULL: bài chưa lưu lần nào (nối vào bài lúc lưu, theo draft_key)
  draft_key TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL,                      -- new: chuyển từ bản gốc, edit: sửa theo góp ý
  title TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',           -- yêu cầu / góp ý của người viết
  source TEXT NOT NULL,                    -- HTML gửi cho AI
  html TEXT NOT NULL DEFAULT '',           -- kết quả
  status TEXT NOT NULL DEFAULT 'running',  -- running, done, failed
  error TEXT NOT NULL DEFAULT '',
  cost REAL NOT NULL DEFAULT 0,            -- USD
  tokens_in INTEGER NOT NULL DEFAULT 0,
  tokens_out INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  done_at INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_smart_runs_post ON smart_runs(post_id, id);
CREATE INDEX idx_smart_runs_draft ON smart_runs(draft_key);
