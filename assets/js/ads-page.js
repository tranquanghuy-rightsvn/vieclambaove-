// Tài khoản nhà tuyển dụng: Thanh toán (nạp tiền qua mã QR, quản trị xác minh) + Quảng cáo (bấm thẳng vào ô trên trang thật để mua)
import { $, $$, esc, icon, api, busy, toast, modal, closeModal } from './core.js';
import { PLACES, adPrice, posName, AD_DAYS_MAX, DEP_MIN, vnd } from './ads-data.js';
import { qrSvg, vietQr } from './qr.js';

const PAY = '/trang-quan-ly-tuyen-dung/thanh-toan';
const day = (ms) => new Date(ms).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
const ST = { pending: ['st-wait', 'Chờ xác minh'], done: ['st-live', 'Đã cộng tiền'], rejected: ['st-soon', 'Không nhận được tiền'], cancelled: ['st-off', 'Đã huỷ'] };
const failBox = (href) => `<div class="empty"><h3>Không tải được dữ liệu</h3><a class="btn btn-primary" href="${href}">Thử lại</a></div>`;

const post = async (btn, path, body, msg, reload, label = 'Đang xử lý…') => {
  const stop = busy(btn, label);
  try { await api(path, { method: 'POST', body }); toast(msg); closeModal(); reload(); } catch (err) { stop(); toast(err.message, 'alert'); }
};

/* ================= Thanh toán ================= */
// Lịch sử giao dịch: tiền nạp (+) và tiền đã dùng (-), mới nhất trước
function history(a) {
  const rows = [
    ...a.deposits.map((d) => ({ t: d.created_at, what: `Nạp tiền, mã ${esc(d.code)}`, amt: d.status === 'done' ? d.received : d.amount, plus: true, st: d.status, note: d.note })),
    ...a.bookings.map((b) => ({ t: b.created_at || b.starts_at, what: `${PLACES[b.place]?.name || 'Quảng cáo'}: ${posName(b.place, b.pos)}, ${b.days} ngày${b.amount ? '' : ' (chuyển từ quảng cáo cũ)'}`, amt: b.amount })),
    ...(a.orders || []).map((o) => ({ t: o.created_at, what: `${PLACES[o.slot]?.name || 'Quảng cáo trên trang'}, ${o.days} ngày`, amt: o.amount }))
  ].sort((x, y) => y.t - x.t);
  if (!rows.length) return '';
  return `<section class="panel"><div class="panel-h"><h2>Lịch sử giao dịch</h2></div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Ngày</th><th>Nội dung</th><th class="num">Số tiền</th><th>Trạng thái</th></tr></thead><tbody>${rows.map((r) => `<tr>
    <td>${day(r.t)}</td><td>${r.what}</td>
    <td class="num"><b class="${r.plus ? (r.st === 'done' ? 'pay-in' : 'mute') : 'pay-out'}">${r.plus ? '+' : '-'}${vnd(r.amt)}</b></td>
    <td>${r.plus ? `<span class="${ST[r.st][0]}"><b>${ST[r.st][1]}</b></span>${r.note ? `<br><small class="mute">${esc(r.note)}</small>` : ''}` : '<span class="mute">Trừ số dư</span>'}</td></tr>`).join('')}</tbody></table></div></section>`;
}

