// Vị trí quảng cáo + bảng giá (dùng chung trình duyệt + máy chủ)
export const AD_DAYS_MAX = 30;
export const DEP_MIN = 10000;
export const DEP_MAX = 50000000;
export const vnd = (n) => Number(n).toLocaleString('vi-VN') + 'đ';
// Mã ngân hàng (chuẩn VietQR)
export const BANKS = [['970436', 'Vietcombank'], ['970415', 'VietinBank'], ['970418', 'BIDV'], ['970405', 'Agribank'], ['970422', 'MB Bank'], ['970407', 'Techcombank'], ['970416', 'ACB'], ['970432', 'VPBank'], ['970423', 'TPBank'], ['970403', 'Sacombank'], ['970437', 'HDBank'], ['970441', 'VIB'], ['970443', 'SHB'], ['970431', 'Eximbank'], ['970426', 'MSB'], ['970440', 'SeABank'], ['970448', 'OCB'], ['970449', 'LPBank'], ['970428', 'Nam A Bank'], ['970419', 'NCB'], ['970427', 'VietABank'], ['970409', 'Bac A Bank'], ['970412', 'PVcomBank'], ['970429', 'SCB'], ['970425', 'ABBANK']];

// Bảng giá (đ/ngày) theo yêu cầu khách "sửa 6" (12/2026)
export const HOME_AD_PRICE = 150000;
// Top công ty tiêu biểu: 36 vị trí = 6 hàng x 6, giá theo hàng; hàng 5 trở đi đồng giá
export const TOP_ROW_PRICES = [50000, 40000, 30000, 20000, 10000, 10000];
export const PLACES = {
  top: { name: 'Top công ty tiêu biểu', short: 'Top', n: 36, page: '/', where: 'Trang chủ, mục "Công ty bảo vệ tuyển dụng tiêu biểu"' },
  // Dải tuyển dụng: 1 hình ngang cả bề rộng trang, bấm vào mở tin tuyển dụng
  'trang-chu': { name: 'Dải tuyển dụng trang chủ', short: 'Trang chủ', n: 1, strip: true, page: '/', price: HOME_AD_PRICE, where: 'Dải ngang trên trang chủ, ngay dưới mục loại công việc' },
  // Khung bên phải mục "Việc làm theo khu vực" trên trang chủ: 1 hình dọc
  'trang-chu-khung': { name: 'Khung quảng cáo trang chủ', short: 'Khung trang chủ', n: 1, box: true, page: '/', price: 100000, where: 'Trang chủ, khung bên phải mục "Việc làm theo khu vực"' },
  'tin-tuc': { name: 'Dải tuyển dụng trang Tin tức', short: 'Tin tức', n: 1, strip: true, page: '/tin-tuc', price: 50000, where: 'Dải ngang trên đầu danh sách bài viết' },
  video: { name: 'Dải tuyển dụng trang Video', short: 'Video', n: 1, strip: true, page: '/video', price: 50000, where: 'Dải ngang trên đầu danh sách video' },
  // Ô video: công ty gửi link YouTube, video đứng ở ô đã mua trong danh sách trang Video
  'video-o': { name: 'Ô video trang Video', short: 'Ô video', n: 3, video: true, page: '/video', price: 20000, where: '3 ô video đầu danh sách trang Video' },
  'trang-con': { name: 'Quảng cáo trang con', short: 'Trang con', n: 6, page: '/viec-lam-bao-ve', price: 20000, where: 'Cột bên trang danh sách việc làm, chi tiết tin, trang chủ đề' }
};
// Mã video YouTube từ link (youtube.com/watch?v=, youtu.be/, /shorts/, /embed/)
export const ytId = (link) => (String(link || '').match(/^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?:[?&#/].*)?$/) || [])[1] || '';
export const ytThumb = (id) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
// Khung trang chủ: hình dọc đề xuất
export const BOX = { w: 760, h: 900 };
export const PLACE_IDS = Object.keys(PLACES);
// Link mở trang và cuộn tới đúng khu vực quảng cáo (assets/js/ad-focus.js)
export const PLACE_HASH = '#vi-tri-';
export const placeUrl = (place) => PLACES[place].page + PLACE_HASH + place;
export const adPrice = (place, pos) => (place === 'top' ? TOP_ROW_PRICES[Math.ceil(pos / 6) - 1] : Math.round(PLACES[place].price));
export const posName = (place, pos) => (place === 'top' ? `Top ${pos}` : PLACES[place]?.strip ? `Dải tuyển dụng ${PLACES[place].short}` : PLACES[place]?.box ? PLACES[place].name : PLACES[place]?.video ? `Ô video ${pos}` : `${PLACES[place]?.short || place} - vị trí ${pos}`);
// Dải tuyển dụng: 3 phiên bản hình, trang tự chọn theo cỡ màn hình
export const STRIP = { w: 1200, h: 240 };
export const STRIP_SIZES = [
  // kb: dung lượng tối đa (nên dùng .webp chất lượng 80-85: thường 40-80KB máy tính, 25-50KB điện thoại)
  { key: 'image', name: 'Máy tính', w: 1200, h: 240, ratio: '5:1', kb: 200, media: '(min-width: 1024px)' },
  { key: 'image_md', name: 'Máy tính bảng', w: 960, h: 320, ratio: '3:1', kb: 200, media: '(min-width: 641px)' },
  { key: 'image_sm', name: 'Điện thoại', w: 640, h: 320, ratio: '2:1', kb: 150, media: '' }
];
export const stripSize = (key) => STRIP_SIZES.find((z) => z.key === key);
