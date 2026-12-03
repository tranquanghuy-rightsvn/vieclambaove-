-- Trang riêng của công ty do AI dựng. Tạo lần đầu không tính lượt; mỗi lần nhờ AI sửa tính 1 lượt (mặc định tối đa 3, nâng cấp sau)
CREATE TABLE company_pages (
  company_id TEXT PRIMARY KEY REFERENCES companies(id),
  info TEXT NOT NULL DEFAULT '{}',        -- thông tin công ty tự nhập
  draft TEXT,                             -- bản AI vừa dựng, công ty xem trước
  live TEXT,                              -- bản đang hiển thị công khai (NULL = chưa đăng)
  notes TEXT NOT NULL DEFAULT '[]',       -- các yêu cầu sửa đã gửi
  edits_used INTEGER NOT NULL DEFAULT 0,
  edits_max INTEGER NOT NULL DEFAULT 3,
  busy_until INTEGER NOT NULL DEFAULT 0,  -- đang dựng (chặn bấm 2 lần cùng lúc)
  updated_at INTEGER NOT NULL DEFAULT 0
);