export function payView(a) {
  if (!a) return failBox(PAY);
  const wait = a.deposits.filter((d) => d.status === 'pending');
  return `<div class="desk-title"><div><h1>Thanh toán</h1><p>Nạp tiền vào tài khoản bằng chuyển khoản qua mã QR. Quản trị xác minh xong, số dư dùng để mua quảng cáo và các dịch vụ khác của website.</p></div></div>
  <ol class="pay-steps"><li><b>1</b>Chọn số tiền</li><li><b>2</b>Quét mã QR, chuyển khoản đúng nội dung</li><li><b>3</b>Quản trị xác minh, cộng vào số dư</li><li><b>4</b>Dùng số dư mua dịch vụ</li></ol>
  <div class="ad-top">
    <section class="formcard ad-bal"><span>Số dư</span><b>${vnd(a.balance)}</b>${wait.length ? `<small class="mute">${wait.length} lệnh nạp chờ xác minh</small>` : ''}<a class="btn btn-soft btn-s" href="/trang-quan-ly-tuyen-dung/quang-cao">${icon('star')}Mua quảng cáo</a></section>
    <section class="formcard"><h3>Nạp tiền</h3>
      ${a.bank ? `<div class="ad-quick">${[200000, 500000, 1000000, 2000000, 5000000].map((n) => `<button type="button" class="btn btn-quiet btn-s" data-amt="${n}">${vnd(n)}</button>`).join('')}</div>
      <form id="adDep" class="ad-dep"><label class="field"><span>Hoặc nhập số tiền (từ ${vnd(DEP_MIN)})</span><input class="input" name="amount" inputmode="numeric" placeholder="500.000" required></label><button class="btn btn-primary" type="submit">${icon('card')}Tạo mã QR</button></form>` : '<p class="mute">Chưa mở nạp tiền. Vui lòng liên hệ 09 86 86 48 78.</p>'}
    </section>
  </div>
  ${a.bank ? wait.map((d) => `<section class="formcard ad-pay">
    <div class="ad-qrbox" data-qr="${d.id}"></div>
    <div><h3>Chuyển khoản ${vnd(d.amount)}</h3>
      <ul class="kv"><li><span>Ngân hàng</span><b>${esc(a.bank.bank)}</b></li><li><span>Số tài khoản</span><b>${esc(a.bank.account)}</b></li><li><span>Chủ tài khoản</span><b>${esc(a.bank.holder)}</b></li><li><span>Số tiền</span><b>${vnd(d.amount)}</b></li><li><span>Nội dung</span><b>${esc(d.code)}</b></li></ul>
      <p class="mute">Quét mã bằng ứng dụng ngân hàng hoặc chuyển khoản <b>đúng nội dung ${esc(d.code)}</b>. Tiền được cộng vào số dư sau khi quản trị xác minh (thường trong giờ làm việc).</p>
      <button class="linkbtn" type="button" data-cancel="${d.id}">Huỷ lệnh này</button></div></section>`).join('') : ''}
  ${history(a)}`;
}

export function payMount(root, a, reload) {
  $$('[data-qr]', root).forEach((el) => {
    const d = a.deposits.find((x) => x.id === Number(el.dataset.qr));
    el.innerHTML = qrSvg(vietQr({ bin: a.bank.bin, account: a.bank.account, amount: d.amount, memo: d.code }));
  });
  const form = $('#adDep', root);
  if (!form) return;
  const read = () => Number(form.elements.amount.value.replace(/\D/g, ''));
  const create = (btn, amount) => {
    if (amount < DEP_MIN) { toast(`Số tiền nạp ít nhất ${vnd(DEP_MIN)}.`, 'alert'); return; }
    post(btn, '/employer/ads/deposit', { amount }, 'Đã tạo mã QR. Chuyển khoản theo thông tin bên dưới.', reload);
  };
  form.elements.amount.addEventListener('input', (e) => { const n = read(); e.target.value = n ? n.toLocaleString('vi-VN') : ''; });
  $$('[data-amt]', root).forEach((b) => b.addEventListener('click', () => create(b, Number(b.dataset.amt))));
  form.addEventListener('submit', (e) => { e.preventDefault(); create(e.submitter, read()); });
  $$('[data-cancel]', root).forEach((b) => b.addEventListener('click', () => post(b, `/employer/ads/deposit/${b.dataset.cancel}/cancel`, {}, 'Đã huỷ lệnh nạp.', reload)));
}

/* ================= Quảng cáo ================= */
// Mỗi tab mở trang thật tương ứng trong khung xem trước; Top công ty và Quảng cáo trang chủ cùng nằm ở trang chủ
const TABS = Object.entries(PLACES).map(([id, P]) => ({ id, ...P }));
let cur = 'top';
const priceText = (id) => (id === 'top' ? `${vnd(adPrice('top', 24))} - ${vnd(adPrice('top', 1))}/ngày` : `${vnd(adPrice(id, 1))}/ngày`);

