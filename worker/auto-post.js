// Bài viết tự động: mỗi ngày 2h sáng GAS gọi POST /api/admin/auto-posts/run → lấy chủ đề cũ nhất còn chờ → chạy nền:
//   1. Claude viết bài chuẩn SEO (Markdown, có tra cứu web để kiểm chứng)
//   2. Claude chuyển bài sang smart content (khối tv- của assets/css/article.css)
//   3. Đăng vào bảng posts (đúng như bài quản trị tự viết) → 4. xuất bản lên website
// Chạy nền bằng Cloudflare Workflows: mỗi bước tự thử lại khi lỗi, không bị giới hạn thời gian như 1 lượt gọi API
// (GAS chỉ chờ được khoảng 1 phút, còn AI viết 1 bài mất vài phút).
// Chủ đề đã viết (hoặc trùng tiêu đề bài đã có) thì không viết lại.
import { WorkflowEntrypoint } from 'cloudflare:workers';
import { NonRetryableError } from 'cloudflare:workflows';
import { fail, json, now, body, str, slugify } from './lib.js';
import { getKv, setKv, markDirty, publish } from './publish.js';
import { askClaudeText } from './ai.js';
import { POST_CATS, RESERVED_POST_SLUGS } from '../assets/js/structure.js';
import { WRITE_PROMPT, SMART_PROMPT } from './auto-post-prompts.js';

const CFG_KEY = 'auto_post';
const DAY_KEY = 'auto_post_day';
const STUCK = 45 * 60 * 1000; // chủ đề "đang viết" quá 45 phút coi như hỏng, cho chạy lại
const norm = (t) => slugify(t);
const vnDay = (t = now()) => new Date(t + 7 * 3600e3).toISOString().slice(0, 10);

export const autoCfg = async (env) => ({ write: '', smart: '', web: true, enabled: true, ...(await getKv(env, CFG_KEY, {})) });

// Ảnh đại diện theo chuyên mục (ảnh có sẵn của website; quản trị đổi được trong mục Tin tức)
const COVERS = {
  'Bảng lương': '/assets/img/photos/blog-luong.jpg',
  'Cảnh báo lừa đảo': '/assets/img/photos/blog-lua-dao.jpg',
  'Nghiệp vụ': '/assets/img/photos/blog-tuan-tra.jpg',
  'Phỏng vấn': '/assets/img/photos/blog-phong-van.jpg',
  'Pháp lý': '/assets/img/photos/blog-ca-12.jpg',
  'Tin tức doanh nghiệp': '/assets/img/photos/doi-bao-ve.jpg',
  'Diễn đàn nghề nghiệp': '/assets/img/photos/blog-chung-chi.jpg'
};

