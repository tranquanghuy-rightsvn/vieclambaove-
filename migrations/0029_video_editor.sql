-- Video dùng chung trình soạn thảo với Tin tức: từ khoá SEO, bản gốc khi dùng Smart content (giống posts.kw, posts.origin)
-- videos.content: bắt đầu bằng thẻ HTML = bài soạn bằng trình soạn thảo; còn lại = văn bản kiểu cũ ("## " tiêu đề mục, "- " gạch đầu dòng)
ALTER TABLE videos ADD COLUMN kw TEXT NOT NULL DEFAULT '';
ALTER TABLE videos ADD COLUMN origin TEXT NOT NULL DEFAULT '';
ALTER TABLE smart_runs ADD COLUMN video_id INTEGER;
-- Từ khoá cho video đã đăng (cụm có thật trong tiêu đề, từ khoá chính không trùng video và bài tin tức nào)
UPDATE videos SET kw = 'kỹ năng giao tiếp, giao tiếp ứng xử của nhân viên bảo vệ' WHERE slug = 'ky-nang-giao-tiep-ung-xu-cua-nhan-vien-bao-ve' AND kw = '';
UPDATE videos SET kw = 'phỏng vấn công ty bảo vệ, câu hỏi phỏng vấn bảo vệ' WHERE slug = 'phong-van-cong-ty-bao-ve-se-duoc-hoi-nhung-gi' AND kw = '';
UPDATE videos SET kw = 'vị trí cổng chính, bảo vệ cổng chính' WHERE slug = 'bao-ve-moi-lam-o-vi-tri-cong-chinh-can-biet' AND kw = '';
UPDATE videos SET kw = 'kiểm soát khách ra vào, bảo vệ kiểm soát khách' WHERE slug = 'huong-dan-bao-ve-kiem-soat-khach-ra-vao-muc-tieu' AND kw = '';
UPDATE videos SET kw = 'kiểm soát công nhân ra vào, bảo vệ nhà máy' WHERE slug = 'huong-dan-bao-ve-kiem-soat-cong-nhan-ra-vao-cong-ty' AND kw = '';
UPDATE videos SET kw = 'nghiệp vụ tuần tra, tuần tra bảo vệ' WHERE slug = 'nghiep-vu-tuan-tra-danh-cho-nhan-vien-bao-ve' AND kw = '';
UPDATE videos SET kw = 'bảo vệ tại vị trí cổng, nghiệp vụ bảo vệ' WHERE slug = 'nghiep-vu-bao-ve-tai-vi-tri-cong' AND kw = '';
UPDATE videos SET kw = 'nghề bảo vệ, công việc bảo vệ' WHERE slug = 'nghe-bao-ve-cong-viec-tuong-nhan-nhung-co-that-su-suong' AND kw = '';
UPDATE videos SET kw = 'sử dụng bình chữa cháy, bình chữa cháy xách tay' WHERE slug = 'huong-dan-su-dung-binh-chua-chay-xach-tay' AND kw = '';
UPDATE videos SET kw = 'sức khỏe cho người làm ca đêm, làm ca đêm' WHERE slug = 'meo-giu-suc-khoe-cho-nguoi-lam-ca-dem' AND kw = '';
UPDATE videos SET kw = 'đi làm bảo vệ, xin việc bảo vệ' WHERE slug = 'meo-xin-viec-nen-di-lam-bao-ve-vao-thoi-diem-nao' AND kw = '';
UPDATE videos SET kw = 'bảo vệ mới, bảo vệ mới nhận nhiệm vụ' WHERE slug = 'bao-ve-moi-can-chuan-bi-gi-truoc-khi-nhan-nhiem-vu' AND kw = '';
UPDATE videos SET kw = 'giao tiếp dành cho nhân viên bảo vệ, mẹo giao tiếp' WHERE slug = 'meo-giao-tiep-danh-cho-nhan-vien-bao-ve' AND kw = '';
UPDATE videos SET kw = 'điều lệnh khi làm bảo vệ, tác phong bảo vệ' WHERE slug = 'meo-giu-tac-phong-dieu-lenh-khi-lam-bao-ve' AND kw = '';
UPDATE videos SET kw = 'xử lý tình huống cháy nổ, xử lý cháy nổ' WHERE slug = 'cach-xu-ly-tinh-huong-chay-no-khi-dang-truc' AND kw = '';
UPDATE videos SET kw = 'dịch vụ bảo vệ chuyên nghiệp, công ty bảo vệ Đất Việt' WHERE slug = 'bao-ve-dat-viet-dich-vu-bao-ve-chuyen-nghiep-hon-20-nam' AND kw = '';
