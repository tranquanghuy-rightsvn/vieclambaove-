// Tài khoản công ty xem trang: các khối "Quảng cáo" hiện đủ ô, ô trống bấm để mua ngay tại chỗ.
// Trang chủ, tin tức, video: 1 dải tuyển dụng ngang; trang con: các ô ở cột bên.
// Trang chủ còn khung hình dọc bên "Việc làm theo khu vực"; trang Video có 3 ô video (link YouTube).
// Bấm ô → chọn số ngày, tải hình, ướm thử ngay trên trang → thanh toán bằng số dư và gửi duyệt.
// Quản trị duyệt thì quảng cáo chạy (tính ngày từ lúc duyệt); không duyệt thì hoàn tiền và công ty thấy lý do.
// Người xem khác không tải file này. Top công ty mua ở trang quản lý tuyển dụng, không ở đây.
import { $, $$, esc, icon, api, busy, toast, modal, closeModal, company, uploadImage, user, activeJobs, url } from './core.js';
import { PLACES, adPrice, posName, AD_DAYS_MAX, vnd, STRIP, STRIP_SIZES, stripSize, BOX, ytId, ytThumb } from './ads-data.js';
import { sponCard, stripLink, boxLink, ebPromo, videoAd } from './partners.js';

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
const sponCard2 = (s) => sponCard({ id: 'x', name: s.name || me().name || 'Công ty của bạn', title: s.title || '', img: s.img || company(s.company)?.logo || me().logo || '', link: s.link || (s.company ? '/cong-ty/' + s.company : '') });

// Ô video: thẻ video như người xem thấy
const vcard = (s) => videoAd({ name: s.name || me().name || 'Công ty của bạn', title: s.title || '', img: s.img || ytThumb(ytId(s.link)), link: s.link || '' });

function cell(a, place, pos) {
  const s = a.spots.find((x) => x.place === place && x.pos === pos), V_ = PLACES[place].video, card = V_ ? vcard : sponCard2;
  const lab = `<i class="buy-pos">${V_ ? 'Ô video' : 'Vị trí'} ${pos}</i>`;
  if (trial && trial.place === place && trial.pos === pos) return `<div class="buy-cell buy-try">${lab}${card({ ...trial, img: trial.image, name: me().name })}<p class="buy-st">Đang ướm thử</p></div>`;
  if (!s) return `<button type="button" class="pick-cell pick-free${V_ ? ' vbuy-free' : ''}" data-buy="${place}:${pos}">${lab}${icon('plus')}<b>${vnd(adPrice(place, pos))}/ngày</b><small>${V_ ? 'Ô video còn trống. Bấm để mua' : 'Còn trống. Bấm để mua'}</small></button>`;
  if (!s.mine && s.pending) return `<div class="pick-cell pick-taken">${lab}<b>Đã có công ty đặt</b><small>Đang chờ duyệt</small></div>`;
  if (!s.mine) return `<div class="buy-cell buy-other">${lab}${card(s)}<p class="buy-st">Đã bán, đến ${day(s.endsAt)}</p></div>`;
  if (s.pending) return `<div class="buy-cell buy-wait">${lab}${card(s)}<p class="buy-st">Chờ quản trị duyệt <button type="button" class="linkbtn" data-unbuy="${s.bookingId}">Huỷ, hoàn tiền</button></p></div>`;
  return `<div class="buy-cell buy-mine">${lab}${card(s)}<p class="buy-st">Của bạn, đến ${day(s.endsAt)} <button type="button" class="linkbtn" data-buy="${place}:${pos}">Gia hạn</button></p></div>`;
}

