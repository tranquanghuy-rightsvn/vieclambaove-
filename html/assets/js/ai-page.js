// Trong tài khoản nhà tuyển dụng: nhập thông tin → AI dựng trang → xem trước → sửa (có giới hạn lượt) → đăng
import { $, esc, icon, api, busy, toast, mono, uploadImage, hasLink } from './core.js';
import { INFO_FIELDS } from './company-page-data.js';
import { pageCover, pageBody, pageContact } from './company-page.js';

const field = (f, v) => `<label class="field${f.area ? ' cp-wide' : ''}"><span>${f.label}${f.req ? ' *' : ''}</span>${f.area
  ? `<textarea class="textarea" name="${f.id}" rows="3" maxlength="${f.max}" placeholder="${esc(f.ph)}">${esc(v || '')}</textarea>`
  : `<input class="input" name="${f.id}" maxlength="${f.max}" value="${esc(v || '')}" placeholder="${esc(f.ph)}">`}</label>`;

const form = (c, pg) => `<form class="formcard" id="aiInfo">
  <div class="logo-edit"><span>${mono(c, 'mono-l')}</span>
    <div><b>Logo công ty</b><p class="mute cp-hint">Ảnh vuông, nền trắng là đẹp nhất.</p>
    <label class="btn btn-quiet btn-s upload cp-up">${icon('file')}Chọn logo<input type="file" id="aiLogo" accept="image/jpeg,image/png,image/webp"></label></div></div>
  <p class="cp-hint">Điền càng nhiều, trang càng đầy đủ. Mục nào không có thì bỏ trống. Không chèn đường link.</p>
  <div class="cp-form">${INFO_FIELDS.map((f) => field(f, pg.info[f.id])).join('')}</div>
  <div class="form-foot">${pg.draft
    ? '<button class="btn btn-quiet" type="submit">Lưu thông tin</button>'
    : `<button class="btn btn-primary btn-l" type="submit">${icon('bolt')}Tạo trang riêng bằng AI</button>`}</div>
</form>`;

export function aiPageView(c, pg) {
  if (!pg) return '<div class="empty"><h3>Không tải được trang công ty</h3><a class="btn btn-primary" href="/trang-quan-ly-tuyen-dung/trang-cong-ty">Thử lại</a></div>';
  const link = '/cong-ty/' + esc(c.id);
  if (!pg.draft) return `<div class="desk-title"><div><h1>Tạo trang công ty bằng AI</h1><p>Nhập thông tin, thêm logo, AI sẽ viết và dựng trang riêng cho công ty bạn.</p></div></div>${form(c, pg)}`;
  const left = Math.max(0, pg.editsMax - pg.editsUsed);
  return `
  <div class="desk-title"><div><h1>Trang công ty bằng AI</h1><p>${pg.live ? `Đang hiển thị tại <a href="${link}">${link}</a>.${pg.changed ? ' Bản xem trước bên dưới chưa được đăng.' : ''}` : 'Chưa đăng. Xem bản bên dưới rồi bấm Đăng trang.'}</p></div>
    <div class="cp-acts">${pg.live ? '<button class="btn btn-quiet" id="aiOff">Gỡ trang</button>' : ''}${pg.changed ? `<button class="btn btn-primary" id="aiPub">${icon('check')}${pg.live ? 'Đăng bản mới' : 'Đăng trang'}</button>` : ''}</div></div>
  <section class="formcard cp-edit">
    <div class="panel-h"><h3>Nhờ AI sửa trang</h3><b class="${left ? 'cp-left' : 'cp-left cp-left-0'}">Còn ${left}/${pg.editsMax} lượt sửa</b></div>
    ${left ? `<form id="aiEdit">
      <label class="field"><span>Bạn muốn sửa gì?</span><textarea class="textarea" name="note" rows="3" maxlength="1000" placeholder="Ví dụ: đổi sang màu xanh lá, đưa phần chế độ nhân viên lên trên, viết phần giới thiệu ngắn hơn"></textarea></label>
      <label class="field"><span>Thông tin bổ sung (nếu có)</span><textarea class="textarea" name="extra" rows="3" maxlength="1500" placeholder="Ví dụ: công ty vừa mở thêm chi nhánh ở Đồng Nai"></textarea></label>
      <div class="form-foot"><button class="btn btn-primary" type="submit">${icon('bolt')}Sửa bằng AI (tính 1 lượt)</button></div></form>`
    : `<div class="notice notice-warn">${icon('alert')}<p>Công ty đã dùng hết lượt sửa miễn phí. Tính năng nạp thẻ để sửa thêm sẽ có sau. Bạn vẫn đăng hoặc gỡ trang bình thường.</p></div>`}
    ${pg.notes.length ? `<details class="cp-notes"><summary>Các lần đã sửa</summary><ol>${pg.notes.map((n) => `<li>${esc(n.text)}</li>`).join('')}</ol></details>` : ''}
  </section>
  <h2 class="cp-h">Xem trước</h2>
  <div class="cp-prev">${pageCover(c, pg.draft, pg.info)}${pageBody(pg.draft)}${pageContact(c, pg.info)}</div>
  <details class="cp-info"><summary>Sửa thông tin đã nhập và logo</summary>
    <p class="cp-hint">Logo, điện thoại, email, địa chỉ, quy mô, năm thành lập đổi ngay khi lưu, không tính lượt. Muốn bài viết đổi theo thông tin khác, hãy nhờ AI sửa ở trên.</p>${form(c, pg)}</details>`;
}

