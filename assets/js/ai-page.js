// Tài khoản nhà tuyển dụng: viết tự do + tối đa 5 ảnh + logo + màu chủ đạo/màu phụ → AI dựng trang → xem trước → nhờ sửa → đăng
import { $, $$, esc, icon, api, busy, toast, mono, uploadImage, hasLink } from './core.js';
import { TEXT_MAX, TEXT_MIN, IMG_MAX } from './company-page-data.js';
import { pageHtml, pageMount } from './company-page.js';

const imgs = (list) => list.map((u) => `<figure><img src="${esc(u)}" alt=""><button type="button" data-del="${esc(u)}" aria-label="Xoá ảnh">×</button></figure>`).join('')
  + (list.length < IMG_MAX ? `<label class="imgs-add">${icon('plus')}Thêm ảnh<input type="file" accept="image/jpeg,image/png,image/webp" multiple></label>` : '');
const media = (c) => `<div class="ap-media">
  <div class="logo-edit"><span id="apLogoBox">${mono(c, 'mono-l')}</span><div><b>Logo công ty</b><br>
    <label class="btn btn-quiet btn-s upload ap-up">${icon('file')}Chọn logo<input type="file" id="apLogo" accept="image/jpeg,image/png,image/webp"></label></div></div>
  <div><b>Ảnh công ty</b> <span class="mute">(tối đa ${IMG_MAX} ảnh)</span><div class="imgs" id="apImgs"></div></div></div>`;

// Màu chủ đạo (nền đậm, chữ trắng) và màu phụ (điểm nhấn); bỏ chọn = để AI chọn theo logo
const MAIN = ['#1e2a6e', '#0f4c81', '#14532d', '#7f1d1d', '#3b0764', '#1f2937'];
const ACCENT = ['#e0a526', '#f97316', '#22c55e', '#38bdf8', '#f472b6', '#facc15'];
// Bảng màu: 12 sắc × 3 độ đậm. Màu chủ đạo đậm (chữ trắng đọc được), màu phụ tươi
const hsl = (h, s, l) => { l /= 100; const a = (s / 100) * Math.min(l, 1 - l), f = (n) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return `#${f(0)}${f(8)}${f(4)}`; };
const HUES = [0, 20, 35, 50, 90, 140, 165, 190, 210, 230, 260, 290];
const PAL = {
  color: [...MAIN, ...[20, 28, 36].flatMap((l) => HUES.map((h) => hsl(h, 62, l))), '#111827', '#374151'],
  accent: [...ACCENT, ...[45, 55, 66].flatMap((l) => HUES.map((h) => hsl(h, 88, l))), '#ffffff', '#9ca3af']
};
const colorRow = (name, label, on, val) => `<div class="ap-color">
  <label class="ap-color-on"><input type="checkbox" data-on="${name}"${on ? ' checked' : ''}><b>${label}</b></label>
  <input type="hidden" name="${name}" value="${esc(val)}">
  <button type="button" class="ap-pick" data-pick="${name}" aria-expanded="false"><i style="background:${esc(val)}"></i><span>Chọn màu</span><em aria-hidden="true">▾</em></button>
  <span class="mute ap-color-v">${on ? esc(val) : 'AI tự chọn'}</span>
  <div class="ap-pop" data-pop="${name}" hidden>
    <p class="ap-pop-h">Rê chuột lên màu để xem trước, bấm để chọn</p>
    <div class="ap-grid">${PAL[name].map((x) => `<button type="button" data-sw="${name}" data-v="${x}" style="background:${x}" title="${x}" aria-label="${x}"></button>`).join('')}</div>
    <label class="ap-more">Màu khác <input type="color" data-custom="${name}" value="${esc(val)}"></label>
  </div></div>`;
// Mẫu trang thu nhỏ: đổi màu ngay khi rê chuột lên bảng màu
const mini = (pg) => `<div class="ap-mini" style="--m:${esc(pg.color || pg.draft?.design.color || MAIN[0])};--a:${esc(pg.accent || pg.draft?.design.accent || ACCENT[0])}">
  <div class="ap-mini-top"><b>Công ty của bạn</b><small>Tuyển bảo vệ uy tín</small><span class="ap-mini-btn">Ứng tuyển ngay</span></div>
  <div class="ap-mini-body"><i></i><i></i><i class="s"></i><span class="ap-mini-tag">Đang tuyển</span></div></div>`;
