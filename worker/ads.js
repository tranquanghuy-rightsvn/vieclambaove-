// Thanh toán (nạp tiền chuyển khoản, quản trị xác nhận) + mua quảng cáo bằng số dư: /api/employer/ads* và phần quản trị.
// Top công ty: mua là chạy ngay. Quảng cáo trên trang: tải ảnh, trả tiền (tạm trừ) rồi chờ quản trị duyệt; không duyệt thì hoàn tiền.
import { fail, json, now, DAY, body, str, rateLimit } from './lib.js';
import { markDirty, getKv, setKv } from './publish.js';
import { putImage } from './api.js';
import { PLACES, adPrice, posName, AD_DAYS_MAX, DEP_MIN, DEP_MAX, BANKS, stripSize, ytId, ytThumb } from '../assets/js/ads-data.js';

// Số dư = tiền đã xác nhận - tiền mua quảng cáo (trừ lượt bị từ chối / đã huỷ) - quảng cáo mua theo cách cũ (page_ad_orders)
//        - phí sửa trang công ty bằng AI sau khi hết lượt miễn phí (page_edit_charges)
const BALANCE = `(COALESCE((SELECT SUM(received) FROM deposits WHERE company_id = ?1 AND status = 'done'), 0)
  - COALESCE((SELECT SUM(amount) FROM ad_bookings WHERE company_id = ?1 AND status NOT IN ('rejected', 'cancelled')), 0)
  - COALESCE((SELECT SUM(amount) FROM page_ad_orders WHERE company_id = ?1), 0)
  - COALESCE((SELECT SUM(amount) FROM page_edit_charges WHERE company_id = ?1), 0))`;
export const BALANCE_SQL = BALANCE;
export const balanceOf = (env, id) => env.DB.prepare(`SELECT ${BALANCE} AS n`).bind(id).first('n');
// Ô đang bị giữ: đang chạy hoặc đang chờ duyệt (t = tham số lúc này)
const HOLD = (t) => `(status = 'pending' OR (status = 'live' AND ends_at > ${t}))`;

// Ô đang giữ, gộp các lần gia hạn (cùng công ty, cùng ô); ảnh, tiêu đề, link theo lượt mua mới nhất
const activeSpots = async (env) => (await env.DB.prepare(`SELECT b.place, b.pos, b.company_id, MAX(b.ends_at) AS ends_at, MAX(b.status = 'pending') AS pending,
    (SELECT x.id FROM ad_bookings x WHERE x.company_id = b.company_id AND x.place = b.place AND x.pos = b.pos AND x.status = 'pending' LIMIT 1) AS pending_id,
    (SELECT x.image || char(9) || x.title || char(9) || x.link || char(9) || x.image_md || char(9) || x.image_sm FROM ad_bookings x WHERE x.company_id = b.company_id AND x.place = b.place AND x.pos = b.pos AND x.status IN ('live', 'pending') ORDER BY x.id DESC LIMIT 1) AS content,
    c.name, c.locked
  FROM ad_bookings b JOIN companies c ON c.id = b.company_id WHERE ${HOLD('?1')} GROUP BY b.place, b.pos, b.company_id ORDER BY b.place, b.pos`).bind(now()).all()).results
  .map((s) => { const [img = '', title = '', link = '', imgMd = '', imgSm = ''] = (s.content || '').split('\t'); return { ...s, img, title, link, imgMd, imgSm }; });

// Ảnh quảng cáo công ty tải lên: /images/partners/<công ty>-<mã>.<đuôi>
const ownImage = (co, url) => url.startsWith(`/images/partners/${co.id}-`) && /^\/images\/partners\/[a-z0-9-]+\.(jpg|png|webp)$/.test(url);

