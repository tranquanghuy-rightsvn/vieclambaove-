// Khuôn trang công ty do AI dựng (dùng chung trình duyệt + máy chủ, không đụng window/document)
export const TEXT_MAX = 8000;
export const TEXT_MIN = 80;
// Trang công ty bằng AI: số lượt sửa miễn phí, sau đó mỗi lần sửa trừ tiền vào số dư (đồng)
export const EDIT_FREE = 3;
export const EDIT_PRICE = 10000;
export const IMG_MAX = 5;
export const HEROES = ['full', 'split', 'center', 'card'];
export const FONTS = ['sans', 'serif', 'bold'];
export const CORNERS = ['sharp', 'soft', 'round'];
// Mỗi loại khối có các kiểu trình bày riêng
export const SECTIONS = {
  text: ['side', 'plain', 'lead'],
  cards: ['grid', 'line', 'number', 'dark'],
  steps: ['row', 'column'],
  checklist: ['split', 'box'],
  chips: ['plain'],
  stats: ['band', 'grid'],
  quote: ['photo', 'plain'],
  timeline: ['plain'],
  gallery: ['mosaic', 'slide'],
  faq: ['plain'],
  cta: ['band']
};
export const ICONS = {
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
  building: '<rect x="5" y="2" width="14" height="20" rx="1"/><path d="M9 6h.01M15 6h.01M9 10h.01M15 10h.01M9 14h.01M15 14h.01M10 22v-4h4v4"/>',
  factory: '<path d="M3 22V9l6 4V9l6 4V3h6v19z"/><path d="M8 18h.01M12 18h.01M16 18h.01"/>',
  bank: '<path d="M3 10 12 4l9 6zM5 10v8M10 10v8M14 10v8M19 10v8M3 21h18"/>',
  event: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 10h18M8 2v4M16 2v4"/>',
  person: '<circle cx="12" cy="8" r="4"/><path d="M4 22c0-5 4-8 8-8s8 3 8 8"/>',
  team: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-7 7-7s7 3 7 7M16 4a4 4 0 0 1 0 8M22 21c0-3-2-6-5-6.700"/>',
  car: '<path d="M5 11 7 6h10l2 5M3 17v-4l2-2h14l2 2v4zM6 17v2M18 17v2"/><circle cx="7.500" cy="14" r=".6"/><circle cx="16.500" cy="14" r=".6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  moon: '<path d="M20 14A8 8 0 1 1 10 4a7 7 0 0 0 10 10z"/>',
  radio: '<rect x="6" y="8" width="11" height="14" rx="2"/><path d="M9 8V2M9 12h5M9 16h5"/>',
  heart: '<path d="M12 21S3 15 3 8.500A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 9 1.500C21 15 12 21 12 21z"/>',
  money: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="3"/>',
  home: '<path d="m3 11 9-8 9 8M5 10v11h14V10M10 21v-6h4v6"/>',
  book: '<path d="M4 19V4a2 2 0 0 1 2-2h14v18H6a2 2 0 0 0 0 4h14"/>',
  star: '<path d="m12 2 3 7 7 .600-5.300 4.700 1.600 7.200L12 17.700 5.700 21.500l1.600-7.200L2 9.600 9 9z"/>',
  map: '<path d="M12 22s7-7 7-12a7 7 0 0 0-14 0c0 5 7 12 7 12z"/><circle cx="12" cy="10" r="2.500"/>',
  phone: '<path d="M5 3h4l2 5-2.500 1.500a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
  mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m2 7 10 7 10-7"/>',
  camera: '<path d="m3 6 14 4-2 6-13-4zM6 13v8M2 21h8"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  fire: '<path d="M12 2c1 5 6 7 6 13a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 2 4 4 1-3 1-6 0-10z"/>',
  award: '<circle cx="12" cy="8" r="6"/><path d="m8.500 13-1.500 9 5-3 5 3-1.500-9"/>',
  check: '<path d="m4 12 5 5L20 6"/>'
};
