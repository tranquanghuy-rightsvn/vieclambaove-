// Tài khoản nhà tuyển dụng: viết tự do + tối đa 5 ảnh + logo → AI dựng trang → xem trước → nhờ sửa (có giới hạn) → đăng
import { $, esc, icon, api, busy, toast, mono, uploadImage, hasLink } from './core.js';
import { TEXT_MAX, TEXT_MIN, IMG_MAX } from './company-page-data.js';
import { pageHtml, pageMount } from './company-page.js';

const imgs = (list) => list.map((u) => `<figure><img src="${esc(u)}" alt=""><button type="button" data-del="${esc(u)}" aria-label="Xoá ảnh">×</button></figure>`).join('')
  + (list.length < IMG_MAX ? `<label class="imgs-add">${icon('plus')}Thêm ảnh<input type="file" accept="image/jpeg,image/png,image/webp" multiple></label>` : '');
const media = (c) => `<div class="ap-media">
  <div class="logo-edit"><span id="apLogoBox">${mono(c, 'mono-l')}</span><div><b>Logo công ty</b><br>
    <label class="btn btn-quiet btn-s upload ap-up">${icon('file')}Chọn logo<input type="file" id="apLogo" accept="image/jpeg,image/png,image/webp"></label></div></div>
  <div><b>Ảnh công ty</b> <span class="mute">(tối đa ${IMG_MAX} ảnh)</span><div class="imgs" id="apImgs"></div></div></div>`;

export function aiPageView(c, pg) {
  if (!pg) return '<div class="empty"><h3>Không tải được trang công ty</h3><a class="btn btn-primary" href="/trang-quan-ly-tuyen-dung/trang-cong-ty">Thử lại</a></div>';
  const link = '/cong-ty/' + esc(c.id);
  if (!pg.draft) return `<div class="desk-title"><div><h1>Tạo trang công ty bằng AI</h1><p>Kể về công ty bạn và thêm vài tấm ảnh. AI lo phần còn lại.</p></div></div>
  <form class="formcard" id="apNew">
    <label class="field"><span>Kể về công ty của bạn</span><textarea class="textarea ap-text" name="text" rows="12" maxlength="${TEXT_MAX}" placeholder="Viết thoải mái, không cần trau chuốt, hoặc dán bài giới thiệu có sẵn. Ví dụ: công ty làm gì, lập năm nào, bao nhiêu người, bảo vệ ở đâu, có gì tốt, chế độ cho anh em ra sao, số điện thoại, địa chỉ...">${esc(pg.text)}</textarea></label>
    <p class="mute ap-note">Càng nhiều thông tin, trang càng đẹp. Không chèn đường link.</p>
    ${media(c)}
    <div class="form-foot"><button class="btn btn-primary btn-l" type="submit">${icon('bolt')}Tạo trang bằng AI</button></div>
  </form>`;
  const left = Math.max(0, pg.editsMax - pg.editsUsed);
  return `<div class="desk-title"><div><h1>Trang công ty bằng AI</h1><p>${pg.live ? `Đang hiển thị tại <a href="${link}">${link}</a>.${pg.changed ? ' Bản bên dưới chưa được đăng.' : ''}` : 'Xem bản bên dưới, vừa ý thì bấm Đăng trang.'}</p></div>
    <div class="ap-acts">${pg.live ? '<button class="btn btn-quiet" id="apOff">Gỡ trang</button>' : ''}${pg.changed ? `<button class="btn btn-primary" id="apPub">${icon('check')}${pg.live ? 'Đăng bản mới' : 'Đăng trang'}</button>` : ''}</div></div>
  <section class="formcard ap-edit">
    <div class="panel-h"><h3>Sửa trang bằng AI</h3><b class="${left ? 'ap-left' : 'ap-left ap-none'}">Còn ${left}/${pg.editsMax} lượt sửa</b></div>
    ${left ? `<form id="apEdit"><label class="field"><span>Bổ sung thông tin hoặc ghi điều muốn sửa</span><textarea class="textarea" name="note" rows="4" maxlength="2000" placeholder="Ví dụ: đổi sang màu xanh lá, đưa phần chế độ lên trên, thêm chi nhánh Đồng Nai, dùng ảnh đội cơ động làm ảnh bìa"></textarea></label>
      ${media(c)}<div class="form-foot"><button class="btn btn-primary" type="submit">${icon('bolt')}Sửa bằng AI (tính 1 lượt)</button></div></form>`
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
    try { await api('/employer/page/generate', { method: 'POST', body: { text } }); stop(); toast('Trang đã xong. Xem lại rồi bấm Đăng trang.'); reload(); } catch (err) { stop(); toast(err.message, 'alert'); }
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
