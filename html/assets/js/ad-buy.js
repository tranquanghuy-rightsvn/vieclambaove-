// Tài khoản công ty xem trang: các khối "Quảng cáo" hiện đủ ô, ô trống bấm để mua ngay tại chỗ.
// Bấm ô → chọn số ngày, tải hình, ướm thử ngay trên trang → thanh toán bằng số dư và gửi duyệt.
// Quản trị duyệt thì quảng cáo chạy (tính ngày từ lúc duyệt); không duyệt thì hoàn tiền và công ty thấy lý do.
// Người xem khác không tải file này. Top công ty mua ở trang quản lý tuyển dụng, không ở đây.
import { $, $$, esc, icon, api, busy, toast, modal, closeModal, company, uploadImage, user } from './core.js';
import { PLACES, adPrice, posName, AD_DAYS_MAX, vnd } from './ads-data.js';
import { sponCard } from './partners.js';

const PAY = '/trang-quan-ly-tuyen-dung/thanh-toan';
const RECENT = 14 * 864e5; // báo quảng cáo bị từ chối trong 14 ngày
let cache = null, cacheAt = 0, root = null, trial = null, bound = false;
const load = (force) => {
  if (force || !cache || Date.now() - cacheAt > 30000) { cacheAt = Date.now(); cache = api('/employer/ads'); cache.catch(() => { cache = null; }); }
  return cache;
};
const day = (ms) => new Date(ms).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
const me = () => { const c = user()?.company; return company(c?.id) || c || {}; };
// Thẻ quảng cáo đúng như người xem thấy
const card = (s) => sponCard({ id: 'x', name: s.name || me().name || 'Công ty của bạn', title: s.title || '', img: s.img || company(s.company)?.logo || me().logo || '', link: s.link || (s.company ? '/cong-ty/' + s.company : '') });

function cell(a, place, pos) {
  const s = a.spots.find((x) => x.place === place && x.pos === pos);
  const lab = `<i class="buy-pos">Vị trí ${pos}</i>`;
  if (trial && trial.place === place && trial.pos === pos) return `<div class="buy-cell buy-try">${lab}${card({ ...trial, img: trial.image, name: me().name })}<p class="buy-st">Đang ướm thử</p></div>`;
  if (!s) return `<button type="button" class="pick-cell pick-free" data-buy="${place}:${pos}">${lab}${icon('plus')}<b>${vnd(adPrice(place, pos))}/ngày</b><small>Còn trống. Bấm để mua</small></button>`;
  if (!s.mine && s.pending) return `<div class="pick-cell pick-taken">${lab}<b>Đã có công ty đặt</b><small>Đang chờ duyệt</small></div>`;
  if (!s.mine) return `<div class="buy-cell buy-other">${lab}${card(s)}<p class="buy-st">Đã bán, đến ${day(s.endsAt)}</p></div>`;
  if (s.pending) return `<div class="buy-cell buy-wait">${lab}${card(s)}<p class="buy-st">Chờ quản trị duyệt <button type="button" class="linkbtn" data-unbuy="${s.bookingId}">Huỷ, hoàn tiền</button></p></div>`;
  return `<div class="buy-cell buy-mine">${lab}${card(s)}<p class="buy-st">Của bạn, đến ${day(s.endsAt)} <button type="button" class="linkbtn" data-buy="${place}:${pos}">Gia hạn</button></p></div>`;
}

function draw(a) {
  if (!root || !a) return;
  $$('[data-ad-place]', root).forEach((el) => {
    const place = el.dataset.adPlace, P = PLACES[place];
    if (!P || place === 'top') return;
    el.hidden = false;
    el.classList.add('spon-buy');
    const rej = a.bookings.filter((b) => b.place === place && b.status === 'rejected' && Date.now() - b.reviewed_at < RECENT);
    $('.spon-k', el).innerHTML = `<span>Quảng cáo · <b>Tài khoản công ty:</b> bấm ô trống để mua</span><span class="spon-links">Số dư <b>${vnd(a.balance)}</b><a href="${PAY}">Nạp tiền</a></span>`;
    el.querySelector('.buy-rej')?.remove();
    if (rej.length) $('.spon-k', el).insertAdjacentHTML('afterend', `<div class="buy-rej">${rej.map((b) => `<p>${icon('alert', 'ico-s')}<span>Quảng cáo ${esc(posName(place, b.pos))} không được duyệt: <b>${esc(b.note)}</b>. Đã hoàn ${vnd(b.amount)} vào số dư.</span></p>`).join('')}</div>`);
    const list = $('.spon-list', el);
    list.className = 'spon-list pick-list';
    list.innerHTML = Array.from({ length: P.n }, (_, i) => cell(a, place, i + 1)).join('');
  });
}

