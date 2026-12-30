import { sponHtml, withVideoAds } from '../partners.js';
import { VIDEO_CATS, videoCatBySlug } from '../structure.js';
import { V, esc, icon, crumbs, url, pay, activeJobs, company, province, jobThumb, SITE } from '../core.js';

// Chuyên mục video (sơ đồ website mục 4). Video chưa chọn chuyên mục: xếp tạm theo tiêu đề
export const videoCat = (v) => videoCatBySlug(v.cat) || videoCatBySlug(/sức khỏe|sức khoẻ|ăn uống|giấc ngủ|gia đình/i.test(v.title) ? 'suc-khoe-doi-song' : /doanh nghiệp/i.test(v.title) ? 'quang-cao-doanh-nghiep' : 'cam-nang-nghe-nghiep');
const thumb = (v) => `https://i.ytimg.com/vi/${v.yt}/hqdefault.jpg`;
const vDate = (v) => new Date(v.date).toLocaleDateString('vi-VN');
export const card = (v) => `<a class="vcard" href="/video/${v.slug}">
  <span class="vthumb"><img src="${thumb(v)}" alt="" loading="lazy" width="480" height="360"><span class="vplay">${icon('play')}</span></span>
  <b>${esc(v.title)}</b><small>${vDate(v)}</small></a>`;

