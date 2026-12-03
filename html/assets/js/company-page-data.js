// Khuôn thông tin trang công ty do AI dựng (dùng chung trình duyệt + máy chủ, không đụng window/document)
export const INFO_FIELDS = [
  { id: 'slogan', label: 'Khẩu hiệu', max: 150, ph: 'An toàn của bạn là trách nhiệm của chúng tôi' },
  { id: 'phone', label: 'Số điện thoại', max: 40, ph: '028 1234 5678' },
  { id: 'email', label: 'Email', max: 120, ph: 'lienhe@congty.vn' },
  { id: 'size', label: 'Quy mô', max: 40, ph: '200 nhân viên' },
  { id: 'founded', label: 'Năm thành lập', max: 4, ph: '2012' },
  { id: 'address', label: 'Địa chỉ trụ sở', max: 250, ph: 'Số nhà, đường, phường, tỉnh/thành' },
  { id: 'services', label: 'Dịch vụ cung cấp', max: 1500, area: 1, req: 1, ph: 'Bảo vệ chung cư, nhà máy, ngân hàng, sự kiện; vệ sĩ...' },
  { id: 'areas', label: 'Khu vực hoạt động', max: 500, area: 1, ph: 'TP.HCM, Bình Dương, Đồng Nai...' },
  { id: 'clients', label: 'Khách hàng, mục tiêu tiêu biểu', max: 1000, area: 1, ph: 'Chung cư A, nhà máy B...' },
  { id: 'strengths', label: 'Điểm mạnh', max: 1200, area: 1, ph: 'Đội cơ động trực ngày đêm, có phòng nghiệp vụ riêng...' },
  { id: 'training', label: 'Đào tạo nhân viên', max: 1000, area: 1, ph: 'Nghiệp vụ, phòng cháy, võ thuật, học bao lâu...' },
  { id: 'benefits', label: 'Chế độ cho nhân viên bảo vệ', max: 1200, area: 1, ph: 'Lương đúng ngày, bảo hiểm, chỗ ở, đồng phục...' },
  { id: 'history', label: 'Lịch sử, thành tích', max: 1200, area: 1, ph: 'Quá trình phát triển, bằng khen, chứng nhận...' },
  { id: 'extra', label: 'Thông tin khác', max: 2000, area: 1, ph: 'Bất cứ điều gì bạn muốn người xem biết' }
];

export const THEMES = {
  navy: { name: 'xanh đậm' }, blue: { name: 'xanh dương' }, green: { name: 'xanh lá' }, red: { name: 'đỏ' },
  gold: { name: 'vàng đồng' }, black: { name: 'đen' }, teal: { name: 'xanh ngọc' }, purple: { name: 'tím' }
};

export const BLOCKS = ['intro', 'services', 'strengths', 'clients', 'areas', 'benefits', 'recruit', 'faq'];
