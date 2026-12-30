// Bài viết tự động: mỗi ngày 2h sáng GAS gọi POST /api/admin/auto-posts/run → lấy chủ đề cũ nhất còn chờ → chạy nền:
//   1. Claude viết bài chuẩn SEO (Markdown, có tra cứu web để kiểm chứng)
//   2. Claude chuyển bài sang smart content (khối tv- của assets/css/article.css)
//   3. Đăng vào bảng posts (đúng như bài quản trị tự viết) → 4. xuất bản lên website
// Chạy nền bằng Cloudflare Workflows: mỗi bước tự thử lại khi lỗi, không bị giới hạn thời gian như 1 lượt gọi API
// (GAS chỉ chờ được khoảng 1 phút, còn AI viết 1 bài mất vài phút).
// Chủ đề đã viết (hoặc trùng tiêu đề bài đã có) thì không viết lại.
// Video (kind = 'video', lịch riêng 3h sáng, mặc định 3 ngày 1 video): quản trị dán link YouTube → hệ thống lấy tiêu đề video →
// Claude viết mô tả + từ khoá + nội dung dưới video theo tiêu đề đó (đổi sang HTML, không smart content) → đăng vào bảng videos.
import { WorkflowEntrypoint } from 'cloudflare:workers';
import { NonRetryableError } from 'cloudflare:workflows';
import { fail, json, now, body, str, slugify, sha256, cleanKw, mainKw } from './lib.js';
import { getKv, setKv, markDirty, publish } from './publish.js';
import { askClaudeText as askRaw } from './ai.js';
import { POST_CATS, RESERVED_POST_SLUGS, VIDEO_CATS, RESERVED_VIDEO_SLUGS } from '../assets/js/structure.js';
import { ytId } from '../assets/js/ads-data.js';
import { runSmart, failSmart } from './smart.js';
import { WRITE_PROMPT, SMART_PROMPT, seoRules, VIDEO_PROMPT, VIDEO_SEO_RULES, COVER_PROMPT } from './auto-post-prompts.js';

const CFG_KEY = 'auto_post';
const DAY_KEY = { post: 'auto_post_day', video: 'auto_video_day' };
const KINDS = ['post', 'video'];
const STUCK = 45 * 60 * 1000; // chủ đề "đang viết" quá 45 phút coi như hỏng, cho chạy lại
const norm = (t) => slugify(t);
// Gọi Claude cho 1 chủ đề: cộng dồn số tiền đã tiêu vào chủ đề đó (kể cả lần lỗi phải làm lại)
const askClaudeText = (env, system, user, opts = {}, topicId = 0) => askRaw(env, system, user, {
  ...opts,
  onUsage: topicId ? (u) => env.DB.prepare('UPDATE auto_topics SET cost = cost + ?, tokens_in = tokens_in + ?, tokens_out = tokens_out + ?, searches = searches + ? WHERE id = ?')
    .bind(u.cost, u.tokensIn, u.tokensOut, u.searches, topicId).run().catch((e) => console.error('ghi chi phí', e.message)) : undefined
});
const vnDay = (t = now()) => new Date(t + 7 * 3600e3).toISOString().slice(0, 10);

export const autoCfg = async (env) => ({ write: '', smart: '', video: '', web: true, enabled: true, videoEnabled: true, videoEvery: 3, ...(await getKv(env, CFG_KEY, {})) });
// Số ngày giữa 2 lần làm video theo lịch (1 đến 30)
const every = (n) => Math.min(30, Math.max(1, Math.round(Number(n) || 3)));
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const on = (cfg, kind) => (kind === 'video' ? cfg.videoEnabled : cfg.enabled);

/* ---------- Ảnh đại diện: mỗi bài 1 ảnh riêng, ảnh đã làm ảnh đại diện của bài khác thì không dùng lại ---------- */
// Trước 21/12/2026 bài tự động lấy ảnh cố định theo chuyên mục (bài cùng chuyên mục trùng ảnh): bài AI còn dùng các ảnh này
// được fixCovers() đổi sang ảnh riêng.
const OLD_COVERS = ['/assets/img/photos/blog-luong.jpg', '/assets/img/photos/blog-lua-dao.jpg', '/assets/img/photos/blog-tuan-tra.jpg',
  '/assets/img/photos/blog-phong-van.jpg', '/assets/img/photos/blog-ca-12.jpg', '/assets/img/photos/doi-bao-ve.jpg',
  '/assets/img/photos/blog-chung-chi.jpg', '/assets/img/photos/hero-bao-ve.jpg'];
// Ảnh Pexels đã có sẵn trong assets/img/photos (CREDITS.txt): không tải lại làm ảnh đại diện
const STOCK_PEXELS = ['38475625', '39270895', '18348226', '13051291', '29997903', '29799289', '35562107'];
const pexelsId = (u) => (String(u).match(/-px(\d+)\.jpg$/) || [])[1];
const pexelsImg = (id) => `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=1200&h=750&fit=crop`;

