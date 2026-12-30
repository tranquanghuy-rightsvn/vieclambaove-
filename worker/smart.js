// Smart content cho bài Tin tức và bài dưới Video (nút "Chuyển sang Smart content" ở trang quản trị): AI dàn bài đã viết thành HTML trực quan
// bằng các khối tv- của assets/css/article.css, giữ nguyên chữ, ảnh, link của người viết.
// Chạy nền bằng workflow AutoPostFlow (GAS chỉ chờ được khoảng 1 phút, AI cần vài phút); trang quản trị hỏi kết quả vài giây 1 lần.
// Kết quả CHƯA lên website: người viết xem trước rồi bấm Lưu bài viết.
import { fail, json, now, body, str, cleanKw, mainKw, slugify } from './lib.js';
import { askClaudeText } from './ai.js';
import { autoCfg, sitePaths, tidy, tag, textLen } from './auto-post.js';
import { SMART_PROMPT, SMART_POST_RULES, SMART_EDIT_RULES, LINK_PROMPT, seoRules } from './auto-post-prompts.js';

const STUCK = 45 * 60 * 1000;
const MAX = 200000;
const attrs = (html, el, name) => new Set([...String(html).matchAll(new RegExp(`<${el}\\b[^>]*?\\s${name}\\s*=\\s*["']([^"']+)["']`, 'gi'))].map((m) => m[1].replace(/&amp;/g, '&')));

/** Bước chạy nền: gọi AI cho 1 lượt, lưu kết quả vào smart_runs. */
export async function runSmart(env, id) {
  const r = await env.DB.prepare('SELECT * FROM smart_runs WHERE id = ?').bind(id).first();
  if (!r) throw new Error('Không tìm thấy lượt chuyển.');
  if (r.status === 'done') return;
  const [cfg, paths] = await Promise.all([autoCfg(env), sitePaths(env)]);
  const imgs = attrs(r.source, 'img', 'src'), hrefs = attrs(r.source, 'a', 'href');
  const edit = r.kind === 'edit';
  const system = `${cfg.smart || SMART_PROMPT}\n\n${SMART_POST_RULES}${edit ? '\n\n' + SMART_EDIT_RULES : ''}`;
  const user = `TIÊU ĐỀ BÀI (đã có trên trang, không lặp lại): ${r.title}
${r.kw ? `
${seoRules(r.kw, r.descr)}
` : ''}
${edit ? 'BẢN SMART CONTENT HIỆN TẠI' : 'BÀI VIẾT'} (HTML):
<bai_viet>
${r.source}
</bai_viet>

DANH SÁCH TRANG CÓ THẬT (link nội bộ thêm mới chỉ được trỏ tới các đường dẫn này):
${[...paths].join('\n')}
${r.note ? `\n${edit ? 'GÓP Ý CẦN SỬA' : 'YÊU CẦU THÊM CỦA NGƯỜI VIẾT'}:\n${r.note}\n` : ''}`;
  const out = await askClaudeText(env, system, user, {
    effort: 'medium',
    onUsage: (u) => env.DB.prepare('UPDATE smart_runs SET cost = cost + ?, tokens_in = tokens_in + ?, tokens_out = tokens_out + ? WHERE id = ?')
      .bind(u.cost, u.tokensIn, u.tokensOut, id).run().catch((e) => console.error('ghi chi phí', e.message))
  });
  const html = tidy(tag(out, 'article_html'), paths, { imgs, hrefs });
  if (textLen(html) < textLen(r.source) * (edit ? 0.3 : 0.8)) throw new Error('Bản AI trả về thiếu nội dung so với bài gốc.');
  if (!edit) {
    const kept = attrs(html, 'img', 'src');
    const lost = [...imgs].filter((u) => !kept.has(u));
    if (lost.length) throw new Error(`Bản AI trả về thiếu ${lost.length} ảnh của bài.`);
  }
  await env.DB.prepare("UPDATE smart_runs SET html = ?, status = 'done', error = '', done_at = ? WHERE id = ?").bind(html, now(), id).run();
}
export const failSmart = (env, id, msg) => env.DB.prepare("UPDATE smart_runs SET status = 'failed', error = ?, done_at = ? WHERE id = ? AND status = 'running'").bind(msg, now(), id).run();

