// Thanh toán (nạp tiền chuyển khoản, quản trị xác nhận) + mua vị trí quảng cáo bằng số dư: /api/employer/ads* và phần quản trị
import { fail, json, now, DAY, body, str, rateLimit } from './lib.js';
import { markDirty, getKv, setKv } from './publish.js';
import { PLACES, adPrice, posName, AD_DAYS_MAX, DEP_MIN, DEP_MAX, BANKS } from '../assets/js/ads-data.js';

// Số dư = tiền đã xác nhận - tiền mua vị trí - tiền mua quảng cáo trên trang theo cách cũ (page_ad_orders)
const BALANCE = `(COALESCE((SELECT SUM(received) FROM deposits WHERE company_id = ?1 AND status = 'done'), 0)
  - COALESCE((SELECT SUM(amount) FROM ad_bookings WHERE company_id = ?1), 0)
  - COALESCE((SELECT SUM(amount) FROM page_ad_orders WHERE company_id = ?1), 0))`;
export const balanceOf = (env, id) => env.DB.prepare(`SELECT ${BALANCE} AS n`).bind(id).first('n');

// Ô đang có người mua: gộp các lần gia hạn (cùng công ty, cùng ô) thành 1, hạn = lần gia hạn cuối
const activeSpots = async (env) => (await env.DB.prepare(`SELECT b.place, b.pos, b.company_id, MAX(b.ends_at) AS ends_at, c.name, c.locked
  FROM ad_bookings b JOIN companies c ON c.id = b.company_id WHERE b.ends_at > ? GROUP BY b.place, b.pos, b.company_id ORDER BY b.place, b.pos`).bind(now()).all()).results;

// Nội dung quảng cáo công ty nhập: tiêu đề, mô tả ngắn, link (không bắt buộc, mặc định trang công ty)
function adContent(b) {
  const title = str(b.title, 120), desc = str(b.desc, 300), link = str(b.link, 300);
  if (title.length < 5) fail(400, 'Tiêu đề quảng cáo cần ít nhất 5 ký tự.');
  if (link && !/^https?:\/\/[^\s<>"]+\.[^\s<>"]+$/i.test(link)) fail(400, 'Link website không hợp lệ (bắt đầu bằng https://).');
  return { title, desc, link };
}
const saveContent = (env, co, c) => env.DB.prepare(`INSERT INTO ad_content (company_id, title, descr, link, updated_at) VALUES (?, ?, ?, ?, ?)
  ON CONFLICT(company_id) DO UPDATE SET title = excluded.title, descr = excluded.descr, link = excluded.link, updated_at = excluded.updated_at`)
  .bind(co.id, c.title, c.desc, c.link, now()).run();

