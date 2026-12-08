// Tài khoản nhà tuyển dụng: nạp tiền + mua vị trí "Công ty bảo vệ tuyển dụng tiêu biểu"
import { $, $$, esc, icon, api, busy, toast, modal, closeModal } from './core.js';
import { AD_SPOTS, adPrice, AD_DAYS_MAX, DEP_MIN, vnd, PAGE_SLOTS, PAGE_AD_PRICE, PAGE_AD_MAX } from './ads-data.js';
import { qrSvg, vietQr } from './qr.js';

const day = (ms) => new Date(ms).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
const ST = { pending: ['st-wait', 'Chờ xác nhận'], done: ['st-live', 'Đã cộng tiền'], rejected: ['st-soon', 'Không nhận được tiền'], cancelled: ['st-off', 'Đã huỷ'] };

export function adsView(a) {
  if (!a) return '<div class="empty"><h3>Không tải được dữ liệu</h3><a class="btn btn-primary" href="/trang-quan-ly-tuyen-dung/quang-cao">Thử lại</a></div>';
  const mine = a.spots.find((s) => s.mine);
  const wait = a.deposits.filter((d) => d.status === 'pending');
  const spot = (pos) => {
    const s = a.spots.find((x) => x.pos === pos);
    return `<tr><td><b>Top ${pos}</b></td><td class="num">${vnd(adPrice(pos))}</td><td>${s ? `<span class="st-off"><b>${s.mine ? 'Công ty bạn' : esc(s.name)}</b></span><br><small class="mute">đến ${day(s.endsAt)}</small>` : '<span class="st-live"><b>Còn trống</b></span>'}</td>
      <td><div class="acts">${s ? '' : `<button class="btn btn-primary btn-s" type="button" data-buy="${pos}" ${mine ? 'disabled' : ''}>Mua</button>`}</div></td></tr>`;
  };
  return `<div class="desk-title"><div><h1>Quảng cáo</h1><p>Đưa công ty lên mục "Công ty bảo vệ tuyển dụng tiêu biểu" ở trang chủ, hoặc đặt quảng cáo ở trang Tin tức, Video.</p></div></div>
  <div class="ad-top">
    <section class="formcard ad-bal"><span>Số dư</span><b>${vnd(a.balance)}</b></section>
    <section class="formcard"><h3>Nạp tiền</h3>
      ${a.bank ? `<form id="adDep" class="ad-dep"><label class="field"><span>Số tiền muốn nạp</span><input class="input" name="amount" inputmode="numeric" placeholder="500.000" required></label><button class="btn btn-primary" type="submit">Nạp tiền</button></form>
      <div class="ad-quick">${[100000, 300000, 500000, 1000000].map((n) => `<button type="button" class="btn btn-quiet btn-s" data-amt="${n}">${vnd(n)}</button>`).join('')}</div>` : '<p class="mute">Chưa mở nạp tiền. Vui lòng liên hệ 09 86 86 48 78.</p>'}
    </section>
  </div>
  ${a.bank ? wait.map((d) => `<section class="formcard ad-pay">
    <div class="ad-qrbox" data-qr="${d.id}"></div>
    <div><h3>Chuyển khoản ${vnd(d.amount)}</h3>
      <ul class="kv"><li><span>Ngân hàng</span><b>${esc(a.bank.bank)}</b></li><li><span>Số tài khoản</span><b>${esc(a.bank.account)}</b></li><li><span>Chủ tài khoản</span><b>${esc(a.bank.holder)}</b></li><li><span>Nội dung</span><b>${esc(d.code)}</b></li></ul>
      <p class="mute">Quét mã hoặc chuyển khoản <b>đúng nội dung ${esc(d.code)}</b>. Tiền được cộng vào số dư sau khi quản trị xác nhận.</p>
      <button class="linkbtn" type="button" data-cancel="${d.id}">Huỷ lệnh này</button></div></section>`).join('') : ''}
  <section class="panel"><div class="panel-h"><h2>Mua vị trí</h2>${mine ? `<span class="mute">Công ty bạn đang ở Top ${mine.pos} đến ${day(mine.endsAt)}</span>` : '<span class="mute">Chỉ mua được vị trí còn trống</span>'}</div>
    <div class="ad-shots ad-shots-1">${AD_SHOTS.top}</div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Vị trí</th><th class="num">Giá 1 ngày</th><th>Tình trạng</th><th></th></tr></thead><tbody>${Array.from({ length: AD_SPOTS }, (_, i) => spot(i + 1)).join('')}</tbody></table></div></section>
  ${pageAdsView(a)}
  ${a.bookings.length ? `<section class="panel"><div class="panel-h"><h2>Vị trí đã mua</h2></div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Vị trí</th><th>Thời gian</th><th class="num">Số tiền</th></tr></thead><tbody>${a.bookings.map((x) => `<tr><td>Top ${x.pos}</td><td>${day(x.starts_at)} đến ${day(x.ends_at)}</td><td class="num">${vnd(x.amount)}</td></tr>`).join('')}</tbody></table></div></section>` : ''}
  ${a.deposits.length ? `<section class="panel"><div class="panel-h"><h2>Lịch sử nạp tiền</h2></div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Mã</th><th>Ngày</th><th class="num">Số tiền</th><th>Trạng thái</th></tr></thead><tbody>${a.deposits.map((d) => `<tr><td>${esc(d.code)}</td><td>${day(d.created_at)}</td><td class="num">${vnd(d.status === 'done' ? d.received : d.amount)}</td><td><span class="${ST[d.status][0]}"><b>${ST[d.status][1]}</b></span>${d.note ? `<br><small class="mute">${esc(d.note)}</small>` : ''}</td></tr>`).join('')}</tbody></table></div></section>` : ''}`;
}

