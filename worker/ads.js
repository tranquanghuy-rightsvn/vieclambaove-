// Nạp tiền + mua vị trí mục "Công ty bảo vệ tuyển dụng tiêu biểu": /api/employer/ads* và phần quản trị
import { fail, json, now, DAY, body, str, rateLimit } from './lib.js';
import { markDirty, getKv, setKv } from './publish.js';
import { AD_SPOTS, adPrice, AD_DAYS_MAX, DEP_MIN, DEP_MAX, BANKS } from '../assets/js/ads-data.js';

const BALANCE = `(COALESCE((SELECT SUM(received) FROM deposits WHERE company_id = ?1 AND status = 'done'), 0)
  - COALESCE((SELECT SUM(amount) FROM ad_bookings WHERE company_id = ?1), 0))`;
export const balanceOf = (env, id) => env.DB.prepare(`SELECT ${BALANCE} AS n`).bind(id).first('n');
const activeSpots = async (env) => (await env.DB.prepare(`SELECT b.pos, b.company_id, b.ends_at, c.name FROM ad_bookings b JOIN companies c ON c.id = b.company_id
  WHERE b.ends_at > ? ORDER BY b.pos`).bind(now()).all()).results;

async function state(env, co) {
  const [balance, spots, deps, books, bank] = await Promise.all([
    balanceOf(env, co.id), activeSpots(env),
    env.DB.prepare('SELECT id, code, amount, received, status, note, created_at FROM deposits WHERE company_id = ? ORDER BY id DESC LIMIT 50').bind(co.id).all(),
    env.DB.prepare('SELECT pos, days, price, amount, starts_at, ends_at FROM ad_bookings WHERE company_id = ? ORDER BY id DESC LIMIT 50').bind(co.id).all(),
    getKv(env, 'bank', null)
  ]);
  return json({ balance, bank, deposits: deps.results, bookings: books.results,
    spots: spots.map((s) => ({ pos: s.pos, name: s.name, mine: s.company_id === co.id, endsAt: s.ends_at })) });
}

export async function employerAds(req, env, co, p, m) {
  if (p === '/ads' && m === 'GET') return state(env, co);
  if (m !== 'POST') fail(404, 'Không tìm thấy.');
  const b = await body(req);

  if (p === '/ads/deposit') {
    await rateLimit(req, 'deposit', 20, 3600);
    if (!(await getKv(env, 'bank', null))?.account) fail(503, 'Website chưa có tài khoản nhận tiền. Vui lòng liên hệ 09 86 86 48 78.');
    const amount = Number(b.amount);
    if (!Number.isInteger(amount) || amount < DEP_MIN || amount > DEP_MAX) fail(400, 'Số tiền nạp từ 10.000đ đến 50.000.000đ.');
    if (await env.DB.prepare("SELECT COUNT(*) AS n FROM deposits WHERE company_id = ? AND status = 'pending'").bind(co.id).first('n') >= 3) fail(400, 'Bạn đang có 3 lệnh nạp chờ xác nhận. Huỷ bớt lệnh không dùng trước.');
    for (let i = 0; i < 5; i++) {
      const code = 'VLBV' + String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
      const r = await env.DB.prepare('INSERT INTO deposits (company_id, code, amount, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(code) DO NOTHING').bind(co.id, code, amount, now()).run();
      if (r.meta.changes) return state(env, co);
    }
    fail(500, 'Chưa tạo được lệnh nạp, vui lòng thử lại.');
  }
  const cm = p.match(/^\/ads\/deposit\/(\d+)\/cancel$/);
  if (cm) {
    await env.DB.prepare("UPDATE deposits SET status = 'cancelled', done_at = ? WHERE id = ? AND company_id = ? AND status = 'pending'").bind(now(), Number(cm[1]), co.id).run();
    return state(env, co);
  }
  if (p === '/ads/buy') {
    await rateLimit(req, 'ad-buy', 30, 3600);
    const pos = Number(b.pos), days = Number(b.days);
    if (!Number.isInteger(pos) || pos < 1 || pos > AD_SPOTS) fail(400, 'Chọn vị trí muốn mua.');
    if (!Number.isInteger(days) || days < 1 || days > AD_DAYS_MAX) fail(400, `Số ngày từ 1 đến ${AD_DAYS_MAX}.`);
    const price = adPrice(pos), amount = price * days, t = now();
    if (Number(b.total) !== amount) fail(409, 'Giá vừa thay đổi. Vui lòng tải lại trang.');
    // 1 câu lệnh duy nhất: vị trí phải trống, công ty chưa giữ vị trí nào, số dư đủ → không bán trùng, không âm tiền
    const r = await env.DB.prepare(`INSERT INTO ad_bookings (company_id, pos, days, price, amount, starts_at, ends_at)
      SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7
      WHERE NOT EXISTS (SELECT 1 FROM ad_bookings WHERE ends_at > ?6 AND (pos = ?2 OR company_id = ?1)) AND ${BALANCE} >= ?5`)
      .bind(co.id, pos, days, price, amount, t, t + days * DAY).run();
    if (!r.meta.changes) {
      const spots = await activeSpots(env);
      if (spots.some((s) => s.company_id === co.id)) fail(409, 'Công ty đang giữ một vị trí. Hết hạn mới mua vị trí khác được.');
      if (spots.some((s) => s.pos === pos)) fail(409, `Top ${pos} đã có công ty mua. Vui lòng chọn vị trí còn trống.`);
      fail(402, 'Số dư không đủ. Vui lòng nạp thêm tiền.');
    }
    await markDirty(env);
    return state(env, co);
  }
  fail(404, 'Không tìm thấy.');
}