/** Gắn link vào cụm từ có sẵn trong đoạn văn / danh sách (không đụng tiêu đề, link cũ, chú thích ảnh). Trả { html, added }. */
export function insertLinks(html, links, max = 4) {
  const parts = String(html).split(/(<[^>]+>)/), added = [];
  const OPEN = /^<(a|h[1-6]|figcaption|summary|th|button|svg|style)\b/i, CLOSE = /^<\/(a|h[1-6]|figcaption|summary|th|button|svg|style)\s*>/i;
  for (const l of links) {
    if (added.length >= max) break;
    if (added.some((x) => x.path === l.path)) continue;
    let deep = 0;
    for (let i = 0; i < parts.length; i++) {
      const s = parts[i];
      if (s[0] === '<') { if (OPEN.test(s) && !s.endsWith('/>')) deep++; else if (CLOSE.test(s)) deep = Math.max(0, deep - 1); continue; }
      if (deep) continue;
      const at = s.toLowerCase().indexOf(l.text.toLowerCase());
      if (at < 0 || /[\p{L}\p{N}]/u.test(s[at - 1] || '') || /[\p{L}\p{N}]/u.test(s[at + l.text.length] || '')) continue;
      parts.splice(i, 1, s.slice(0, at), `<a href="${l.path}">`, s.slice(at, at + l.text.length), '</a>', s.slice(at + l.text.length));
      added.push(l);
      break;
    }
  }
  return { html: parts.join(''), added };
}
/** AI chọn cụm từ có sẵn trong bài + trang hợp nghĩa; máy tự chèn link nên chữ của bài không bị đổi. */
async function autoLinks(env, title, html, kw) {
  const paths = await sitePaths(env);
  const has = new Set([...attrs(html, 'a', 'href')].map((h) => h.replace(/^https?:\/\/(www\.)?vieclambaove\.vn/i, '')).filter((h) => h.startsWith('/')));
  const need = 4 - has.size;
  if (need <= 0) return { html, added: [] };
  const text = html.replace(/<(svg|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<h[1-6]\b[\s\S]*?<\/h[1-6]>/gi, '\n').replace(/<\/(p|li|td|div)>/gi, '\n').replace(/<[^>]+>/g, '').replace(/[ \t]+/g, ' ').slice(0, 30000);
  const out = await askClaudeText(env, LINK_PROMPT, `TIÊU ĐỀ: ${title}\n${kw ? `TỪ KHOÁ CHÍNH (không đặt link vào đúng cụm này): ${kw.split(',')[0]}\n` : ''}SỐ LINK CẦN: ${Math.min(need, 4)}\n\n<bai_viet>\n${text}\n</bai_viet>\n\nDANH SÁCH TRANG CÓ THẬT:\n${[...paths].filter((p) => p !== '/' && !has.has(p)).join('\n')}`, { effort: 'low' });
  const links = tag(out, 'links').split('\n').map((l) => l.split('|').map((x) => x.trim())).filter(([t, p]) => t && p && t.length >= 4 && t.length <= 80 && !/[<>&"]/.test(t) && paths.has(p) && !has.has(p) && (!kw || slugify(t) !== mainKw(kw))).map(([t, p]) => ({ text: t, path: p }));
  return insertLinks(html, links, need);
}

/** Các bản AI đã làm của 1 bài (không kèm HTML), mới nhất trước. */
export const smartRuns = async (env, id, col = 'post_id') => (await env.DB.prepare(`SELECT id, kind, note, status, error, cost, created_at FROM smart_runs WHERE ${col === 'video_id' ? 'video_id' : 'post_id'} = ? ORDER BY id DESC LIMIT 10`).bind(id).all()).results;
/** Lượt AI làm lúc bài / video chưa lưu: nối vào sau khi lưu để tính đúng chi phí. */
export const linkRuns = (env, key, id, col = 'post_id') => /^[a-z0-9]{8,40}$/.test(key || '') ? env.DB.prepare(`UPDATE smart_runs SET ${col === 'video_id' ? 'video_id' : 'post_id'} = ? WHERE draft_key = ? AND post_id IS NULL AND video_id IS NULL`).bind(id, key).run() : null;

/** /api/admin/posts/smart (POST: bắt đầu) và /api/admin/posts/smart/<id> (GET: hỏi kết quả) */
export async function smartAdmin(req, env, p, m) {
  const t = now();
  const g = p.match(/^\/posts\/smart\/(\d+)$/);
  if (g && m === 'GET') {
    const id = Number(g[1]);
    await env.DB.prepare("UPDATE smart_runs SET status = 'failed', error = 'Quá thời gian, AI chưa làm xong.', done_at = ? WHERE id = ? AND status = 'running' AND created_at < ?").bind(t, id, t - STUCK).run();
    const r = await env.DB.prepare('SELECT id, kind, status, error, html, cost FROM smart_runs WHERE id = ?').bind(id).first();
    if (!r) fail(404, 'Không tìm thấy lượt chuyển Smart content.');
    return json({ item: r });
  }
  if (p === '/posts/smart/links' && m === 'POST') {
    const b = await body(req), html = String(b.html || '').trim();
    if (textLen(html) < 200) fail(400, 'Nội dung bài quá ngắn để gắn link.');
    if (html.length > MAX) fail(400, 'Bài quá dài để gắn link.');
    const r = await autoLinks(env, str(b.title, 200), html, cleanKw(b.kw));
    return json({ ok: true, html: r.html, added: r.added });
  }
  if (p === '/posts/smart' && m === 'POST') {
    const b = await body(req);
    const title = str(b.title, 200), html = String(b.html || '').trim(), kind = b.kind === 'edit' ? 'edit' : 'new', note = str(b.note, 4000);
    const kw = cleanKw(b.kw), descr = str(b.desc, 400);
    const key = /^[a-z0-9]{8,40}$/.test(b.key || '') ? b.key : fail(400, 'Thiếu mã bài đang soạn, vui lòng tải lại trang.');
    if (!title) fail(400, 'Vui lòng nhập tiêu đề bài trước.');
    if (!kw) fail(400, 'Vui lòng nhập Từ khoá chính trước khi dùng Smart content.');
    if (textLen(html) < 200) fail(400, 'Nội dung bài quá ngắn, hãy viết nội dung trước rồi mới chuyển Smart content.');
    if (html.length > MAX) fail(400, 'Bài quá dài để chuyển Smart content.');
    if (/src\s*=\s*["'](data|blob):/i.test(html)) fail(400, 'Còn ảnh chưa tải lên xong, vui lòng chờ vài giây.');
    if (kind === 'edit' && !note) fail(400, 'Hãy ghi góp ý cần sửa.');
    const postId = Number(b.postId) || null, videoId = postId ? null : Number(b.videoId) || null;
    if (await env.DB.prepare("SELECT 1 AS x FROM smart_runs WHERE status = 'running' AND created_at > ? AND (draft_key = ? OR post_id = ? OR video_id = ?)").bind(t - STUCK, key, postId, videoId).first('x')) fail(409, 'AI đang làm bài này, vui lòng chờ xong.');
    const { id } = await env.DB.prepare('INSERT INTO smart_runs (post_id, video_id, draft_key, kind, title, note, kw, descr, source, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id').bind(postId, videoId, key, kind, title, note, kw, descr, html, t).first();
    try { await env.AUTO_POST.create({ id: `smart-${id}-${t}`, params: { smartId: id } }); } catch (e) {
      console.error('smart content', e.message);
      await failSmart(env, id, 'Chưa khởi động được.');
      fail(503, 'Chưa khởi động được AI, vui lòng thử lại.');
    }
    return json({ ok: true, id });
  }
  fail(404, 'Không tìm thấy.');
}