async function state(env, co) {
  const [balance, spots, deps, books, orders, content, bank] = await Promise.all([
    balanceOf(env, co.id), activeSpots(env),
    env.DB.prepare('SELECT id, code, amount, received, status, note, created_at, done_at FROM deposits WHERE company_id = ? ORDER BY id DESC LIMIT 100').bind(co.id).all(),
    env.DB.prepare('SELECT place, pos, days, price, amount, starts_at, ends_at, created_at FROM ad_bookings WHERE company_id = ? ORDER BY id DESC LIMIT 100').bind(co.id).all(),
    env.DB.prepare('SELECT slot, days, price, amount, created_at FROM page_ad_orders WHERE company_id = ? ORDER BY id DESC LIMIT 50').bind(co.id).all(),
    env.DB.prepare('SELECT title, descr, link FROM ad_content WHERE company_id = ?').bind(co.id).first(),
    getKv(env, 'bank', null)
  ]);
  return json({
    balance, bank, content: content ? { title: content.title, desc: content.descr, link: content.link } : null, deposits: deps.results, bookings: books.results, orders: orders.results,
    spots: spots.map((s) => ({ place: s.place, pos: s.pos, company: s.company_id, name: s.name, mine: s.company_id === co.id, endsAt: s.ends_at }))
  });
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
  // Mua 1 ô cụ thể (hoặc gia hạn ô công ty đang giữ)
  if (p === '/ads/buy') {
    await rateLimit(req, 'ad-buy', 30, 3600);
    const place = PLACES[b.place] ? b.place : '', pos = Number(b.pos), days = Number(b.days);
    if (!place) fail(400, 'Chọn khu vực quảng cáo.');
    if (!Number.isInteger(pos) || pos < 1 || pos > PLACES[place].n) fail(400, 'Chọn vị trí muốn mua.');
    if (!Number.isInteger(days) || days < 1 || days > AD_DAYS_MAX) fail(400, `Số ngày từ 1 đến ${AD_DAYS_MAX}.`);
    const price = adPrice(place, pos), amount = price * days, t = now();
    if (Number(b.total) !== amount) fail(409, 'Giá vừa thay đổi. Vui lòng tải lại trang.');
    // Quảng cáo trên trang cần nội dung (tiêu đề...); gửi kèm thì lưu luôn
    if (place !== 'top') {
      if (b.title != null) await saveContent(env, co, adContent(b));
      else if (!(await env.DB.prepare('SELECT 1 AS x FROM ad_content WHERE company_id = ?').bind(co.id).first('x'))) fail(400, 'Nhập tiêu đề quảng cáo trước khi mua.');
    }
    // 1 câu lệnh: ô không do công ty khác giữ, công ty chưa giữ ô khác ở khu vực này, số dư đủ → không bán trùng, không âm tiền.
    // Gia hạn: bắt đầu từ hạn hiện tại của chính ô đó.
    const r = await env.DB.prepare(`INSERT INTO ad_bookings (company_id, place, pos, days, price, amount, starts_at, ends_at, created_at)
      SELECT ?1, ?2, ?3, ?4, ?5, ?6, s, s + ?7, ?8 FROM (SELECT MAX(?8, COALESCE((SELECT MAX(ends_at) FROM ad_bookings WHERE company_id = ?1 AND place = ?2 AND pos = ?3), 0)) AS s)
      WHERE NOT EXISTS (SELECT 1 FROM ad_bookings WHERE place = ?2 AND ends_at > ?8 AND ((pos = ?3 AND company_id != ?1) OR (pos != ?3 AND company_id = ?1)))
        AND ${BALANCE} >= ?6`)
      .bind(co.id, place, pos, days, price, amount, days * DAY, t).run();
    if (!r.meta.changes) {
      const spots = (await activeSpots(env)).filter((s) => s.place === place);
      const own = spots.find((s) => s.company_id === co.id);
      if (own && own.pos !== pos) fail(409, `Công ty đang giữ ${posName(place, own.pos)}. Mỗi khu vực chỉ giữ 1 vị trí, hết hạn mới mua vị trí khác được.`);
      if (spots.some((s) => s.pos === pos)) fail(409, `${posName(place, pos)} vừa có công ty khác mua. Vui lòng chọn vị trí còn trống.`);
      fail(402, 'Số dư không đủ. Vui lòng nạp thêm tiền ở mục Thanh toán.');
    }
    await markDirty(env);
    return state(env, co);
  }
  if (p === '/ads/content') {
    await rateLimit(req, 'ad-content', 30, 3600);
    await saveContent(env, co, adContent(b));
    await markDirty(env);
    return state(env, co);
  }
  fail(404, 'Không tìm thấy.');
}

/* Vị trí đang có hiệu lực, đưa ra website. Quảng cáo trên trang kèm nội dung công ty đã nhập. */
export async function publicSpots(env) {
  const [spots, content] = await Promise.all([activeSpots(env), env.DB.prepare('SELECT * FROM ad_content').all()]);
  const cmap = new Map(content.results.map((c) => [c.company_id, c]));
  return spots.filter((s) => !s.locked).map((s) => {
    const c = s.place === 'top' ? null : cmap.get(s.company_id);
    return { place: s.place, pos: s.pos, company: s.company_id, endsAt: s.ends_at, ...(c ? { title: c.title, desc: c.descr, link: c.link } : {}) };
  });
}

/* Quản trị: lệnh nạp, vị trí đã bán, xác nhận tiền, tài khoản nhận tiền */
export async function adminAds(req, env, p, m) {
  const list = async () => json({
    ok: true, bank: await getKv(env, 'bank', null),
    deposits: (await env.DB.prepare("SELECT d.*, c.name FROM deposits d JOIN companies c ON c.id = d.company_id ORDER BY (d.status = 'pending') DESC, d.id DESC LIMIT 300").all()).results,
    bookings: (await env.DB.prepare('SELECT b.*, c.name FROM ad_bookings b JOIN companies c ON c.id = b.company_id ORDER BY (b.ends_at > ?) DESC, b.id DESC LIMIT 300').bind(now()).all()).results
      .map((x) => ({ ...x, posName: posName(x.place, x.pos), placeName: PLACES[x.place]?.name || x.place })),
    // Quảng cáo trên trang mua theo cách cũ (trước khi chọn ô cố định), chỉ để đối soát
    pageOrders: (await env.DB.prepare('SELECT o.*, c.name FROM page_ad_orders o JOIN companies c ON c.id = o.company_id ORDER BY o.id DESC LIMIT 200').all()).results
      .map((x) => ({ ...x, slotName: PLACES[x.slot]?.name || x.slot })),
    balances: (await env.DB.prepare(`SELECT c.id, c.name, ${BALANCE.replaceAll('?1', 'c.id')} AS balance FROM companies c
      WHERE c.id IN (SELECT company_id FROM deposits WHERE status = 'done') ORDER BY balance DESC LIMIT 200`).all()).results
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