// Dải tuyển dụng (trang chủ, tin tức, video): 1 ô ngang
const strip = (s) => stripLink({ name: s.name || me().name, title: s.title, img: s.img, imgMd: s.imgMd, imgSm: s.imgSm, link: s.link || '/cong-ty/' + (s.company || me().id) });
// Hình của lượt đang mua (image, image_md, image_sm) → dạng hiển thị
const fImgs = (f) => ({ img: f.image, imgMd: f.image_md, imgSm: f.image_sm });
const allImgs = (f) => STRIP_SIZES.every((z) => f[z.key]);
function stripCell(a, place) {
  const s = a.spots.find((x) => x.place === place && x.pos === 1), size = '3 hình: máy tính, máy tính bảng, điện thoại';
  if (trial && trial.place === place) return `<div class="buy-cell buy-try">${strip({ ...trial, ...fImgs(trial) })}<p class="buy-st">Đang ướm thử</p></div>`;
  if (!s) return `<button type="button" class="strip-free" data-buy="${place}:1">${icon('plus')}<b>Dải quảng cáo tuyển dụng · ${vnd(adPrice(place, 1))}/ngày</b><small>Còn trống. Bấm để mua · ${size}</small></button>`;
  if (!s.mine && s.pending) return `<div class="strip-free strip-taken"><b>Đã có công ty đặt</b><small>Đang chờ duyệt</small></div>`;
  if (!s.mine) return `<div class="buy-cell buy-other">${strip(s)}<p class="buy-st">Đã bán, đến ${day(s.endsAt)}</p></div>`;
  if (s.pending) return `<div class="buy-cell buy-wait">${strip(s)}<p class="buy-st">Chờ quản trị duyệt <button type="button" class="linkbtn" data-unbuy="${s.bookingId}">Huỷ, hoàn tiền</button></p></div>`;
  return `<div class="buy-cell buy-mine">${strip(s)}<p class="buy-st">Của bạn, đến ${day(s.endsAt)} <button type="button" class="linkbtn" data-buy="${place}:1">Gia hạn</button></p></div>`;
}

// Khung trang chủ: hình dọc; còn trống thì vẫn hiện lời mời đăng tin, kèm nút mua
const boxShow = (s) => boxLink({ name: s.name || me().name, title: s.title, img: s.img, link: s.link || '/cong-ty/' + (s.company || me().id) });
function boxDraw(a, el, place) {
  const s = a.spots.find((x) => x.place === place && x.pos === 1);
  let inner = ebPromo, st;
  if (trial && trial.place === place) { inner = boxShow({ ...trial, img: trial.image }); st = 'Đang ướm thử'; }
  else if (!s) st = `<button type="button" class="ebox-free" data-buy="${place}:1">${icon('plus')}Mua khung này · ${vnd(adPrice(place, 1))}/ngày</button>`;
  else if (!s.mine && s.pending) st = 'Đã có công ty đặt, đang chờ duyệt';
  else if (!s.mine) { if (s.img) inner = boxShow(s); st = `Đã bán, đến ${day(s.endsAt)}`; }
  else { inner = boxShow(s); st = s.pending ? `Chờ quản trị duyệt <button type="button" class="linkbtn" data-unbuy="${s.bookingId}">Huỷ, hoàn tiền</button>` : `Của bạn, đến ${day(s.endsAt)} <button type="button" class="linkbtn" data-buy="${place}:1">Gia hạn</button>`; }
  el.classList.toggle('eb-ad', inner !== ebPromo);
  el.classList.add('ebox-buy');
  el.innerHTML = `${inner}<div class="ebox-st">${st}</div>`;
}
// Trang Video: 3 ô đầu danh sách, video thường xếp sau
function videoDraw(a, el, place) {
  if (!el._org) el._org = $$('.vcard:not(.vcard-ad)', el).map((x) => x.outerHTML);
  el.innerHTML = Array.from({ length: PLACES[place].n }, (_, i) => cell(a, place, i + 1)).join('') + el._org.join('');
}

