// Nơi DUY NHẤT gọi AI. Muốn đổi nhà cung cấp chỉ sửa file này.
// AI chính: Claude Sonnet (Anthropic). Khoá API do quản trị nhập ở trang quản trị (Danh mục & cấu hình → AI),
// lưu trong bảng kv (khoá 'ai_key'), không đưa ra website. Chưa nhập khoá thì tạm dùng AI cũ (Workers AI) để tính năng không bị dừng.
import Anthropic from '@anthropic-ai/sdk';
import { fail } from './lib.js';
import { getKv, setKv } from './publish.js';

export const CLAUDE_MODEL = 'claude-sonnet-5-5';
const OLD_MODEL = '@cf/google/gemma-4-26b-a4b-it';
const KV_KEY = 'ai_key';
const RETRY = 'Bạn không bị trừ lượt sửa.';

const apiKey = async (env) => (await getKv(env, KV_KEY, null))?.key || env.ANTHROPIC_API_KEY || '';
const client = (key) => new Anthropic({ apiKey: key, maxRetries: 2, timeout: 5 * 60 * 1000 });

// Ảnh dạng data URL (image_url kiểu cũ) → khối ảnh base64 của Claude
function toClaude(parts) {
  return parts.map((p) => {
    if (p.type !== 'image_url') return p;
    const m = String(p.image_url?.url || '').match(/^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/);
    return m ? { type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } } : null;
  }).filter(Boolean);
}

function parseJson(out) {
  if (out && typeof out === 'object') return out;
  try {
    const s = String(out);
    return JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1));
  } catch {
    console.error('AI trả về không đọc được', String(out).slice(0, 300));
    fail(502, `AI chưa dựng được trang, vui lòng bấm lại. ${RETRY}`);
  }
}

async function askClaude(key, system, user) {
  let msg;
  try {
    msg = await client(key).beta.messages.stream({
      model: CLAUDE_MODEL,
      max_tokens: 32000,
      system: system + '\n\nChỉ trả lời bằng đúng MỘT đối tượng JSON hợp lệ, không thêm chữ, không bọc trong ```.',
      messages: [{ role: 'user', content: toClaude(Array.isArray(user) ? user : [{ type: 'text', text: String(user) }]) }],
      output_config: { effort: 'medium' },
      // Bị bộ lọc an toàn từ chối nhầm thì máy chủ tự chạy lại bằng model dự phòng
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default'
    }).finalMessage();
  } catch (e) {
    console.error('Claude', e?.status, e?.message);
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) fail(503, `Khoá AI không hợp lệ hoặc đã hết hạn, vui lòng báo quản trị website. ${RETRY}`);
    if (e instanceof Anthropic.RateLimitError) fail(503, `AI đang quá tải, vui lòng thử lại sau ít phút. ${RETRY}`);
    if (e instanceof Anthropic.BadRequestError && /credit|balance|billing/i.test(e.message)) fail(503, `Tài khoản AI của website đã hết tiền, vui lòng báo quản trị website. ${RETRY}`);
    fail(503, `AI đang bận, vui lòng thử lại sau ít phút. ${RETRY}`);
  }
  if (msg.stop_reason === 'refusal') fail(502, `AI từ chối nội dung này. Hãy sửa lời kể hoặc yêu cầu rồi thử lại. ${RETRY}`);
  if (msg.stop_reason === 'max_tokens') fail(502, `Trang quá dài, AI chưa viết xong. Hãy rút gọn lời kể rồi thử lại. ${RETRY}`);
  return parseJson(msg.content.filter((b) => b.type === 'text').map((b) => b.text).join(''));
}

async function askOld(env, system, user) {
  if (!env.AI) fail(503, 'Tính năng AI chưa sẵn sàng, vui lòng thử lại sau.');
  let r;
  try {
    r = await env.AI.run(OLD_MODEL, {
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      max_completion_tokens: 10000, temperature: 0.6,
      response_format: { type: 'json_object' },
      chat_template_kwargs: { enable_thinking: false }
    });
  } catch (e) {
    console.error('AI', e.message);
    fail(503, /neuron|4006|429|limit/i.test(e.message) ? `Hôm nay AI đã hết lượt phục vụ, vui lòng thử lại vào ngày mai. ${RETRY}` : `AI đang bận, vui lòng thử lại sau ít phút. ${RETRY}`);
  }
  return parseJson(r?.choices?.[0]?.message?.content ?? r?.response ?? '');
}

/** Gửi chỉ dẫn + dữ liệu (chữ, ảnh data URL), nhận về 1 đối tượng JSON. Lỗi → báo người dùng thử lại (không tính lượt). */
export async function askJson(env, system, user) {
  const key = await apiKey(env);
  return key ? askClaude(key, system, user) : askOld(env, system, user);
}

/* ---------- Quản trị: xem / lưu / xoá khoá AI ---------- */
const mask = (k) => (k ? k.slice(0, 10) + '…' + k.slice(-4) : '');
export async function aiKeyStatus(env) {
  const v = await getKv(env, KV_KEY, null);
  return { configured: !!v?.key, masked: mask(v?.key), updatedAt: v?.updatedAt || 0, by: v?.by || '', model: CLAUDE_MODEL, fromSecret: !v?.key && !!env.ANTHROPIC_API_KEY };
}
export async function saveAiKey(env, key, by) {
  key = String(key || '').trim();
  if (!key) { await setKv(env, KV_KEY, null); return aiKeyStatus(env); }
  if (!/^sk-ant-[A-Za-z0-9_-]{20,}$/.test(key)) fail(400, 'Khoá không đúng dạng (bắt đầu bằng sk-ant-).');
  // Kiểm tra khoá dùng được với model trước khi lưu (không tốn tiền)
  try { await client(key).models.retrieve(CLAUDE_MODEL); } catch (e) {
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) fail(400, 'Khoá không hợp lệ hoặc không có quyền dùng Claude Sonnet.');
    if (e instanceof Anthropic.NotFoundError) fail(400, 'Khoá này chưa được dùng model Claude Sonnet.');
    fail(502, 'Chưa kiểm tra được khoá, vui lòng thử lại.');
  }
  await setKv(env, KV_KEY, { key, updatedAt: Date.now(), by: String(by || '').slice(0, 120) });
  return aiKeyStatus(env);
}