// Nội dung chi tiết do quản trị viết dạng văn bản: "## " tiêu đề mục, "- " gạch đầu dòng, mỗi dòng khác là 1 đoạn (luôn escape, không nhận HTML)
function prose(text) {
  const out = [];
  let list = null;
  const flush = () => { if (list) { out.push(`<ul>${list.join('')}</ul>`); list = null; } };
  for (const raw of String(text || '').split('\n')) {
    const l = raw.trim();
    if (!l) { flush(); continue; }
    if (/^#{2,3}\s/.test(l)) { flush(); out.push(`<h2>${esc(l.replace(/^#+\s*/, ''))}</h2>`); }
    else if (/^[-*•]\s/.test(l)) (list ||= []).push(`<li>${esc(l.replace(/^[-*•]\s*/, ''))}</li>`);
    else { flush(); out.push(`<p>${esc(l)}</p>`); }
  }
  flush();
  return out.join('');
}
const plain = (text) => String(text || '').replace(/^#+\s*|^[-*•]\s*/gm, '').replace(/\s+/g, ' ').trim();

// Bài soạn bằng trình soạn thảo: file HTML riêng assets/content/video/<slug>.html (dựng tĩnh thì đọc file, chuyển trang thì tải về)
const cache = {};
async function loadBody(id) {
  if (cache[id] != null) return cache[id];
  try {
    if (globalThis.__readContent) cache[id] = globalThis.__readContent(`video/${id}.html`);
    else { const r = await fetch(`/assets/content/video/${id}.html`); cache[id] = r.ok ? await r.text() : ''; }
  } catch { return ''; }
  return cache[id];
}
const htmlText = (h) => h.replace(/<(svg|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

export default async function ({ params: [slug] }) {
  const all = V.videos || [];
  const cat = videoCatBySlug(slug);
  if (!slug || cat) {
    const list = cat ? all.filter((v) => videoCat(v) === cat) : all;
    return {
      nav: 'video', title: cat ? `${cat.name} - Video nghề bảo vệ` : 'Video nghề bảo vệ',
      desc: cat ? `Video ${cat.name.toLowerCase()} dành cho người làm nghề bảo vệ.` : 'Video hướng dẫn nghiệp vụ, kinh nghiệm phỏng vấn và giới thiệu công việc bảo vệ.',
      html: `<div class="wrap" style="padding-top:20px">
        ${crumbs([['Trang chủ', '/'], ['Video', cat ? '/video' : null], ...(cat ? [[cat.name, null]] : [])])}
        <h1 class="page-h">${cat ? esc(cat.name) : 'Video nghề bảo vệ'}</h1>
        <nav class="ttabs" aria-label="Chuyên mục video"><a href="/video" class="${!cat ? 'on' : ''}">Tất cả</a>${VIDEO_CATS.map((c) => `<a href="/video/${c.slug}" class="${c === cat ? 'on' : ''}">${esc(c.name)}</a>`).join('')}</nav>
        ${sponHtml('video')}
        ${cat ? (list.length ? `<div class="vgrid">${list.map(card).join('')}</div>` : '') : `<div class="vgrid" data-ad-place="video-o">${withVideoAds(list.map(card)).join('')}</div>`}${list.length ? '' : `<div class="empty"><h3>${cat ? 'Chuyên mục đang cập nhật' : 'Chưa có video'}</h3><p>Video mới sẽ được cập nhật sớm.${cat ? ' Xem <a href="/video">tất cả video</a>.' : ''}</p></div>`}
      </div>`
    };
  }
  const v = all.find((x) => x.slug === slug);
  if (!v) return { redirect: '/video' };
  const i = all.indexOf(v);
  const more = [...all.slice(i + 1), ...all.slice(0, i)].slice(0, 6);
  const latest = activeJobs().slice().sort((a, b) => a.posted - b.posted || b.id - a.id).slice(0, 6);
  const link = SITE + '/video/' + v.slug;
  const body = v.html ? await loadBody(v.slug) : prose(v.content);
  const text = v.html ? htmlText(body) : plain(v.content);
  const desc = (v.desc || text || v.title).slice(0, 160);
  return {
    nav: 'video', title: v.title, desc, canonical: '/video/' + v.slug,
    html: `<div class="wrap article video-page">
      <article class="vdetail">
        ${crumbs([['Trang chủ', '/'], ['Video', '/video'], [videoCat(v).name, '/video/' + videoCat(v).slug], [v.title, null]])}
        <div class="vframe"><iframe src="https://www.youtube-nocookie.com/embed/${v.yt}?rel=0" title="${esc(v.title)}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe></div>
        <h1 class="d-title post-title">${esc(v.title)}</h1>
        <div class="byline"><span>${icon('calendar', 'ico-s')}${vDate(v)}</span><a href="/video/${videoCat(v).slug}">${icon('play', 'ico-s')}${esc(videoCat(v).name)}</a></div>
        <p class="vshare">
          <a class="btn btn-line btn-s" href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}" target="_blank" rel="noopener">Chia sẻ Facebook</a>
          <button class="btn btn-line btn-s" type="button" data-copy="${esc(link)}">${icon('copy', 'ico-s')}Sao chép link</button>
          <a class="btn btn-line btn-s" href="https://www.youtube.com/watch?v=${esc(v.yt)}" target="_blank" rel="noopener">${icon('play', 'ico-s')}Xem trên YouTube</a>
        </p>
        ${v.desc ? `<p class="vlead">${esc(v.desc)}</p>` : ''}
        ${body ? `${v.html ? '<link rel="stylesheet" href="/assets/css/article.css">' : ''}<section class="vtext"><p class="vtext-k">${icon('file', 'ico-s')}Bài viết theo chủ đề video</p><div class="prose ${v.html ? 'post-detail-body' : 'vbody'}">${body}</div></section>` : ''}
        <div class="vcta"><div><b>Đang tìm việc bảo vệ?</b><span>Hàng trăm tin tuyển dụng bảo vệ mới mỗi tuần, ứng tuyển miễn phí.</span></div><a class="btn btn-gold" href="/viec-lam-bao-ve">${icon('search')}Xem việc làm bảo vệ</a></div>
        ${more.length ? `<section class="sec vmore"><div class="sec-head"><h2>Video khác</h2><a class="more" href="/video">Xem tất cả ${icon('arrow', 'ico-s')}</a></div><div class="vgrid">${more.map(card).join('')}</div></section>` : ''}
      </article>
      <aside class="aside post-aside">
        ${latest.length ? `<div class="side-jobs">
          <h2>Việc làm bảo vệ mới nhất</h2>
          <ul>${latest.map((j) => { const c = company(j.company) || {}; return `<li><a href="${url.job(j)}"><span class="sj-logo">${jobThumb(j, c)}</span><span class="sj-body"><b>${esc(j.title)}</b><span class="sj-co">${esc(c.name || '')}</span><span class="sj-meta"><em>${pay(j)} triệu</em> · ${esc(j.district)}, ${esc(province(j.province).short)}</span></span></a></li>`; }).join('')}</ul>
          <a class="btn btn-primary btn-block" href="/viec-lam-bao-ve">Xem tất cả việc làm</a>
        </div>` : ''}
        ${sponHtml('video', { wide: false, max: 4 })}
      </aside>
    </div>`,
    ld: { '@context': 'https://schema.org', '@type': 'VideoObject', name: v.title, description: desc, thumbnailUrl: thumb(v), uploadDate: new Date(v.date).toISOString(), embedUrl: `https://www.youtube.com/embed/${v.yt}`, url: link, ...(text ? { transcript: text.slice(0, 5000) } : {}) }
  };
}
