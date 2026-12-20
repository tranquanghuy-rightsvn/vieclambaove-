-- Bài viết tự động: quản trị thêm chủ đề trong trang quản trị, mỗi ngày 2h sáng (GAS gọi) AI viết 1 bài từ chủ đề cũ nhất còn chờ.
-- Quy trình (worker/auto-post.js): viết bài chuẩn SEO → chuyển sang smart content (khối tv- của article.css) → đăng vào bảng posts.
CREATE TABLE auto_topics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,                     -- chủ đề / tiêu đề gợi ý quản trị nhập
  norm TEXT NOT NULL UNIQUE,               -- tiêu đề không dấu, gọn: chủ đề đã có thì không thêm lại
  cat TEXT NOT NULL DEFAULT '',            -- chuyên mục muốn đăng ('' = AI tự chọn)
  note TEXT NOT NULL DEFAULT '',           -- ghi chú thêm cho AI (góc nhìn, từ khoá, ý cần có)
  status TEXT NOT NULL DEFAULT 'pending',  -- pending: chờ viết, running: đang viết, done: đã đăng, failed: lỗi (thử lại được), skipped: trùng bài đã có
  post_id INTEGER,                         -- bài đã đăng
  error TEXT NOT NULL DEFAULT '',
  run_id TEXT NOT NULL DEFAULT '',         -- lượt chạy đang xử lý
  created_at INTEGER NOT NULL,
  started_at INTEGER NOT NULL DEFAULT 0,
  done_at INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_auto_topics_status ON auto_topics(status, id);
