import { esc, icon, crumbs } from '../core.js';
import { allAds, PARTNER_PAGE, BUY_PAGE_AD } from '../partners.js';

export default function () {
  const list = allAds();
  const row = (a) => `<article class="pt-row" id="cty-${a.id}">
    <div class="pt-img">${a.img ? `<img src="${esc(a.img)}" alt="${esc(a.name)}" loading="lazy">` : `<span class="spon-ph">${icon('shield')}</span>`}</div>
    <div class="pt-body">
      <h2>${esc(a.name)}</h2>
      ${a.title ? `<p class="pt-title">${esc(a.title)}</p>` : ''}
      ${a.desc ? `<p class="pt-desc">${esc(a.desc)}</p>` : ''}
      <p class="pt-act">
        ${a.phone ? `<a class="btn btn-primary btn-s" href="tel:${esc(a.phone.replace(/[^\d+]/g, ''))}">${icon('phone')}${esc(a.phone)}</a>` : ''}
        ${!a.link ? '' : a.link.startsWith('/') ? `<a class="btn btn-soft btn-s" href="${esc(a.link)}">Xem trang công ty</a>` : `<a class="btn btn-soft btn-s" href="${esc(a.link)}" target="_blank" rel="sponsored nofollow noopener">Xem website</a>`}
      </p>
    </div>
  </article>`;
  return {
    nav: 'partners', title: 'Quảng cáo công ty bảo vệ', canonical: PARTNER_PAGE,
    desc: 'Giới thiệu các công ty bảo vệ, công ty dịch vụ bảo vệ. Đặt quảng cáo tại trang tin tức và video của Việc Làm Bảo Vệ.',
    html: `<div class="wrap" style="padding-top:20px">
      ${crumbs([['Trang chủ', '/'], ['Quảng cáo công ty bảo vệ', null]])}
      <h1 class="page-h">Quảng cáo công ty bảo vệ</h1>
      <p class="mute">Nội dung do công ty đặt quảng cáo cung cấp.</p>
      <div class="pt-list">${list.length ? list.map(row).join('') : '<div class="empty"><h3>Chưa có công ty quảng cáo</h3><p class="mute">Công ty của bạn có thể xuất hiện đầu tiên tại đây.</p></div>'}</div>
      <section class="pt-cta">
        <div><h2>Đặt quảng cáo công ty bảo vệ</h2>
        <p>Hiện ở trang chủ, trang tin tức, trang video, các trang việc làm và trang này. Đăng nhập tài khoản công ty, các ô còn trống hiện ngay trên trang: bấm ô, tải hình, ướm thử rồi thanh toán bằng số dư. Quảng cáo chạy sau khi quản trị duyệt, không duyệt được hoàn tiền.</p>
        <div class="pt-shots"><img src="/assets/img/ads/vi-tri-tin-tuc.webp" alt="Vị trí quảng cáo ở trang Tin tức" width="1098" height="531" loading="lazy"><img src="/assets/img/ads/vi-tri-video.webp" alt="Vị trí quảng cáo ở trang Video" width="1098" height="531" loading="lazy"></div></div>
        <p class="pt-act"><a class="btn btn-gold" href="${BUY_PAGE_AD}">${icon('star')}Đăng nhập để mua quảng cáo</a><a class="btn btn-ghost" href="tel:0986864878">${icon('phone')}09 86 86 48 78</a><a class="btn btn-ghost" href="mailto:vieclambaove@gmail.com">${icon('send')}Gửi email</a></p>
      </section>
    </div>`
  };
}