const colors = (pg) => `<div class="ap-colors"><div class="ap-colors-h"><b>Màu trang</b> <span class="mute">Bấm "Chọn màu" để mở bảng màu. Bỏ tích thì AI chọn theo logo</span></div>
  <div class="ap-colors-b"><div class="ap-colors-l">
  ${colorRow('color', 'Màu chủ đạo', !!pg.color, pg.color || pg.draft?.design.color || MAIN[0])}
  ${colorRow('accent', 'Màu phụ', !!pg.accent, pg.accent || pg.draft?.design.accent || ACCENT[0])}</div>
  ${mini(pg)}</div></div>`;
const colorVals = (form) => Object.fromEntries(['color', 'accent'].map((n) => [n, $(`[data-on="${n}"]`, form).checked ? form.elements[n].value : '']));

export function aiPageView(c, pg) {
  if (!pg) return '<div class="empty"><h3>Không tải được trang công ty</h3><a class="btn btn-primary" href="/trang-quan-ly-tuyen-dung/trang-cong-ty">Thử lại</a></div>';
  const link = '/cong-ty/' + esc(c.id);
  if (!pg.draft) return `<div class="desk-title"><div><h1>Tạo trang công ty bằng AI</h1><p>Kể về công ty bạn và thêm vài tấm ảnh. AI lo phần còn lại.</p></div></div>
  <form class="formcard" id="apNew">
    <label class="field"><span>Kể về công ty của bạn</span><textarea class="textarea ap-text" name="text" rows="12" maxlength="${TEXT_MAX}" placeholder="Viết thoải mái, không cần trau chuốt, hoặc dán bài giới thiệu có sẵn. Ví dụ: công ty làm gì, lập năm nào, bao nhiêu người, bảo vệ ở đâu, có gì tốt, chế độ cho anh em ra sao, số điện thoại, địa chỉ...">${esc(pg.text)}</textarea></label>
    <p class="mute ap-note">Càng nhiều thông tin, trang càng đẹp. Không chèn đường link.</p>
    ${media(c)}
    ${colors(pg)}
    <div class="form-foot"><button class="btn btn-primary btn-l" type="submit">${icon('bolt')}Tạo trang bằng AI</button></div>
  </form>`;
  const left = pg.unlimited ? Infinity : Math.max(0, pg.editsMax - pg.editsUsed);
  return `<div class="desk-title"><div><h1>Trang công ty bằng AI</h1><p>${pg.live ? `Đang hiển thị tại <a href="${link}">${link}</a>.${pg.changed ? ' Bản bên dưới chưa được đăng.' : ''}` : 'Xem bản bên dưới, vừa ý thì bấm Đăng trang.'}</p></div>
    <div class="ap-acts">${pg.live ? '<button class="btn btn-quiet" id="apOff">Gỡ trang</button>' : ''}${pg.changed ? `<button class="btn btn-primary" id="apPub">${icon('check')}${pg.live ? 'Đăng bản mới' : 'Đăng trang'}</button>` : ''}</div></div>
  <form class="formcard ap-edit" id="apColors">${colors(pg)}
    <div class="form-foot"><button class="btn btn-quiet" type="submit">${icon('check')}Áp dụng màu</button><span class="mute">Đổi màu ngay, không cần AI${pg.unlimited ? '' : ', không tính lượt'}.</span></div></form>
  <section class="formcard ap-edit">
    <div class="panel-h"><h3>Sửa trang bằng AI</h3><b class="${left ? 'ap-left' : 'ap-left ap-none'}">${pg.unlimited ? 'Không giới hạn lượt sửa' : `Còn ${left}/${pg.editsMax} lượt sửa`}</b></div>
    ${left ? `<form id="apEdit"><label class="field"><span>Bổ sung thông tin hoặc ghi điều muốn sửa</span><textarea class="textarea" name="note" rows="4" maxlength="2000" placeholder="Ví dụ: đưa phần chế độ lên trên, thêm chi nhánh Đồng Nai, dùng ảnh đội cơ động làm ảnh bìa, đổi kiểu chữ trang trọng hơn"></textarea></label>
      ${media(c)}<div class="form-foot"><button class="btn btn-primary" type="submit">${icon('bolt')}${pg.unlimited ? 'Sửa bằng AI' : 'Sửa bằng AI (tính 1 lượt)'}</button></div></form>`
    : `<div class="notice notice-warn">${icon('alert')}<p>Công ty đã dùng hết lượt sửa miễn phí. Tính năng nạp thẻ để sửa thêm sẽ có sau. Bạn vẫn đăng hoặc gỡ trang bình thường.</p></div>`}
    ${pg.notes.length ? `<details class="ap-notes"><summary>Các lần đã sửa</summary><ol>${pg.notes.map((n) => `<li>${esc(n.text)}</li>`).join('')}</ol></details>` : ''}
  </section>
  <div class="ap-prev">${pageHtml(c, pg.draft)}</div>`;
}

