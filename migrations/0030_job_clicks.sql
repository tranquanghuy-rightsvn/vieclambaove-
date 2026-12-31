-- Lượt nhấp vào tin theo ngày (giờ VN) để xem hôm nay / 7 ngày ở trang quản trị. Tổng cộng dồn vẫn ở jobs.views, calls, zalos.
CREATE TABLE job_clicks (
  day TEXT NOT NULL,
  job_id INTEGER NOT NULL,
  views INTEGER NOT NULL DEFAULT 0,
  calls INTEGER NOT NULL DEFAULT 0,
  zalos INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, job_id)
) WITHOUT ROWID;