async function state(env, co) {
  const [balance, spots, deps, books, orders, bank, edits] = await Promise.all([
    balanceOf(env, co.id), activeSpots(env),
    env.DB.prepare('SELECT id, code, amount, received, status, note, created_at, done_at, paid_at, payer FROM deposits WHERE company_id = ? ORDER BY id DESC LIMIT 100').bind(co.id).all(),
    env.DB.prepare('SELECT id, place, pos, days, price, amount, starts_at, ends_at, created_at, status, image, image_md, image_sm, title, link, note, reviewed_at FROM ad_bookings WHERE company_id = ? ORDER BY id DESC LIMIT 100').bind(co.id).all(),
    env.DB.prepare('SELECT slot, days, price, amount, created_at FROM page_ad_orders WHERE company_id = ? ORDER BY id DESC LIMIT 50').bind(co.id).all(),
    getKv(env, 'bank', null),
    env.DB.prepare('SELECT amount, note, created_at FROM page_edit_charges WHERE company_id = ? ORDER BY id DESC LIMIT 100').bind(co.id).all()
  ]);
  return json({
    balance, bank, deposits: deps.results, bookings: books.results, orders: orders.results, pageEdits: edits.results,
    // Ô công ty khác đang chờ duyệt: chỉ biết là đã có người đặt
    spots: spots.filter((s) => !s.locked).map((s) => {
      const mine = s.company_id === co.id, show = mine || !s.pending;
      return { place: s.place, pos: s.pos, company: s.company_id, name: s.name, mine, pending: !!s.pending, endsAt: s.ends_at, ...(mine && s.pending ? { bookingId: s.pending_id } : {}), ...(show ? { img: s.img, imgMd: s.imgMd, imgSm: s.imgSm, title: s.title, link: s.link } : {}) };
    })
  });
}

