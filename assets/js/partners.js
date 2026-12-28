// Quảng cáo công ty bảo vệ. Mỗi khu vực (trang chủ, tin tức, video, trang con) có các ô đánh số:
// ô công ty đã mua đứng đúng vị trí, ô còn trống lấp bằng quảng cáo quản trị đặt (đúng thứ tự đã xếp).
// Class đặt "spon" (không dùng "ad", "banner") để trình chặn quảng cáo không ẩn nhầm.
import { V, esc, icon, company } from './core.js';
import { PLACES, STRIP, STRIP_SIZES, BOX, ytId } from './ads-data.js';

export const PARTNER_PAGE = '/quang-cao-cong-ty-bao-ve';
// Trang quảng cáo trong quản lý tuyển dụng; chưa đăng nhập thì qua đăng nhập rồi tự về lại trang này
export const ADS_DESK = '/trang-quan-ly-tuyen-dung/top-cong-ty';
export const ADS_LOGIN = '/dang-nhap?vai-tro=nha-tuyen-dung&tiep=' + ADS_DESK;
const live = (a) => !a.expiresAt || a.expiresAt > Date.now();

// Quảng cáo quản trị đặt ở 1 khu vực
export const partnersIn = (slot) => (V.partners || [])
  .filter((a) => !a.company && a.slots?.[slot] != null && live(a))
  .sort((a, b) => a.slots[slot] - b.slots[slot] || a.id - b.id);

// Quảng cáo công ty tự mua: dạng giống quảng cáo quản trị (tên, logo, SĐT theo công ty)
const fromSpot = (s) => {
  const c = company(s.company);
  if (!c) return null;
  return { id: 'cty-' + c.id, company: c.id, name: c.name, title: s.title || '', desc: s.desc || '', img: s.img || c.logo || '', link: s.link || '/cong-ty/' + c.id, phone: c.phone || '' };
};
export const paidSpots = (place) => (V.spots || []).filter((s) => s.place === place && live({ expiresAt: s.endsAt }));

// Danh sách hiển thị theo thứ tự ô 1..n
export function placeAds(place) {
  const n = PLACES[place]?.n || 6;
  const paid = new Map(paidSpots(place).map((s) => [s.pos, fromSpot(s)]).filter((x) => x[1]));
  const house = partnersIn(place);
  const out = [];
  for (let pos = 1; pos <= n; pos++) {
    const a = paid.get(pos) || house.shift();
    if (a) out.push(a);
  }
  return out;
}

// Trang /quang-cao-cong-ty-bao-ve: công ty đang mua quảng cáo (mỗi công ty 1 lần) rồi quảng cáo quản trị
export function allAds() {
  const seen = new Set();
  const paid = (V.spots || []).filter((s) => (s.place || 'top') !== 'top' && !PLACES[s.place]?.video && live({ expiresAt: s.endsAt }))
    .sort((a, b) => a.pos - b.pos).map(fromSpot).filter((a) => a && !seen.has(a.company) && seen.add(a.company));
  return [...paid, ...partnersIn('trang')];
}

const href = (a) => (!a.link ? `href="${PARTNER_PAGE}#cty-${a.id}"` : a.link.startsWith('/') ? `href="${esc(a.link)}"` : `href="${esc(a.link)}" target="_blank" rel="sponsored nofollow noopener"`);
const pic = (a) => (a.img ? `<span class="spon-img"><img src="${esc(a.img)}" alt="${esc(a.name)}" loading="lazy"></span>` : `<span class="spon-img spon-ph">${icon('shield')}</span>`);
const card = (a) => `<a class="spon-card" ${href(a)}>${pic(a)}<span class="spon-body"><b>${esc(a.title || a.name)}</b>${a.title ? `<span>${esc(a.name)}</span>` : ''}</span></a>`;
export const sponCard = card;
// Dải tuyển dụng: 1 hình ngang, bấm vào mở tin tuyển dụng / trang công ty
// Dải tuyển dụng: hình máy tính / máy tính bảng / điện thoại, trình duyệt tự chọn theo bề rộng màn hình
const SRC = { image: 'img', image_md: 'imgMd', image_sm: 'imgSm' };
export const stripLink = (a) => {
  const [lg, md, sm] = STRIP_SIZES, u = (s) => a[SRC[s.key]] || a.img;
  return `<a class="strip-a" ${href(a)}><picture>
    <source media="${lg.media}" srcset="${esc(u(lg))}" width="${lg.w}" height="${lg.h}">
    <source media="${md.media}" srcset="${esc(u(md))}" width="${md.w}" height="${md.h}">
    <img src="${esc(u(sm))}" alt="${esc(a.title || 'Tuyển dụng - ' + a.name)}" width="${sm.w}" height="${sm.h}" loading="lazy"></picture></a>`;
};
// Khung quảng cáo trang chủ (bên phải "Việc làm theo khu vực"): 1 hình dọc, chưa ai mua thì hiện lời mời đăng tin
export const ebPromo = `<img class="eb-img" src="/assets/img/photos/doi-bao-ve-toa-nha.webp" alt="Đội bảo vệ mặc đồng phục chào trước sảnh tòa nhà" loading="lazy" width="1100" height="825">
        <span class="kicker">Dành cho công ty dịch vụ bảo vệ</span>
        <h2>Tuyển đủ quân số trong 24 giờ</h2>
        <p>Đăng tin miễn phí 1 - 4 tuần, nhận cuộc gọi từ ứng viên đã xuất ngũ, có chứng chỉ nghiệp vụ.</p>
        <div class="eb-act">
          <a class="btn btn-gold" href="/trang-quan-ly-tuyen-dung/dang-tin">Đăng tin miễn phí</a>
          <a class="btn btn-ghost" href="/trang-quan-ly-tuyen-dung/tim-ung-vien">Tìm ứng viên</a>
        </div>`;
