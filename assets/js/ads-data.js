// Vị trí mục "Công ty bảo vệ tuyển dụng tiêu biểu" (dùng chung trình duyệt + máy chủ)
export const AD_SPOTS = 10;                                  // Top 1 → Top 10
export const adPrice = (pos) => 110000 - 10000 * pos;        // Top 1: 100.000đ/ngày, mỗi bậc dưới giảm 10.000đ
export const AD_DAYS_MAX = 30;
export const DEP_MIN = 10000;
export const DEP_MAX = 50000000;
export const vnd = (n) => Number(n).toLocaleString('vi-VN') + 'đ';
// Mã ngân hàng (chuẩn VietQR)
export const BANKS = [['970436', 'Vietcombank'], ['970415', 'VietinBank'], ['970418', 'BIDV'], ['970405', 'Agribank'], ['970422', 'MB Bank'], ['970407', 'Techcombank'], ['970416', 'ACB'], ['970432', 'VPBank'], ['970423', 'TPBank'], ['970403', 'Sacombank'], ['970437', 'HDBank'], ['970441', 'VIB'], ['970443', 'SHB'], ['970431', 'Eximbank'], ['970426', 'MSB'], ['970440', 'SeABank'], ['970448', 'OCB'], ['970449', 'LPBank'], ['970428', 'Nam A Bank'], ['970419', 'NCB'], ['970427', 'VietABank'], ['970409', 'Bac A Bank'], ['970412', 'PVcomBank'], ['970429', 'SCB'], ['970425', 'ABBANK']];
// Ô "Quảng cáo" trên trang (khối spon ở trang Tin tức, Video): NTD tự mua bằng số dư
export const PAGE_SLOTS = [['tin-tuc', 'Trang Tin tức và bài viết'], ['video', 'Trang Video']];
export const PAGE_AD_PRICE = 50000;                          // đ/ngày cho mỗi trang
export const PAGE_AD_MAX = 6;                                // số công ty mua tối đa cùng lúc ở 1 trang
