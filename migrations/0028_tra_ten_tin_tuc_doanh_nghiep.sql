-- Chỉ Video đổi thành "Quảng cáo doanh nghiệp"; mục Tin tức trả lại tên "Tin tức doanh nghiệp" (0027 đã đổi nhầm cả hai)
UPDATE posts SET cat = 'Tin tức doanh nghiệp' WHERE cat = 'Quảng cáo doanh nghiệp';
UPDATE posts SET content = REPLACE(content, '/tin-tuc/quang-cao-doanh-nghiep', '/tin-tuc/tin-tuc-doanh-nghiep'), origin = REPLACE(origin, '/tin-tuc/quang-cao-doanh-nghiep', '/tin-tuc/tin-tuc-doanh-nghiep') WHERE content LIKE '%/tin-tuc/quang-cao-doanh-nghiep%' OR origin LIKE '%/tin-tuc/quang-cao-doanh-nghiep%';
UPDATE auto_topics SET cat = 'Tin tức doanh nghiệp' WHERE kind = 'post' AND cat = 'Quảng cáo doanh nghiệp';
