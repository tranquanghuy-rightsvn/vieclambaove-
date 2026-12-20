// Vẽ trang riêng của công ty do AI dựng + hiệu ứng (dùng chung xem trước và trang thật)
import { esc, $$ } from './core.js';
import { ICONS } from './company-page-data.js';

const ic = (n) => `<svg class="lp-ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ICONS.shield}</svg>`;
const pic = (src, alt = '') => (src ? `<img src="${esc(src)}" alt="${esc(alt)}" loading="lazy" data-zoom>` : '');
const telHref = (t) => 'tel:' + t.replace(/[^\d+]/g, '');
const head = (s, mid = false) => (s.kicker || s.title ? `<header class="lp-head${mid ? ' lp-mid' : ''}">${s.kicker ? `<p class="lp-kick">${esc(s.kicker)}</p>` : ''}${s.title ? `<h2>${esc(s.title)}</h2>` : ''}${s.lead ? `<p class="lp-lead">${esc(s.lead)}</p>` : ''}</header>` : '');
const paras = (a) => a.map((x) => `<p>${esc(x)}</p>`).join('');

const DRAW = {
  text: (s, c) => (s.style === 'side' && s.img
    ? `<div class="lp-two${s.flip ? ' lp-flip' : ''}"><figure class="lp-fig lp-rv">${pic(s.img, c.name)}</figure><div class="lp-rv">${head(s)}${paras(s.paras)}</div></div>`
    : `<div class="lp-narrow lp-rv${s.style === 'lead' ? ' lp-big' : ''}">${head(s, s.style === 'lead')}${paras(s.paras)}</div>`),
  cards: (s) => `${head(s, true)}<div class="lp-cards lp-c-${s.style}">${s.items.map((x, i) => `<article class="lp-card lp-rv">${s.style === 'number' ? `<span class="lp-no">${String(i + 1).padStart(2, '0')}</span>` : `<span class="lp-icb">${ic(x.icon)}</span>`}<h3>${esc(x.t)}</h3>${x.d ? `<p>${esc(x.d)}</p>` : ''}</article>`).join('')}</div>`,
  steps: (s) => `${head(s, true)}<ol class="lp-steps lp-s-${s.style}">${s.items.map((x) => `<li class="lp-rv"><h3>${esc(x.t)}</h3>${x.d ? `<p>${esc(x.d)}</p>` : ''}</li>`).join('')}</ol>`,
  checklist: (s, c) => {
    const ul = `<ul class="lp-check">${s.items.map((x) => `<li class="lp-rv">${ic('check')}<div><b>${esc(x.t)}</b>${x.d ? `<span>${esc(x.d)}</span>` : ''}</div></li>`).join('')}</ul>`;
    return s.style === 'split' && s.img
      ? `<div class="lp-two${s.flip ? ' lp-flip' : ''}"><figure class="lp-fig lp-rv">${pic(s.img, c.name)}</figure><div>${head(s)}${ul}</div></div>`
      : `${head(s, true)}<div class="lp-boxed">${ul}</div>`;
  },
  chips: (s) => `${head(s, true)}<ul class="lp-chips lp-rv">${s.items.map((x) => `<li>${esc(x.t)}</li>`).join('')}</ul>`,
  stats: (s) => `${head(s, true)}<ul class="lp-stats">${s.items.map((x) => `<li class="lp-rv"><b data-count>${esc(x.t)}</b><span>${esc(x.d)}</span></li>`).join('')}</ul>`,
  quote: (s) => `<blockquote class="lp-quote lp-rv"><p>${esc(s.paras[0] || s.title)}</p></blockquote>`,
  timeline: (s) => `${head(s, true)}<ol class="lp-time">${s.items.map((x) => `<li class="lp-rv"><b>${esc(x.t)}</b><p>${esc(x.d)}</p></li>`).join('')}</ol>`,
  gallery: (s, c) => (s.style === 'slide'
    ? `${head(s, true)}<div class="lp-slide" data-slide><div class="lp-track">${s.imgs.map((x) => `<figure>${pic(x, c.name)}</figure>`).join('')}</div>${s.imgs.length > 1 ? '<button type="button" class="lp-prev" aria-label="Ảnh trước">‹</button><button type="button" class="lp-next" aria-label="Ảnh sau">›</button>' : ''}</div>`
    : `${head(s, true)}<div class="lp-mosaic lp-n${s.imgs.length}">${s.imgs.map((x) => `<figure class="lp-rv">${pic(x, c.name)}</figure>`).join('')}</div>`),
  faq: (s) => `${head(s, true)}<div class="lp-faq">${s.items.map((x) => `<details class="lp-rv"><summary>${esc(x.t)}</summary><p>${esc(x.d)}</p></details>`).join('')}</div>`,
  cta: (s, c, p) => `<div class="lp-ctab lp-rv"><div><h2>${esc(s.title)}</h2>${paras(s.paras)}</div>${p.contact.phone ? `<a class="lp-btn" href="${telHref(p.contact.phone)}">${ic('phone')}${esc(p.contact.phone)}</a>` : ''}</div>`
};

const logo = (c) => (c.logo ? `<img class="lp-logo" src="${esc(c.logo)}" alt="Logo ${esc(c.name)}">` : '');

