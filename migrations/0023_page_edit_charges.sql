-- Trang công ty bằng AI: 3 lượt sửa miễn phí, từ lượt thứ 4 mỗi lần sửa trừ tiền vào số dư (worker/company-page.js).
-- Mỗi lần sửa có trả tiền ghi 1 dòng; số dư (worker/ads.js BALANCE) trừ thêm các dòng này.
CREATE TABLE page_edit_charges (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id TEXT NOT NULL REFERENCES companies(id),
  amount INTEGER NOT NULL,          -- đồng
  note TEXT NOT NULL DEFAULT '',    -- tóm tắt yêu cầu sửa
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_page_edit_charges_co ON page_edit_charges(company_id, created_at);
-- Thời gian thử không giới hạn đã qua: mọi công ty bắt đầu lại với 3 lượt miễn phí
UPDATE company_pages SET edits_used = 0, edits_max = 3;