export function adsView(a) {
  if (!a) return failBox('/trang-quan-ly-tuyen-dung/quang-cao');
  const mine = a.spots.filter((s) => s.mine);
  const c = a.content || {};
  const P = PLACES[cur];
  return `<div class="desk-title"><div><h1>Quảng cáo</h1><p>Chọn khu vực, rồi bấm thẳng vào ô còn trống trên trang để mua. Trả bằng số dư, hiện trên website sau ít phút.</p></div>
    <div class="ad-balpill"><span>Số dư <b>${vnd(a.balance)}</b></span><a class="btn btn-primary btn-s" href="${PAY}">${icon('plus')}Nạp tiền</a></div></div>
  <div class="pick-tabs" role="tablist">${TABS.map((t) => `<button type="button" role="tab" class="pick-tab${t.id === cur ? ' on' : ''}" aria-selected="${t.id === cur}" data-tab="${t.id}"><b>${t.name}</b><span>${t.n} vị trí · ${priceText(t.id)}</span></button>`).join('')}</div>
  <section class="pick-box">
    <p class="pick-where" id="pickWhere">${icon('pin')}<span><b>${esc(P.name)}:</b> ${esc(P.where)}.${cur === 'top' ? ' Hàng 1 (Top 1-6) giá cao nhất, mỗi hàng dưới rẻ hơn.' : ''}</span></p>
    <div class="pick-legend"><span><i class="lg-free"></i>Còn trống, bấm để mua</span><span><i class="lg-mine"></i>Của công ty bạn, bấm để gia hạn</span><span><i class="lg-taken"></i>Đã có công ty mua</span></div>
    <div class="pick-frame" id="pickFrame"><div class="pick-bar"><i></i><i></i><i></i><span id="pickUrl">vieclambaove.vn${P.page === '/' ? '' : P.page}</span></div>
      <div class="pick-view"><iframe id="pickIframe" title="Xem trước vị trí quảng cáo" src="${P.page}?chon-quang-cao=1" loading="lazy"></iframe></div></div>
  </section>
  ${mine.length ? `<section class="panel"><div class="panel-h"><h2>Quảng cáo đang chạy</h2></div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Khu vực</th><th>Vị trí</th><th>Đến</th><th></th></tr></thead><tbody>${mine.map((s) => `<tr><td>${esc(PLACES[s.place]?.name || s.place)}</td><td><b>${posName(s.place, s.pos)}</b></td><td>${day(s.endsAt)}</td><td><div class="acts"><button class="btn btn-line btn-s" type="button" data-renew="${s.place}:${s.pos}">Gia hạn</button></div></td></tr>`).join('')}</tbody></table></div></section>` : ''}
  <section class="panel" id="qc-noi-dung"><div class="panel-h"><h2>Nội dung quảng cáo</h2><span class="mute">Dùng cho ô quảng cáo ở trang chủ, tin tức, video, trang con</span></div>
    <form id="padForm" class="stack pad-form">
      <p class="mute" style="margin:0">Tên và logo lấy theo thông tin công ty. Top công ty tiêu biểu chỉ hiện tên, logo, số việc đang tuyển.</p>
      ${contentFields(c)}
      <div><button class="btn btn-line btn-s" type="submit">Lưu nội dung</button></div>
    </form></section>
  <p class="mute">Lịch sử mua và nạp tiền xem ở mục <a href="${PAY}">Thanh toán</a>. Đã mua không hoàn tiền.</p>`;
}

const contentFields = (c = {}) => `<label class="field"><span>Tiêu đề quảng cáo</span><input class="input" name="title" minlength="5" maxlength="120" required placeholder="Dịch vụ bảo vệ chuyên nghiệp 24/7, tuyển 50 bảo vệ" value="${esc(c.title || '')}"></label>
      <label class="field"><span>Mô tả ngắn (không bắt buộc)</span><textarea class="input" name="desc" rows="2" maxlength="300" placeholder="Giới thiệu ngắn về công ty, dịch vụ, quyền lợi">${esc(c.desc || '')}</textarea></label>
      <label class="field"><span>Link website (không bắt buộc, bỏ trống thì dẫn về trang công ty)</span><input class="input" name="link" type="url" maxlength="300" placeholder="https://" value="${esc(c.link || '')}"></label>`;