const WAIT = 'AI đang viết trang, khoảng 30 giây…';

export function aiPageMount(root, c, pg, reload) {
  const info = $('#aiInfo', root);
  // Đọc form trước khi vẽ lại: đổi logo không được làm mất chữ đang nhập
  $('#aiLogo', root).addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    toast('Đang tải logo…', 'download');
    try {
      const r = await uploadImage('/employer/company/logo', file);
      c.logo = r.logo;
      info.querySelector('.logo-edit > span').innerHTML = mono(c, 'mono-l');
      toast('Đã cập nhật logo.');
    } catch (err) { toast(err.message, 'alert'); }
    e.target.value = '';
  });
  info.addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(info));
    delete v[''];
    const bad = INFO_FIELDS.find((f) => f.id !== 'email' && hasLink(v[f.id]));
    if (bad) { toast(`${bad.label} không được chứa đường link.`, 'alert'); return; }
    if (!v.services.trim()) { toast('Vui lòng nhập dịch vụ cung cấp.', 'alert'); info.elements.services.focus(); return; }
    const stop = busy(e.submitter, pg.draft ? 'Đang lưu…' : WAIT);
    try {
      await api(pg.draft ? '/employer/page/info' : '/employer/page/generate', { method: 'POST', body: { info: v } });
      toast(pg.draft ? 'Đã lưu thông tin.' : 'AI đã dựng xong trang. Xem lại rồi bấm Đăng trang.');
      reload();
    } catch (err) { stop(); toast(err.message, 'alert'); }
  });
  $('#aiEdit', root)?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target));
    if (!v.note.trim() && !v.extra.trim()) { toast('Hãy ghi điều muốn sửa hoặc thông tin bổ sung.', 'alert'); return; }
    const stop = busy(e.submitter, WAIT);
    try { await api('/employer/page/edit', { method: 'POST', body: v }); toast('AI đã sửa xong. Xem lại rồi bấm Đăng bản mới.'); reload(); } catch (err) { stop(); toast(err.message, 'alert'); }
  });
  const act = (id, path, msg) => $(id, root)?.addEventListener('click', async (e) => {
    const stop = busy(e.currentTarget, 'Đang lưu…');
    try { await api(path, { method: 'POST', body: {} }); toast(msg); reload(); } catch (err) { stop(); toast(err.message, 'alert'); }
  });
  act('#aiPub', '/employer/page/publish', 'Trang công ty đã hiển thị trên website.');
  act('#aiOff', '/employer/page/unpublish', 'Đã gỡ trang khỏi website.');
}
