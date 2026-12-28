-- Video tự động: quản trị đưa link YouTube, hệ thống lấy tiêu đề video rồi AI viết bài theo tiêu đề (bỏ cách nhập tiêu đề để AI tự tìm video).
ALTER TABLE auto_topics ADD COLUMN yt TEXT NOT NULL DEFAULT ''; -- mã video YouTube (kind = 'video')
-- Chủ đề video kiểu cũ (chỉ có tiêu đề): không làm nữa, giữ lại trong danh sách để tham khảo
UPDATE auto_topics SET status = 'skipped', error = 'Đã bỏ cách làm video theo tiêu đề. Thêm lại bằng link YouTube.' WHERE kind = 'video' AND status IN ('pending', 'failed');
-- Chuyên mục video còn 3: đổi tên "Văn hóa doanh nghiệp", các chuyên mục bỏ thì để trống (website tự xếp theo tiêu đề)
UPDATE videos SET cat = 'tin-tuc-doanh-nghiep' WHERE cat = 'van-hoa-doanh-nghiep';
UPDATE videos SET cat = '' WHERE cat NOT IN ('', 'cam-nang-nghe-nghiep', 'suc-khoe-doi-song', 'tin-tuc-doanh-nghiep');
