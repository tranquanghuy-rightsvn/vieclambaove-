import { esc, icon, crumbs, user } from '../core.js';
import { allAds, PARTNER_PAGE, ADS_DESK, ADS_LOGIN } from '../partners.js';
import { PLACES, PLACE_IDS, placeUrl, TOP_ROW_PRICES, AD_DAYS_MAX, vnd } from '../ads-data.js';
import { EDIT_FREE, EDIT_PRICE } from '../company-page-data.js';

// Mỗi gói: hợp với nhu cầu nào (tên, vị trí, giá lấy từ bảng giá PLACES)
const FIT = {
  top: 'Đưa logo và tên công ty vào nhóm nổi bật trên trang chủ. Hiện ngay sau khi mua.',
  'trang-chu': 'Hình ngang cả bề rộng trang chủ, bấm vào mở tin tuyển dụng của công ty.',
  'trang-chu-khung': 'Một hình dọc lớn, chỉ dành cho 1 công ty tại một thời điểm.',
  'tin-tuc': 'Tiếp cận người đang đọc về lương, nghiệp vụ và kinh nghiệm xin việc.',
  video: 'Hình ngang trên đầu trang video nghề bảo vệ.',
  'video-o': 'Đưa video YouTube giới thiệu công ty lên đầu danh sách video.',
  'trang-con': 'Hiện cạnh tin tuyển dụng, đúng lúc ứng viên đang chọn việc.'
};
const priceOf = (id) => (id === 'top' ? `${vnd(Math.min(...TOP_ROW_PRICES))} - ${vnd(Math.max(...TOP_ROW_PRICES))}` : vnd(PLACES[id].price));

// Nút tới trang quảng cáo trong quản lý tuyển dụng, tuỳ người xem
function buyBtn(cls, label) {
  const u = user();
  if (u && u.role !== 'employer') return `<button type="button" class="${cls}" data-toast="Bạn đang dùng tài khoản người tìm việc. Hãy đăng xuất rồi đăng nhập tài khoản nhà tuyển dụng để mua quảng cáo.">${label}</button>`;
  return `<a class="${cls}" href="${u ? ADS_DESK : ADS_LOGIN}">${label}</a>`;
}

export default function () {
  const list = allAds();
  const plan = (id) => { const p = PLACES[id]; return `<article class="plan">
      <h3>${esc(p.name)}</h3>
      <p class="plan-price"><b>${priceOf(id)}</b><span>/ngày</span></p>
      <p>${FIT[id] || ''}</p>
      <ul><li>${icon('pin', 'ico-s')}<span>${esc(p.where)}</span></li><li>${icon('list', 'ico-s')}<span>${p.n} vị trí</span></li></ul>
      <p class="plan-act">${buyBtn('btn btn-primary btn-s', 'Đăng ký gói')}<a class="btn btn-soft btn-s" href="${placeUrl(id)}">Xem vị trí</a></p>
    </article>`; };
  const row = (a) => `<article class="pt-row" id="cty-${a.id}">
    <div class="pt-img">${a.img ? `<img src="${esc(a.img)}" alt="${esc(a.name)}" loading="lazy">` : `<span class="spon-ph">${icon('shield')}</span>`}</div>
    <div class="pt-body">
      <h3>${esc(a.name)}</h3>
      ${a.title ? `<p class="pt-title">${esc(a.title)}</p>` : ''}
      ${a.desc ? `<p class="pt-desc">${esc(a.desc)}</p>` : ''}
      <p class="pt-act">
        ${a.phone ? `<a class="btn btn-primary btn-s" href="tel:${esc(a.phone.replace(/[^\d+]/g, ''))}">${icon('phone')}${esc(a.phone)}</a>` : ''}
        ${!a.link ? '' : a.link.startsWith('/') ? `<a class="btn btn-soft btn-s" href="${esc(a.link)}">Xem trang công ty</a>` : `<a class="btn btn-soft btn-s" href="${esc(a.link)}" target="_blank" rel="sponsored nofollow noopener">Xem website</a>`}
      </p>
    </div>
  </article>`;
  return {
    nav: 'partners', title: 'Quảng cáo công ty bảo vệ: các gói và bảng giá', canonical: PARTNER_PAGE,
    desc: 'Các gói quảng cáo dành cho công ty bảo vệ trên Việc Làm Bảo Vệ: vị trí hiển thị, giá theo ngày và cách đăng ký.',
    html: `<div class="wrap plans-page">
      ${crumbs([['Trang chủ', '/'], ['Quảng cáo', null]])}
      <section class="pt-cta">
        <div><h1>Quảng cáo công ty bảo vệ</h1>
        <p>Đưa công ty và tin tuyển dụng của bạn tới người đang tìm việc bảo vệ. Chọn vị trí, chọn số ngày (1 đến ${AD_DAYS_MAX}), trả theo ngày.</p></div>
        <p class="pt-act">${buyBtn('btn btn-gold', icon('star') + (user()?.role === 'employer' ? 'Vào trang quảng cáo' : 'Đăng nhập để đăng ký gói'))}<a class="btn btn-ghost" href="tel:0986864878">${icon('phone')}09 86 86 48 78</a></p>
      </section>
      <h2>Các gói quảng cáo</h2>
      <div class="plans">${PLACE_IDS.map(plan).join('')}</div>
      <h2>Cách đăng ký</h2>
      <ol class="pay-steps"><li><b>1</b>Đăng nhập tài khoản nhà tuyển dụng</li><li><b>2</b>Nạp tiền bằng mã QR</li><li><b>3</b>Chọn vị trí, số ngày, tải hình</li><li><b>4</b>Quảng cáo chạy sau khi được duyệt</li></ol>
      <p class="mute">Top công ty tiêu biểu hiện ngay, không cần duyệt. Quảng cáo không được duyệt sẽ được hoàn tiền vào số dư.</p>
      <h2>Dịch vụ khác cho nhà tuyển dụng</h2>
      <ul class="plans-more"><li><b>Đăng tin tuyển dụng:</b> miễn phí.</li><li><b>Trang công ty bằng AI:</b> ${EDIT_FREE} lượt miễn phí, sau đó ${vnd(EDIT_PRICE)}/lần.</li></ul>
      ${list.length ? `<h2>Công ty đang quảng cáo</h2><p class="mute">Nội dung do công ty đặt quảng cáo cung cấp.</p><div class="pt-list">${list.map(row).join('')}</div>` : ''}
    </div>`
  };
}
