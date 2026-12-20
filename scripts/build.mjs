// Sinh site tĩnh vào html/ (thư mục site trên GitHub, Cloudflare deploy thư mục này) từ data/site.json (dữ liệu Worker xuất bản lên GitHub) + assets/js/data.js.
// Mỗi trang công khai (trang chủ, khu vực, tin, công ty, tin tức, video, chính sách) thành 1 file HTML
// đầy đủ nội dung, render bằng CHÍNH các hàm vẽ trang của website (assets/js/pages/*.js) nên HTML
// tĩnh và giao diện khi JS chạy là một. Trang cần tài khoản chỉ là khung, JS tự vẽ.
//
// Chạy: node scripts/build.mjs        (SITE_URL=https://ten-mien node scripts/build.mjs khi có tên miền)
import { readFileSync, writeFileSync, mkdirSync, rmSync, cpSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { SITE_LOCKED } from '../assets/js/site-config.js';

const root = new URL('..', import.meta.url).pathname;
const out = join(root, 'html');
const SITE = (process.env.SITE_URL || 'https://vieclambaove.vn').replace(/\/+$/, '');
const BUILT = Date.now();

/* ---------- Dữ liệu ---------- */
const dataFile = join(root, 'data/site.json');
const data = { posts: [], ...(existsSync(dataFile) ? JSON.parse(readFileSync(dataFile, 'utf8')) : { provinces: [], targets: [], shifts: [], companies: [], jobs: [], videos: [] }) };

// Tính ngày đăng / số ngày còn lại theo giờ build; tin đã quá hạn không sinh trang (giống trình duyệt)
const DAY = 864e5;
const withDays = (d) => ({
  ...d,
  jobs: d.jobs.map((j) => ({ ...j, posted: Math.max(0, Math.floor((BUILT - j.postedAt) / DAY)), daysLeft: Math.floor((j.expiresAt - BUILT) / DAY) })).filter((j) => j.expiresAt > BUILT)
});

/* ---------- Môi trường trình duyệt tối thiểu để chạy hàm vẽ trang ---------- */
const noop = () => {};
const loc = new URL(SITE + '/');
globalThis.window = globalThis;
globalThis.location = { get origin() { return SITE; }, get pathname() { return loc.pathname; }, get search() { return loc.search; }, get href() { return loc.href; }, hash: '' };
globalThis.history = { replaceState: noop, pushState: noop };
globalThis.localStorage = { getItem: () => null, setItem: noop, removeItem: noop };
globalThis.sessionStorage = globalThis.localStorage;
globalThis.document = { addEventListener: noop, querySelector: () => null, querySelectorAll: () => [], dispatchEvent: noop };
globalThis.__readContent = (f) => readFileSync(join(root, 'assets/content', f), 'utf8'); // nội dung bài tin tức
globalThis.addEventListener = noop;
vm.runInThisContext(readFileSync(join(root, 'assets/js/data.js'), 'utf8')); // bài tin tức
Object.assign(globalThis.VLBV, withDays(data));

const imp = (p) => import(pathToFileURL(join(root, p)).href);
const core = await imp('assets/js/core.js');
const layout = await imp('assets/js/layout.js');
const V = globalThis.VLBV;

/* ---------- Khung HTML ---------- */
const shell = readFileSync(join(root, 'index.html'), 'utf8');
const escAttr = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function htmlPage(path, page, { status } = {}) {
  const title = layout.docTitle(page);
  const desc = page.desc || layout.DEFAULT_DESC;
  const canonical = SITE + layout.noSlash(page.canonical || path);
  const ld = [].concat(page.ld || []).map((o) => `<script type="application/ld+json" data-ld>${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`).join('');
  const head = `<meta property="og:title" content="${escAttr(title)}"><meta property="og:description" content="${escAttr(desc)}"><meta property="og:url" content="${escAttr(canonical)}"><meta property="og:type" content="website">${SITE_LOCKED ? '<meta name="robots" content="noindex, nofollow">' : page.noindex ? '<meta name="robots" content="noindex, follow">' : ''}${ld}`;
  const cls = [page.mbar && 'has-mbar', page.tabbar !== false && 'has-tabbar'].filter(Boolean).join(' ');
  return shell
    .replace(/<title>[^<]*<\/title>/, `<title>${escAttr(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${escAttr(desc)}">`)
    .replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${escAttr(canonical)}">`)
    .replace('</head>', head + '\n</head>')
    .replace('<body>', cls ? `<body class="${cls}">` : '<body>')
    .replace('<div id="header"></div>', `<div id="header">${layout.cleanLinks(layout.headerHtml(page.nav))}</div>`)
    .replace('<main id="main" tabindex="-1"></main>', `<main id="main" tabindex="-1">${layout.cleanLinks(page.html)}</main>`)
    .replace('<div id="footer"></div>', `<div id="footer">${layout.cleanLinks(layout.footerHtml(layout.noSlash(path)))}</div>`);
}

function write(path, html) {
  const file = path === '/' ? join(out, 'index.html') : path.endsWith('.html') || path.endsWith('.xml') || path.endsWith('.js') || path.endsWith('.txt') ? join(out, path) : join(out, path, 'index.html');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
}

async function render(path) {
  loc.pathname = path;
  const m = layout.match(path);
  if (!m) throw new Error('Không có tuyến cho ' + path);
  const page = await (await m.load()).default({ params: m.params, query: new URLSearchParams(), path });
  if (page.redirect) return null;
  return page;
}

/* ---------- Sinh trang ---------- */
// Dọn html/ nhưng GIỮ html/images/ (ảnh tin + logo do Worker commit, build không tạo lại được)
mkdirSync(out, { recursive: true });
for (const f of readdirSync(out)) if (f !== 'images') rmSync(join(out, f), { recursive: true, force: true });
cpSync(join(root, 'assets'), join(out, 'assets'), { recursive: true, filter: (s) => !s.endsWith('.DS_Store') });
cpSync(join(root, 'quan-tri'), join(out, 'quan-tri'), { recursive: true });

// Dữ liệu cho tìm kiếm/lọc phía trình duyệt (cùng nguồn với HTML vừa sinh)
write('/data/site.js', `/* Sinh bởi scripts/build.mjs từ data/site.json - không sửa tay */
(function (V, d) {
  var t = Date.now(), D = 864e5;
  d.jobs = d.jobs.map(function (j) {
    j.posted = Math.max(0, Math.floor((t - j.postedAt) / D));
    j.daysLeft = Math.floor((j.expiresAt - t) / D);
    return j;
  }).filter(function (j) { return j.expiresAt > t; });
  for (var k in d) V[k] = d[k];
})(window.VLBV = window.VLBV || {}, ${JSON.stringify(data).replace(/</g, '\\u003c')});
`);

const pub = [];          // [path, lastmod, inSitemap]: trang dựng tĩnh; chỉ trang đang đăng và có nội dung mới vào sitemap
const add = (path, lastmod = BUILT, map = true) => pub.push([path, lastmod, map]);
const live = V.jobs.filter((j) => !j.expiresAt || j.expiresAt > BUILT); // tin còn hạn lúc dựng
const newest = (jobs) => Math.max(0, ...jobs.map((j) => j.updatedAt || j.postedAt || 0)) || BUILT;
add('/', newest(live)); add('/viec-lam-bao-ve', newest(live)); add('/tin-tuc'); add('/quang-cao-cong-ty-bao-ve', BUILT, !!((V.partners || []).length || (V.spots || []).some((x) => x.place && x.place !== 'top'))); add('/video', (V.videos || []).length ? undefined : BUILT, !!(V.videos || []).length); add('/cong-ty-tuyen-dung');
['dieu-khoan', 'bao-mat', 'quy-che', 'lien-he'].forEach((s) => add('/chinh-sach/' + s));
V.provinces.forEach((p) => {
  const pj = live.filter((j) => j.province === p.slug);
  add(core.url.area(p.slug), newest(pj), pj.length > 0); // tỉnh chưa có tin: vẫn dựng trang nhưng không đưa vào sitemap
  // Quận/huyện chỉ dựng trang khi có tin (tránh trang rỗng); quận chưa có tin vẫn xem được qua JS
  p.districts.forEach((d) => { const dj = pj.filter((j) => j.district === d); if (dj.length) add(core.url.area(p.slug, d), newest(dj)); });
});
const topics = await imp('assets/js/topics.js');
topics.TOPICS.filter((t) => t.always && !topics.topicJobs(t).length).forEach((t) => add(topics.topicPath(t), BUILT, false)); // mục trong menu: luôn có trang
topics.topicPages().forEach((x) => add(topics.topicPath(x.t, x.pv), newest(live.filter((j) => x.t.test(j) && (!x.pv || j.province === x.pv.slug)))));
V.jobs.forEach((j) => add(core.url.job(j), j.updatedAt || j.postedAt, live.includes(j)));
V.companies.forEach((c) => { const cj = live.filter((j) => j.company === c.id); add(core.url.company(c), newest(cj), cj.length > 0); }); // công ty không còn tin: không vào sitemap
V.posts.forEach((p) => add(core.url.post(p), p.updatedAt || Date.parse(p.date.split('/').reverse().join('-')) || BUILT));
(V.videos || []).forEach((v) => add('/video/' + v.slug, v.updatedAt || v.date));
// Chuyên mục tin tức, video (sơ đồ website): luôn dựng trang; chỉ chuyên mục đã có bài, có video mới vào sitemap
const st = await imp('assets/js/structure.js');
const { videoCat } = await imp('assets/js/pages/video.js');
st.POST_CATS.forEach((c) => add('/tin-tuc/' + c.slug, BUILT, V.posts.some((p) => st.postCat(p.cat) === c)));
st.VIDEO_CATS.forEach((c) => add('/video/' + c.slug, BUILT, (V.videos || []).some((v) => videoCat(v) === c)));

let n = 0;
for (const [path] of pub) {
  const page = await render(path);
  if (!page) continue;
  write(path, htmlPage(path, page));
  n++;
}
write('/chinh-sach', htmlPage('/chinh-sach', await render('/chinh-sach/dieu-khoan'))); // /chinh-sach = điều khoản

// Trang cần tài khoản: chỉ khung (JS vẽ sau khi biết đăng nhập), không cho lập chỉ mục
const PRIVATE = {
  '/dang-nhap': 'Đăng nhập',
  '/ung-vien': 'Hồ sơ của tôi', '/ung-vien/da-ung-tuyen': 'Đã ứng tuyển', '/ung-vien/da-luu': 'Việc đã lưu', '/ung-vien/cai-dat': 'Cài đặt', '/viec-da-luu': 'Việc đã lưu', '/tim-kiem': 'Tìm kiếm chi tiết',
  '/trang-quan-ly-tuyen-dung': 'Nhà tuyển dụng', '/trang-quan-ly-tuyen-dung/dang-tin': 'Đăng tin', '/trang-quan-ly-tuyen-dung/tin-dang': 'Tin đã đăng', '/trang-quan-ly-tuyen-dung/ung-vien': 'Ứng viên', '/trang-quan-ly-tuyen-dung/tim-ung-vien': 'Tìm ứng viên',
  '/trang-quan-ly-tuyen-dung/xac-thuc': 'Xác thực công ty', '/trang-quan-ly-tuyen-dung/cong-ty': 'Thông tin công ty', '/trang-quan-ly-tuyen-dung/trang-cong-ty': 'Trang công ty bằng AI', '/trang-quan-ly-tuyen-dung/trang-cong-ty/sua': 'Sửa trang công ty bằng AI', '/trang-quan-ly-tuyen-dung/top-cong-ty': 'Quảng cáo công ty', '/trang-quan-ly-tuyen-dung/quang-cao': 'Quảng cáo công ty', '/trang-quan-ly-tuyen-dung/thanh-toan': 'Thanh toán'
};
const loading = '<div class="wrap" style="padding:80px 0;text-align:center"><p class="mute">Đang tải…</p></div>';
for (const [path, title] of Object.entries(PRIVATE)) {
  write(path, htmlPage(path, { title, noindex: true, html: loading, nav: path.startsWith('/trang-quan-ly-tuyen-dung') ? 'employer' : '', tabbar: path !== '/dang-nhap' }));
}
// Khung trống: Worker trả cho nội dung vừa duyệt chưa kịp build (JS vẽ từ dữ liệu trực tiếp)
// Đang tạm chặn Google: thêm header X-Robots-Tag cho mọi file tĩnh (Cloudflare đọc html/_headers)
writeFileSync(join(out, '_headers'), SITE_LOCKED ? '/*\n  X-Robots-Tag: noindex, nofollow\n' : '');
// Chuyển hướng 301 của Cloudflare (html/_redirects): URL cũ của web trước → trang mới
writeFileSync(join(out, '_redirects'), [
  '/chuyen-muc/viec-lam-moi-nhat / 301',
  '/chuyen-muc/viec-lam-moi-nhat/ / 301'
].join('\n') + '\n');
write('/_shell', htmlPage('/', { title: '', noindex: true, html: loading }).replace('<link rel="canonical" href="' + SITE + '/">', '<link rel="canonical" href="/">'));
// 404: vẫn là khung app - đường dẫn hợp lệ nhưng chưa có trang tĩnh (vd quận chưa có tin) JS sẽ vẽ đúng trang
write('/404.html', htmlPage('/404', layout.notFoundPage()));
write('/_404', htmlPage('/404', layout.notFoundPage()));

const day = (ms) => new Date(ms).toISOString().slice(0, 10);
write('/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pub.filter((x) => x[2]).map(([u, d]) => `  <url><loc>${escAttr(SITE + u)}</loc><lastmod>${day(d)}</lastmod></url>`).join('\n')}\n</urlset>\n`);

// llms.txt: giới thiệu website cho công cụ AI (ChatGPT, Perplexity…), cùng nguồn dữ liệu với sitemap
const L = (t, u, note = '') => `- [${t}](${SITE + u})${note ? ': ' + note : ''}`;
write('/llms.txt', [
  '# Việc Làm Bảo Vệ',
  '',
  '> Việc Làm Bảo Vệ là chuyên trang việc làm bảo vệ, tuyển dụng bảo vệ uy tín trên toàn quốc. Tin đăng trực tiếp từ công ty bảo vệ, công ty dịch vụ bảo vệ và doanh nghiệp tuyển bảo vệ nội bộ; mỗi tin ghi rõ mức lương, ca làm, khu vực, chế độ ăn ở, được kiểm duyệt trước khi hiển thị, người lao động không mất phí.',
  '',
  'Việc Làm Bảo Vệ là nền tảng đăng tin tuyển dụng độc lập, không phải công ty dịch vụ bảo vệ và không trực tiếp tuyển người. Mỗi tin tuyển dụng thuộc về nhà tuyển dụng đứng tên trong tin; một số tin được tổng hợp từ nguồn công khai và có ghi rõ nguồn.',
  '',
  '## Trang chính',
  L('Trang chủ', '/', 'tin bảo vệ mới nhất và tuyển gấp'),
  L('Việc làm bảo vệ', '/viec-lam-bao-ve', `toàn bộ ${live.length} tin đang tuyển, lọc theo tỉnh, ca làm, mức lương`),
  L('Nhà tuyển dụng', '/cong-ty-tuyen-dung', 'danh sách công ty đang tuyển'),
  L('Tin tức nghề bảo vệ', '/tin-tuc'),
  L('Cảnh báo lừa đảo', '/tin-tuc/dau-hieu-cong-ty-bao-ve-lua-dao', 'dấu hiệu công ty bảo vệ lừa đảo người tìm việc'),
  '',
  '## Việc làm theo tỉnh',
  ...V.provinces.map((p) => L('Việc làm bảo vệ ' + p.name, core.url.area(p.slug))),
  '',
  '## Việc làm theo nhu cầu',
  ...topics.topicPages().filter((x) => !x.pv).map((x) => L(x.t.short, topics.topicPath(x.t))),
  '',
  '## Bài viết',
  ...V.posts.map((p) => L(p.title, core.url.post(p), p.excerpt)),
  '',
  '## Chính sách',
  L('Điều khoản sử dụng', '/chinh-sach/dieu-khoan'),
  L('Chính sách bảo mật', '/chinh-sach/bao-mat'),
  L('Quy chế hoạt động', '/chinh-sach/quy-che'),
  L('Liên hệ', '/chinh-sach/lien-he'),
  '',
  '## Optional',
  L('Sitemap', '/sitemap.xml', 'danh sách đầy đủ các trang tin tuyển dụng'),
  ''
].join('\n'));

console.log(`build: ${n} trang công khai, ${Object.keys(PRIVATE).length} khung trang tài khoản, ${V.jobs.length} tin, ${(V.videos || []).length} video, ${V.posts.length} bài viết → html/ (SITE_URL=${SITE})`);
