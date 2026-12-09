// Cấu trúc website (theo "Sơ đồ website" khách gửi): nhóm việc làm, chuyên mục tin tức, chuyên mục video.
// File thuần dữ liệu: dùng chung cho website (trình duyệt) và Worker (kiểm tra dữ liệu gửi lên). Không import gì.

// 2. Việc làm: nhóm > vị trí. slug là đuôi URL trang chủ đề /viec-lam-bao-ve-<slug>
export const JOB_GROUPS = [
  { id: 'bao-ve', slug: 'nhan-vien', name: 'Việc làm bảo vệ', topic: 'nhân viên bảo vệ',
    roles: [
      { id: 'co-dinh', name: 'Bảo vệ cố định', topic: 'bảo vệ cố định (mục tiêu)' },
      { id: 'thoi-vu', name: 'Bảo vệ thời vụ', topic: 'bảo vệ thời vụ, làm Tết' },
      { id: 'co-dong', name: 'Bảo vệ cơ động', topic: 'bảo vệ cơ động' }
    ] },
  { id: 'quan-ly', slug: 'quan-ly', name: 'Việc làm quản lý', topic: 'quản lý ngành bảo vệ',
    roles: [
      { id: 'giam-doc-dieu-hanh', name: 'Giám đốc điều hành', topic: 'giám đốc điều hành công ty bảo vệ' },
      { id: 'quan-ly-nhan-su', name: 'Quản lý nhân sự', topic: 'quản lý nhân sự ngành bảo vệ' },
      { id: 'quan-ly-nghiep-vu', name: 'Quản lý nghiệp vụ', topic: 'quản lý nghiệp vụ bảo vệ' },
      { id: 'giam-sat-khu-vuc', name: 'Giám sát khu vực', topic: 'giám sát khu vực ngành bảo vệ' },
      { id: 'chi-huy-muc-tieu', name: 'Chỉ huy mục tiêu', topic: 'chỉ huy mục tiêu bảo vệ' }
    ] },
  { id: 'hanh-chinh', slug: 'hanh-chinh', name: 'Việc làm hành chính', topic: 'hành chính công ty bảo vệ',
    roles: [
      { id: 'ke-toan', name: 'Kế toán', topic: 'kế toán công ty bảo vệ' },
      { id: 'thu-quy', name: 'Thủ quỹ', topic: 'thủ quỹ công ty bảo vệ' },
      { id: 'thu-kho', name: 'Thủ kho', topic: 'thủ kho công ty bảo vệ' }
    ] },
  { id: 'dao-tao', slug: 'dao-tao', name: 'Việc làm đào tạo', topic: 'đào tạo nghiệp vụ bảo vệ',
    roles: [
      { id: 'giao-vien-dao-tao', name: 'Giáo viên đào tạo nghiệp vụ', topic: 'giáo viên đào tạo nghiệp vụ bảo vệ' }
    ] },
  { id: 'kinh-doanh', slug: 'kinh-doanh', name: 'Việc làm kinh doanh', topic: 'kinh doanh dịch vụ bảo vệ',
    roles: [
      { id: 'nhan-vien-kinh-doanh', name: 'Nhân viên kinh doanh', topic: 'nhân viên kinh doanh dịch vụ bảo vệ' },
      { id: 'cham-soc-khach-hang', name: 'Chăm sóc khách hàng', topic: 'chăm sóc khách hàng công ty bảo vệ' },
      { id: 'marketing-online', name: 'Marketing online (SEO website & Mạng xã hội)', short: 'Marketing online', topic: 'marketing online công ty bảo vệ' }
    ] }
];
export const JOB_ROLES = JOB_GROUPS.flatMap((g) => g.roles.map((r) => ({ ...r, group: g.id })));
export const roleById = (id) => JOB_ROLES.find((r) => r.id === id);
export const groupById = (id) => JOB_GROUPS.find((g) => g.id === id);

// 3. Tin tức: chuyên mục, URL /tin-tuc/<slug>. alias: tên chủ đề cũ của bài đã đăng được xếp vào chuyên mục này
export const POST_CATS = [
  { slug: 'bang-luong', name: 'Bảng lương' },
  { slug: 'canh-bao-lua-dao', name: 'Cảnh báo lừa đảo' },
  { slug: 'nghiep-vu', name: 'Nghiệp vụ' },
  { slug: 'phong-van', name: 'Phỏng vấn' },
  { slug: 'phap-ly', name: 'Pháp lý' },
  { slug: 'tin-tuc-doanh-nghiep', name: 'Tin tức doanh nghiệp' },
  { slug: 'dien-dan-nghe-nghiep', name: 'Diễn đàn nghề nghiệp', alias: ['nghề nghiệp'] }
];
export function postCat(name) {
  const n = String(name || '').trim().toLowerCase();
  return POST_CATS.find((c) => c.name.toLowerCase() === n || (c.alias || []).includes(n)) || null;
}

// 4. Video: chuyên mục, URL /video/<slug>
export const VIDEO_CATS = [
  { slug: 'cam-nang-nghe-nghiep', name: 'Cẩm nang nghề nghiệp' },
  { slug: 'suc-khoe-doi-song', name: 'Sức khỏe và đời sống' },
  { slug: 'van-hoa-doanh-nghiep', name: 'Văn hóa doanh nghiệp' },
  { slug: 'phap-luat-doanh-nghiep', name: 'Pháp luật doanh nghiệp' },
  { slug: 'goc-khach-hang', name: 'Góc khách hàng' },
  { slug: 'du-an-tieu-bieu', name: 'Dự án tiêu biểu' },
  { slug: 'hoi-dap-nhanh', name: 'Hỏi đáp nhanh' }
];
export const videoCatBySlug = (s) => VIDEO_CATS.find((c) => c.slug === s) || null;

// Đuôi URL dành riêng cho trang chuyên mục: bài viết, video mới không được trùng
export const RESERVED_POST_SLUGS = POST_CATS.map((c) => c.slug);
export const RESERVED_VIDEO_SLUGS = VIDEO_CATS.map((c) => c.slug);
