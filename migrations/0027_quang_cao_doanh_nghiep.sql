-- Đổi tên chuyên mục "Tin tức doanh nghiệp" thành "Quảng cáo doanh nghiệp" (Tin tức + Video), sửa link tới trang chuyên mục trong bài
UPDATE posts SET cat = 'Quảng cáo doanh nghiệp' WHERE cat = 'Tin tức doanh nghiệp';
UPDATE posts SET content = REPLACE(content, '/tin-tuc/tin-tuc-doanh-nghiep', '/tin-tuc/quang-cao-doanh-nghiep'), origin = REPLACE(origin, '/tin-tuc/tin-tuc-doanh-nghiep', '/tin-tuc/quang-cao-doanh-nghiep') WHERE content LIKE '%/tin-tuc/tin-tuc-doanh-nghiep%' OR origin LIKE '%/tin-tuc/tin-tuc-doanh-nghiep%';
UPDATE auto_topics SET cat = 'Quảng cáo doanh nghiệp' WHERE kind = 'post' AND cat = 'Tin tức doanh nghiệp';
UPDATE auto_topics SET cat = 'quang-cao-doanh-nghiep' WHERE kind = 'video' AND cat = 'tin-tuc-doanh-nghiep';
UPDATE videos SET cat = 'quang-cao-doanh-nghiep' WHERE cat = 'tin-tuc-doanh-nghiep';