const refresh = (res) => { cache = Promise.resolve(res); cacheAt = Date.now(); draw(res); };

// Thanh dưới màn hình khi đang ướm thử
function bar(a) {
  document.getElementById('buyBar')?.remove();
  if (!trial) return;
  const total = trial.days * adPrice(trial.place, trial.pos);
  document.body.insertAdjacentHTML('beforeend', `<div class="buy-bar" id="buyBar"><div class="wrap"><span>Đang ướm thử <b>${esc(posName(trial.place, trial.pos))}</b> · ${trial.days} ngày · <b>${vnd(total)}</b></span>
    <span class="buy-bar-acts"><button class="btn btn-quiet btn-s" type="button" data-try="edit">Sửa</button><button class="btn btn-quiet btn-s" type="button" data-try="off">Huỷ</button><button class="btn btn-primary btn-s" type="button" data-try="pay" ${total > a.balance ? 'disabled' : ''}>${icon('check')}Thanh toán và gửi duyệt</button></span></div></div>`);
}

async function submit(btn, a) {
  const t = trial, stop = busy(btn, 'Đang gửi…');
  try {
    const res = await api('/employer/ads/buy', { method: 'POST', body: { place: t.place, pos: t.pos, days: t.days, total: t.days * adPrice(t.place, t.pos), image: t.image, title: t.title, link: t.link } });
    trial = null; bar(a); closeModal(); refresh(res);
    toast(`Đã trừ ${vnd(t.days * adPrice(t.place, t.pos))}, quảng cáo đang chờ duyệt. Không duyệt sẽ được hoàn tiền.`);
  } catch (err) { stop(); toast(err.message, 'alert'); }
}

