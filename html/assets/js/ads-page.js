// Tài khoản nhà tuyển dụng: Thanh toán (nạp tiền qua mã QR, quản trị xác minh) + Quảng cáo (bấm thẳng vào ô trên trang thật để mua)
import { $, $$, esc, icon, api, busy, toast, modal, closeModal, company, mono } from './core.js';
import { PLACES, PLACE_IDS, placeUrl, adPrice, posName, AD_DAYS_MAX, DEP_MIN, vnd } from './ads-data.js';
import { qrSvg, vietQr } from './qr.js';

const PAY = '/trang-quan-ly-tuyen-dung/thanh-toan';
const day = (ms) => new Date(ms).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
const ST = { unpaid: ['st-off', 'Chưa báo chuyển khoản'], pending: ['st-wait', 'Đã chuyển, chờ xác minh'], done: ['st-live', 'Đã cộng tiền'], rejected: ['st-soon', 'Không nhận được tiền'], cancelled: ['st-off', 'Đã huỷ'] };
const failBox = (href) => `<div class="empty"><h3>Không tải được dữ liệu</h3><a class="btn btn-primary" href="${href}">Thử lại</a></div>`;

const post = async (btn, path, body, msg, reload, label = 'Đang xử lý…') => {
  const stop = busy(btn, label);
  try { await api(path, { method: 'POST', body }); toast(msg); closeModal(); reload(); } catch (err) { stop(); toast(err.message, 'alert'); }
};

/* ================= Thanh toán ================= */
// Trạng thái quảng cáo trong lịch sử: chờ duyệt (đã tạm trừ), đang chạy / đã chạy, không duyệt (hoàn tiền + lý do), đã huỷ (hoàn tiền)
const AD_BACK = ['rejected', 'cancelled'];
const adStatus = (b) => (!b || b.status === 'live' ? '<span class="mute">Trừ số dư</span>'
  : b.status === 'pending' ? '<span class="st-wait"><b>Chờ quản trị duyệt</b></span><br><small class="mute">Đã tạm trừ, không duyệt sẽ hoàn tiền</small>'
  : b.status === 'rejected' ? `<span class="st-soon"><b>Không duyệt, đã hoàn tiền</b></span><br><small class="mute">Lý do: ${esc(b.note)}</small>`
  : '<span class="st-off"><b>Đã huỷ, đã hoàn tiền</b></span>');
// Lịch sử giao dịch: tiền nạp (+) và tiền đã dùng (-), mới nhất trước
function history(a) {
  const rows = [
    ...a.deposits.map((d) => ({ t: d.created_at, what: `Nạp tiền, mã ${esc(d.code)}`, amt: d.status === 'done' ? d.received : d.amount, plus: true, st: d.status === 'pending' && !d.paid_at ? 'unpaid' : d.status, note: d.note })),
    ...a.bookings.map((b) => ({ t: b.created_at || b.starts_at, what: `${PLACES[b.place]?.name || 'Quảng cáo'}: ${posName(b.place, b.pos)}, ${b.days} ngày${b.amount ? '' : ' (chuyển từ quảng cáo cũ)'}`, amt: b.amount, ad: b })),
    ...(a.orders || []).map((o) => ({ t: o.created_at, what: `${PLACES[o.slot]?.name || 'Quảng cáo trên trang'}, ${o.days} ngày`, amt: o.amount })),
    ...(a.pageEdits || []).map((e) => ({ t: e.created_at, what: `Sửa trang công ty bằng AI${e.note ? `: <small class="mute">${esc(e.note)}</small>` : ''}`, amt: e.amount }))
  ].sort((x, y) => y.t - x.t);
  if (!rows.length) return '';
  return `<section class="panel"><div class="panel-h"><h2>Lịch sử giao dịch</h2></div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Ngày</th><th>Nội dung</th><th class="num">Số tiền</th><th>Trạng thái</th></tr></thead><tbody>${rows.map((r) => `<tr>
    <td>${day(r.t)}</td><td>${r.what}</td>
    <td class="num"><b class="${r.plus ? (r.st === 'done' ? 'pay-in' : 'mute') : AD_BACK.includes(r.ad?.status) ? 'mute pay-back' : 'pay-out'}">${r.plus ? '+' : '-'}${vnd(r.amt)}</b></td>
    <td>${r.plus ? `<span class="${ST[r.st][0]}"><b>${ST[r.st][1]}</b></span>${r.note ? `<br><small class="mute">${esc(r.note)}</small>` : ''}` : adStatus(r.ad)}</td></tr>`).join('')}</tbody></table></div></section>`;
}