async function download(url) {
  try {
    const r = await fetch(url, { headers: { accept: 'image/jpeg,image/*' } });
    if (!r.ok || !/^image\/jpe?g/.test(r.headers.get('content-type') || '')) return null;
    const buf = await r.arrayBuffer();
    return buf.byteLength > 15000 && buf.byteLength < 3 * 1024 * 1024 ? buf : null;
  } catch { return null; }
}

/** Tìm ảnh Pexels thật hợp bài (Claude tra web), không có thì Workers AI vẽ ảnh mới. Lưu R2 img/posts/, trả đường dẫn /images/posts/... */
async function pickCover(env, post, topicId) {
  const used = (await env.DB.prepare("SELECT cover FROM posts WHERE cover != ''").all()).results.map((r) => r.cover);
  const usedPx = new Set([...STOCK_PEXELS, ...used.map(pexelsId).filter(Boolean)]);
  const base = (slugify(post.slug || post.title).slice(0, 60).replace(/-+$/, '') || 'bai-viet');
  let buf = null, name = '', prompt = '';
  try {
    const out = await askClaudeText(env, COVER_PROMPT, `TIÊU ĐỀ BÀI: ${post.title}\nCHUYÊN MỤC: ${post.cat || ''}\nẢNH PEXELS ĐÃ DÙNG (mã số, không chọn lại): ${[...usedPx].join(', ')}`, { web: true }, topicId);
    prompt = tag(out, 'image_prompt');
    const ids = [...new Set([...tag(out, 'photos').matchAll(/pexels\.com\/(?:[a-z-]{2,5}\/)?photo\/(?:[\w%-]*-)?(\d{5,})\/?/gi)].map((m) => m[1]))].filter((id) => !usedPx.has(id));
    for (const id of ids.slice(0, 6)) {
      buf = await download(pexelsImg(id));
      if (buf) { name = `px${id}`; break; }
    }
  } catch (e) {
    if (/khoá|hết tiền/i.test(e?.message || '')) throw e;
    console.error('tìm ảnh Pexels', e?.message);
  }
  if (!buf && env.AI) {
    try {
      const r = await env.AI.run('@cf/black-forest-labs/flux-1-schnell', {
        prompt: prompt || `Documentary photo, realistic: a Vietnamese security guard in uniform on duty at a building in Vietnam, related to: ${post.title}. No text in the image.`,
        steps: 8
      });
      if (r?.image) { buf = Uint8Array.from(atob(r.image), (c) => c.charCodeAt(0)).buffer; name = 'ai' + (await sha256(r.image.slice(0, 4096) + now())).slice(0, 8); }
    } catch (e) { console.error('vẽ ảnh đại diện', e?.message); }
  }
  if (!buf) throw new Error('Chưa tìm hay tạo được ảnh đại diện riêng cho bài.');
  const key = `posts/${base}-${name}.jpg`;
  await env.FILES.put('img/' + key, buf, { httpMetadata: { contentType: 'image/jpeg', cacheControl: 'public, max-age=31536000, immutable' } });
  return '/images/' + key;
}

/** Bài tự động đang không có ảnh riêng: trống, còn ảnh theo chuyên mục kiểu cũ, hoặc trùng ảnh đại diện bài khác. */
async function badCoverPosts(env) {
  const all = (await env.DB.prepare('SELECT id, cover FROM posts').all()).results;
  const rows = (await env.DB.prepare('SELECT p.id, p.slug, p.title, p.cat, p.cover, t.id AS topic_id FROM posts p JOIN auto_topics t ON t.post_id = p.id ORDER BY p.id').all()).results;
  return rows.filter((r) => !r.cover || OLD_COVERS.includes(r.cover) || all.some((x) => x.id !== r.id && x.cover === r.cover));
}
async function fixCover(env, post) {
  const cover = await pickCover(env, post, post.topic_id);
  await env.DB.prepare('UPDATE posts SET cover = ?, updated_at = ? WHERE id = ?').bind(cover, now(), post.id).run();
  await markDirty(env);
  return cover;
}

/* ---------- Trang có thật để AI chèn link nội bộ (đọc sitemap.xml của bản dựng hiện tại) ---------- */
export async function sitePaths(env) {
  const set = new Set(['/', '/viec-lam-bao-ve', '/cong-ty-tuyen-dung', '/tin-tuc', '/video', ...POST_CATS.map((c) => '/tin-tuc/' + c.slug)]);
  try {
    const r = await env.ASSETS.fetch(new Request('https://vieclambaove.vn/sitemap.xml'));
    const xml = r.ok ? await r.text() : '';
    for (const m of xml.matchAll(/<loc>https?:\/\/[^/<]+(\/[^<]*)<\/loc>/g)) {
      const p = m[1].replace(/\/+$/, '') || '/';
      if (/^\/viec-lam-bao-ve([-/][a-z0-9-]+)?$/.test(p)) set.add(p);
    }
  } catch (e) { console.error('sitemap', e.message); }
  return set;
}

