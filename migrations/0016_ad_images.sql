-- Dải tuyển dụng (trang chủ, tin tức, video): 3 phiên bản hình theo cỡ màn hình.
-- image = máy tính (1200x240), image_md = máy tính bảng (960x320), image_sm = điện thoại (640x320).
ALTER TABLE ad_bookings ADD COLUMN image_md TEXT NOT NULL DEFAULT '';
ALTER TABLE ad_bookings ADD COLUMN image_sm TEXT NOT NULL DEFAULT '';