export function payView(a) {
  if (!a) return failBox(PAY);
  const open = a.deposits.filter((d) => d.status === 'pending' && !d.paid_at), wait = a.deposits.filter((d) => d.status === 'pending' && d.paid_at);
  return `<div class="desk-title"><div><h1>Thanh toán</h1><p>Nạp tiền vào tài khoản bằng chuyển khoản qua mã QR. Quản trị xác minh xong, số dư dùng để mua quảng cáo và các dịch vụ khác của website.</p></div></div>
  <ol class="pay-steps"><li><b>1</b>Chọn số tiền, tạo mã QR</li><li><b>2</b>Quét mã, chuyển khoản đúng nội dung</li><li><b>3</b>Bấm "Tôi đã chuyển khoản"</li><li><b>4</b>Quản trị xác minh, cộng vào số dư</li></ol>
  <div class="ad-top">
    <section class="formcard ad-bal"><span>Số dư</span><b>${vnd(a.balance)}</b>${wait.length ? `<small class="mute">${wait.length} lệnh nạp chờ xác minh</small>` : ''}<a class="btn btn-soft btn-s" href="/trang-quan-ly-tuyen-dung/top-cong-ty">${icon('star')}Mua quảng cáo công ty</a></section>
    <section class="formcard"><h3>Nạp tiền</h3>
      ${a.bank ? `<div class="ad-quick">${[200000, 500000, 1000000, 2000000, 5000000].map((n) => `<button type="button" class="btn btn-quiet btn-s" data-amt="${n}">${vnd(n)}</button>`).join('')}</div>
      <form id="adDep" class="ad-dep"><label class="field"><span>Hoặc nhập số tiền (từ ${vnd(DEP_MIN)})</span><input class="input" name="amount" inputmode="numeric" placeholder="500.000" required></label><button class="btn btn-primary" type="submit">${icon('card')}Tạo mã QR</button></form>` : '<p class="mute">Chưa mở nạp tiền. Vui lòng liên hệ 09 86 86 48 78.</p>'}
    </section>
  </div>
  ${wait.length ? `<section class="formcard pay-wait">${icon('clock')}<div><b>Đang chờ quản trị xác minh</b>${wait.map((d) => `<p>${vnd(d.amount)} · mã <b>${esc(d.code)}</b> · báo chuyển ${day(d.paid_at)}${d.payer ? ` · người chuyển: ${esc(d.payer)}` : ''}</p>`).join('')}<small class="mute">Tiền được cộng vào số dư sau khi quản trị đối chiếu sao kê (thường trong giờ làm việc).</small></div></section>` : ''}
  ${a.bank ? open.map((d) => `<section class="formcard ad-pay">
    <div class="ad-qrbox" data-qr="${d.id}"></div>
    <div><h3>Chuyển khoản ${vnd(d.amount)}</h3>
      <ul class="kv"><li><span>Ngân hàng</span><b>${esc(a.bank.bank)}</b></li><li><span>Số tài khoản</span><b>${esc(a.bank.account)}</b></li>${a.bank.holder ? `<li><span>Chủ tài khoản</span><b>${esc(a.bank.holder)}</b></li>` : ''}<li><span>Số tiền</span><b>${vnd(d.amount)}</b></li><li><span>Nội dung</span><b>${esc(d.code)}</b></li></ul>
      <p class="mute">Quét mã bằng ứng dụng ngân hàng hoặc chuyển khoản <b>đúng nội dung ${esc(d.code)}</b>. Chuyển xong bấm nút bên dưới để quản trị xác minh.</p>
      <form class="pay-done" data-paid="${d.id}"><label class="field"><span>Tên hoặc số tài khoản người chuyển (không bắt buộc, giúp đối soát nhanh)</span><input class="input" name="payer" maxlength="120" placeholder="VD: NGUYEN VAN A - 0123456789"></label>
        <div class="pay-done-acts"><button class="btn btn-primary" type="submit">${icon('check')}Tôi đã chuyển khoản</button><button class="linkbtn" type="button" data-cancel="${d.id}">Huỷ lệnh này</button></div></form></div></section>`).join('') : ''}
  ${history(a)}`;
}