export async function employerAds(req, env, co, p, m) {
  if (p === '/ads' && m === 'GET') return state(env, co);
  if (m !== 'POST') fail(404, 'Không tìm thấy.');
  // Ảnh quảng cáo (tải trước khi mua để ướm thử)
  // ?v=image|image_md|image_sm: hình dải tuyển dụng, giới hạn dung lượng theo phiên bản
  if (p === '/ads/image') return json({ ok: true, url: '/images/' + await putImage(env, req, `partners/${co.id}`, stripSize(new URL(req.url).searchParams.get('v'))?.kb) });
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
  // Huỷ lệnh nạp: chỉ khi chưa báo đã chuyển khoản
  const cm = p.match(/^\/ads\/deposit\/(\d+)\/cancel$/);
  if (cm) {
    const u = await env.DB.prepare("UPDATE deposits SET status = 'cancelled', done_at = ? WHERE id = ? AND company_id = ? AND status = 'pending' AND paid_at = 0").bind(now(), Number(cm[1]), co.id).run();
    if (!u.meta.changes) fail(409, 'Lệnh này đã báo chuyển khoản, đang chờ quản trị xác minh nên không huỷ được.');
    return state(env, co);
  }
  // Công ty báo đã chuyển khoản → vào danh sách chờ quản trị xác minh
  const pm = p.match(/^\/ads\/deposit\/(\d+)\/paid$/);
  if (pm) {
    const u = await env.DB.prepare("UPDATE deposits SET paid_at = ?, payer = ? WHERE id = ? AND company_id = ? AND status = 'pending' AND paid_at = 0").bind(now(), str(b.payer, 120), Number(pm[1]), co.id).run();
    if (!u.meta.changes) fail(409, 'Lệnh nạp này đã báo chuyển khoản hoặc đã được xử lý.');
    return state(env, co);
  }
  // Huỷ quảng cáo đang chờ duyệt → hoàn tiền
  const bm = p.match(/^\/ads\/booking\/(\d+)\/cancel$/);
  if (bm) {
    const u = await env.DB.prepare("UPDATE ad_bookings SET status = 'cancelled', reviewed_at = ? WHERE id = ? AND company_id = ? AND status = 'pending'").bind(now(), Number(bm[1]), co.id).run();
    if (!u.meta.changes) fail(409, 'Quảng cáo này đã được duyệt hoặc đã huỷ.');
    return state(env, co);
  }
  // Mua 1 ô cụ thể, hoặc gia hạn ô công ty đang chạy
  if (p === '/ads/buy') {
    await rateLimit(req, 'ad-buy', 30, 3600);
    const place = PLACES[b.place] ? b.place : '', pos = Number(b.pos), days = Number(b.days);
    if (!place) fail(400, 'Chọn khu vực quảng cáo.');
    if (!Number.isInteger(pos) || pos < 1 || pos > PLACES[place].n) fail(400, 'Chọn vị trí muốn mua.');
    if (!Number.isInteger(days) || days < 1 || days > AD_DAYS_MAX) fail(400, `Số ngày từ 1 đến ${AD_DAYS_MAX}.`);
    const price = adPrice(place, pos), amount = price * days, t = now();
    if (Number(b.total) !== amount) fail(409, 'Giá vừa thay đổi. Vui lòng tải lại trang.');
    const live = await env.DB.prepare("SELECT image, image_md, image_sm, title, link FROM ad_bookings WHERE company_id = ? AND place = ? AND pos = ? AND status = 'live' AND ends_at > ? ORDER BY id DESC LIMIT 1").bind(co.id, place, pos, t).first();
    // Top công ty và gia hạn: chạy ngay. Quảng cáo trên trang mua mới: cần ảnh, chờ duyệt.
    let c = { image: '', image_md: '', image_sm: '', title: '', link: '' }, status = 'live';
    if (place !== 'top') {
      if (live) c = live;
      else {
        const link = str(b.link, 300);
        c = { image: str(b.image, 200), image_md: '', image_sm: '', title: str(b.title, 120), link };
        // Ô video: link YouTube + tiêu đề, hình lấy từ YouTube
        if (PLACES[place].video) {
          const id = ytId(link);
          if (!id) fail(400, 'Nhập link video YouTube (youtube.com/watch?v=... hoặc youtu.be/...).');
          if (!c.title) fail(400, 'Nhập tiêu đề video.');
          c.link = 'https://www.youtube.com/watch?v=' + id; c.image = ytThumb(id);
        } else if (!ownImage(co, c.image)) fail(400, 'Tải hình quảng cáo trước khi mua.');
        // Dải tuyển dụng: đủ 3 phiên bản hình (máy tính, máy tính bảng, điện thoại)
        if (PLACES[place].strip) {
          c.image_md = str(b.image_md, 200); c.image_sm = str(b.image_sm, 200);
          if (!ownImage(co, c.image_md) || !ownImage(co, c.image_sm)) fail(400, 'Tải đủ 3 hình: máy tính, máy tính bảng và điện thoại.');
        }
        // Link (trừ ô video): tin tuyển dụng của chính công ty, trang công ty, hoặc website (https://)
        const jm = !PLACES[place].video && link.match(/^\/tin\/[a-z0-9-]+-(\d+)$/);
        if (PLACES[place].video) { /* đã kiểm tra link YouTube ở trên */ }
        else if (jm) { if (!(await env.DB.prepare('SELECT 1 AS x FROM jobs WHERE id = ? AND company_id = ?').bind(Number(jm[1]), co.id).first('x'))) fail(400, 'Tin tuyển dụng không thuộc công ty của bạn.'); }
        else if (link && link !== '/cong-ty/' + co.id && !/^https?:\/\/[^\s<>"]+\.[^\s<>"]+$/i.test(link)) fail(400, 'Link website không hợp lệ (bắt đầu bằng https://).');
        status = 'pending';
      }
    }
    // 1 câu lệnh: ô không do công ty khác giữ; công ty không giữ ô khác ở khu vực này và không có lượt chờ duyệt; số dư đủ.
    // Gia hạn bắt đầu từ hạn hiện tại; chờ duyệt thì thời gian tính từ lúc duyệt.
    const r = await env.DB.prepare(`INSERT INTO ad_bookings (company_id, place, pos, days, price, amount, starts_at, ends_at, created_at, status, image, title, link, image_md, image_sm)
      SELECT ?1, ?2, ?3, ?4, ?5, ?6, s, CASE WHEN ?9 = 'pending' THEN 0 ELSE s + ?7 END, ?8, ?9, ?10, ?11, ?12, ?13, ?14
      FROM (SELECT CASE WHEN ?9 = 'pending' THEN 0 ELSE MAX(?8, COALESCE((SELECT MAX(ends_at) FROM ad_bookings WHERE company_id = ?1 AND place = ?2 AND pos = ?3 AND status = 'live'), 0)) END AS s)
      WHERE NOT EXISTS (SELECT 1 FROM ad_bookings WHERE place = ?2 AND ${HOLD('?8')} AND ((pos = ?3 AND company_id != ?1) OR (company_id = ?1 AND (pos != ?3 OR status = 'pending'))))
        AND ${BALANCE} >= ?6`)
      .bind(co.id, place, pos, days, price, amount, days * DAY, t, status, c.image, c.title, c.link, c.image_md, c.image_sm).run();
    if (!r.meta.changes) {
      const spots = (await activeSpots(env)).filter((s) => s.place === place);
      const own = spots.find((s) => s.company_id === co.id);
      if (own && own.pos !== pos) fail(409, `Công ty đang giữ ${posName(place, own.pos)}. Mỗi khu vực chỉ giữ 1 vị trí, hết hạn mới mua vị trí khác được.`);
      if (own?.pending) fail(409, 'Quảng cáo ở vị trí này đang chờ duyệt.');
      if (spots.some((s) => s.pos === pos)) fail(409, `${posName(place, pos)} vừa có công ty khác đặt. Vui lòng chọn vị trí còn trống.`);
      fail(402, 'Số dư không đủ. Vui lòng nạp thêm tiền ở mục Thanh toán.');
    }
    if (status === 'live') await markDirty(env);
    return state(env, co);
  }
  fail(404, 'Không tìm thấy.');
}