// Lọc HTML do AI trả về: bỏ thẻ nguy hiểm/ngoài mẫu, bỏ style, link không có thật thì giữ chữ bỏ link, bỏ dấu gạch dài
// keep (Smart content cho bài người viết): giữ ảnh có trong bài gốc (keep.imgs) và link có trong bài gốc (keep.hrefs)
export function tidy(html, paths, keep = {}) {
  const val = (attrs, name) => ((attrs.match(new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i')) || []).slice(1).find((x) => x != null) || '');
  return String(html || '')
    .replace(/<(script|style|iframe|object|embed|form|noscript|template)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<\/?(script|style|iframe|object|embed|form|meta|link|base|h1|html|body|head)\b[^>]*>/gi, '')
    .replace(/<img\b([^>]*)>/gi, (_, attrs) => {
      const src = val(attrs, 'src').replace(/&amp;/g, '&');
      return keep.imgs?.has(src) ? `<img src="${src.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}" alt="${val(attrs, 'alt').replace(/"/g, '&quot;')}" loading="lazy" decoding="async">` : '';
    })
    .replace(/\s(on[a-z]+|style)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (_, attrs, text) => {
      const href = (attrs.match(/href\s*=\s*["']([^"']*)["']/i) || [])[1] || '';
      if (href && keep.hrefs?.has(href.replace(/&amp;/g, '&')) && !/^\s*(javascript|data):/i.test(href)) return `<a${attrs}>${text}</a>`;
      const p = href.replace(/^https?:\/\/(www\.)?vieclambaove\.vn/i, '').split(/[?#]/)[0].replace(/\/+$/, '') || '/';
      return href.startsWith('/') || /vieclambaove\.vn/i.test(href) ? (paths.has(p) ? `<a href="${p}">${text}</a>` : text) : text;
    })
    .replace(/\s*[—–]\s*/g, ' - ')
    .trim();
}
export const tag = (s, name) => ((String(s).match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`, 'i')) || [])[1] || '').trim();
export const textLen = (html) => html.replace(/<(svg)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&#?\w+;/g, 'x').replace(/\s+/g, ' ').trim().length;

/** Từ khoá chính đã dùng ở bài tin tức và video (mỗi trang 1 từ khoá chính riêng). */
const usedKws = async (env) => (await env.DB.prepare("SELECT kw FROM posts WHERE kw != '' UNION SELECT kw FROM videos WHERE kw != ''").all()).results.map((r) => r.kw.split(',')[0].trim()).filter(Boolean);

/** Bài dưới video do AI viết ("## " mục, "- " gạch đầu dòng, **đậm**, [chữ](/duong-dan)) → HTML cho trình soạn thảo. */
export function videoHtml(text, paths) {
  const e = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const inline = (s) => e(s).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>');
  const out = [];
  let list = [];
  const flush = () => { if (list.length) out.push(`<ul>${list.map((x) => `<li>${x}</li>`).join('')}</ul>`); list = []; };
  for (const raw of String(text || '').split('\n')) {
    const l = raw.trim(), h = l.match(/^(#{2,4})\s+(.*)$/);
    if (h) { flush(); out.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`); }
    else if (/^[-*•]\s/.test(l)) list.push(inline(l.replace(/^[-*•]\s*/, '')));
    else { flush(); if (l) out.push(`<p>${inline(l)}</p>`); }
  }
  flush();
  return tidy(out.join('\n'), paths);
}
/** Phần bắt buộc gửi kèm mỗi lần AI viết bài dưới video: từ khoá, link nội bộ. kw rỗng = AI tự chọn. */
export async function videoSeo(env, kw, paths) {
  const used = kw ? [] : await usedKws(env);
  return `${VIDEO_SEO_RULES}
${kw ? seoRules(kw) : `TỪ KHOÁ CHÍNH ĐÃ DÙNG (không chọn lại): ${used.join(', ') || '(chưa có)'}`}

DANH SÁCH TRANG CÓ THẬT (chỉ được đặt link tới các đường dẫn này):
${[...paths].join('\n')}`;
}

/* ---------- Các bước ---------- */
async function writeSeo(env, topic, cfg) {
  const paths = await sitePaths(env);
  const old = (await env.DB.prepare('SELECT title FROM posts ORDER BY id DESC LIMIT 200').all()).results;
  const titles = old.map((r) => '- ' + r.title), used = await usedKws(env);
  const user = `CHỦ ĐỀ: ${topic.title}
${topic.note ? `GHI CHÚ CỦA BAN BIÊN TẬP: ${topic.note}\n` : ''}${topic.cat ? `CHUYÊN MỤC BẮT BUỘC: ${topic.cat}\n` : ''}NGÀY VIẾT: ${new Date(now() + 7 * 3600e3).toISOString().slice(0, 10)} (dùng để nói "năm nay", số liệu phải còn hiệu lực tới ngày này)

DANH SÁCH CHUYÊN MỤC: ${POST_CATS.map((c) => c.name).join(', ')}

BÀI ĐÃ CÓ TRÊN WEBSITE (không viết trùng nội dung, chọn góc khác nếu chủ đề gần giống):
${titles.join('\n') || '(chưa có)'}

TỪ KHOÁ CHÍNH ĐÃ DÙNG (mỗi bài 1 từ khoá chính riêng, không chọn lại):
${used.join(', ') || '(chưa có)'}

BẮT BUỘC trả thêm <keywords>từ khoá chính, từ khoá phụ 1, từ khoá phụ 2</keywords>. Từ khoá chính là cụm 3 đến 6 chữ người tìm hay gõ, xuất hiện nguyên cụm trong SEO title, meta description, slug, đoạn mở đầu, ít nhất 1 H2 và phần kết.

DANH SÁCH TRANG CÓ THẬT (chỉ được đặt link tới các đường dẫn này):
${[...paths].join('\n')}`;
  const out = await askClaudeText(env, cfg.write || WRITE_PROMPT, user, { web: cfg.web !== false }, topic.id);
  const r = { seoTitle: tag(out, 'seo_title'), meta: tag(out, 'meta_description'), slug: slugify(tag(out, 'slug')), kw: cleanKw(tag(out, 'keywords')), cat: tag(out, 'category'), h1: tag(out, 'h1'), md: tag(out, 'article') };
  if (!r.seoTitle || !r.md || r.md.length < 1500) throw new Error('AI trả bài thiếu tiêu đề hoặc nội dung quá ngắn.');
  if (!r.kw) throw new Error('AI trả bài thiếu từ khoá SEO.');
  if (used.some((k) => mainKw(k) === mainKw(r.kw))) console.warn('từ khoá chính trùng bài khác:', r.kw); // vẫn đăng, trang quản trị hiện cảnh báo
  return r;
}

async function toSmart(env, a, cfg, topicId) {
  const paths = await sitePaths(env);
  const out = await askClaudeText(env, cfg.smart || SMART_PROMPT, `TIÊU ĐỀ BÀI (đã có trên trang, không lặp lại): ${a.h1 || a.seoTitle}\n\n${seoRules(a.kw, a.meta)}\n\nBÀI VIẾT (Markdown):\n${a.md}`, {}, topicId);
  const html = tidy(tag(out, 'article_html') || out, paths);
  // Bài smart content phải giữ gần đủ chữ của bài gốc (tránh AI cắt bớt)
  const mdLen = a.md.replace(/[#*_>|`\-[\]()]/g, ' ').replace(/\/[a-z0-9/-]+/g, ' ').replace(/\s+/g, ' ').trim().length;
  if (!/<h2\b/i.test(html) || textLen(html) < mdLen * 0.8) throw new Error('Bản smart content thiếu nội dung so với bài gốc.');
  return { html };
}

async function savePost(env, topic, a, html, cover) {
  const done = await env.DB.prepare('SELECT post_id FROM auto_topics WHERE id = ? AND post_id IS NOT NULL').bind(topic.id).first('post_id');
  if (done) return (await env.DB.prepare('SELECT id, slug FROM posts WHERE id = ?').bind(done).first()) || { id: done, slug: '' };
  const cat = POST_CATS.find((c) => c.name === (topic.cat || a.cat))?.name || topic.cat || 'Nghiệp vụ';
  const title = str(a.seoTitle, 200), t = now();
  const base = (a.slug || slugify(title)).slice(0, 90).replace(/-+$/, '') || 'bai-viet';
  let slug = base;
  for (let i = 2; RESERVED_POST_SLUGS.includes(slug) || (await env.DB.prepare('SELECT 1 FROM posts WHERE slug = ?').bind(slug).first()); i++) slug = `${base}-${i}`;
  const p = await env.DB.prepare('INSERT INTO posts (slug, cat, title, excerpt, cover, content, kw, published, views, published_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0, ?, ?, ?) RETURNING id, slug')
    .bind(slug, cat, title, str(a.meta, 400), cover || '', html, a.kw, t, t, t).first();
  await env.DB.prepare("UPDATE auto_topics SET status = 'done', post_id = ?, error = '', done_at = ? WHERE id = ?").bind(p.id, t, topic.id).run();
  await markDirty(env);
  return p;
}

/* ---------- Video ---------- */
// Video YouTube có thật, công khai, cho nhúng: oEmbed trả 200 kèm tiêu đề và tên kênh
async function ytInfo(id) {
  try {
    const r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id));
    if (!r.ok) return null;
    const j = await r.json();
    return { yt: id, ytTitle: String(j.title || ''), channel: String(j.author_name || '') };
  } catch { return null; }
}
// Tiêu đề đăng lên website: tiêu đề YouTube bỏ hashtag
const cleanTitle = (t) => str(t.replace(/(^|\s)#[\p{L}\p{N}_]+/gu, ' ').replace(/\s*[—–]\s*/g, ' - ').replace(/\s+/g, ' ').trim() || t, 150);
async function writeVideo(env, topic, v, cfg) {
  const fixed = VIDEO_CATS.find((c) => c.slug === topic.cat);
  const paths = await sitePaths(env);
  const out = await askClaudeText(env, cfg.video || VIDEO_PROMPT, `TIÊU ĐỀ VIDEO: ${v.ytTitle}\nKÊNH: ${v.channel}\nCHUYÊN MỤC: ${fixed ? fixed.name : `chọn 1 trong: ${VIDEO_CATS.map((c) => c.name).join(', ')}`}${topic.note ? `\nGHI CHÚ: ${topic.note}` : ''}\n\n${await videoSeo(env, '', paths)}`, {}, topic.id);
  const content = tag(out, 'noi_dung').replace(/\r/g, '').replace(/\s*[—–]\s*/g, ' - ').trim().slice(0, 20000);
  if (content.length < 800) throw new Error('AI viết nội dung video quá ngắn.');
  const kw = cleanKw(tag(out, 'keywords'));
  if (!kw) throw new Error('AI trả bài thiếu từ khoá SEO.');
  const cat = fixed || VIDEO_CATS.find((c) => slugify(c.name) === slugify(tag(out, 'chuyen_muc')));
  return { content: videoHtml(content, paths), kw, desc: tag(out, 'mo_ta').replace(/\s*[—–]\s*/g, ' - ').slice(0, 300), cat: cat?.slug || '' };
}
const videoOnSite = async (env, yt) => !!(await env.DB.prepare('SELECT 1 AS x FROM videos WHERE youtube_id = ?').bind(yt).first('x'));
async function saveVideo(env, topic, v, w) {
  const done = await env.DB.prepare('SELECT video_id FROM auto_topics WHERE id = ? AND video_id IS NOT NULL').bind(topic.id).first('video_id');
  if (done) return (await env.DB.prepare('SELECT id, slug FROM videos WHERE id = ?').bind(done).first()) || { id: done, slug: '' };
  if (await videoOnSite(env, v.yt)) throw new Error('Video này vừa được đăng ở mục khác.');
  const title = cleanTitle(v.ytTitle), t = now();
  const base = slugify(title).slice(0, 70) || 'video';
  let slug = base;
  for (let i = 2; RESERVED_VIDEO_SLUGS.includes(slug) || (await env.DB.prepare('SELECT 1 FROM videos WHERE slug = ?').bind(slug).first()); i++) slug = `${base}-${i}`;
  const descr = str(`${w.desc}${v.channel ? ` Nguồn: kênh YouTube ${v.channel}.` : ''}`, 3000);
  const r = await env.DB.prepare('INSERT INTO videos (slug, youtube_id, title, descr, content, kw, cat, published, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?) RETURNING id, slug')
    .bind(slug, v.yt, title, descr, w.content, w.kw, w.cat, t, t).first();
  await env.DB.prepare("UPDATE auto_topics SET status = 'done', video_id = ?, error = '', done_at = ? WHERE id = ?").bind(r.id, t, topic.id).run();
  await markDirty(env);
  return r;
}

/* ---------- Chạy nền ---------- */
// Lỗi thử lại cũng vô ích (chưa có khoá, khoá sai, hết tiền, AI từ chối chủ đề): dừng ngay, báo quản trị
const ai = (fn) => async () => {
  try { return await fn(); } catch (e) {
    if (/khoá|hết tiền|từ chối/i.test(e?.message || '')) throw new NonRetryableError(e.message);
    throw e;
  }
};
const RETRY = { retries: { limit: 2, delay: '2 minutes', backoff: 'constant' }, timeout: '20 minutes' };
export class AutoPostFlow extends WorkflowEntrypoint {
  async run(event, step) {
    const env = this.env, id = Number(event.payload.topicId);
    // Nút "Chuyển sang Smart content" / "Nhờ AI sửa" ở Tin tức (worker/smart.js): không tự đăng, người viết xem rồi bấm Lưu
    if (event.payload.smartId) {
      const sid = Number(event.payload.smartId);
      try {
        await step.do('smart content', { retries: { limit: 1, delay: '5 seconds' }, timeout: '20 minutes' }, ai(async () => { await runSmart(env, sid); return {}; }));
      } catch (e) {
        await step.do('ghi lỗi', async () => { await failSmart(env, sid, String(e?.message || e).replace(/^(\w*Error:\s*)+/, '').slice(0, 300)); return {}; });
        throw e;
      }
      return { smart: sid };
    }
    // Nút "Đổi ảnh đại diện trùng" (quản trị): chỉ đổi ảnh cho bài tự động chưa có ảnh riêng rồi xuất bản
    if (event.payload.fixCovers) {
      const n = await this.fixCovers(step);
      if (n) await step.do('xuất bản lên website', { retries: { limit: 3, delay: '1 minute' } }, async () => { await publish(env); return {}; });
      return { fixed: n };
    }
    try {
      const topic = await step.do('đọc chủ đề', async () => {
        const t = await env.DB.prepare('SELECT * FROM auto_topics WHERE id = ?').bind(id).first();
        if (!t) throw new Error('Chủ đề đã bị xoá.');
        return t;
      });
      const cfg = await step.do('đọc cấu hình', async () => autoCfg(env));
      let p;
      if (topic.kind === 'video') {
        const v = await step.do('1. lấy tiêu đề video', RETRY, async () => {
          const x = await ytInfo(topic.yt);
          if (!x?.ytTitle) throw new Error('Không lấy được tiêu đề: video YouTube không còn xem được hoặc không cho nhúng.');
          return x;
        });
        const w = await step.do('2. viết nội dung video', RETRY, ai(() => writeVideo(env, topic, v, cfg)));
        p = await step.do('3. đăng video', () => saveVideo(env, topic, v, w));
      } else {
        const a = await step.do('1. viết bài chuẩn SEO', RETRY, ai(() => writeSeo(env, topic, cfg)));
        const { html } = await step.do('2. chuyển smart content', RETRY, ai(() => toSmart(env, a, cfg, topic.id)));
        // Không chọn được ảnh thì vẫn đăng bài (ảnh trống), lần chạy sau fixCovers() bổ sung
        const cover = await step.do('3. chọn ảnh đại diện riêng', RETRY, ai(() => pickCover(env, { slug: a.slug, title: a.seoTitle, cat: topic.cat || a.cat }, topic.id))).catch((e) => { console.error('ảnh đại diện', e?.message); return ''; });
        p = await step.do('4. đăng bài', () => savePost(env, topic, a, html, cover));
        await this.fixCovers(step);
      }
      await step.do('5. xuất bản lên website', { retries: { limit: 3, delay: '1 minute' } }, async () => {
        const r = await publish(env);
        if (r.ok === false && !r.skipped) throw new Error(r.error || 'Xuất bản chưa được.');
        return { commit: r.commit || '' };
      });
      return { id: p.id, slug: p.slug };
    } catch (e) {
      await step.do('ghi lỗi', async () => {
        await env.DB.prepare("UPDATE auto_topics SET status = 'failed', error = ?, done_at = ? WHERE id = ? AND status = 'running'").bind(String(e?.message || e).replace(/^(\w*Error:\s*)+/, '').slice(0, 300), now(), id).run();
      });
      throw e;
    }
  }

  /** Đổi ảnh cho các bài tự động chưa có ảnh riêng (mỗi bài 1 bước, lỗi bài nào bỏ qua bài đó). Trả số bài đã đổi. */
  async fixCovers(step) {
    const env = this.env;
    const list = await step.do('tìm bài trùng ảnh đại diện', async () => (await badCoverPosts(env)).map(({ id, slug, title, cat, cover, topic_id }) => ({ id, slug, title, cat, cover, topic_id })));
    let n = 0;
    for (const post of list) {
      try {
        await step.do('đổi ảnh đại diện: ' + post.slug, RETRY, ai(() => fixCover(env, post)));
        n++;
      } catch (e) { console.error('đổi ảnh đại diện', post.slug, e?.message); }
    }
    return n;
  }
}

/* ---------- Quản trị: /api/admin/auto-posts* ---------- */
async function list(env) {
  const [topics, totals, cfg, deleted, ...days] = await Promise.all([
    env.DB.prepare(`SELECT t.*, p.slug AS post_slug, p.title AS post_title, v.slug AS video_slug, v.title AS video_title, COALESCE(p.kw, v.kw, '') AS kw FROM auto_topics t
      LEFT JOIN posts p ON p.id = t.post_id LEFT JOIN videos v ON v.id = t.video_id
      ORDER BY (t.status = 'running') DESC, (t.status = 'pending') DESC, CASE WHEN t.status = 'pending' THEN t.id END ASC, t.done_at DESC, t.id DESC LIMIT 500`).all(),
    // Tổng tiền AI đã tiêu: mọi chủ đề (kể cả lần lỗi) + chủ đề đã xoá (kv auto_cost_deleted)
    env.DB.prepare("SELECT COALESCE(SUM(cost), 0) AS cost, SUM(kind = 'post' AND status = 'done') AS posts, SUM(kind = 'video' AND status = 'done') AS videos FROM auto_topics").first(),
    autoCfg(env), getKv(env, 'auto_cost_deleted', 0), ...KINDS.map((k) => getKv(env, DAY_KEY[k], ''))
  ]);
  return json({
    ok: true, topics: topics.results, cfg, defaults: { write: WRITE_PROMPT, smart: SMART_PROMPT, video: VIDEO_PROMPT },
    cats: POST_CATS.map((c) => c.name), videoCats: VIDEO_CATS.map((c) => ({ slug: c.slug, name: c.name })),
    lastDay: days[0], lastVideoDay: days[1], totals: { cost: (totals?.cost || 0) + (Number(deleted) || 0), posts: totals?.posts || 0, videos: totals?.videos || 0 }
  });
}

// Đã có trên website (bài cùng tiêu đề / cùng video YouTube) thì bỏ qua
const existsOnSite = async (env, t) => (t.kind === 'video' ? videoOnSite(env, t.yt) : (await env.DB.prepare('SELECT title FROM posts').all()).results.some((x) => norm(x.title) === t.norm));

// Lấy 1 chủ đề để viết và khởi động chạy nền
async function startOne(env, kind, id, t) {
  for (;;) {
    const topic = id ? await env.DB.prepare("SELECT * FROM auto_topics WHERE id = ? AND status IN ('pending', 'failed')").bind(Number(id)).first()
      : await env.DB.prepare("SELECT * FROM auto_topics WHERE status = 'pending' AND kind = ? AND (kind != 'video' OR yt != '') ORDER BY id LIMIT 1").bind(kind).first();
    if (!topic) return { skipped: id ? 'Chủ đề này không ở trạng thái chờ.' : kind === 'video' ? 'Hết video chờ viết bài.' : 'Hết chủ đề bài viết chờ viết.' };
    if (topic.kind === 'video' && !topic.yt) return { skipped: 'Mục này chưa có link YouTube. Hãy thêm lại bằng link.' };
    if (await existsOnSite(env, topic)) {
      await env.DB.prepare("UPDATE auto_topics SET status = 'skipped', error = 'Website đã có mục này.', done_at = ? WHERE id = ?").bind(t, topic.id).run();
      if (id) return { skipped: 'Website đã có mục này.' };
      continue;
    }
    if (await env.DB.prepare("SELECT 1 AS x FROM auto_topics WHERE status = 'running' AND kind = ?").bind(topic.kind).first('x')) return { skipped: `Đang có ${topic.kind === 'video' ? 'video' : 'bài'} đang viết.` };
    const runId = `${topic.kind === 'video' ? 'video' : 'bai'}-${topic.id}-${t}`;
    const u = await env.DB.prepare("UPDATE auto_topics SET status = 'running', run_id = ?, started_at = ?, error = '' WHERE id = ? AND status IN ('pending', 'failed')").bind(runId, t, topic.id).run();
    if (!u.meta.changes) return { skipped: 'Chủ đề vừa được xử lý.' };
    try { await env.AUTO_POST.create({ id: runId, params: { topicId: topic.id } }); } catch (e) {
      await env.DB.prepare("UPDATE auto_topics SET status = 'failed', error = ? WHERE id = ?").bind('Chưa khởi động được: ' + String(e.message).slice(0, 200), topic.id).run();
      return { error: 'Chưa khởi động được việc viết, vui lòng thử lại.' };
    }
    return { started: { id: topic.id, kind: topic.kind, title: topic.title, run: runId } };
  }
}

// Theo lịch: GAS 2h sáng gọi kind = 'post' (mỗi ngày 1 bài), 3h sáng gọi kind = 'video' (cách videoEvery ngày 1 video).
// Không ghi kind: chạy cả 2 loại.
// Bấm "Viết ngay" trong trang quản trị (manual): 1 chủ đề (theo id hoặc cũ nhất của loại đó), không tính lượt ngày.
async function start(env, b) {
  const cfg = await autoCfg(env), t = now();
  await env.DB.prepare("UPDATE auto_topics SET status = 'failed', error = 'Quá thời gian, chưa viết xong.' WHERE status = 'running' AND started_at < ?").bind(t - STUCK).run();
  if (b.manual) {
    const r = await startOne(env, KINDS.includes(b.kind) ? b.kind : 'post', b.id, t);
    if (r.error) fail(503, r.error);
    return json({ ok: true, ...r });
  }
  const res = {};
  for (const kind of KINDS.includes(b.kind) ? [b.kind] : KINDS) {
    if (!on(cfg, kind)) { res[kind] = { skipped: 'Đang tắt.' }; continue; }
    const last = await getKv(env, DAY_KEY[kind], '');
    if (last === vnDay(t)) { res[kind] = { skipped: 'Hôm nay đã chạy.' }; continue; }
    if (kind === 'video' && last && daysBetween(last, vnDay(t)) < every(cfg.videoEvery)) { res[kind] = { skipped: `Chưa đủ ${every(cfg.videoEvery)} ngày từ lần làm video trước (${last}).` }; continue; }
    await setKv(env, DAY_KEY[kind], vnDay(t));
    res[kind] = await startOne(env, kind, 0, t);
  }
  return json({ ok: true, ...res });
}

// 1 dòng quản trị dán (có thể kèm chữ) → mã video YouTube
function lineYt(line) {
  const u = (line.match(/(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube\.com|youtu\.be)\/\S+/i) || [])[0] || '';
  return ytId(/^https?:/i.test(u) ? u : 'https://' + u);
}
// Thêm video vào hàng chờ: mỗi dòng 1 link YouTube, lấy tiêu đề thật của video làm chủ đề
async function addVideos(env, b) {
  const cat = VIDEO_CATS.find((c) => c.slug === b.cat)?.slug || '', note = str(b.note, 1000), t = now();
  const lines = [...new Set(String(b.lines || '').split('\n').map((x) => x.trim()).filter(Boolean))];
  if (!lines.length) fail(400, 'Dán ít nhất 1 link YouTube (mỗi dòng 1 link).');
  if (lines.length > 30) fail(400, 'Mỗi lần thêm tối đa 30 video.');
  const infos = await Promise.all(lines.map((l) => { const id = lineYt(l); return id ? ytInfo(id) : 'bad'; }));
  const skipped = [];
  let added = 0;
  for (const [i, v] of infos.entries()) {
    const short = lines[i].slice(0, 80);
    if (v === 'bad') { skipped.push(short + ' (không phải link YouTube)'); continue; }
    if (!v || !v.ytTitle) { skipped.push(short + ' (không lấy được tiêu đề: video riêng tư, đã xoá hoặc không cho nhúng)'); continue; }
    if (await videoOnSite(env, v.yt)) { skipped.push(v.ytTitle + ' (đã có trên website)'); continue; }
    const r = await env.DB.prepare("INSERT INTO auto_topics (kind, title, norm, yt, cat, note, created_at) VALUES ('video', ?, ?, ?, ?, ?, ?) ON CONFLICT(norm) DO NOTHING").bind(cleanTitle(v.ytTitle), 'yt:' + v.yt, v.yt, cat, note, t).run();
    if (r.meta.changes) added++; else skipped.push(v.ytTitle + ' (đã có trong danh sách)');
  }
  return { added, skipped };
}

export async function autoPostAdmin(req, env, p, m) {
  if (p === '/auto-posts' && m === 'GET') return list(env);
  const b = m === 'GET' || m === 'DELETE' ? {} : await body(req);
  if (p === '/auto-posts/run' && m === 'POST') return start(env, b);
  // Đổi ảnh đại diện cho bài tự động đang trùng ảnh / dùng ảnh chung (chạy nền, vài phút)
  if (p === '/auto-posts/fix-covers' && m === 'POST') {
    const bad = await badCoverPosts(env);
    if (!bad.length) return json({ ok: true, count: 0 });
    await env.AUTO_POST.create({ id: 'covers-' + now(), params: { fixCovers: true } });
    return json({ ok: true, count: bad.length });
  }
  // Thêm nhiều chủ đề: mỗi dòng 1 chủ đề. kind = 'video': mỗi dòng 1 link YouTube, cat là mã chuyên mục video
  if (p === '/auto-posts/topics' && m === 'POST') {
    if (b.kind === 'video') { const r = await addVideos(env, b); return json({ ...(await (await list(env)).json()), ...r }); }
    const cat = POST_CATS.find((c) => c.name === b.cat)?.name || '';
    const note = str(b.note, 1000), t = now();
    const lines = String(b.lines || '').split('\n').map((x) => str(x.replace(/^[-*•\d.)\s]+/, ''), 200)).filter((x) => x.length >= 8);
    if (!lines.length) fail(400, 'Nhập ít nhất 1 chủ đề (mỗi dòng 1 chủ đề, tối thiểu 8 ký tự).');
    if (lines.length > 200) fail(400, 'Mỗi lần thêm tối đa 200 chủ đề.');
    const onSite = new Set((await env.DB.prepare('SELECT title FROM posts').all()).results.map((x) => norm(x.title)));
    const skipped = [];
    let added = 0;
    for (const line of lines) {
      const n = norm(line);
      if (onSite.has(n)) { skipped.push(line + ' (đã có trên website)'); continue; }
      const r = await env.DB.prepare("INSERT INTO auto_topics (kind, title, norm, cat, note, created_at) VALUES ('post', ?, ?, ?, ?, ?) ON CONFLICT(norm) DO NOTHING").bind(line, n, cat, note, t).run();
      if (r.meta.changes) added++; else skipped.push(line + ' (đã có trong danh sách)');
    }
    const res = await (await list(env)).json();
    return json({ ...res, added, skipped });
  }
  const tm = p.match(/^\/auto-posts\/topics\/(\d+)(\/retry)?$/);
  if (tm && m === 'POST' && tm[2]) {
    const r = await env.DB.prepare("UPDATE auto_topics SET status = 'pending', error = '', run_id = '' WHERE id = ? AND status IN ('failed', 'skipped') AND (kind != 'video' OR yt != '')").bind(Number(tm[1])).run();
    if (!r.meta.changes) fail(409, 'Chỉ đưa lại vào hàng chờ được mục bị lỗi hoặc bị bỏ qua (video phải có link YouTube).');
    return list(env);
  }
  if (tm && !tm[2] && m === 'DELETE') {
    const r = await env.DB.prepare("DELETE FROM auto_topics WHERE id = ? AND status != 'running' RETURNING cost").bind(Number(tm[1])).first();
    if (!r) fail(409, 'Chủ đề đang được viết, chờ xong rồi xoá.');
    if (r.cost) await setKv(env, 'auto_cost_deleted', (Number(await getKv(env, 'auto_cost_deleted', 0)) || 0) + r.cost);
    return list(env);
  }
  if (p === '/auto-posts/config' && m === 'PUT') {
    const cfg = await autoCfg(env);
    const txt = (k, max) => (b[k] != null ? String(b[k]).slice(0, max).trim() : cfg[k]);
    const flag = (k) => (b[k] != null ? !!b[k] : cfg[k]);
    const next = { write: txt('write', 30000), smart: txt('smart', 60000), video: txt('video', 20000), web: flag('web'), enabled: flag('enabled'), videoEnabled: flag('videoEnabled'), videoEvery: every(b.videoEvery ?? cfg.videoEvery) };
    // Hướng dẫn giống hệt bản mặc định thì lưu trống (sau này bản mặc định được cập nhật vẫn theo)
    if (next.write === WRITE_PROMPT.trim()) next.write = '';
    if (next.smart === SMART_PROMPT.trim()) next.smart = '';
    if (next.video === VIDEO_PROMPT.trim()) next.video = '';
    await setKv(env, CFG_KEY, next);
    return list(env);
  }
  fail(404, 'Không tìm thấy.');
}
