-- Từ khoá SEO của bài Tin tức: cụm đầu là từ khoá chính, sau dấu phẩy là từ khoá phụ. Chỉ dùng trong trang quản trị (chấm điểm, báo trùng), không hiện trên website.
ALTER TABLE posts ADD COLUMN kw TEXT NOT NULL DEFAULT '';
-- Phần SEO gửi kèm mỗi lần nhờ AI làm Smart content
ALTER TABLE smart_runs ADD COLUMN kw TEXT NOT NULL DEFAULT '';
ALTER TABLE smart_runs ADD COLUMN descr TEXT NOT NULL DEFAULT '';
-- Điền từ khoá cho các bài đã đăng (chọn theo cụm có thật trong tiêu đề, mô tả, đường dẫn, nội dung; từ khoá chính không trùng nhau)
UPDATE posts SET kw = 'lương bảo vệ 2026, bảng lương bảo vệ, lương bảo vệ' WHERE slug = 'bang-luong-bao-ve-2026' AND kw = '';
UPDATE posts SET kw = 'công ty bảo vệ lừa đảo' WHERE slug = 'dau-hieu-cong-ty-bao-ve-lua-dao' AND kw = '';
UPDATE posts SET kw = 'quy trình tuần tra, quy trình tuần tra bảo vệ' WHERE slug = 'quy-trinh-tuan-tra-pccc' AND kw = '';
UPDATE posts SET kw = 'phỏng vấn bảo vệ, kinh nghiệm phỏng vấn bảo vệ' WHERE slug = 'kinh-nghiem-phong-van-bao-ve' AND kw = '';
UPDATE posts SET kw = 'ca 12 tiếng, ca 12 tiếng bảo vệ' WHERE slug = 'ca-12-tieng-co-dung-luat' AND kw = '';
UPDATE posts SET kw = 'chứng chỉ bảo vệ, chứng chỉ nghiệp vụ bảo vệ' WHERE slug = 'chung-chi-bao-ve-can-co' AND kw = '';
UPDATE posts SET kw = 'công ty bảo vệ Đất Việt, bảo vệ Đất Việt' WHERE slug = 'cong-ty-bao-ve-dat-viet' AND kw = '';
UPDATE posts SET kw = 'công ty bảo vệ tuyển, công ty bảo vệ tuyển dụng' WHERE slug = 'cong-ty-bao-ve-tuyen-dung-cuoi-nam' AND kw = '';
UPDATE posts SET kw = 'lương bảo vệ Hà Nội, lương bảo vệ TP.HCM' WHERE slug = 'luong-bao-ve-ha-noi-tp-hcm-cac-tinh' AND kw = '';
UPDATE posts SET kw = 'hợp đồng bảo vệ, bảo vệ khu công nghiệp' WHERE slug = 'hop-dong-bao-ve-khu-cong-nghiep-moi' AND kw = '';
UPDATE posts SET kw = 'bảo vệ cố định, bảo vệ cơ động, lương bảo vệ cố định' WHERE slug = 'luong-bao-ve-co-dinh-va-co-dong' AND kw = '';
UPDATE posts SET kw = 'đào tạo nghiệp vụ bảo vệ, khóa đào tạo nghiệp vụ bảo vệ' WHERE slug = 'khai-giang-khoa-dao-tao-nghiep-vu-bao-ve' AND kw = '';
UPDATE posts SET kw = 'lương giám sát, quản lý khu vực' WHERE slug = 'luong-giam-sat-quan-ly-khu-vuc-bao-ve' AND kw = '';
UPDATE posts SET kw = 'dịch vụ bảo vệ, dịch vụ bảo vệ Đất Việt' WHERE slug = 'dich-vu-bao-ve-cuoi-nam-2026-tuyen-nhan-su-dat-viet' AND kw = '';
UPDATE posts SET kw = 'việc làm bảo vệ cuối năm, việc làm bảo vệ' WHERE slug = 'viec-lam-bao-ve-cuoi-nam-nhu-cau-tuyen-dung-tang-cao' AND kw = '';
UPDATE posts SET kw = 'quản lý ca trực, phần mềm quản lý ca trực bảo vệ, camera giám sát' WHERE slug = 'phan-mem-quan-ly-ca-truc-bao-ve-camera-giam-sat' AND kw = '';
UPDATE posts SET kw = 'lương chỉ huy mục tiêu, chỉ huy mục tiêu' WHERE slug = 'luong-chi-huy-muc-tieu' AND kw = '';
UPDATE posts SET kw = 'bảo vệ xuất sắc, vinh danh bảo vệ xuất sắc' WHERE slug = 'vinh-danh-bao-ve-xuat-sac-cua-nam' AND kw = '';
