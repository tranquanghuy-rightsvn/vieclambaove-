// Điểm vào: khai báo tuyến, vẽ khung trang, xử lý sự kiện chung
import { $, icon, esc, user, store, toggleSave, applyJob, reportJob, quickProfile, toast, SITE, api, syncMe } from './core.js';
import { onRender, clean, go } from './router.js';
import { SITE_LOCKED, DOMAIN, TEMP_HOST } from './site-config.js';
import { PLACE_HASH } from './ads-data.js';
import { match, headerHtml, footerHtml, notFoundPage, docTitle, DEFAULT_DESC, cleanLinks, noSlash } from './layout.js';

if (location.hostname === TEMP_HOST) location.replace(DOMAIN + location.pathname + location.search + location.hash);

function setMeta(name, content, attr = 'name') {
  let m = document.head.querySelector(`meta[${attr}="${name}"]`);
  if (!content) { m?.remove(); return; }
  if (!m) { m = document.createElement('meta'); m.setAttribute(attr, name); document.head.append(m); }
  m.content = content;
}

const notFound = async () => ({ default: notFoundPage });

const main = $('#main');
let first = true;
async function render({ keepScroll = false } = {}) {
  const want = clean(location.href);
  if (want !== location.pathname + location.search + location.hash) history.replaceState({}, '', want);
  const path = location.pathname.length > 1 ? location.pathname.replace(/\/+$/, '') : '/';
  const m = match(path) || { load: notFound, params: [] };
  let page;
  try {
    const mod = await m.load();
    page = await mod.default({ params: m.params, query: new URLSearchParams(location.search), path });
  } catch (err) {
    console.error(err);
    page = (await notFound()).default();
  }
  if (page.redirect) return go(page.redirect, { replace: true });

  document.dispatchEvent(new Event('vlbv:leave'));
  main.innerHTML = cleanLinks(page.html);
  document.title = docTitle(page);
  setMeta('description', page.desc || DEFAULT_DESC);
  setMeta('robots', SITE_LOCKED ? 'noindex, nofollow' : page.noindex ? 'noindex, follow' : '');
  setMeta('og:title', document.title, 'property');
  document.head.querySelector('link[rel=canonical]').href = SITE + noSlash(page.canonical || path);
  document.head.querySelectorAll('script[data-ld]').forEach((s) => s.remove());
  [].concat(page.ld || []).forEach((obj) => {
    const s = document.createElement('script');
    s.type = 'application/ld+json'; s.dataset.ld = ''; s.textContent = JSON.stringify(obj);
    document.head.append(s);
  });
  document.body.classList.toggle('has-mbar', !!page.mbar);
  document.body.classList.toggle('has-tabbar', page.tabbar !== false);
  // Nhà tuyển dụng đã đăng nhập: ẩn mọi nút "Tạo hồ sơ xin việc nhanh" (dành cho người tìm việc)
  document.body.classList.toggle('is-employer', user()?.role === 'employer');

  $('#header').innerHTML = cleanLinks(headerHtml(page.nav));
  $('#footer').innerHTML = cleanLinks(footerHtml(path));
  page.mount?.(main);
  // Tài khoản công ty: các ô quảng cáo trên trang hiện để mua ngay
  if (user()?.role === 'employer' && main.querySelector('[data-ad-place]:not([data-ad-place=top])')) import('./ad-buy.js').then((m) => m.attach(main));

  if (!keepScroll) {
    const target = location.hash && document.getElementById(location.hash.slice(1));
    target ? target.scrollIntoView() : window.scrollTo(0, 0);
    if (location.hash.startsWith(PLACE_HASH)) import('./ad-focus.js').then((m) => m.focusAd(main, location.hash.slice(PLACE_HASH.length), user()?.role === 'employer'));
    if (!first) main.focus({ preventScroll: true });
  }
  first = false;
}
onRender(render);

/* ---------- Sự kiện chung ---------- */
document.addEventListener('click', (e) => {
  const t = e.target;
  const save = t.closest('[data-save]');
  if (save) {
    e.preventDefault();
    const on = toggleSave(save.dataset.save);
    document.querySelectorAll(`[data-save="${save.dataset.save}"]`).forEach((b) => {
      b.setAttribute('aria-pressed', on);
      if (b.dataset.label) b.lastChild.textContent = on ? ' Đã lưu' : ' Lưu tin';
    });
    const badge = document.querySelector('.mast-saved');
    if (badge) { const n = store.get('saved', []).length; badge.querySelector('em')?.remove(); if (n) badge.insertAdjacentHTML('beforeend', `<em>${n}</em>`); }
    toast(on ? 'Đã lưu tin. Xem lại ở mục Đã lưu (biểu tượng trái tim).' : 'Đã bỏ lưu tin.', 'bookmark');
    return;
  }
  if (t.closest('[data-quick]')) { e.preventDefault(); quickProfile(); return; }
  const ap = t.closest('[data-apply]');
  if (ap) { e.preventDefault(); applyJob(ap.dataset.apply); return; }
  const rp = t.closest('[data-report]');
  if (rp) { e.preventDefault(); reportJob(rp.dataset.report); return; }
  if (t.closest('[data-drawer]')) { $('#drawer').classList.add('open'); $('[data-drawer]').setAttribute('aria-expanded', 'true'); $('#drawer .x').focus(); return; }
  if (t.closest('[data-undrawer]') || t.closest('#drawer a')) { $('#drawer')?.classList.remove('open'); }
  const tt = t.closest('[data-toast]');
  if (tt) toast(tt.dataset.toast);
  const cp = t.closest('[data-copy]');
  if (cp) { navigator.clipboard?.writeText(cp.dataset.copy).then(() => toast('Đã sao chép link.'), () => toast(cp.dataset.copy)); return; }
  const tr = t.closest('[data-track]');
  if (tr) api('/track', { method: 'POST', body: { jobId: Number(tr.dataset.job), type: tr.dataset.track } }).catch(() => {});
  if (t.closest('[data-logout]')) {
    e.preventDefault();
    api('/auth/logout', { method: 'POST' }).catch(() => {}).finally(() => {
      ['user', 'profile', 'applied'].forEach(store.del);
      toast('Đã đăng xuất.');
      go('/');
    });
  }
});
document.addEventListener('vlbv:esc', () => $('#drawer')?.classList.remove('open'));

// Phiên đăng nhập nằm trong cookie HttpOnly: hỏi máy chủ trước khi vẽ trang cần tài khoản,
// trang công khai vẽ ngay rồi cập nhật đầu trang khi có kết quả
const PRIVATE = /^\/(ung-vien|trang-quan-ly-tuyen-dung|dang-nhap)/;
if (PRIVATE.test(location.pathname)) syncMe().then(() => render());
else {
  render();
  const before = JSON.stringify(user());
  syncMe().then((u) => { if (JSON.stringify(u) !== before) render({ keepScroll: true }); });
}
