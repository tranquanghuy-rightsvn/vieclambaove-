import { sponHtml } from '../partners.js';
import { V, $, $$, esc, icon, url, num, crumbs } from '../core.js';
import { POST_CATS, postCat } from '../structure.js';

// /tin-tuc: tất cả bài; /tin-tuc/<chuyên mục>: bài trong chuyên mục (sơ đồ website mục 3)
export default function ({ params: [catSlug], query }) {
  const old = query.get('chu-de'); // link cũ ?chu-de=<tên> chuyển sang URL chuyên mục
  if (old && !catSlug) return { redirect: postCat(old) ? '/tin-tuc/' + postCat(old).slug : '/tin-tuc' };
  const cat = POST_CATS.find((c) => c.slug === catSlug) || null;
  const posts = V.posts.filter((p) => !cat || postCat(p.cat) === cat);
  const [lead, ...rest] = posts;
  const html = `
  <div class="phead"><div class="wrap">
    ${crumbs([['Trang chủ', '/'], ['Tin tức', cat ? '/tin-tuc' : null], ...(cat ? [[cat.name, null]] : [])])}
    <h1>${cat ? esc(cat.name) : 'Tin tức nghề bảo vệ'}</h1>
    ${cat ? '' : '<p>Bảng lương, quyền lợi theo luật, kinh nghiệm phỏng vấn và cách tránh bị lừa phí đồng phục. Viết cho người đang làm hoặc sắp vào nghề.</p>'}
  </div></div>
  <div class="wrap" style="padding-top:20px">
    <nav class="ttabs" aria-label="Chủ đề">
      <a href="/tin-tuc" class="${!cat ? 'on' : ''}">Tất cả</a>
      ${POST_CATS.map((c) => `<a href="/tin-tuc/${c.slug}" class="${c === cat ? 'on' : ''}">${esc(c.name)}</a>`).join('')}
    </nav>
    ${sponHtml('tin-tuc')}
    ${lead ? `<article class="blead">
      <a class="bl-img" href="${url.post(lead)}" tabindex="-1" aria-hidden="true"><img src="${lead.img}" alt="" width="800" height="500"></a>
      <div class="bl-text">
        <span class="cat">${esc(postCat(lead.cat)?.name || lead.cat)}</span>
        <h2><a href="${url.post(lead)}">${esc(lead.title)}</a></h2>
        <p>${esc(lead.excerpt)}</p>
        <span class="meta">${lead.date} · ${lead.read} phút đọc${lead.views ? ` · ${num(lead.views)} lượt đọc` : ''}</span>
      </div>
    </article>` : ''}
    ${rest.length ? `<div class="bgrid">${rest.map((p) => `<article class="bcard">
      <a class="bc-thumb" href="${url.post(p)}" tabindex="-1" aria-hidden="true"><img src="${p.img}" alt="" loading="lazy" width="800" height="500"><span>${esc(postCat(p.cat)?.name || p.cat)}</span></a>
      <h3><a href="${url.post(p)}">${esc(p.title)}</a></h3>
      <p class="bc-ex">${esc(p.excerpt)}</p>
      <p class="meta">${p.date} · ${p.read} phút đọc</p>
    </article>`).join('')}</div>` : (lead ? '' : '<div class="empty"><h3>Chuyên mục đang cập nhật</h3><p class="mute">Bài viết mới sẽ sớm có. Xem <a href="/tin-tuc">tất cả tin tức</a>.</p></div>')}
  </div>`;
  return { nav: 'blog', html, title: cat ? `${cat.name} - Tin tức nghề bảo vệ` : 'Tin tức nghề bảo vệ', desc: cat ? `${cat.name}: tin tức, bài viết về nghề bảo vệ.` : 'Bảng lương bảo vệ, quyền lợi theo luật, kinh nghiệm phỏng vấn và cảnh báo lừa đảo.', noindex: !!cat && !posts.length };
}