// Ảnh minh hoạ vị trí quảng cáo (chụp từ website, công ty mẫu); bấm để xem ảnh lớn
const IMG = '/assets/img/ads/';
const shot = (file, w, h, cap) => `<figure class="ad-shot"><a href="${IMG}${file}" target="_blank" rel="noopener"><img src="${IMG}${file}" alt="${esc(cap)}" width="${w}" height="${h}" loading="lazy"></a><figcaption>${cap}</figcaption></figure>`;
export const AD_SHOTS = {
  top: shot('vi-tri-top-cong-ty.webp', 941, 347, 'Trang chủ, mục "Công ty bảo vệ tuyển dụng tiêu biểu": công ty mua Top 1, Top 2 đứng đầu, có nhãn "Quảng cáo"'),
  news: shot('vi-tri-tin-tuc.webp', 1098, 531, 'Trang Tin tức: khối "Quảng cáo" ngay trên danh sách bài viết (và ở cột bên mỗi bài viết)'),
  video: shot('vi-tri-video.webp', 1098, 531, 'Trang Video: khối "Quảng cáo" ở cột bên trang chi tiết video (và trên danh sách video)')
};

const slotName = (id) => (PAGE_SLOTS.find((x) => x[0] === id) || [id, id])[1];

/* Quảng cáo trên trang: NTD nhập nội dung, chọn trang, trả bằng số dư */
function pageAdsView(a) {
  const pg = a.page || { slots: [], orders: [], content: null };
  const c = pg.content || {};
  const row = (x) => {
    const full = !x.endsAt && x.used >= PAGE_AD_MAX;
    return `<tr><td><b>${esc(x.name)}</b></td><td class="num">${vnd(PAGE_AD_PRICE)}</td>
      <td>${x.endsAt ? `<span class="st-live"><b>Đang hiện</b></span><br><small class="mute">đến ${day(x.endsAt)}</small>` : full ? '<span class="st-off"><b>Đã đủ chỗ</b></span>' : `<span class="mute">Còn ${PAGE_AD_MAX - x.used}/${PAGE_AD_MAX} chỗ</span>`}</td>
      <td><div class="acts"><button class="btn ${x.endsAt ? 'btn-line' : 'btn-primary'} btn-s" type="button" data-pbuy="${x.id}" ${full ? 'disabled' : ''}>${x.endsAt ? 'Gia hạn' : 'Mua'}</button></div></td></tr>`;
  };
  return `<section class="panel" id="qc-trang"><div class="panel-h"><h2>Quảng cáo trên trang</h2><span class="mute">Hiện ở khối "Quảng cáo" và trang <a href="/quang-cao-cong-ty-bao-ve" target="_blank">Quảng cáo công ty bảo vệ</a></span></div>
    <div class="ad-shots">${AD_SHOTS.news}${AD_SHOTS.video}</div>
    <p class="mute ad-shots-note">Mỗi ô gồm logo, tiêu đề và tên công ty; bấm vào ô mở trang công ty hoặc website của bạn. Mỗi trang tối đa ${PAGE_AD_MAX} công ty, ảnh trên dùng công ty mẫu.</p>
    <form id="padForm" class="stack pad-form">
      <p class="mute" style="margin:0">Tên và logo lấy theo thông tin công ty. Nội dung dùng chung cho mọi trang đã mua.</p>
      <label class="field"><span>Tiêu đề quảng cáo</span><input class="input" name="title" minlength="5" maxlength="120" required placeholder="Dịch vụ bảo vệ chuyên nghiệp 24/7, tuyển 50 bảo vệ" value="${esc(c.title || '')}"></label>
      <label class="field"><span>Mô tả ngắn (không bắt buộc)</span><textarea class="input" name="desc" rows="2" maxlength="300" placeholder="Giới thiệu ngắn về công ty, dịch vụ, quyền lợi">${esc(c.desc || '')}</textarea></label>
      <label class="field"><span>Link website (không bắt buộc, bỏ trống thì dẫn về trang công ty)</span><input class="input" name="link" type="url" maxlength="300" placeholder="https://" value="${esc(c.link || '')}"></label>
      ${pg.content ? '<div><button class="btn btn-line btn-s" type="submit">Lưu nội dung</button></div>' : ''}
    </form>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Trang</th><th class="num">Giá 1 ngày</th><th>Tình trạng</th><th></th></tr></thead><tbody>${pg.slots.map(row).join('')}</tbody></table></div>
    ${pg.orders.length ? `<h3 class="pad-h">Lịch sử mua quảng cáo trên trang</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Trang</th><th>Ngày mua</th><th>Số ngày</th><th class="num">Số tiền</th></tr></thead><tbody>${pg.orders.map((x) => `<tr><td>${esc(slotName(x.slot))}</td><td>${day(x.created_at)}</td><td>${x.days}</td><td class="num">${vnd(x.amount)}</td></tr>`).join('')}</tbody></table></div>` : ''}
  </section>`;
}

