// Cách vẽ trang riêng của công ty do AI dựng (dùng chung cho xem trước và trang thật)
import { esc, icon } from './core.js';

const sec = (title, inner) => `<section class="cp-sec"><h2>${title}</h2>${inner}</section>`;
const cards = (a, ico) => `<div class="cp-cards">${a.map((x) => `<div class="cp-card">${icon(ico)}<h3>${esc(x.t)}</h3>${x.d ? `<p>${esc(x.d)}</p>` : ''}</div>`).join('')}</div>`;
const chips = (a) => `<ul class="cp-chips">${a.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;

const DRAW = {
  intro: (p) => p.intro.length && sec('Về chúng tôi', p.intro.map((x) => `<p>${esc(x)}</p>`).join('')),
  services: (p) => p.services.length && sec('Dịch vụ', cards(p.services, 'shield')),
  strengths: (p) => p.strengths.length && sec('Điểm mạnh', cards(p.strengths, 'check')),
  clients: (p) => p.clients.length && sec('Khách hàng và mục tiêu', chips(p.clients)),
  areas: (p) => p.areas.length && sec('Khu vực hoạt động', chips(p.areas)),
  benefits: (p) => p.benefits.length && sec('Chế độ cho nhân viên', `<ul class="cp-list">${p.benefits.map((x) => `<li>${icon('check', 'ico-s')}<span>${esc(x)}</span></li>`).join('')}</ul>`),
  recruit: (p) => p.recruit && `<section class="cp-sec cp-join"><h2>Làm việc cùng chúng tôi</h2><p>${esc(p.recruit)}</p></section>`,
  faq: (p) => p.faq.length && sec('Câu hỏi thường gặp', `<div class="faq">${p.faq.map((x) => `<details><summary>${esc(x.q)}</summary><p>${esc(x.a)}</p></details>`).join('')}</div>`)
};

/** Ảnh bìa: tên + câu giới thiệu + số liệu thật + nút liên hệ */
export const pageCover = (c, p, ct = {}, badge = '') => {
  const tel = ct.phone || c.phone || '';
  const facts = [c.founded && ['Thành lập', c.founded], c.size && ['Quy mô', c.size], p.areas.length > 1 && ['Khu vực', p.areas.length + ' nơi']].filter(Boolean);
  return `<div class="cp-cover cp-${esc(p.theme)}">
    <div class="cp-cover-in">
      ${c.logo ? `<img class="cp-logo" src="${esc(c.logo)}" alt="Logo ${esc(c.name)}">` : `<span class="cp-logo cp-logo-t" aria-hidden="true">${esc(c.initials)}</span>`}
      <div><h1>${esc(c.name)}</h1>${p.tagline ? `<p class="cp-tag">${esc(p.tagline)}</p>` : ''}${badge}
      ${facts.length ? `<ul class="cp-facts">${facts.map(([k, v]) => `<li><span>${k}</span><b>${esc(v)}</b></li>`).join('')}</ul>` : ''}
      ${tel ? `<a class="btn cp-call" href="tel:${esc(tel.replace(/[^\d+]/g, ''))}">${icon('phone')}${esc(tel)}</a>` : ''}</div>
    </div></div>`;
};
export const pageBody = (p) => `<div class="cp-body cp-${esc(p.theme)}">${p.order.map((k) => DRAW[k]?.(p) || '').join('')}</div>`;
export const pageContact = (c, ct = {}) => {
  const li = [[ 'Điện thoại', ct.phone || c.phone], ['Email', ct.email], ['Địa chỉ', ct.address]].filter((x) => x[1]);
  return li.length ? `<div class="box"><h3>Liên hệ</h3><ul class="kv">${li.map(([k, v]) => `<li><span>${k}</span><b>${esc(v)}</b></li>`).join('')}</ul></div>` : '';
};