/* Vị trí đang có hiệu lực, đưa ra website */
export const publicSpots = async (env) => (await activeSpots(env)).map((s) => ({ pos: s.pos, company: s.company_id, endsAt: s.ends_at }));

/* Quản trị: danh sách lệnh nạp, vị trí đang bán, xác nhận tiền, tài khoản nhận tiền */
export async function adminAds(req, env, p, m) {
  const list = async () => json({
    ok: true, bank: await getKv(env, 'bank', null),
    deposits: (await env.DB.prepare("SELECT d.*, c.name FROM deposits d JOIN companies c ON c.id = d.company_id ORDER BY (d.status = 'pending') DESC, d.id DESC LIMIT 200").all()).results,
    bookings: (await env.DB.prepare('SELECT b.*, c.name FROM ad_bookings b JOIN companies c ON c.id = b.company_id ORDER BY (b.ends_at > ?) DESC, b.pos, b.id DESC LIMIT 200').bind(now()).all()).results
  });
  if (p === '/ads' && m === 'GET') return list();
  const b = await body(req);
  if (p === '/ads/bank' && m === 'PUT') {
    const bin = str(b.bin, 6), account = str(b.account, 24).replace(/[\s.-]/g, ''), holder = str(b.holder, 80).toUpperCase();
    const bank = BANKS.find((x) => x[0] === bin);
    if (!bank) fail(400, 'Chọn ngân hàng.');
    if (!/^[A-Za-z0-9]{4,19}$/.test(account)) fail(400, 'Số tài khoản không hợp lệ.');
    if (!holder) fail(400, 'Nhập tên chủ tài khoản.');
    await setKv(env, 'bank', { bin, bank: bank[1], account, holder });
    return list();
  }
  const dm = p.match(/^\/ads\/deposits\/(\d+)$/);
  if (dm && m === 'POST') {
    const ok = b.action === 'confirm', received = Number(b.received);
    if (!ok && b.action !== 'reject') fail(400, 'Thao tác không hợp lệ.');
    if (ok && (!Number.isInteger(received) || received < 1 || received > DEP_MAX)) fail(400, 'Số tiền đã nhận không hợp lệ.');
    const r = await env.DB.prepare("UPDATE deposits SET status = ?, received = ?, note = ?, done_at = ? WHERE id = ? AND status IN ('pending', 'cancelled')")
      .bind(ok ? 'done' : 'rejected', ok ? received : 0, str(b.note, 200), now(), Number(dm[1])).run();
    if (!r.meta.changes) fail(409, 'Lệnh nạp này đã được xử lý.');
    return list();
  }
  fail(404, 'Không tìm thấy.');
}
