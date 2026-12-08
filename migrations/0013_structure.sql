-- Sơ đồ website (sửa 5): vị trí tuyển dụng của tin (nhóm > vị trí, xem assets/js/structure.js) và chuyên mục video.
-- Để trống: website tự xếp theo tiêu đề (tin cũ, tin tổng hợp, video cũ).
ALTER TABLE jobs ADD COLUMN role TEXT NOT NULL DEFAULT '';
ALTER TABLE videos ADD COLUMN cat TEXT NOT NULL DEFAULT '';