export function payMount(root, a, reload) {
  $$('[data-qr]', root).forEach((el) => {
    const d = a.deposits.find((x) => x.id === Number(el.dataset.qr));
    el.innerHTML = qrSvg(vietQr({ bin: a.bank.bin, account: a.bank.account, amount: d.amount, memo: d.code }));
  });
  $$('[data-paid]', root).forEach((fm) => fm.addEventListener('submit', (e) => {
    e.preventDefault();
    post(e.submitter, `/employer/ads/deposit/${fm.dataset.paid}/paid`, { payer: fm.elements.payer.value.trim() }, 'Đã gửi. Quản trị sẽ đối chiếu và cộng tiền vào số dư.', reload, 'Đang gửi…');
  }));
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

/* ================= Top công ty tiêu biểu (36 vị trí ở trang chủ) ================= */
// Quảng cáo trên các trang khác mua ngay trên trang khi đăng nhập tài khoản công ty (assets/js/ad-buy.js)
const TOP = PLACES.top;
const short = (ms) => new Date(ms).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
function topCell(a, pos) {
  const s = a.spots.find((x) => x.place === 'top' && x.pos === pos), lab = `<i>Top ${pos}</i>`;
  if (!s) return `<button type="button" class="pick-cell pick-free" data-buy="${pos}">${lab}${icon('plus')}<b>${vnd(adPrice('top', pos))}/ngày</b><small>Còn trống. Bấm để mua</small></button>`;
  if (s.mine) return `<button type="button" class="pick-cell pick-mine" data-buy="${pos}">${lab}${icon('check')}<b>Công ty bạn</b><small>Đến ${short(s.endsAt)}. Bấm để gia hạn</small></button>`;
  const c = company(s.company);
  return `<div class="pick-cell pick-taken">${lab}${c ? mono(c) : ''}<b>${esc(s.name)}</b><small>Đã bán, đến ${short(s.endsAt)}</small></div>`;
}

export function adsView(a) {
  if (!a) return failBox('/trang-quan-ly-tuyen-dung/top-cong-ty');
  return `<div class="desk-title"><div><h1>Quảng cáo công ty</h1><p>${esc(TOP.where)}: ${TOP.n} vị trí. Bấm ô còn trống để mua, hiện ngay sau khi mua. Hàng trên giá cao hơn.</p></div>
    <div class="ad-balpill"><span>Số dư <b>${vnd(a.balance)}</b></span><a class="btn btn-primary btn-s" href="${PAY}">${icon('plus')}Nạp tiền</a></div></div>
  <div class="pick-legend"><span><i class="lg-free"></i>Còn trống, bấm để mua</span><span><i class="lg-mine"></i>Của công ty bạn, bấm để gia hạn</span><span><i class="lg-taken"></i>Đã có công ty mua</span></div>
  <section class="panel-box top-pick"><div class="pb-head"><h2>Công ty bảo vệ tuyển dụng tiêu biểu</h2></div>
    <div class="cogrid">${Array.from({ length: TOP.n }, (_, i) => topCell(a, i + 1)).join('')}</div></section>
  <section class="formcard ad-other"><h3>Các gói khác</h3><p class="mute">Bấm nút để tới đúng ô quảng cáo trên trang (ô được viền sáng), rồi bấm vào ô còn trống để mua.</p>
    <ul>${PLACE_IDS.filter((id) => id !== 'top').map((id) => `<li><span><b>${esc(PLACES[id].name)}</b><small class="mute">${esc(PLACES[id].where)}</small></span><b>${vnd(PLACES[id].price)}/ngày</b><a class="btn btn-soft btn-s" href="${placeUrl(id)}">Mở trang để mua</a></li>`).join('')}</ul></section>`;
}

export function adsMount(root, a, reload) {
  $$('[data-buy]', root).forEach((b) => b.addEventListener('click', () => {
    const pos = Number(b.dataset.buy), price = adPrice('top', pos), own = a.spots.find((s) => s.place === 'top' && s.mine);
    if (own && own.pos !== pos) { toast(`Công ty đang giữ Top ${own.pos}. Mỗi công ty chỉ giữ 1 vị trí, bấm vào ô đó để gia hạn.`, 'alert'); return; }
    const renew = !!own;
    const box = modal(`<h2>${renew ? 'Gia hạn' : 'Mua'} Top ${pos}</h2><p>Giá <b>${vnd(price)}</b> một ngày. ${renew ? `Cộng thêm ngày vào hạn hiện tại (${day(own.endsAt)}).` : 'Hiện ngay sau khi mua, hết hạn vị trí trống lại.'} Đã mua không hoàn tiền.</p>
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
    $$('[data-days]', box).forEach((x) => x.addEventListener('click', () => { $('#adDays', box).value = x.dataset.days; draw(); }));
    $('#adShort a', box).addEventListener('click', () => closeModal());
    draw();
    $('#adOk', box).addEventListener('click', (e) => post(e.currentTarget, '/employer/ads/buy', { place: 'top', pos, days: days(), total: days() * price }, renew ? `Đã gia hạn Top ${pos}.` : `Công ty bạn đã lên Top ${pos}.`, reload));
  }));
}