export const boxLink = (a) => `<a class="ebox-a" ${href(a)}><img src="${esc(a.img)}" alt="${esc(a.title || 'Tuyển dụng - ' + a.name)}" width="${BOX.w}" height="${BOX.h}" loading="lazy"><i class="eb-k">Quảng cáo</i></a>`;
export function boxHtml() {
  const s = paidSpots('trang-chu-khung').find((x) => x.pos === 1), a = s && s.img && fromSpot(s);
  return a ? `<section class="empband eb-ad" aria-label="Quảng cáo" data-ad-place="trang-chu-khung">${boxLink(a)}</section>`
    : `<section class="empband" data-ad-place="trang-chu-khung">${ebPromo}</section>`;
}
// Ô video công ty mua (trang Video): mở YouTube ở tab mới
export const videoAd = (a) => `<a class="vcard vcard-ad" href="${esc(a.link)}" target="_blank" rel="sponsored nofollow noopener">
  <span class="vthumb"><img src="${esc(a.img)}" alt="" loading="lazy" width="480" height="360"><span class="vplay">${icon('play')}</span><i class="vad-k">Quảng cáo</i></span>
  <b>${esc(a.title || a.name)}</b><small>${esc(a.name)}</small></a>`;
// Xen ô video đã mua vào danh sách: ô n đứng ở vị trí n
export function withVideoAds(cards) {
  const paid = new Map(paidSpots('video-o').map((s) => [s.pos, fromSpot(s)]).filter((x) => x[1] && ytId(x[1].link)));
  const rest = [...cards], out = [];
  for (let pos = 1; pos <= PLACES['video-o'].n; pos++) {
    if (paid.has(pos)) out.push(videoAd(paid.get(pos)));
    else if (rest.length) out.push(rest.shift());
  }
  return [...out, ...rest];
}
function stripHtml(slot) {
  const s = paidSpots(slot).find((x) => x.pos === 1), a = s && s.img && { ...fromSpot(s), imgMd: s.imgMd, imgSm: s.imgSm };
  return `<section class="spon-strip" aria-label="Quảng cáo tuyển dụng" data-ad-place="${slot}"${a ? '' : ' hidden'}>
    <p class="spon-k"><span>Quảng cáo tuyển dụng</span></p>
    <div class="strip-box">${a ? stripLink(a) : ''}</div>
  </section>`;
}
// wide: hàng ngang trong trang; không wide: cột bên. Chưa có quảng cáo thì ẩn khối (tài khoản công ty vẫn thấy ô để mua)
export function sponHtml(slot, { wide = true, max = 6 } = {}) {
  if (PLACES[slot]?.strip) return wide ? stripHtml(slot) : ''; // dải chỉ đặt ngang trang, không đặt ở cột bên
  const list = placeAds(slot).slice(0, max);
  return `<section class="spon${wide ? ' spon-wide' : ''}" aria-label="Quảng cáo" data-ad-place="${slot}"${list.length ? '' : ' hidden'}>
    <p class="spon-k"><span>Quảng cáo</span><span class="spon-links"><a href="${PARTNER_PAGE}">Xem tất cả</a></span></p>
    <div class="spon-list n${Math.min(3, list.length)}">${list.map(card).join('')}</div>
  </section>`;
}