function draw(a) {
  if (!root || !a) return;
  $$('[data-ad-place]', root).forEach((el) => {
    const place = el.dataset.adPlace, P = PLACES[place];
    if (!P || place === 'top') return;
    if (P.box) return boxDraw(a, el, place);
    if (P.video) return videoDraw(a, el, place);
    el.hidden = false;
    el.classList.add('spon-buy');
    const rej = a.bookings.filter((b) => b.place === place && b.status === 'rejected' && Date.now() - b.reviewed_at < RECENT);
    $('.spon-k', el).innerHTML = `<span>${P.strip ? 'Quảng cáo tuyển dụng' : 'Quảng cáo'} · <b>Tài khoản công ty:</b> bấm ô trống để mua</span><span class="spon-links">Số dư <b>${vnd(a.balance)}</b><a href="${PAY}">Nạp tiền</a></span>`;
    el.querySelector('.buy-rej')?.remove();
    if (rej.length) $('.spon-k', el).insertAdjacentHTML('afterend', `<div class="buy-rej">${rej.map((b) => `<p>${icon('alert', 'ico-s')}<span>Quảng cáo ${esc(posName(place, b.pos))} không được duyệt: <b>${esc(b.note)}</b>. Đã hoàn ${vnd(b.amount)} vào số dư.</span></p>`).join('')}</div>`);
    if (P.strip) { $('.strip-box', el).innerHTML = stripCell(a, place); return; }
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
    const res = await api('/employer/ads/buy', { method: 'POST', body: { place: t.place, pos: t.pos, days: t.days, total: t.days * adPrice(t.place, t.pos), image: t.image, image_md: t.image_md, image_sm: t.image_sm, title: t.title, link: t.link } });
    trial = null; bar(a); closeModal(); refresh(res);
    toast(`Đã trừ ${vnd(t.days * adPrice(t.place, t.pos))}, quảng cáo đang chờ duyệt. Không duyệt sẽ được hoàn tiền.`);
  } catch (err) { stop(); toast(err.message, 'alert'); }
}

function buyBox(a, place, pos) {
  const P = PLACES[place], price = adPrice(place, pos);
  const own = a.spots.find((s) => s.place === place && s.mine);
  if (own && own.pos !== pos) { toast(`Công ty đang giữ ${posName(place, own.pos)} ở khu vực này. Mỗi khu vực chỉ giữ 1 vị trí.`, 'alert'); return; }
  const renew = own && own.pos === pos && !own.pending;
  const f = trial && trial.place === place && trial.pos === pos ? { ...trial } : { place, pos, days: 7, image: '', image_md: '', image_sm: '', title: '', link: '' };
  // Link khi bấm: tin tuyển dụng đang đăng của công ty, trang công ty, hoặc website khác
  const myJobs = activeJobs().filter((j) => j.company === me().id);
  const home = '/cong-ty/' + me().id, opts = [[home, 'Trang công ty'], ...myJobs.map((j) => [url.job(j), 'Tin: ' + j.title])];
  const other = f.link && !opts.some((o) => o[0] === f.link);
  const imgHint = P.strip ? `Hình dải ngang ${STRIP.w}×${STRIP.h} (tỉ lệ 5:1), tối đa 2MB. Nên ghi rõ vị trí tuyển, lương, số điện thoại`
    : P.box ? `Hình dọc, đề xuất ${BOX.w}×${BOX.h} px, tối đa 2MB. Nên ghi rõ vị trí tuyển, lương, số điện thoại` : 'Hình quảng cáo (ảnh ngang, nên tỉ lệ 16:10, tối đa 2MB)';
  const noImg = (t) => `<p class="mute buy-noimg">${icon('file')}${t}</p>`;
  // Quảng cáo hình: khung xem trước cũng là nút chọn hình (bấm vào khung để chọn / đổi hình)
  const pickTip = (has) => `<span class="pick-tip"${has ? '' : ' hidden'}>${icon('file', 'ico-s')}Bấm để đổi hình</span>`;
  const shown = (key) => (P.strip ? (f[key] ? `<img src="${esc(f[key])}" alt="">` : noImg('Bấm để chọn hình'))
    : !f.image ? noImg('Bấm để chọn hình') : P.box ? boxShow({ ...f, img: f.image }) : sponCard2({ ...f, img: f.image, name: me().name }));
  const fileIn = (key, label) => `<input class="pick-in" type="file" data-img="${key}" accept="image/jpeg,image/png,image/webp" aria-label="${esc(label)}">`;
  const pickHtml = P.strip
    ? `<div class="field"><span>Hình dải tuyển dụng: cần đủ 3 phiên bản, trang tự hiện hình hợp với màn hình người xem. Bấm vào từng khung để chọn hình. Nên lưu dạng <b>.webp</b> cho nhẹ, ghi rõ vị trí tuyển, lương, số điện thoại.</span>
        <div class="sv-list">${STRIP_SIZES.map((z) => `<label class="sv sv-${z.key} sv-pick"><span class="sv-cap"><b>${z.name}</b> ${z.w}×${z.h} px (tỉ lệ ${z.ratio}), tối đa ${z.kb}KB</span><em data-imgw="${z.key}" hidden></em>
          <span class="pick-frame" data-prev="${z.key}">${shown(z.key)}</span>${pickTip(!!f[z.key])}${fileIn(z.key, 'Hình ' + z.name)}</label>`).join('')}</div></div>`
    : `<div class="field"><span>${imgHint}</span><label class="buy-pick ${P.box ? 'buy-prev-box' : 'spon buy-prev'}"><span class="pick-frame" data-prev="image">${shown('image')}</span>${pickTip(!!f.image)}${fileIn('image', 'Hình quảng cáo')}</label></div>`;
  const upHtml = P.video
    ? `<label class="field"><span>Link video YouTube</span><input class="input" id="buyYt" type="url" maxlength="300" value="${esc(f.link)}" placeholder="https://www.youtube.com/watch?v=..."></label>`
    : pickHtml;
  const box = modal(`<h2>${renew ? 'Gia hạn' : 'Mua'} ${esc(posName(place, pos))}</h2>
    <p class="mute">${esc(P.where)}. Giá <b>${vnd(price)}</b> một ngày. ${renew ? `Cộng thêm ngày vào hạn hiện tại (${day(own.endsAt)}), giữ nguyên hình.` : 'Trả bằng số dư. Quảng cáo chạy sau khi quản trị duyệt, số ngày tính từ lúc duyệt. Không duyệt sẽ hoàn tiền và báo lý do.'}</p>
    ${renew ? '' : `<div class="buy-form">
      <div class="stack">
        ${upHtml}
        <label class="field"><span>${P.video ? 'Tiêu đề video (hiện dưới hình)' : P.strip ? 'Nội dung tuyển dụng ngắn (không bắt buộc, dùng làm chú thích hình)' : 'Dòng tiêu đề (không bắt buộc, bỏ trống hiện tên công ty)'}</span><input class="input" id="buyTitle" maxlength="120" value="${esc(f.title)}" placeholder="${P.video ? 'Công ty bảo vệ ABC tuyển 50 bảo vệ' : 'Tuyển 50 bảo vệ, lương 9-11 triệu'}"></label>
        ${P.video ? '' : `<label class="field"><span>Bấm vào mở</span><select class="input" id="buySel">${opts.map(([v, t]) => `<option value="${esc(v)}"${v === (f.link || home) ? ' selected' : ''}>${esc(t)}</option>`).join('')}<option value="khac"${other ? ' selected' : ''}>Website khác</option></select></label>
        <label class="field" id="buyLinkF"${other ? '' : ' style="display:none"'}><span>Link website</span><input class="input" id="buyLink" type="url" maxlength="300" value="${other ? esc(f.link) : ''}" placeholder="https://"></label>`}
      </div>
      ${P.video ? '<div><p class="buy-prev-h">Xem trước</p><div class="buy-prev-v" id="buyPrev"></div></div>' : ''}
    </div>`}
    <label class="field"><span>Số ngày (1 đến ${AD_DAYS_MAX})</span><input class="input" id="buyDays" type="number" min="1" max="${AD_DAYS_MAX}" value="${f.days}"></label>
    <div class="ad-dayq">${[1, 7, 15, 30].map((n) => `<button type="button" class="btn btn-quiet btn-s" data-days="${n}">${n} ngày</button>`).join('')}</div>
    <ul class="kv"><li><span>Tổng tiền</span><b id="buySum"></b></li><li><span>Số dư</span><b>${vnd(a.balance)}</b></li></ul>
    <p class="ad-short" id="buyShort" hidden>Số dư không đủ. <a href="${PAY}">Nạp thêm tiền</a></p>
    <div class="form-foot"><button class="btn btn-quiet" type="button" data-close>Huỷ</button>${renew ? '' : '<button class="btn btn-line" type="button" id="buyTry">Ướm thử trên trang</button>'}<button class="btn btn-primary" type="button" id="buyOk">${icon('check')}${renew ? 'Gia hạn' : 'Thanh toán và gửi duyệt'}</button></div>`);
  const days = () => Number($('#buyDays', box).value);
  const read = () => {
    if (!renew) {
      f.title = $('#buyTitle', box).value.trim();
      if (P.video) { f.link = $('#buyYt', box).value.trim(); const id = ytId(f.link); f.image = id ? ytThumb(id) : ''; }
      else {
        const sel = $('#buySel', box).value;
        $('#buyLinkF', box).style.display = sel === 'khac' ? '' : 'none';
        f.link = sel === 'khac' ? $('#buyLink', box).value.trim() : sel === home ? '' : sel;
      }
    }
    f.days = days();
  };
  const draw2 = () => {
    read();
    const ok = Number.isInteger(f.days) && f.days >= 1 && f.days <= AD_DAYS_MAX, sum = ok ? f.days * price : 0;
    $('#buySum', box).textContent = ok ? vnd(sum) : '';
    $('#buyShort', box).hidden = !ok || sum <= a.balance;
    const imgs = P.strip ? allImgs(f) : P.video ? !!(ytId(f.link) && f.title) : !!f.image;
    $('#buyOk', box).disabled = !ok || sum > a.balance || (!renew && !imgs);
    if (!renew) {
      $('#buyTry', box).disabled = !ok || !imgs;
      if (P.video) $('#buyPrev', box).innerHTML = ytId(f.link) ? vcard({ ...f, img: f.image }) : noImg('Dán link YouTube để xem trước');
      // Thẻ quảng cáo có dòng tiêu đề: vẽ lại khi gõ tiêu đề / đổi link
      else if (!P.strip) $('[data-prev="image"]', box).innerHTML = shown('image');
    }
  };
  $$('input, select', box).forEach((i) => i.type !== 'file' && i.addEventListener('input', draw2));
  $$('[data-days]', box).forEach((b) => b.addEventListener('click', () => { $('#buyDays', box).value = b.dataset.days; draw2(); }));
  $('#buyShort a', box).addEventListener('click', () => closeModal());
  // Tải hình; dải tuyển dụng báo nếu tỉ lệ hình lệch nhiều so với cỡ yêu cầu (vẫn cho dùng)
  const ratioOf = (file) => new Promise((ok) => { const i = new Image(); i.onload = () => { ok(i.naturalWidth / i.naturalHeight); URL.revokeObjectURL(i.src); }; i.onerror = () => ok(0); i.src = URL.createObjectURL(file); });
  $$('[data-img]', box).forEach((inp) => inp.addEventListener('change', async (e) => {
    const file = e.target.files[0], key = inp.dataset.img, frame = $(`[data-prev="${key}"]`, box), tip = inp.closest('label').querySelector('.pick-tip');
    if (!file) return;
    const z = stripSize(key), warn = P.strip && $(`[data-imgw="${key}"]`, box);
    if (warn) { const r = await ratioOf(file), want = z.w / z.h; warn.hidden = !r || Math.abs(r - want) / want < 0.12; warn.textContent = `Hình đang tỉ lệ ${r.toFixed(1)}:1, nên dùng ${z.ratio} kẻo bị cắt mất chữ`; }
    // Dải tuyển dụng: gửi nguyên hình (không nén lại để chữ không bị mờ), quá dung lượng thì từ chối
    if (P.strip) {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { toast('Chỉ nhận ảnh WEBP, JPG hoặc PNG.', 'alert'); e.target.value = ''; return; }
      if (file.size > z.kb * 1024) { toast(`Hình ${z.name} quá lớn (${Math.ceil(file.size / 1024)}KB), tối đa ${z.kb}KB. Hãy lưu lại dạng .webp hoặc giảm chất lượng.`, 'alert'); e.target.value = ''; return; }
    }
    frame.innerHTML = noImg('Đang tải hình…');
    try {
      const up = () => { const fd = new FormData(); fd.append('file', file, file.name); return api('/employer/ads/image?v=' + key, { method: 'POST', body: fd }); };
      f[key] = (await (P.strip ? up() : uploadImage('/employer/ads/image', file))).url;
      frame.innerHTML = shown(key); tip.hidden = false;
      draw2();
    } catch (err) { frame.innerHTML = shown(key); toast(err.message, 'alert'); }
    e.target.value = '';
  }));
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
  load().then((a) => { draw(a); document.dispatchEvent(new Event('vlbv:ads')); }, () => {});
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