/* Ô đang chạy, đưa ra website (không gồm ô chờ duyệt). Ảnh, tiêu đề, link theo lượt mua. */
export const publicSpots = async (env) => (await activeSpots(env)).filter((s) => !s.locked && !s.pending).map((s) => ({
  place: s.place, pos: s.pos, company: s.company_id, endsAt: s.ends_at,
  ...(s.place === 'top' ? {} : { img: s.img, title: s.title, link: s.link, ...(PLACES[s.place]?.strip ? { imgMd: s.imgMd, imgSm: s.imgSm } : {}) })
}));

/* Quản trị: lệnh nạp, quảng cáo chờ duyệt / đã bán, xác nhận tiền, tài khoản nhận tiền */
export async function adminAds(req, env, p, m) {
  const list = async () => json({
    ok: true, bank: await getKv(env, 'bank', null),
    deposits: (await env.DB.prepare("SELECT d.*, c.name FROM deposits d JOIN companies c ON c.id = d.company_id ORDER BY (d.status = 'pending' AND d.paid_at > 0) DESC, (d.status = 'pending') DESC, d.id DESC LIMIT 300").all()).results,
    bookings: (await env.DB.prepare("SELECT b.*, c.name FROM ad_bookings b JOIN companies c ON c.id = b.company_id ORDER BY (b.status = 'pending') DESC, (b.status = 'live' AND b.ends_at > ?) DESC, b.id DESC LIMIT 300").bind(now()).all()).results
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
  // Duyệt quảng cáo: chạy từ lúc duyệt đủ số ngày đã mua. Không duyệt: hoàn tiền (số dư tự cộng lại), công ty thấy lý do.
  const am = p.match(/^\/ads\/bookings\/(\d+)$/);
  if (am && m === 'POST') {
    const ok = b.action === 'approve', note = str(b.note, 300), t = now();
    if (!ok && b.action !== 'reject') fail(400, 'Thao tác không hợp lệ.');
    if (!ok && !note) fail(400, 'Nhập lý do không duyệt (công ty sẽ thấy).');
    const r = ok
      ? await env.DB.prepare("UPDATE ad_bookings SET status = 'live', starts_at = ?1, ends_at = ?1 + days * ?2, reviewed_at = ?1 WHERE id = ?3 AND status = 'pending'").bind(t, DAY, Number(am[1])).run()
      : await env.DB.prepare("UPDATE ad_bookings SET status = 'rejected', note = ?, reviewed_at = ? WHERE id = ? AND status = 'pending'").bind(note, t, Number(am[1])).run();
    if (!r.meta.changes) fail(409, 'Quảng cáo này đã được xử lý hoặc công ty đã huỷ.');
    if (ok) await markDirty(env);
    return list();
  }
  fail(404, 'Không tìm thấy.');
}