function buyBox(a, place, pos) {
  const P = PLACES[place], price = adPrice(place, pos);
  const own = a.spots.find((s) => s.place === place && s.mine);
  if (own && own.pos !== pos) { toast(`Công ty đang giữ ${posName(place, own.pos)} ở khu vực này. Mỗi khu vực chỉ giữ 1 vị trí.`, 'alert'); return; }
  const renew = own && own.pos === pos && !own.pending;
  const f = trial && trial.place === place && trial.pos === pos ? { ...trial } : { place, pos, days: 7, image: '', title: '', link: '' };
  const box = modal(`<h2>${renew ? 'Gia hạn' : 'Mua'} ${esc(posName(place, pos))}</h2>
    <p class="mute">${esc(P.where)}. Giá <b>${vnd(price)}</b> một ngày. ${renew ? `Cộng thêm ngày vào hạn hiện tại (${day(own.endsAt)}), giữ nguyên hình.` : 'Trả bằng số dư. Quảng cáo chạy sau khi quản trị duyệt, số ngày tính từ lúc duyệt. Không duyệt sẽ hoàn tiền và báo lý do.'}</p>
    ${renew ? '' : `<div class="buy-form">
      <div class="stack">
        <div class="field"><span>Hình quảng cáo (ảnh ngang, nên tỉ lệ 16:10, tối đa 2MB)</span><label class="btn btn-quiet btn-s upload" style="position:relative;align-self:flex-start">${icon('file')}<span id="buyImgL">${f.image ? 'Đổi hình' : 'Chọn hình'}</span><input type="file" id="buyImg" accept="image/jpeg,image/png,image/webp"></label></div>
        <label class="field"><span>Dòng tiêu đề (không bắt buộc, bỏ trống hiện tên công ty)</span><input class="input" id="buyTitle" maxlength="120" value="${esc(f.title)}" placeholder="Tuyển 50 bảo vệ, lương 9-11 triệu"></label>
        <label class="field"><span>Link khi bấm vào (không bắt buộc, mặc định trang công ty)</span><input class="input" id="buyLink" type="url" maxlength="300" value="${esc(f.link)}" placeholder="https://"></label>
      </div>
      <div><p class="buy-prev-h">Xem trước</p><div class="spon buy-prev" id="buyPrev"></div></div>
    </div>`}
    <label class="field"><span>Số ngày (1 đến ${AD_DAYS_MAX})</span><input class="input" id="buyDays" type="number" min="1" max="${AD_DAYS_MAX}" value="${f.days}"></label>
    <div class="ad-dayq">${[1, 7, 15, 30].map((n) => `<button type="button" class="btn btn-quiet btn-s" data-days="${n}">${n} ngày</button>`).join('')}</div>
    <ul class="kv"><li><span>Tổng tiền</span><b id="buySum"></b></li><li><span>Số dư</span><b>${vnd(a.balance)}</b></li></ul>
    <p class="ad-short" id="buyShort" hidden>Số dư không đủ. <a href="${PAY}">Nạp thêm tiền</a></p>
    <div class="form-foot"><button class="btn btn-quiet" type="button" data-close>Huỷ</button>${renew ? '' : '<button class="btn btn-line" type="button" id="buyTry">Ướm thử trên trang</button>'}<button class="btn btn-primary" type="button" id="buyOk">${icon('check')}${renew ? 'Gia hạn' : 'Thanh toán và gửi duyệt'}</button></div>`);
  const days = () => Number($('#buyDays', box).value);
  const read = () => { if (!renew) { f.title = $('#buyTitle', box).value.trim(); f.link = $('#buyLink', box).value.trim(); } f.days = days(); };
  const draw2 = () => {
    read();
    const ok = Number.isInteger(f.days) && f.days >= 1 && f.days <= AD_DAYS_MAX, sum = ok ? f.days * price : 0;
    $('#buySum', box).textContent = ok ? vnd(sum) : '';
    $('#buyShort', box).hidden = !ok || sum <= a.balance;
    $('#buyOk', box).disabled = !ok || sum > a.balance || (!renew && !f.image);
    if (!renew) {
      $('#buyTry', box).disabled = !ok || !f.image;
      $('#buyPrev', box).innerHTML = f.image ? card({ ...f, img: f.image, name: me().name }) : `<p class="mute buy-noimg">${icon('file')}Chọn hình để xem trước</p>`;
    }
  };
  $$('input', box).forEach((i) => i.type !== 'file' && i.addEventListener('input', draw2));
  $$('[data-days]', box).forEach((b) => b.addEventListener('click', () => { $('#buyDays', box).value = b.dataset.days; draw2(); }));
  $('#buyShort a', box).addEventListener('click', () => closeModal());
  $('#buyImg', box)?.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    $('#buyImgL', box).textContent = 'Đang tải…';
    try { f.image = (await uploadImage('/employer/ads/image', file)).url; $('#buyImgL', box).textContent = 'Đổi hình'; draw2(); } catch (err) { $('#buyImgL', box).textContent = 'Chọn hình'; toast(err.message, 'alert'); }
    e.target.value = '';
  });
  draw2();
  $('#buyTry', box)?.addEventListener('click', () => {
    read(); trial = f; closeModal(); draw(a); bar(a);
    root.querySelector(`[data-ad-place="${place}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
  $('#buyOk', box).addEventListener('click', async (e) => {
    read();
    if (!renew) { trial = f; return submit(e.currentTarget, a); }
    const stop = busy(e.currentTarget, 'Đang xử lý…');
    try {
      refresh(await api('/employer/ads/buy', { method: 'POST', body: { place, pos, days: f.days, total: f.days * price } }));
      closeModal(); toast(`Đã gia hạn ${posName(place, pos)}.`);
    } catch (err) { stop(); toast(err.message, 'alert'); }
  });
}

export function attach(main) {
  root = main;
  load().then(draw, () => {});
  if (bound) return;
  bound = true;
  document.addEventListener('vlbv:leave', () => { trial = null; document.getElementById('buyBar')?.remove(); });
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-buy], [data-unbuy], [data-try]');
    if (!b || !(b.closest('#main') || b.closest('#buyBar'))) return;
    e.preventDefault();
    let a;
    try { a = await load(); } catch (err) { toast(err.message, 'alert'); return; }
    if (b.dataset.buy) { const [p, n] = b.dataset.buy.split(':'); buyBox(a, p, Number(n)); return; }
    if (b.dataset.unbuy) {
      const stop = busy(b, 'Đang huỷ…');
      try { refresh(await api(`/employer/ads/booking/${b.dataset.unbuy}/cancel`, { method: 'POST', body: {} })); toast('Đã huỷ quảng cáo, tiền đã hoàn vào số dư.'); } catch (err) { stop(); toast(err.message, 'alert'); }
      return;
    }
    if (b.dataset.try === 'edit') buyBox(a, trial.place, trial.pos);
    if (b.dataset.try === 'off') { trial = null; bar(a); draw(a); }
    if (b.dataset.try === 'pay') submit(b, a);
  });
}
