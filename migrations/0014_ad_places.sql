-- Quảng cáo theo vị trí cố định: mọi vị trí (Top công ty, trang chủ, tin tức, video, trang con) đều mua ở ad_bookings.
-- place = khu vực, pos = ô cụ thể; dòng cũ (Top công ty) giữ place = 'top'.
ALTER TABLE ad_bookings ADD COLUMN place TEXT NOT NULL DEFAULT 'top';
-- Lúc mua (gia hạn thì starts_at là hạn cũ, khác lúc mua); dòng cũ = starts_at
ALTER TABLE ad_bookings ADD COLUMN created_at INTEGER NOT NULL DEFAULT 0;
UPDATE ad_bookings SET created_at = starts_at;
CREATE INDEX idx_ad_bookings_place ON ad_bookings(place, pos, ends_at);

-- Nội dung quảng cáo của công ty (dùng chung cho mọi trang đã mua)
CREATE TABLE ad_content (
  company_id TEXT PRIMARY KEY REFERENCES companies(id),
  title TEXT NOT NULL,
  descr TEXT NOT NULL DEFAULT '',
  link TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL
);
INSERT INTO ad_content (company_id, title, descr, link, updated_at)
  SELECT company_id, title, descr, link, MAX(updated_at) FROM partners WHERE company_id != '' GROUP BY company_id;

-- Quảng cáo trên trang đang chạy (cách cũ, dòng partners có company_id) → ô cố định, giữ nguyên hạn.
-- Số tiền đã trừ ở page_ad_orders nên ghi 0 để không trừ 2 lần.
INSERT INTO ad_bookings (company_id, place, pos, days, price, amount, starts_at, ends_at, created_at)
  SELECT p.company_id, j.key, ROW_NUMBER() OVER (PARTITION BY j.key ORDER BY j.value, p.id),
    MAX(1, CAST((p.expires_at - p.created_at) / 86400000 AS INTEGER)), 0, 0, p.created_at, p.expires_at, p.created_at
  FROM partners p, json_each(p.slots) j
  WHERE p.company_id != '' AND j.key IN ('tin-tuc', 'video') AND p.expires_at > CAST(strftime('%s', 'now') AS INTEGER) * 1000;
DELETE FROM partners WHERE company_id != '';
