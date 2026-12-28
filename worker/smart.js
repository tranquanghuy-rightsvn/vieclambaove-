// Smart content cho bài Tin tức (nút "Chuyển sang Smart content" ở trang quản trị): AI dàn bài đã viết thành HTML trực quan
// bằng các khối tv- của assets/css/article.css, giữ nguyên chữ, ảnh, link của người viết.
// Chạy nền bằng workflow AutoPostFlow (GAS chỉ chờ được khoảng 1 phút, AI cần vài phút); trang quản trị hỏi kết quả vài giây 1 lần.
// Kết quả CHƯA lên website: người viết xem trước rồi bấm Lưu bài viết.
import { fail, json, now, body, str, cleanKw } from './lib.js';
import { askClaudeText } from './ai.js';
import { autoCfg, sitePaths, tidy, tag, textLen } from './auto-post.js';
import { SMART_PROMPT, SMART_POST_RULES, SMART_EDIT_RULES, seoRules } from './auto-post-prompts.js';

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

/** Các bản AI đã làm của 1 bài (không kèm HTML), mới nhất trước. */
export const smartRuns = async (env, postId) => (await env.DB.prepare('SELECT id, kind, note, status, error, cost, created_at FROM smart_runs WHERE post_id = ? ORDER BY id DESC LIMIT 10').bind(postId).all()).results;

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
    const postId = Number(b.postId) || null;
    if (await env.DB.prepare("SELECT 1 AS x FROM smart_runs WHERE status = 'running' AND created_at > ? AND (draft_key = ? OR post_id = ?)").bind(t - STUCK, key, postId).first('x')) fail(409, 'AI đang làm bài này, vui lòng chờ xong.');
    const { id } = await env.DB.prepare('INSERT INTO smart_runs (post_id, draft_key, kind, title, note, kw, descr, source, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id').bind(postId, key, kind, title, note, kw, descr, html, t).first();
    try { await env.AUTO_POST.create({ id: `smart-${id}-${t}`, params: { smartId: id } }); } catch (e) {
      console.error('smart content', e.message);
      await failSmart(env, id, 'Chưa khởi động được.');
      fail(503, 'Chưa khởi động được AI, vui lòng thử lại.');
    }
    return json({ ok: true, id });
  }
  fail(404, 'Không tìm thấy.');
}
