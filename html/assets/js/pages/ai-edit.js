// Trang sửa trang công ty bằng AI (/trang-quan-ly-tuyen-dung/trang-cong-ty/sua):
// xem toàn bộ trang khổ rộng, bôi đen đoạn chữ hoặc chọn cả khối để ghi góp ý (bao nhiêu cũng được),
// góp ý lưu tạm trên máy (tải lại trang không mất), rồi gửi 1 lần để AI sửa (tính 1 lượt / trừ phí khi hết lượt miễn phí).
import { $, $$, esc, icon, api, busy, toast, modal, closeModal, user, company, hasLink } from '../core.js';
import { go } from '../router.js';
import { pageHtml } from '../company-page.js';
import { editCost } from '../ai-page.js';

const BACK = '/trang-quan-ly-tuyen-dung/trang-cong-ty';
const MAX_QUOTE = 300;
const WAIT = ['AI đang đọc góp ý…', 'AI đang sửa nội dung…', 'AI đang dựng lại trang…', 'Sắp xong…'];

// Tên khối cho người dùng và cho AI
function secName(pg, sec) {
  if (sec === 'hero') return 'Phần đầu trang';
  if (sec === 'contact') return 'Phần liên hệ cuối trang';
  const s = pg.draft.sections[Number(sec) - 1];
  return `Khối ${sec}${s?.title ? `: ${s.title}` : ''}`;
}

