-- Nạp tiền: công ty bấm "Tôi đã chuyển khoản" sau khi chuyển → lệnh mới vào danh sách chờ quản trị xác minh.
-- paid_at = 0: mới tạo mã QR, chưa báo chuyển. payer: tên / số tài khoản người chuyển (không bắt buộc) để đối soát.
ALTER TABLE deposits ADD COLUMN paid_at INTEGER NOT NULL DEFAULT 0;
ALTER TABLE deposits ADD COLUMN payer TEXT NOT NULL DEFAULT '';
