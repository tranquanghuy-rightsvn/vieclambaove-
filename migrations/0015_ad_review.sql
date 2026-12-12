-- Quảng cáo trên trang: công ty tải ảnh, trả tiền (tạm trừ số dư) rồi chờ quản trị duyệt.
-- status: live = đang chạy (Top công ty và gia hạn chạy ngay), pending = chờ duyệt, rejected = không duyệt (hoàn tiền), cancelled = công ty huỷ (hoàn tiền)
ALTER TABLE ad_bookings ADD COLUMN status TEXT NOT NULL DEFAULT 'live';
ALTER TABLE ad_bookings ADD COLUMN image TEXT NOT NULL DEFAULT '';
ALTER TABLE ad_bookings ADD COLUMN title TEXT NOT NULL DEFAULT '';
ALTER TABLE ad_bookings ADD COLUMN link TEXT NOT NULL DEFAULT '';
ALTER TABLE ad_bookings ADD COLUMN note TEXT NOT NULL DEFAULT '';         -- lý do không duyệt
ALTER TABLE ad_bookings ADD COLUMN reviewed_at INTEGER NOT NULL DEFAULT 0;
CREATE INDEX idx_ad_bookings_status ON ad_bookings(status, place);
-- Quảng cáo đã chuyển từ cách cũ: lấy nội dung công ty đã nhập
UPDATE ad_bookings SET title = COALESCE((SELECT title FROM ad_content a WHERE a.company_id = ad_bookings.company_id), ''),
  link = COALESCE((SELECT link FROM ad_content a WHERE a.company_id = ad_bookings.company_id), '') WHERE place != 'top';
