-- Nhà tuyển dụng tự mua ô "Quảng cáo" ở trang Tin tức / Video bằng số dư (worker/ads.js).
-- Mỗi quảng cáo đã mua = 1 dòng partners có company_id (tên, logo lấy theo công ty lúc xuất bản), mỗi công ty 1 dòng cho mỗi vị trí.
ALTER TABLE partners ADD COLUMN company_id TEXT NOT NULL DEFAULT '';
CREATE INDEX idx_partners_company ON partners(company_id);
-- Lịch sử mua (trừ vào số dư cùng ad_bookings)
CREATE TABLE page_ad_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id TEXT NOT NULL REFERENCES companies(id),
  slot TEXT NOT NULL,
  days INTEGER NOT NULL,
  price INTEGER NOT NULL,                  -- giá 1 ngày lúc mua
  amount INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_page_ad_orders_company ON page_ad_orders(company_id);

-- Liên hệ nhanh: NTD chọn hiện SĐT + Zalo ngay ở nút "Ứng tuyển nhanh"
ALTER TABLE jobs ADD COLUMN quick_contact INTEGER NOT NULL DEFAULT 0;

-- Video: nội dung chi tiết (HTML đơn giản) cho trang /video/<slug>
ALTER TABLE videos ADD COLUMN content TEXT NOT NULL DEFAULT '';