/* ---------- Trang có thật để AI chèn link nội bộ (đọc sitemap.xml của bản dựng hiện tại) ---------- */
async function sitePaths(env) {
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
function tidy(html, paths) {
  return String(html || '')
    .replace(/<(script|style|iframe|object|embed|form|noscript|template)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<\/?(script|style|iframe|object|embed|form|meta|link|base|img|h1|html|body|head)\b[^>]*>/gi, '')
    .replace(/\s(on[a-z]+|style)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (_, attrs, text) => {
      const href = (attrs.match(/href\s*=\s*["']([^"']*)["']/i) || [])[1] || '';
      const p = href.replace(/^https?:\/\/(www\.)?vieclambaove\.vn/i, '').split(/[?#]/)[0].replace(/\/+$/, '') || '/';
      return href.startsWith('/') || /vieclambaove\.vn/i.test(href) ? (paths.has(p) ? `<a href="${p}">${text}</a>` : text) : text;
    })
    .replace(/\s*[—–]\s*/g, ' - ')
    .trim();
}
const tag = (s, name) => ((String(s).match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`, 'i')) || [])[1] || '').trim();
const textLen = (html) => html.replace(/<(svg)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length;

/* ---------- Các bước ---------- */
async function writeSeo(env, topic, cfg) {
  const paths = await sitePaths(env);
  const titles = (await env.DB.prepare('SELECT title FROM posts ORDER BY id DESC LIMIT 200').all()).results.map((r) => '- ' + r.title);
  const user = `CHỦ ĐỀ: ${topic.title}
${topic.note ? `GHI CHÚ CỦA BAN BIÊN TẬP: ${topic.note}\n` : ''}${topic.cat ? `CHUYÊN MỤC BẮT BUỘC: ${topic.cat}\n` : ''}NGÀY VIẾT: ${new Date(now() + 7 * 3600e3).toISOString().slice(0, 10)} (dùng để nói "năm nay", số liệu phải còn hiệu lực tới ngày này)

DANH SÁCH CHUYÊN MỤC: ${POST_CATS.map((c) => c.name).join(', ')}

BÀI ĐÃ CÓ TRÊN WEBSITE (không viết trùng nội dung, chọn góc khác nếu chủ đề gần giống):
${titles.join('\n') || '(chưa có)'}

DANH SÁCH TRANG CÓ THẬT (chỉ được đặt link tới các đường dẫn này):
${[...paths].join('\n')}`;
  const out = await askClaudeText(env, cfg.write || WRITE_PROMPT, user, { web: cfg.web !== false });
  const r = { seoTitle: tag(out, 'seo_title'), meta: tag(out, 'meta_description'), slug: slugify(tag(out, 'slug')), cat: tag(out, 'category'), h1: tag(out, 'h1'), md: tag(out, 'article') };
  if (!r.seoTitle || !r.md || r.md.length < 1500) throw new Error('AI trả bài thiếu tiêu đề hoặc nội dung quá ngắn.');
  return r;
}

async function toSmart(env, a, cfg) {
  const paths = await sitePaths(env);
  const out = await askClaudeText(env, cfg.smart || SMART_PROMPT, `TIÊU ĐỀ BÀI (đã có trên trang, không lặp lại): ${a.h1 || a.seoTitle}\n\nBÀI VIẾT (Markdown):\n${a.md}`);
  const html = tidy(tag(out, 'article_html') || out, paths);
  // Bài smart content phải giữ gần đủ chữ của bài gốc (tránh AI cắt bớt)
  const mdLen = a.md.replace(/[#*_>|`\-[\]()]/g, ' ').replace(/\/[a-z0-9/-]+/g, ' ').replace(/\s+/g, ' ').trim().length;
  if (!/<h2\b/i.test(html) || textLen(html) < mdLen * 0.8) throw new Error('Bản smart content thiếu nội dung so với bài gốc.');
  return { html };
}

async function savePost(env, topic, a, html) {
  const done = await env.DB.prepare('SELECT post_id FROM auto_topics WHERE id = ? AND post_id IS NOT NULL').bind(topic.id).first('post_id');
  if (done) return (await env.DB.prepare('SELECT id, slug FROM posts WHERE id = ?').bind(done).first()) || { id: done, slug: '' };
  const cat = POST_CATS.find((c) => c.name === (topic.cat || a.cat))?.name || topic.cat || 'Nghiệp vụ';
  const title = str(a.seoTitle, 200), t = now();
  const base = (a.slug || slugify(title)).slice(0, 90).replace(/-+$/, '') || 'bai-viet';
  let slug = base;
  for (let i = 2; RESERVED_POST_SLUGS.includes(slug) || (await env.DB.prepare('SELECT 1 FROM posts WHERE slug = ?').bind(slug).first()); i++) slug = `${base}-${i}`;
  const p = await env.DB.prepare('INSERT INTO posts (slug, cat, title, excerpt, cover, content, published, views, published_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 1, 0, ?, ?, ?) RETURNING id, slug')
    .bind(slug, cat, title, str(a.meta, 400), COVERS[cat] || '/assets/img/photos/hero-bao-ve.jpg', html, t, t, t).first();
  await env.DB.prepare("UPDATE auto_topics SET status = 'done', post_id = ?, error = '', done_at = ? WHERE id = ?").bind(p.id, t, topic.id).run();
  await markDirty(env);
  return p;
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
    try {
      const topic = await step.do('đọc chủ đề', async () => {
        const t = await env.DB.prepare('SELECT * FROM auto_topics WHERE id = ?').bind(id).first();
        if (!t) throw new Error('Chủ đề đã bị xoá.');
        return t;
      });
      const cfg = await step.do('đọc cấu hình', async () => autoCfg(env));
      const a = await step.do('1. viết bài chuẩn SEO', RETRY, ai(() => writeSeo(env, topic, cfg)));
      const { html } = await step.do('2. chuyển smart content', RETRY, ai(() => toSmart(env, a, cfg)));
      const p = await step.do('3. đăng bài', () => savePost(env, topic, a, html));
      await step.do('4. xuất bản lên website', { retries: { limit: 3, delay: '1 minute' } }, async () => {
        const r = await publish(env);
        if (r.ok === false && !r.skipped) throw new Error(r.error || 'Xuất bản chưa được.');
        return { commit: r.commit || '' };
      });
      return { postId: p.id, slug: p.slug };
    } catch (e) {
      await step.do('ghi lỗi', async () => {
        await env.DB.prepare("UPDATE auto_topics SET status = 'failed', error = ?, done_at = ? WHERE id = ? AND status = 'running'").bind(String(e?.message || e).replace(/^(\w*Error:\s*)+/, '').slice(0, 300), now(), id).run();
      });
      throw e;
    }
  }
}

/* ---------- Quản trị: /api/admin/auto-posts* ---------- */
async function list(env) {
  const [topics, cfg, last] = await Promise.all([
    env.DB.prepare(`SELECT t.*, p.slug AS post_slug, p.title AS post_title FROM auto_topics t LEFT JOIN posts p ON p.id = t.post_id
      ORDER BY (t.status = 'running') DESC, (t.status = 'pending') DESC, CASE WHEN t.status = 'pending' THEN t.id END ASC, t.done_at DESC, t.id DESC LIMIT 500`).all(),
    autoCfg(env), getKv(env, DAY_KEY, '')
  ]);
  return json({ ok: true, topics: topics.results, cfg, defaults: { write: WRITE_PROMPT, smart: SMART_PROMPT }, cats: POST_CATS.map((c) => c.name), lastDay: last });
}

// Chủ đề đã có bài cùng tiêu đề trên website thì bỏ qua
const postExists = async (env, n) => (await env.DB.prepare('SELECT title FROM posts').all()).results.some((p) => norm(p.title) === n);

async function start(env, b) {
  const cfg = await autoCfg(env), t = now(), manual = !!b.manual;
  if (!manual && !cfg.enabled) return json({ ok: true, skipped: 'Đang tắt tự động viết bài.' });
  // Mỗi ngày 1 bài theo lịch; bấm "Viết ngay" trong trang quản trị thì không tính
  if (!manual && (await getKv(env, DAY_KEY, '')) === vnDay(t)) return json({ ok: true, skipped: 'Hôm nay đã viết bài.' });
  await env.DB.prepare("UPDATE auto_topics SET status = 'failed', error = 'Quá thời gian, chưa viết xong.' WHERE status = 'running' AND started_at < ?").bind(t - STUCK).run();
  if (await env.DB.prepare("SELECT 1 AS x FROM auto_topics WHERE status = 'running'").first('x')) return json({ ok: true, skipped: 'Đang có bài đang viết.' });
  let topic = null;
  for (;;) {
    topic = b.id ? await env.DB.prepare("SELECT * FROM auto_topics WHERE id = ? AND status IN ('pending', 'failed')").bind(Number(b.id)).first()
      : await env.DB.prepare("SELECT * FROM auto_topics WHERE status = 'pending' ORDER BY id LIMIT 1").first();
    if (!topic) return json({ ok: true, skipped: b.id ? 'Chủ đề này không ở trạng thái chờ.' : 'Hết chủ đề chờ viết. Thêm chủ đề trong trang quản trị.' });
    if (!(await postExists(env, topic.norm))) break;
    await env.DB.prepare("UPDATE auto_topics SET status = 'skipped', error = 'Website đã có bài cùng tiêu đề.', done_at = ? WHERE id = ?").bind(t, topic.id).run();
    if (b.id) return json({ ok: true, skipped: 'Website đã có bài cùng tiêu đề.' });
  }
  const runId = `bai-${topic.id}-${t}`;
  const u = await env.DB.prepare("UPDATE auto_topics SET status = 'running', run_id = ?, started_at = ?, error = '' WHERE id = ? AND status IN ('pending', 'failed')").bind(runId, t, topic.id).run();
  if (!u.meta.changes) return json({ ok: true, skipped: 'Chủ đề vừa được xử lý.' });
  if (!manual) await setKv(env, DAY_KEY, vnDay(t));
  try { await env.AUTO_POST.create({ id: runId, params: { topicId: topic.id } }); } catch (e) {
    await env.DB.prepare("UPDATE auto_topics SET status = 'failed', error = ? WHERE id = ?").bind('Chưa khởi động được: ' + String(e.message).slice(0, 200), topic.id).run();
    fail(503, 'Chưa khởi động được việc viết bài, vui lòng thử lại.');
  }
  return json({ ok: true, started: { id: topic.id, title: topic.title, run: runId } });
}

export async function autoPostAdmin(req, env, p, m) {
  if (p === '/auto-posts' && m === 'GET') return list(env);
  const b = m === 'GET' || m === 'DELETE' ? {} : await body(req);
  if (p === '/auto-posts/run' && m === 'POST') return start(env, b);
  // Thêm nhiều chủ đề: mỗi dòng 1 chủ đề
  if (p === '/auto-posts/topics' && m === 'POST') {
    const cat = POST_CATS.find((c) => c.name === b.cat)?.name || '';
    const note = str(b.note, 1000), t = now();
    const lines = String(b.lines || '').split('\n').map((x) => str(x.replace(/^[-*•\d.)\s]+/, ''), 200)).filter((x) => x.length >= 8);
    if (!lines.length) fail(400, 'Nhập ít nhất 1 chủ đề (mỗi dòng 1 chủ đề, tối thiểu 8 ký tự).');
    if (lines.length > 200) fail(400, 'Mỗi lần thêm tối đa 200 chủ đề.');
    const posts = new Set((await env.DB.prepare('SELECT title FROM posts').all()).results.map((x) => norm(x.title)));
    const skipped = [];
    let added = 0;
    for (const title of lines) {
      const n = norm(title);
      if (posts.has(n)) { skipped.push(title + ' (đã có bài)'); continue; }
      const r = await env.DB.prepare('INSERT INTO auto_topics (title, norm, cat, note, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(norm) DO NOTHING').bind(title, n, cat, note, t).run();
      if (r.meta.changes) added++; else skipped.push(title + ' (đã có trong danh sách)');
    }
    const res = await (await list(env)).json();
    return json({ ...res, added, skipped });
  }
  const tm = p.match(/^\/auto-posts\/topics\/(\d+)(\/retry)?$/);
  if (tm && m === 'POST' && tm[2]) {
    const r = await env.DB.prepare("UPDATE auto_topics SET status = 'pending', error = '', run_id = '' WHERE id = ? AND status IN ('failed', 'skipped')").bind(Number(tm[1])).run();
    if (!r.meta.changes) fail(409, 'Chỉ đưa lại vào hàng chờ được chủ đề bị lỗi hoặc bị bỏ qua.');
    return list(env);
  }
  if (tm && !tm[2] && m === 'DELETE') {
    const r = await env.DB.prepare("DELETE FROM auto_topics WHERE id = ? AND status != 'running'").bind(Number(tm[1])).run();
    if (!r.meta.changes) fail(409, 'Chủ đề đang được viết, chờ xong rồi xoá.');
    return list(env);
  }
  if (p === '/auto-posts/config' && m === 'PUT') {
    const cfg = await autoCfg(env);
    const next = {
      write: b.write != null ? String(b.write).slice(0, 30000).trim() : cfg.write,
      smart: b.smart != null ? String(b.smart).slice(0, 60000).trim() : cfg.smart,
      web: b.web != null ? !!b.web : cfg.web,
      enabled: b.enabled != null ? !!b.enabled : cfg.enabled
    };
    // Hướng dẫn giống hệt bản mặc định thì lưu trống (sau này bản mặc định được cập nhật vẫn theo)
    if (next.write === WRITE_PROMPT.trim()) next.write = '';
    if (next.smart === SMART_PROMPT.trim()) next.smart = '';
    await setKv(env, CFG_KEY, next);
    return list(env);
  }
  fail(404, 'Không tìm thấy.');
}
