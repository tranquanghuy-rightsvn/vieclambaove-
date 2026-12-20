-- Video tự động: cùng hàng chờ auto_topics, kind = 'video'. AI tìm video YouTube có thật hợp chủ đề rồi viết nội dung dưới video.
-- Với video, cat là mã chuyên mục video (VIDEO_CATS.slug), video_id là video đã đăng.
ALTER TABLE auto_topics ADD COLUMN kind TEXT NOT NULL DEFAULT 'post';
ALTER TABLE auto_topics ADD COLUMN video_id INTEGER;
CREATE INDEX idx_auto_topics_kind ON auto_topics(kind, status, id);