/** Toàn bộ trang (không gồm phần tin tuyển của website). badge: dấu xác thực */
export function pageHtml(c, p, badge = '') {
  const h = p.hero;
  const ct = p.contact;
  const kind = !h.img && ['full', 'split', 'card'].includes(h.style) ? 'center' : h.style;
  const bg = h.img && kind !== 'split';
  // data-sec: mã khối để góp ý khi sửa trang bằng AI (hero, 1..n theo thứ tự sections, contact)
  const hero = `<section class="lp-hero lp-h-${kind}${bg ? ' lp-has' : ''}" data-sec="hero">
    ${bg ? `<div class="lp-bg"><img src="${esc(h.img)}" alt=""></div>` : ''}
    <div class="lp-in"><div class="lp-htext">${logo(c)}${h.kicker ? `<p class="lp-kick">${esc(h.kicker)}</p>` : ''}
      <h1>${esc(c.name)}</h1>${h.headline ? `<p class="lp-sub">${esc(h.headline)}</p>` : ''}${h.sub ? `<p class="lp-sub2">${esc(h.sub)}</p>` : ''}${badge}
      <div class="lp-acts">${ct.phone ? `<a class="lp-btn" href="${telHref(ct.phone)}">${ic('phone')}${esc(ct.phone)}</a>` : ''}<a class="lp-btn lp-ghost" href="#tin-tuyen">Việc đang tuyển</a></div></div>
      ${kind === 'split' ? `<figure class="lp-hpic"><img src="${esc(h.img)}" alt="${esc(c.name)}"></figure>` : ''}</div></section>`;
  const body = p.sections.map((s, i) => {
    const dark = (s.type === 'stats' && s.style === 'band') || (s.type === 'cards' && s.style === 'dark') || s.type === 'quote';
    const img = s.type === 'quote' && s.style === 'photo' && s.img ? `<div class="lp-bg"><img src="${esc(s.img)}" alt="" loading="lazy"></div>` : '';
    return `<section class="lp-sec lp-t-${s.type}${dark ? ' lp-dark' : i % 2 ? ' lp-tint' : ''}" data-sec="${i + 1}">${img}<div class="lp-in">${DRAW[s.type](s, c, p)}</div></section>`;
  }).join('');
  const li = [['phone', 'Điện thoại', ct.phone, ct.phone && telHref(ct.phone)], ['mail', 'Email', ct.email, ct.email && 'mailto:' + ct.email], ['map', 'Địa chỉ', ct.address]].filter((x) => x[2]);
  const contact = li.length ? `<section class="lp-sec lp-contact" data-sec="contact"><div class="lp-in"><ul>${li.map(([i, k, v, href]) => `<li class="lp-rv"><span class="lp-icb">${ic(i)}</span><div><span>${k}</span>${href ? `<a href="${esc(href)}">${esc(v)}</a>` : `<b>${esc(v)}</b>`}</div></li>`).join('')}</ul></div></section>` : '';
  return `<div class="lp lp-f-${p.design.font} lp-r-${p.design.corner}" style="--c:${esc(p.design.color)};--a:${esc(p.design.accent)}">${hero}${body}${contact}</div>`;
}

/** Hiệu ứng: hiện dần khi cuộn, số chạy, trượt ảnh, phóng to ảnh */
export function pageMount(root) {
  const lp = root.querySelector('.lp');
  if (!lp) return;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!calm && 'IntersectionObserver' in window) {
    lp.classList.add('lp-anim');
    const count = (el) => {
      const m = el.textContent.match(/^(\D*)(\d{1,3}(?:[.,]\d{3})+|\d+)([\s\S]*)$/);
      if (!m) return;
      const end = Number(m[2].replace(/[.,]/g, ''));
      const full = el.textContent;
      if (end > 1900 && end < 2100) return; // năm thì không chạy số
      const t0 = performance.now();
      const tick = (t) => {
        const k = Math.min(1, (t - t0) / 1200);
        el.textContent = k < 1 ? m[1] + Math.round(end * (1 - (1 - k) ** 3)).toLocaleString('vi-VN') + m[3] : full;
        if (k < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      e.target.classList.add('in');
      const n = e.target.querySelector('[data-count]');
      if (n) count(n);
    }), { threshold: 0.12 });
    $$('.lp-rv', lp).forEach((el) => { el.style.transitionDelay = `${Math.min(5, [...el.parentNode.children].indexOf(el)) * 70}ms`; io.observe(el); });
  }
  $$('[data-slide]', lp).forEach((s) => {
    const track = s.querySelector('.lp-track');
    const move = (d) => {
      const max = track.scrollWidth - track.clientWidth;
      const to = track.scrollLeft + d * track.clientWidth;
      track.scrollTo({ left: to > max + 5 ? 0 : to < -5 ? max : to, behavior: 'smooth' });
    };
    s.querySelector('.lp-prev')?.addEventListener('click', () => move(-1));
    s.querySelector('.lp-next')?.addEventListener('click', () => move(1));
  });
  lp.addEventListener('click', (e) => {
    const im = e.target.closest('img[data-zoom]');
    if (!im) return;
    const box = document.createElement('div');
    box.className = 'lp-zoom';
    box.setAttribute('role', 'dialog');
    box.innerHTML = `<img src="${esc(im.getAttribute('src'))}" alt=""><button type="button" aria-label="Đóng">×</button>`;
    const off = () => { box.remove(); document.removeEventListener('keydown', key); };
    const key = (k) => k.key === 'Escape' && off();
    box.addEventListener('click', off);
    document.addEventListener('keydown', key);
    document.body.append(box);
  });
}
