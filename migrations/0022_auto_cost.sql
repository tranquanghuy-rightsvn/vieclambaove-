-- Chi phí AI của từng bài viết / video tự động (cộng dồn mọi lần gọi Claude, kể cả lần lỗi phải làm lại)
ALTER TABLE auto_topics ADD COLUMN cost REAL NOT NULL DEFAULT 0;          -- USD
ALTER TABLE auto_topics ADD COLUMN tokens_in INTEGER NOT NULL DEFAULT 0;  -- token gửi vào (gồm bộ nhớ đệm)
ALTER TABLE auto_topics ADD COLUMN tokens_out INTEGER NOT NULL DEFAULT 0; -- token AI viết ra (gồm phần suy nghĩ)
ALTER TABLE auto_topics ADD COLUMN searches INTEGER NOT NULL DEFAULT 0;   -- số lần tra cứu web