export function adsMount(root, a, reload) {
  const frame = $('#pickFrame', root), ifr = $('#pickIframe', root);
  if (!frame) return;
  // Trang thật dựng ở khổ máy tính (1280px) rồi thu nhỏ vừa khung; màn hình hẹp giữ khổ thật
  const fit = () => {
    const w = frame.clientWidth, view = ifr.parentElement, big = w >= 700, s = big ? w / 1280 : 1, h = big ? 640 : 560;
    view.style.height = h + 'px';
    Object.assign(ifr.style, { width: (big ? 1280 : w) + 'px', height: Math.round(h / s) + 'px', transform: `scale(${s})` });
  };
  fit();
  const ro = new ResizeObserver(fit);
  ro.observe(frame);
  const share = () => ifr.contentWindow?.postMessage({ type: 'vlbv-ads', spots: a.spots, focus: cur }, location.origin);

  const buy = (place, pos) => {
    const P = PLACES[place], own = a.spots.find((s) => s.place === place && s.mine), taken = a.spots.find((s) => s.place === place && s.pos === pos);
    if (taken && !taken.mine) { toast(`${posName(place, pos)} đã có công ty mua. Vui lòng chọn ô còn trống.`, 'alert'); return; }
    if (own && own.pos !== pos) { toast(`Công ty đang giữ ${posName(place, own.pos)} ở khu vực này. Mỗi khu vực chỉ giữ 1 vị trí, bấm vào ô đó để gia hạn.`, 'alert'); return; }
    const price = adPrice(place, pos), renew = !!own, needContent = place !== 'top' && !a.content;
    const box = modal(`<h2>${renew ? 'Gia hạn' : 'Mua'} ${posName(place, pos)}</h2>
      <p>${esc(P.name)}: ${esc(P.where)}. Giá <b>${vnd(price)}</b> một ngày. ${renew ? `Cộng thêm ngày vào hạn hiện tại (${day(own.endsAt)}).` : 'Hiện trên website sau ít phút.'} Đã mua không hoàn tiền.</p>
      ${needContent ? `<div class="stack" id="padNew"><p class="mute" style="margin:0">Nhập nội dung quảng cáo (dùng chung cho mọi trang đã mua):</p>${contentFields()}</div>` : ''}
      <label class="field"><span>Số ngày (1 đến ${AD_DAYS_MAX})</span><input class="input" id="adDays" type="number" min="1" max="${AD_DAYS_MAX}" value="7"></label>
      <div class="ad-dayq">${[1, 7, 15, 30].map((n) => `<button type="button" class="btn btn-quiet btn-s" data-days="${n}">${n} ngày</button>`).join('')}</div>
      <ul class="kv"><li><span>Tổng tiền</span><b id="adSum"></b></li><li><span>Số dư</span><b>${vnd(a.balance)}</b></li></ul>
      <p class="ad-short" id="adShort" hidden>Số dư không đủ. <a href="${PAY}">Nạp thêm tiền</a></p>
      <div class="form-foot"><button class="btn btn-quiet" type="button" data-close>Huỷ</button><button class="btn btn-primary" type="button" id="adOk">${icon('check')}${renew ? 'Gia hạn' : 'Mua'}</button></div>`);
    const days = () => Number($('#adDays', box).value);
    const draw = () => {
      const ok = Number.isInteger(days()) && days() >= 1 && days() <= AD_DAYS_MAX, sum = ok ? days() * price : 0;
      $('#adSum', box).textContent = ok ? vnd(sum) : '';
      $('#adShort', box).hidden = !ok || sum <= a.balance;
      $('#adOk', box).disabled = !ok || sum > a.balance;
    };
    $('#adDays', box).addEventListener('input', draw);
    $$('[data-days]', box).forEach((b) => b.addEventListener('click', () => { $('#adDays', box).value = b.dataset.days; draw(); }));
    $('a', $('#adShort', box)).addEventListener('click', () => closeModal());
    draw();
    $('#adOk', box).addEventListener('click', (e) => {
      const extra = {};
      if (needContent) {
        const f = $('#padNew', box), t = f.querySelector('[name=title]');
        if (!t.reportValidity()) return;
        Object.assign(extra, { title: t.value, desc: f.querySelector('[name=desc]').value, link: f.querySelector('[name=link]').value });
      }
      post(e.currentTarget, '/employer/ads/buy', { place, pos, days: days(), total: days() * price, ...extra }, renew ? `Đã gia hạn ${posName(place, pos)}.` : `Đã mua ${posName(place, pos)}. Website cập nhật sau ít phút.`, reload);
    });
  };

  const onMsg = (e) => {
    if (e.origin !== location.origin || e.source !== ifr.contentWindow) return;
    if (e.data?.type === 'vlbv-ad-ready') share();
    if (e.data?.type === 'vlbv-ad-pick' && PLACES[e.data.place]) buy(e.data.place, e.data.pos);
  };
  window.addEventListener('message', onMsg);
  document.addEventListener('vlbv:leave', () => { window.removeEventListener('message', onMsg); ro.disconnect(); }, { once: true });

  $$('[data-tab]', root).forEach((b) => b.addEventListener('click', () => {
    const P = PLACES[b.dataset.tab], samePage = P.page === PLACES[cur].page;
    cur = b.dataset.tab;
    $$('[data-tab]', root).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', x === b); });
    $('#pickWhere', root).innerHTML = `${icon('pin')}<span><b>${esc(P.name)}:</b> ${esc(P.where)}.${cur === 'top' ? ' Hàng 1 (Top 1-6) giá cao nhất, mỗi hàng dưới rẻ hơn.' : ''}</span>`;
    $('#pickUrl', root).textContent = 'vieclambaove.vn' + (P.page === '/' ? '' : P.page);
    if (samePage) share(); else ifr.src = P.page + '?chon-quang-cao=1';
  }));
  $$('[data-renew]', root).forEach((b) => b.addEventListener('click', () => { const [p, n] = b.dataset.renew.split(':'); buy(p, Number(n)); }));
  const pad = $('#padForm', root);
  pad.addEventListener('submit', (e) => { e.preventDefault(); post(e.submitter, '/employer/ads/content', Object.fromEntries(new FormData(pad)), 'Đã lưu nội dung quảng cáo.', reload); });
}
