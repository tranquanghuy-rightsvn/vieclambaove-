// Mở link "Xem vị trí" / "Mở trang để mua" (#vi-tri-<mã vị trí>): cuộn tới đúng khu vực quảng cáo và viền sáng.
// Người xem chưa mua được (không phải tài khoản công ty) mà ô còn trống, đang ẩn: hiện khung mẫu để biết vị trí nằm ở đâu.
import { $, $$, esc, icon } from './core.js';
import { PLACES, TOP_ROW_PRICES, vnd } from './ads-data.js';

export function focusAd(root, place, employer) {
  const P = PLACES[place], el = P && $(`[data-ad-place="${place}"]`, root);
  if (!el) return;
  if (el.hidden && !employer) {
    el.hidden = false;
    $('.strip-box, .spon-list', el).innerHTML = `<div class="strip-free ad-sample">${icon('pin')}<b>${esc(P.name)} · ${vnd(P.price ?? Math.min(...TOP_ROW_PRICES))}/ngày</b><small>Quảng cáo của công ty bạn sẽ hiện ở đây</small></div>`;
  }
  const show = (smooth) => {
    // Ô video: chỉ các ô đầu danh sách là quảng cáo, phần còn lại là video thường
    const spots = P.video ? [...el.children].slice(0, P.n) : [el];
    $$('.ad-spot', root).forEach((x) => x.classList.remove('ad-spot'));
    spots.forEach((x) => x.classList.add('ad-spot'));
    if (spots[0]) spots[0].scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: spots[0].offsetHeight > innerHeight * 0.6 ? 'start' : 'center' });
  };
  show();
  // Hình tải xong hoặc ô mua hiện ra làm trang xê dịch: canh lại, dừng ngay khi người xem tự cuộn
  const stop = new AbortController(), opt = { signal: stop.signal, passive: true };
  ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach((t) => addEventListener(t, () => stop.abort(), opt));
  document.addEventListener('vlbv:leave', () => stop.abort(), opt);
  document.addEventListener('vlbv:ads', () => show(), opt);
  [400, 1200, 2500].forEach((ms) => setTimeout(() => { if (!stop.signal.aborted) show(true); }, ms));
  setTimeout(() => stop.abort(), 6000);
}
