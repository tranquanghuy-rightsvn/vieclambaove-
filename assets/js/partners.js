// Quảng cáo công ty bảo vệ: chọn quảng cáo theo vị trí, đúng thứ tự quản trị đã xếp.
// Class đặt "spon" (không dùng "ad", "banner") để trình chặn quảng cáo không ẩn nhầm.
import { V, esc, icon } from './core.js';

export const PARTNER_PAGE = '/quang-cao-cong-ty-bao-ve';
export const partnersIn = (slot) => (V.partners || [])
  .filter((a) => a.slots?.[slot] != null && (!a.expiresAt || a.expiresAt > Date.now()))
  .sort((a, b) => a.slots[slot] - b.slots[slot] || a.id - b.id);

const href = (a) => (!a.link ? `href="${PARTNER_PAGE}#cty-${a.id}"` : a.link.startsWith('/') ? `href="${esc(a.link)}"` : `href="${esc(a.link)}" target="_blank" rel="sponsored nofollow noopener"`);
const pic = (a) => (a.img ? `<span class="spon-img"><img src="${esc(a.img)}" alt="${esc(a.name)}" loading="lazy"></span>` : `<span class="spon-img spon-ph">${icon('shield')}</span>`);
const card = (a) => `<a class="spon-card" ${href(a)}>${pic(a)}<span class="spon-body"><b>${esc(a.title || a.name)}</b>${a.title ? `<span>${esc(a.name)}</span>` : ''}</span></a>`;
export const BUY_PAGE_AD = '/trang-quan-ly-tuyen-dung/quang-cao#qc-trang';
const empty = `<a class="spon-empty" href="${BUY_PAGE_AD}">${icon('plus', 'ico-s')}<b>Vị trí quảng cáo công ty bảo vệ</b><span>Nhà tuyển dụng mua ngay tại đây</span></a>`;

// wide: hàng ngang trong trang; không wide: cột bên
export function sponHtml(slot, { wide = true, max = 6 } = {}) {
  const list = partnersIn(slot).slice(0, max);
  return `<section class="spon${wide ? ' spon-wide' : ''}" aria-label="Quảng cáo">
    <p class="spon-k"><span>Quảng cáo</span>${list.length ? `<span class="spon-links">${list.length < max ? `<a href="${BUY_PAGE_AD}">Đặt quảng cáo</a>` : ''}<a href="${PARTNER_PAGE}">Xem tất cả</a></span>` : ''}</p>
    <div class="spon-list n${Math.min(3, list.length)}">${list.length ? list.map(card).join('') : empty}</div>
  </section>`;
}
