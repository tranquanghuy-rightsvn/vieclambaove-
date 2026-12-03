-- Quảng cáo công ty bảo vệ. slots: JSON { "<vị trí>": <thứ tự> }, số nhỏ đứng trước (vị trí: worker/publish.js SLOTS)
CREATE TABLE partners (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  descr TEXT NOT NULL DEFAULT '',
  image TEXT NOT NULL DEFAULT '',
  link TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  slots TEXT NOT NULL DEFAULT '{}',
  published INTEGER NOT NULL DEFAULT 1,
  expires_at INTEGER NOT NULL DEFAULT 0,  -- 0 = không hết hạn
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- Ca gãy đổi tên thành Thời vụ (giữ mã "gay" vì tin và hồ sơ cũ đang dùng mã này)
UPDATE kv SET value = REPLACE(value, '"Ca gãy"', '"Thời vụ"') WHERE key = 'shifts';

-- Nhóm việc quản lý
UPDATE kv SET value = json_insert(value, '$[#]', json('{"id":"co-dong-giam-sat","name":"Cơ động & Giám sát","icon":"eye"}')) WHERE key = 'targets' AND value NOT LIKE '%"co-dong-giam-sat"%';
UPDATE kv SET value = json_insert(value, '$[#]', json('{"id":"truong-phong-nghiep-vu","name":"Trưởng phòng nghiệp vụ","icon":"star"}')) WHERE key = 'targets' AND value NOT LIKE '%"truong-phong-nghiep-vu"%';
UPDATE kv SET value = json_insert(value, '$[#]', json('{"id":"quan-ly-nhan-su","name":"Quản lý nhân sự","icon":"users"}')) WHERE key = 'targets' AND value NOT LIKE '%"quan-ly-nhan-su"%';