export default async function () {
  const u = user();
  if (!u) return { redirect: '/dang-nhap?vai-tro=nha-tuyen-dung&tiep=' + BACK + '/sua' };
  if (u.role !== 'employer' || !u.company) return { redirect: '/trang-quan-ly-tuyen-dung' };
  let pg;
  try { pg = await api('/employer/page'); } catch (e) {
    return { nav: 'employer', noindex: true, title: 'Sửa trang công ty', html: `<div class="wrap"><div class="empty"><h3>Không tải được trang công ty</h3><p>${esc(e.message)}</p><a class="btn btn-primary" href="${BACK}/sua">Thử lại</a></div></div>` };
  }
  if (!pg.draft) return { redirect: BACK };
  const c = { ...u.company, ...(company(u.company.id) || {}) };
  const KEY = 'vlbv2_ae_' + c.id;
  const html = `<div class="ae">
    <div class="wrap ae-top">
      <a class="btn btn-quiet btn-s" href="${BACK}">${icon('arrow', 'ico-s ae-back')}Quay lại</a>
      <div><h1>Sửa trang công ty bằng AI</h1>
      <p class="mute"><b>Bôi đen</b> đoạn chữ muốn sửa rồi bấm <b>Góp ý</b>, hoặc rê chuột vào một khối và bấm <b>Góp ý cả khối</b> (đổi ảnh, đổi bố cục, bỏ khối...). Ghi xong tất cả góp ý thì bấm <b>Gửi cho AI sửa</b> ở thanh dưới cùng.</p>
      <p class="ap-left${pg.freeLeft > 0 ? '' : ' ap-none'}">${editCost(pg)}${pg.freeLeft > 0 ? '' : ` · <a href="/trang-quan-ly-tuyen-dung/thanh-toan">Nạp tiền</a>`}</p></div>
    </div>
    <div class="ae-page" id="aePage">${pageHtml(c, pg.draft)}</div>
    <button type="button" class="ae-pin" id="aePin" hidden>${icon('send', 'ico-s')}Góp ý</button>
    <div class="buy-bar ae-bar"><div class="wrap"><span id="aeCount"></span>
      <span class="buy-bar-acts"><button class="btn btn-quiet btn-s" type="button" id="aeList">Xem các góp ý</button><button class="btn btn-primary btn-s" type="button" id="aeSend">${icon('bolt')}Gửi cho AI sửa</button></span></div></div>
  </div>`;

  function mount(root) {
    const page = $('#aePage', root), pin = $('#aePin', root);
    let list = [];
    try { list = JSON.parse(localStorage.getItem(KEY) || '[]').filter((x) => x && x.note); } catch { list = []; }
    let general = localStorage.getItem(KEY + '_chung') || '';
    const save = () => { localStorage.setItem(KEY, JSON.stringify(list)); localStorage.setItem(KEY + '_chung', general); };

    // Trang chỉ để xem và góp ý: không mở link, không phóng ảnh
    page.addEventListener('click', (e) => { if (e.target.closest('a')) e.preventDefault(); }, true);

    // Nút "Góp ý cả khối" ở góc mỗi khối
    $$('[data-sec]', page).forEach((sec) => sec.insertAdjacentHTML('beforeend', `<button type="button" class="ae-secbtn" data-whole="${sec.dataset.sec}">${icon('send', 'ico-s')}Góp ý cả khối</button>`));

    // Đánh dấu chỗ đã góp ý: đoạn chữ được tô màu (nếu tìm thấy), khối có góp ý chung được viền
    function marks() {
      $$('mark.ae-hl', page).forEach((m) => m.replaceWith(...m.childNodes));
      page.normalize();
      $$('[data-sec]', page).forEach((s) => { s.classList.remove('ae-has'); s.removeAttribute('data-ae-n'); });
      list.forEach((x, i) => {
        const sec = $(`[data-sec="${x.sec}"]`, page);
        if (!sec) return;
        if (x.quote && hilite(sec, x.quote, i + 1)) return;
        sec.classList.add('ae-has');
        sec.dataset.aeN = [sec.dataset.aeN, i + 1].filter(Boolean).join(', ');
      });
      const n = list.length;
      $('#aeCount', root).innerHTML = n ? `<b>${n}</b> góp ý chưa gửi` : 'Chưa có góp ý nào';
      $('#aeSend', root).disabled = !n && !general.trim();
    }
    // Tô màu đoạn chữ: tìm trong 1 đoạn văn bản liền (đủ cho đa số trường hợp bôi đen trong 1 câu / 1 đoạn)
    function hilite(sec, quote, n) {
      const walker = document.createTreeWalker(sec, NodeFilter.SHOW_TEXT);
      const want = quote.replace(/\s+/g, ' ').trim();
      for (let t = walker.nextNode(); t; t = walker.nextNode()) {
        if (t.parentElement.closest('.ae-secbtn, mark.ae-hl')) continue;
        const i = t.data.replace(/\s/g, ' ').indexOf(want);
        if (i < 0) continue;
        const r = document.createRange();
        r.setStart(t, i); r.setEnd(t, i + want.length);
        const m = document.createElement('mark');
        m.className = 'ae-hl'; m.dataset.n = n;
        r.surroundContents(m);
        return true;
      }
      return false;
    }

    // Ghi / sửa 1 góp ý
    function ask(item, idx) {
      const box = modal(`<h2>${idx == null ? 'Góp ý' : `Sửa góp ý ${idx + 1}`}</h2>
        <p class="mute"><b>${esc(item.label)}</b></p>
        ${item.quote ? `<blockquote class="ae-quote">${esc(item.quote)}</blockquote>` : '<p class="mute">Góp ý cho cả khối này.</p>'}
        <label class="field"><span>Muốn sửa thế nào?</span><textarea class="textarea" id="aeNote" rows="4" maxlength="800" placeholder="${item.quote ? 'Ví dụ: viết ngắn lại, đổi thành 15 năm kinh nghiệm, bỏ câu này' : 'Ví dụ: đổi ảnh khối này thành ảnh đội cơ động, chuyển khối lên đầu, bỏ khối này'}">${esc(item.note || '')}</textarea></label>
        <div class="form-foot"><button class="btn btn-quiet" type="button" data-close>Huỷ</button><button class="btn btn-primary" type="button" id="aeOk">${icon('check')}Lưu góp ý</button></div>`);
      const ta = $('#aeNote', box);
      ta.focus();
      $('#aeOk', box).addEventListener('click', () => {
        const note = ta.value.trim();
        if (!note) { toast('Hãy ghi điều muốn sửa.', 'alert'); return; }
        if (hasLink(note)) { toast('Góp ý không được chứa đường link.', 'alert'); return; }
        if (idx == null) list.push({ ...item, note }); else list[idx] = { ...list[idx], note };
        save(); closeModal(); marks();
        if (idx == null) toast(`Đã lưu góp ý ${list.length}. Tiếp tục góp ý hoặc bấm Gửi cho AI sửa.`);
      });
    }

    // Bôi đen chữ → nút "Góp ý" cạnh chỗ bôi đen
    let pending = null;
    const hidePin = () => { pin.hidden = true; pending = null; };
    document.addEventListener('selectionchange', () => { if (!root.isConnected) return; const s = getSelection(); if (!s || s.isCollapsed) setTimeout(() => { if (getSelection()?.isCollapsed) hidePin(); }, 150); });
    page.addEventListener('mouseup', () => setTimeout(() => {
      const s = getSelection();
      if (!s || s.isCollapsed || !s.rangeCount) return hidePin();
      const r = s.getRangeAt(0), sec = r.commonAncestorContainer.parentElement?.closest('[data-sec]') || (r.commonAncestorContainer.closest?.('[data-sec]'));
      const quote = s.toString().replace(/\s+/g, ' ').trim();
      if (!sec || !page.contains(sec) || quote.length < 2) return hidePin();
      pending = { sec: sec.dataset.sec, label: secName(pg, sec.dataset.sec), quote: quote.slice(0, MAX_QUOTE) };
      const b = r.getBoundingClientRect();
      pin.style.top = `${b.bottom + scrollY + 6}px`;
      pin.style.left = `${Math.max(8, Math.min(b.right + scrollX - 40, scrollX + innerWidth - 120))}px`;
      pin.hidden = false;
    }, 10));
    pin.addEventListener('mousedown', (e) => e.preventDefault()); // giữ vùng bôi đen khi bấm nút
    pin.addEventListener('click', () => { if (!pending) return; const item = pending; hidePin(); getSelection()?.removeAllRanges(); ask(item); });
    page.addEventListener('click', (e) => {
      const w = e.target.closest('[data-whole]');
      if (w) { e.preventDefault(); ask({ sec: w.dataset.whole, label: secName(pg, w.dataset.whole), quote: '' }); return; }
      const m = e.target.closest('mark.ae-hl');
      if (m) ask(list[Number(m.dataset.n) - 1], Number(m.dataset.n) - 1);
    });

    // Danh sách góp ý: xem, sửa, xoá, thêm yêu cầu chung
    function showList() {
      const box = modal(`<h2>Các góp ý (${list.length})</h2>
        ${list.length ? `<ol class="ae-list">${list.map((x, i) => `<li><div><small class="mute">${esc(x.label)}</small>${x.quote ? `<blockquote class="ae-quote">${esc(x.quote)}</blockquote>` : '<em class="mute">Cả khối</em>'}<p>${esc(x.note)}</p></div>
          <span class="ae-li-acts"><button type="button" class="linkbtn" data-edit="${i}">Sửa</button><button type="button" class="linkbtn" data-del="${i}">Xoá</button></span></li>`).join('')}</ol>` : '<p class="mute">Chưa có góp ý nào. Bôi đen chữ trên trang hoặc bấm Góp ý cả khối.</p>'}
        <label class="field"><span>Yêu cầu chung cho cả trang (không bắt buộc)</span><textarea class="textarea" id="aeGen" rows="3" maxlength="1500" placeholder="Ví dụ: đổi kiểu chữ trang trọng hơn, thêm chi nhánh Đồng Nai">${esc(general)}</textarea></label>
        <div class="form-foot"><button class="btn btn-quiet" type="button" data-close>Đóng</button></div>`);
      $('#aeGen', box).addEventListener('input', (e) => { general = e.target.value; save(); marks(); });
      box.addEventListener('click', (e) => {
        const d = e.target.closest('[data-del]'), ed = e.target.closest('[data-edit]');
        if (d) { list.splice(Number(d.dataset.del), 1); save(); marks(); closeModal(); showList(); }
        if (ed) { closeModal(); ask(list[Number(ed.dataset.edit)], Number(ed.dataset.edit)); }
      });
    }
    $('#aeList', root).addEventListener('click', showList);

    // Gửi 1 lần: ghép mọi góp ý thành yêu cầu sửa có chỉ rõ khối, đoạn chữ
    $('#aeSend', root).addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      if (!list.length && !general.trim()) { toast('Hãy ghi ít nhất 1 góp ý.', 'alert'); return; }
      if (hasLink(general)) { toast('Yêu cầu chung không được chứa đường link.', 'alert'); return; }
      const paid = pg.freeLeft <= 0;
      if (paid && pg.balance < pg.price) { toast(`Số dư không đủ ${pg.price.toLocaleString('vi-VN')}đ. Vui lòng nạp tiền ở mục Thanh toán.`, 'alert'); return; }
      if (paid && !(await new Promise((ok) => {
        const box = modal(`<h2>Gửi góp ý cho AI sửa</h2><p>Đã hết lượt sửa miễn phí. Lần sửa này trừ <b>${pg.price.toLocaleString('vi-VN')}đ</b> vào số dư (hiện có ${pg.balance.toLocaleString('vi-VN')}đ). Chỉ trừ khi AI sửa xong.</p>
          <div class="form-foot"><button class="btn btn-quiet" type="button" data-close>Huỷ</button><button class="btn btn-primary" type="button" id="aeYes">${icon('check')}Đồng ý, gửi</button></div>`);
        $('#aeYes', box).addEventListener('click', () => { closeModal(); ok(true); });
        $$('[data-close]', box).forEach((x) => x.addEventListener('click', () => ok(false)));
      }))) return;
      const note = [
        list.length ? 'Góp ý trên từng chỗ của trang (Khối N là phần tử thứ N trong sections của TRANG HIỆN TẠI; chỉ sửa đúng các chỗ này, giữ nguyên phần còn lại):' : '',
        ...list.map((x, i) => `${i + 1}. [${x.label}] ${x.quote ? `Đoạn "${x.quote}"` : 'Cả khối'}: ${x.note}`),
        general.trim() ? `Yêu cầu chung: ${general.trim()}` : ''
      ].filter(Boolean).join('\n');
      let i = 0;
      const stop = busy(btn, WAIT[0]);
      const t = setInterval(() => { i = Math.min(i + 1, WAIT.length - 1); btn.textContent = WAIT[i]; }, 8000);
      try {
        const r = await api('/employer/page/edit', { method: 'POST', body: { note } });
        clearInterval(t);
        list = []; general = ''; save();
        toast(r.charged ? `AI đã sửa xong, đã trừ ${r.charged.toLocaleString('vi-VN')}đ. Xem lại rồi bấm Đăng bản mới.` : 'AI đã sửa xong. Xem lại rồi bấm Đăng bản mới.');
        go(BACK);
      } catch (err) { clearInterval(t); stop(); toast(err.message, 'alert'); }
    });
    marks();
  }
  return { nav: 'employer', noindex: true, title: 'Sửa trang công ty bằng AI', html, mount };
}
