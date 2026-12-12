// Chế độ chọn vị trí quảng cáo: trang thật của website mở trong iframe ở mục Quảng cáo (trang quản lý nhà tuyển dụng).
// Mọi ô quảng cáo hiện đúng chỗ trên trang: ô trống bấm để mua, ô của công ty mình bấm để gia hạn, ô công ty khác đã mua thì khoá.
// Trang mẹ gửi tình trạng các ô qua postMessage; khung này gửi lại ô được bấm. Chỉ nói chuyện với trang cùng tên miền.
import { $$, esc, icon, company, mono } from './core.js';
import { PLACES, adPrice, vnd } from './ads-data.js';

let state = null, root = null, bound = false;
const day = (ms) => new Date(ms).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
const send = (msg) => window.parent.postMessage(msg, location.origin);

function cell(place, pos) {
  const s = state.spots.find((x) => x.place === place && x.pos === pos);
  const label = place === 'top' ? `Top ${pos}` : `Vị trí ${pos}`;
  if (s && !s.mine) {
    const c = company(s.company);
    return `<div class="pick-cell pick-taken" title="Đã có công ty mua"><i>${label}</i>${c ? mono(c) : ''}<b>${esc(s.name)}</b><small>Đã bán, đến ${day(s.endsAt)}</small></div>`;
  }
  if (s) return `<button type="button" class="pick-cell pick-mine" data-pick="${place}:${pos}"><i>${label}</i>${icon('check')}<b>Công ty bạn</b><small>Đến ${day(s.endsAt)}. Bấm để gia hạn</small></button>`;
  return `<button type="button" class="pick-cell pick-free" data-pick="${place}:${pos}"><i>${label}</i>${icon('plus')}<b>${vnd(adPrice(place, pos))}/ngày</b><small>Còn trống. Bấm để mua</small></button>`;
}

function draw(focus) {
  if (!state || !root) return;
  $$('[data-ad-place]', root).forEach((el) => {
    const place = el.dataset.adPlace, P = PLACES[place];
    if (!P) return;
    const cells = Array.from({ length: P.n }, (_, i) => cell(place, i + 1)).join('');
    el.classList.add('pick-zone');
    el.dataset.pickLabel = `${P.name}: bấm vào ô trống để mua`;
    if (place === 'top') el.innerHTML = cells;
    else {
      const list = el.querySelector('.spon-list');
      if (list) { list.className = 'spon-list pick-list'; list.innerHTML = cells; }
      el.querySelector('.spon-links')?.remove();
    }
  });
  // Chỉ cuộn trong khung (scrollIntoView sẽ cuộn cả trang mẹ)
  const z = focus && root.querySelector(`[data-ad-place="${focus}"]`);
  if (z) { const r = z.getBoundingClientRect(); window.scrollTo(0, Math.max(0, scrollY + r.top - Math.min(120, Math.max(60, (innerHeight - r.height) / 2)))); }
}

export function attach(main) {
  root = main;
  document.documentElement.classList.add('ad-picking');
  draw();
  if (bound) return;
  bound = true;
  // Không cho rời trang, không mở form: chỉ bấm được các ô quảng cáo
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pick]');
    e.preventDefault();
    e.stopImmediatePropagation();
    if (b) { const [place, pos] = b.dataset.pick.split(':'); send({ type: 'vlbv-ad-pick', place, pos: Number(pos) }); }
  }, true);
  document.addEventListener('submit', (e) => { e.preventDefault(); e.stopImmediatePropagation(); }, true);
  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || e.data?.type !== 'vlbv-ads') return;
    state = { spots: e.data.spots || [] };
    draw(e.data.focus);
  });
  send({ type: 'vlbv-ad-ready' });
}