export function adsMount(root, a, reload) {
  const post = async (btn, path, body, msg, label = 'Đang xử lý…') => {
    const stop = busy(btn, label);
    try { await api(path, { method: 'POST', body }); toast(msg); closeModal(); reload(); } catch (err) { stop(); toast(err.message, 'alert'); }
  };
  $$('[data-qr]', root).forEach((el) => {
    const d = a.deposits.find((x) => x.id === Number(el.dataset.qr));
    el.innerHTML = qrSvg(vietQr({ bin: a.bank.bin, account: a.bank.account, amount: d.amount, memo: d.code }));
  });
  const form = $('#adDep', root);
  const read = () => Number(form.elements.amount.value.replace(/\D/g, ''));
  form?.elements.amount.addEventListener('input', (e) => { const n = read(); e.target.value = n ? n.toLocaleString('vi-VN') : ''; });
  $$('[data-amt]', root).forEach((b) => b.addEventListener('click', () => { form.elements.amount.value = Number(b.dataset.amt).toLocaleString('vi-VN'); }));
  form?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (read() < DEP_MIN) { toast(`Số tiền nạp ít nhất ${vnd(DEP_MIN)}.`, 'alert'); return; }
    post(e.submitter, '/employer/ads/deposit', { amount: read() }, 'Đã tạo lệnh nạp. Chuyển khoản theo thông tin bên dưới.');
  });
  $$('[data-cancel]', root).forEach((b) => b.addEventListener('click', () => post(b, `/employer/ads/deposit/${b.dataset.cancel}/cancel`, {}, 'Đã huỷ lệnh nạp.')));
  const pad = $('#padForm', root);
  const padVals = () => Object.fromEntries(new FormData(pad));
  pad?.addEventListener('submit', (e) => { e.preventDefault(); post(e.submitter, '/employer/ads/page/content', padVals(), 'Đã lưu nội dung quảng cáo.'); });
  $$('[data-pbuy]', root).forEach((b) => b.addEventListener('click', () => {
    if (!pad.reportValidity()) return;
    const x = a.page.slots.find((s) => s.id === b.dataset.pbuy);
    const box = modal(`<h2>${x.endsAt ? 'Gia hạn' : 'Mua'} quảng cáo: ${esc(x.name)}</h2><p>Giá ${vnd(PAGE_AD_PRICE)} một ngày. ${x.endsAt ? `Cộng thêm ngày vào hạn hiện tại (${day(x.endsAt)}).` : 'Hiển thị sau khi mua.'} Đã mua không hoàn tiền.</p>
      <label class="field"><span>Số ngày (1 đến ${AD_DAYS_MAX})</span><input class="input" id="padDays" type="number" min="1" max="${AD_DAYS_MAX}" value="7"></label>
      <ul class="kv"><li><span>Tổng tiền</span><b id="padSum"></b></li><li><span>Số dư</span><b>${vnd(a.balance)}</b></li></ul>
      <p class="ad-short" id="padShort" hidden>Số dư không đủ. Vui lòng nạp thêm tiền.</p>
      <div class="form-foot"><button class="btn btn-quiet" type="button" data-close>Huỷ</button><button class="btn btn-primary" type="button" id="padOk">${icon('check')}${x.endsAt ? 'Gia hạn' : 'Mua'}</button></div>`);
    const days = () => Number($('#padDays', box).value);
    const draw = () => {
      const ok = Number.isInteger(days()) && days() >= 1 && days() <= AD_DAYS_MAX, sum = ok ? days() * PAGE_AD_PRICE : 0;
      $('#padSum', box).textContent = ok ? vnd(sum) : '';
      $('#padShort', box).hidden = !ok || sum <= a.balance;
      $('#padOk', box).disabled = !ok || sum > a.balance;
    };
    $('#padDays', box).addEventListener('input', draw);
    draw();
    $('#padOk', box).addEventListener('click', (e) => post(e.currentTarget, '/employer/ads/page/buy', { ...padVals(), slot: x.id, days: days(), total: days() * PAGE_AD_PRICE }, `Đã đặt quảng cáo ở ${x.name}. Website cập nhật sau ít phút.`));
  }));
  if (location.hash === '#qc-trang') $('#qc-trang', root)?.scrollIntoView();
  $$('[data-buy]', root).forEach((b) => b.addEventListener('click', () => {
    const pos = Number(b.dataset.buy), price = adPrice(pos);
    const box = modal(`<h2>Mua vị trí Top ${pos}</h2><p>Giá ${vnd(price)} một ngày. Hiển thị ngay sau khi mua, hết hạn vị trí trống lại. Đã mua không hoàn tiền.</p>
      <label class="field"><span>Số ngày (1 đến ${AD_DAYS_MAX})</span><input class="input" id="adDays" type="number" min="1" max="${AD_DAYS_MAX}" value="7"></label>
      <ul class="kv"><li><span>Tổng tiền</span><b id="adSum"></b></li><li><span>Số dư</span><b>${vnd(a.balance)}</b></li></ul>
      <p class="ad-short" id="adShort" hidden>Số dư không đủ. Vui lòng nạp thêm tiền.</p>
      <div class="form-foot"><button class="btn btn-quiet" type="button" data-close>Huỷ</button><button class="btn btn-primary" type="button" id="adOk">${icon('check')}Mua</button></div>`);
    const days = () => Number($('#adDays', box).value);
    const draw = () => {
      const ok = Number.isInteger(days()) && days() >= 1 && days() <= AD_DAYS_MAX, sum = ok ? days() * price : 0;
      $('#adSum', box).textContent = ok ? vnd(sum) : '';
      $('#adShort', box).hidden = !ok || sum <= a.balance;
      $('#adOk', box).disabled = !ok || sum > a.balance;
    };
    $('#adDays', box).addEventListener('input', draw);
    draw();
    $('#adOk', box).addEventListener('click', (e) => post(e.currentTarget, '/employer/ads/buy', { pos, days: days(), total: days() * price }, `Công ty bạn đã lên Top ${pos}.`));
  }));
}
