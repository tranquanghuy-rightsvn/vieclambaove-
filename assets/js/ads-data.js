// Vị trí quảng cáo + bảng giá (dùng chung trình duyệt + máy chủ)
export const AD_DAYS_MAX = 30;
export const DEP_MIN = 10000;
export const DEP_MAX = 50000000;
export const vnd = (n) => Number(n).toLocaleString('vi-VN') + 'đ';
// Mã ngân hàng (chuẩn VietQR)
export const BANKS = [['970436', 'Vietcombank'], ['970415', 'VietinBank'], ['970418', 'BIDV'], ['970405', 'Agribank'], ['970422', 'MB Bank'], ['970407', 'Techcombank'], ['970416', 'ACB'], ['970432', 'VPBank'], ['970423', 'TPBank'], ['970403', 'Sacombank'], ['970437', 'HDBank'], ['970441', 'VIB'], ['970443', 'SHB'], ['970431', 'Eximbank'], ['970426', 'MSB'], ['970440', 'SeABank'], ['970448', 'OCB'], ['970449', 'LPBank'], ['970428', 'Nam A Bank'], ['970419', 'NCB'], ['970427', 'VietABank'], ['970409', 'Bac A Bank'], ['970412', 'PVcomBank'], ['970429', 'SCB'], ['970425', 'ABBANK']];

// Giá quảng cáo trang chủ (đ/ngày); trang Tin tức, Video = 1/3, trang con = 1/2
export const HOME_AD_PRICE = 150000;
// Top công ty tiêu biểu: 24 vị trí = 4 hàng x 6, giá theo hàng
export const TOP_ROW_PRICES = [100000, 70000, 50000, 30000];
export const PLACES = {
  top: { name: 'Top công ty tiêu biểu', short: 'Top', n: 24, page: '/', where: 'Trang chủ, mục "Công ty bảo vệ tuyển dụng tiêu biểu"' },
  // Dải tuyển dụng: 1 hình ngang cả bề rộng trang, bấm vào mở tin tuyển dụng
  'trang-chu': { name: 'Dải tuyển dụng trang chủ', short: 'Trang chủ', n: 1, strip: true, page: '/', price: HOME_AD_PRICE, where: 'Dải ngang trên trang chủ, ngay dưới mục loại công việc' },
  'tin-tuc': { name: 'Dải tuyển dụng trang Tin tức', short: 'Tin tức', n: 1, strip: true, page: '/tin-tuc', price: HOME_AD_PRICE / 3, where: 'Dải ngang trên đầu danh sách bài viết' },
  video: { name: 'Dải tuyển dụng trang Video', short: 'Video', n: 1, strip: true, page: '/video', price: HOME_AD_PRICE / 3, where: 'Dải ngang trên đầu danh sách video' },
  'trang-con': { name: 'Quảng cáo trang con', short: 'Trang con', n: 6, page: '/viec-lam-bao-ve', price: HOME_AD_PRICE / 2, where: 'Cột bên trang danh sách việc làm, chi tiết tin, trang chủ đề' }
};
export const PLACE_IDS = Object.keys(PLACES);
export const adPrice = (place, pos) => (place === 'top' ? TOP_ROW_PRICES[Math.ceil(pos / 6) - 1] : Math.round(PLACES[place].price));
export const posName = (place, pos) => (place === 'top' ? `Top ${pos}` : PLACES[place]?.strip ? `Dải tuyển dụng ${PLACES[place].short}` : `${PLACES[place]?.short || place} - vị trí ${pos}`);
// Dải tuyển dụng: 3 phiên bản hình, trang tự chọn theo cỡ màn hình
export const STRIP = { w: 1200, h: 240 };
export const STRIP_SIZES = [
  // kb: dung lượng tối đa (nên dùng .webp chất lượng 80-85: thường 40-80KB máy tính, 25-50KB điện thoại)
  { key: 'image', name: 'Máy tính', w: 1200, h: 240, ratio: '5:1', kb: 200, media: '(min-width: 1024px)' },
  { key: 'image_md', name: 'Máy tính bảng', w: 960, h: 320, ratio: '3:1', kb: 200, media: '(min-width: 641px)' },
  { key: 'image_sm', name: 'Điện thoại', w: 640, h: 320, ratio: '2:1', kb: 150, media: '' }
];
export const stripSize = (key) => STRIP_SIZES.find((z) => z.key === key);
