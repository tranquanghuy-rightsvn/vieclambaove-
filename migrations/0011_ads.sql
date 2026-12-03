-- Nạp tiền (chuyển khoản, quản trị xác nhận) và mua vị trí ở mục "Công ty bảo vệ tuyển dụng tiêu biểu".
-- Số dư = tổng tiền đã xác nhận - tổng tiền mua vị trí (không lưu riêng để không bao giờ lệch)
CREATE TABLE deposits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id TEXT NOT NULL REFERENCES companies(id),
  code TEXT NOT NULL UNIQUE,               -- nội dung chuyển khoản
  amount INTEGER NOT NULL,                 -- số tiền công ty báo nạp
  received INTEGER NOT NULL DEFAULT 0,     -- số tiền quản trị xác nhận đã nhận
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done', 'rejected', 'cancelled')),
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  done_at INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_deposits_company ON deposits(company_id, status);
CREATE TABLE ad_bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id TEXT NOT NULL REFERENCES companies(id),
  pos INTEGER NOT NULL,
  days INTEGER NOT NULL,
  price INTEGER NOT NULL,                  -- giá 1 ngày lúc mua
  amount INTEGER NOT NULL,
  starts_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL
);
CREATE INDEX idx_ad_bookings_pos ON ad_bookings(pos, ends_at);
CREATE INDEX idx_ad_bookings_company ON ad_bookings(company_id);