const WAIT = ['AI đang đọc thông tin…', 'AI đang xem ảnh…', 'AI đang viết nội dung…', 'AI đang dựng trang…'];
function waiting(btn) {
  let i = 0;
  const stop = busy(btn, WAIT[0]);
  const t = setInterval(() => { i = Math.min(i + 1, WAIT.length - 1); btn.textContent = WAIT[i]; }, 7000);
  return () => { clearInterval(t); stop(); };
}

export function aiPageMount(root, c, pg, reload) {
  let list = pg.images;
  pageMount(root);
  // Ô màu: bấm "Chọn màu" mở bảng; rê chuột lên màu thì mẫu trang đổi theo; bấm để chọn (tự tích); bỏ tích = AI chọn
  for (const f of root.querySelectorAll('.ap-colors')) {
    const mini = $('.ap-mini', f), VAR = { color: '--m', accent: '--a' };
    const val = (n) => $(`[name="${n}"]`, f).value;
    const paint = (n, v) => mini?.style.setProperty(VAR[n], v);
    const show = (n) => {
      const on = $(`[data-on="${n}"]`, f).checked, row = $(`[name="${n}"]`, f).closest('.ap-color');
      row.querySelector('.ap-color-v').textContent = on ? val(n) : 'AI tự chọn';
      row.querySelector('.ap-pick i').style.background = val(n);
      $$(`[data-sw="${n}"]`, f).forEach((b) => b.classList.toggle('on', b.dataset.v === val(n)));
      paint(n, val(n));
    };
    const set = (n, v) => { $(`[name="${n}"]`, f).value = v; $(`[data-on="${n}"]`, f).checked = true; show(n); };
    const close = () => $$('[data-pop]', f).forEach((p) => { if (!p.hidden) { p.hidden = true; paint(p.dataset.pop, val(p.dataset.pop)); $(`[data-pick="${p.dataset.pop}"]`, f).setAttribute('aria-expanded', 'false'); } });
    ['color', 'accent'].forEach(show);
    f.addEventListener('mouseover', (e) => { const b = e.target.closest('[data-sw]'); if (b) paint(b.dataset.sw, b.dataset.v); });
    f.addEventListener('mouseout', (e) => { const p = e.target.closest('[data-pop]'); if (p && !p.contains(e.relatedTarget)) paint(p.dataset.pop, val(p.dataset.pop)); });
    f.addEventListener('input', (e) => { if (e.target.dataset.custom) set(e.target.dataset.custom, e.target.value); });
    f.addEventListener('change', (e) => { if (e.target.dataset.on) show(e.target.dataset.on); });
    f.addEventListener('click', (e) => {
      const pick = e.target.closest('[data-pick]'), b = e.target.closest('[data-sw]');
      if (pick) {
        const p = $(`[data-pop="${pick.dataset.pick}"]`, f), open = p.hidden;
        close(); p.hidden = !open; pick.setAttribute('aria-expanded', String(open));
        return;
      }
      if (b) { set(b.dataset.sw, b.dataset.v); close(); }
    });
    document.addEventListener('click', (e) => { if (!f.isConnected) return; if (!e.target.closest('.ap-color')) close(); });
    f.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  }
  $('#apColors', root)?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const want = colorVals(e.target);
    const stop = busy(e.submitter, 'Đang đổi màu…');
    try {
      const r = await api('/employer/page/colors', { method: 'POST', body: want });
      const fixed = (want.color && r.draft.design.color !== want.color) || (want.accent && r.draft.design.accent !== want.accent);
      toast(fixed ? 'Đã đổi màu. Màu được chỉnh đậm nhạt một chút để chữ trên trang dễ đọc.' : 'Đã đổi màu. Xem lại rồi bấm Đăng bản mới.');
      reload();
    } catch (err) { stop(); toast(err.message, 'alert'); }
  });
  const box = $('#apImgs', root);
  const draw = () => {
    box.innerHTML = imgs(list);
    box.querySelector('input')?.addEventListener('change', async (e) => {
      const files = [...e.target.files];
      if (files.length > IMG_MAX - list.length) toast(`Chỉ thêm được tối đa ${IMG_MAX} ảnh.`, 'alert');
      for (const f of files.slice(0, IMG_MAX - list.length)) {
        toast('Đang tải ảnh…', 'download');
        try { list = (await uploadImage('/employer/page/image', f)).images; } catch (err) { toast(err.message, 'alert'); }
      }
      draw();
    });
  };
  if (box) {
    draw();
    box.addEventListener('click', async (e) => {
      const d = e.target.closest('[data-del]');
      if (!d) return;
      try { list = (await api('/employer/page/image/delete', { method: 'POST', body: { url: d.dataset.del } })).images; draw(); } catch (err) { toast(err.message, 'alert'); }
    });
    $('#apLogo', root).addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      toast('Đang tải logo…', 'download');
      try { c.logo = (await uploadImage('/employer/company/logo', f)).logo; $('#apLogoBox', root).innerHTML = mono(c, 'mono-l'); toast('Đã cập nhật logo.'); } catch (err) { toast(err.message, 'alert'); }
      e.target.value = '';
    });
  }
  $('#apNew', root)?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = e.target.elements.text.value.trim();
    if (text.length < TEXT_MIN) { toast('Hãy kể thêm vài câu về công ty để AI có thông tin viết trang.', 'alert'); return; }
    if (hasLink(text)) { toast('Nội dung không được chứa đường link.', 'alert'); return; }
    const stop = waiting(e.submitter);
    try { await api('/employer/page/generate', { method: 'POST', body: { text, ...colorVals(e.target) } }); stop(); toast('Trang đã xong. Xem lại rồi bấm Đăng trang.'); reload(); } catch (err) { stop(); toast(err.message, 'alert'); }
  });
  $('#apEdit', root)?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const note = e.target.elements.note.value.trim();
    if (!note) { toast('Hãy ghi điều muốn sửa hoặc thông tin muốn bổ sung.', 'alert'); return; }
    if (hasLink(note)) { toast('Nội dung không được chứa đường link.', 'alert'); return; }
    const stop = waiting(e.submitter);
    try { await api('/employer/page/edit', { method: 'POST', body: { note } }); stop(); toast('AI đã sửa xong. Xem lại rồi bấm Đăng bản mới.'); reload(); } catch (err) { stop(); toast(err.message, 'alert'); }
  });
  const act = (id, path, msg) => $(id, root)?.addEventListener('click', async (e) => {
    const stop = busy(e.currentTarget, 'Đang lưu…');
    try { await api(path, { method: 'POST', body: {} }); toast(msg); reload(); } catch (err) { stop(); toast(err.message, 'alert'); }
  });
  act('#apPub', '/employer/page/publish', 'Trang công ty đã hiển thị trên website.');
  act('#apOff', '/employer/page/unpublish', 'Đã gỡ trang khỏi website.');
}
