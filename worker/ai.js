// Nơi DUY NHẤT gọi AI. Muốn đổi nhà cung cấp chỉ sửa file này.
import { fail } from './lib.js';

const MODEL = '@cf/google/gemma-4-26b-a4b-it';

/** Gửi chỉ dẫn + dữ liệu, nhận về 1 đối tượng JSON. Lỗi → báo người dùng thử lại (không tính lượt). */
export async function askJson(env, system, user) {
  if (!env.AI) fail(503, 'Tính năng AI chưa sẵn sàng, vui lòng thử lại sau.');
  let r;
  try {
    r = await env.AI.run(MODEL, {
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      max_completion_tokens: 10000, temperature: 0.6,
      response_format: { type: 'json_object' },
      chat_template_kwargs: { enable_thinking: false }
    });
  } catch (e) {
    console.error('AI', e.message);
    fail(503, /neuron|4006|429|limit/i.test(e.message) ? 'Hôm nay AI đã hết lượt phục vụ, vui lòng thử lại vào ngày mai. Bạn không bị trừ lượt sửa.' : 'AI đang bận, vui lòng thử lại sau ít phút. Bạn không bị trừ lượt sửa.');
  }
  const out = r?.choices?.[0]?.message?.content ?? r?.response ?? '';
  if (out && typeof out === 'object') return out;
  try {
    const s = String(out);
    return JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1));
  } catch {
    console.error('AI trả về không đọc được', String(out).slice(0, 300));
    fail(502, 'AI chưa dựng được trang, vui lòng bấm lại. Bạn không bị trừ lượt sửa.');
  }
}
