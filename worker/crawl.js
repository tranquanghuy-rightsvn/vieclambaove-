// Bộ cào tin tuyển dụng bảo vệ dùng chung cho: cron hằng ngày của Worker (worker/index.js) và script chạy tay
// (scripts/crawl-jobs.mjs). Không dùng API riêng của Node hay Worker, chỉ fetch + xử lý chuỗi.
//
// Quy tắc: tôn trọng robots.txt, nghỉ 1,5 giây giữa các lần tải, chỉ lấy tin bảo vệ có lương rõ ràng, thuộc các tỉnh
// của website, xác định được quận/huyện, còn hạn; nội dung bỏ hết đường link, email.
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const DELAY = 1500;
const RETRY_WAIT = 5000;
const vnDay = (ms = Date.now()) => new Date(ms + 7 * 3600e3).toISOString().slice(0, 10);
let today = vnDay();

/* ---------------- Tải trang lịch sự ---------------- */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let last = 0;
// Lỗi tạm thời (quá giờ, mất kết nối, máy chủ nguồn lỗi 5xx) thì nghỉ rồi tải lại, tối đa 2 lần mỗi trang và 6 lần mỗi nguồn.
// 403, 404, 429 hay robots.txt cấm là trang từ chối: không thử lại.
let retries = 0;
const isTemporary = (e) => /^HTTP 5\d\d$/.test(e.message) || e.name === 'TimeoutError' || e.name === 'AbortError' || e.name === 'TypeError' || /timeout|network|connection/i.test(e.message);
async function get(url) {
  for (let n = 1; ; n++) {
    try { return await getOnce(url); }
    catch (e) {
      if (!isTemporary(e) || n > 2 || retries <= 0) throw e;
      retries--; await sleep(n * RETRY_WAIT);
    }
  }
}
async function getOnce(url) {
  const wait = last + DELAY - Date.now(); if (wait > 0) await sleep(wait);
  last = Date.now();
  if (!(await allowed(url))) throw new Error('robots.txt không cho phép');
  const r = await fetch(url, { headers: { 'user-agent': UA, 'accept-language': 'vi-VN,vi;q=0.9' }, redirect: 'follow', signal: AbortSignal.timeout(25000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.text();
}
const robots = {};
async function allowed(url) {
  const u = new URL(url);
  if (!(u.host in robots)) {
    robots[u.host] = [];
    try {
      const t = await (await fetch(u.origin + '/robots.txt', { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(15000) })).text();
      let mine = false;
      for (const line of t.split(/\r?\n/)) {
        const [k, ...v] = line.split(':'); const key = k.trim().toLowerCase(), val = v.join(':').trim();
        if (key === 'user-agent') mine = val === '*';
        else if (mine && key === 'disallow' && val) robots[u.host].push(new RegExp('^' + val.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$')));
      }
    } catch { /* không đọc được robots: coi như cho phép */ }
  }
  return !robots[u.host].some((re) => re.test(u.pathname + u.search));
}

/* ---------------- Tiện ích văn bản ---------------- */
const decode = (s) => String(s ?? '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n));
const strip = (html) => decode(String(html ?? '').replace(/<br\s*\/?>|<\/(p|li|div|h\d)>/gi, '\n').replace(/<li[^>]*>/gi, '- ').replace(/<[^>]+>/g, ' '));
const EMOJI = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}\u{2022}\u{25AA}-\u{25FF}\u{2600}-\u{27BF}]/gu;
const LINK = /(https?:\/\/\S+|www\.\S+|\b[a-z0-9][a-z0-9-]{0,62}\.(com|vn|net|org|info|biz|me|io|co|xyz|top|online|site|store|shop|link|ly|app|page|asia|club|live|pro|tv|cc|ws|to|gl|gg)\b(\.vn)?(\/\S*)?)/gi;
const clean = (s) => strip(s).replace(EMOJI, ' ').replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, ' ').replace(LINK, ' ').replace(/[–—]/g, '-').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').replace(/\n{2,}/g, '\n').replace(/([^\s\n])- (?=\p{Lu})/gu, '$1\n- ').trim();
const oneLine = (s) => clean(s).replace(/\n/g, ' ').replace(/\s+/g, ' ').trim();
const fold = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
const slug = (s) => fold(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const titleCase = (s) => (s === s.toUpperCase() && /[A-ZĐ]/.test(s) ? s.toLowerCase().replace(/(^|\s)(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/([\[(]\s*)(\p{L})/gu, (m, a, b) => a + b.toUpperCase()) : s);
const isSecurityJob = (t) => /bảo vệ|an ninh|security|vệ sĩ|vệ sỹ/i.test(t) && !/thực vật|bảo vệ môi trường|hse|bảo vệ thực|kinh doanh|sale|camera|kỹ thuật|kế toán|bảo vệ sức khỏe|an ninh mạng|an toàn dữ liệu|an toàn thông tin|kỹ sư|lập trình|marketing/i.test(t);

/* ---------------- Danh mục của website (truyền vào khi chạy) ---------------- */
let PROVINCES = [];
const REGION = [ // nhận diện tỉnh theo chữ trong địa chỉ (gồm tên cũ trước sáp nhập)
  ['tp-hcm', /(tp\.?\s*hcm|ho chi minh|sai gon|thu duc)/], ['ha-noi', /ha noi/], ['binh-duong', /binh duong|thu dau mot|di an|thuan an|tan uyen|ben cat/],
  ['dong-nai', /dong nai|bien hoa|long thanh|nhon trach|trang bom/], ['bac-ninh', /bac ninh|tu son|que vo|yen phong/], ['da-nang', /da nang|hai chau|son tra|lien chieu|ngu hanh son|thanh khe|cam le/]
];
// Khu công nghiệp / địa danh hay gặp nhưng địa chỉ mới (sau sáp nhập) không còn tên quận/huyện
const LANDMARKS = [[/vsip ?(1|i)\b|vsip binh duong|kcn viet huong|binh hoa, thuan an/, 'binh-duong', 'Thuận An'], [/vsip ?(2|ii)|vinh tan|nam tan uyen/, 'binh-duong', 'Tân Uyên'],
  [/phuong sai gon\b/, 'tp-hcm', 'Quận 1'], [/my phuoc|bau bang/, 'binh-duong', 'Bến Cát'], [/song than|kcn tan dong hiep/, 'binh-duong', 'Dĩ An'], [/amata|loteco|kcn bien hoa/, 'dong-nai', 'Biên Hòa'], [/vsip bac ninh|que vo/, 'bac-ninh', 'Quế Võ']];
function locate(text, region) {
  const f = fold(text);
  for (const [re, province, district] of LANDMARKS) if (re.test(f)) return { province, district };
  // Quận/huyện đã có trên website: so khớp cả tên đầy đủ và tên bỏ ngoặc
  // (lượt đầu chỉ nhận tên có chữ quận/huyện/thị xã/TP đứng trước, tránh nhầm "KCN Tân Bình, Quận Tân Phú")
  for (const lead of ['(quan|huyen|thi xa|tp\\.?|thanh pho) ', '']) for (const p of PROVINCES) for (const d of p.districts) {
    const base = fold(d.replace(/\s*\(.*\)/, ''));
    const re = new RegExp('(^|[^a-z0-9])' + (/^quan \d/.test(base) ? '' : lead) + base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^a-z0-9])');
    if (base.length >= 4 && re.test(f)) {
      // "Quận 1" chỉ nhận khi văn bản cũng nói tới tỉnh đó (tránh nhầm Hà Nội / TP.HCM)
      const rg = REGION.find(([s]) => s === p.slug)[1];
      if (/^quan \d+$/.test(base) && !rg.test(f)) continue;
      return { province: p.slug, district: d };
    }
  }
  const fr = fold(region || '') + ' ' + f;
  const hit = REGION.find(([, re]) => re.test(fold(region || ''))) || REGION.find(([, re]) => re.test(fr));
  return hit ? { province: hit[0], district: '' } : null;
}
function districtFromAddress(addr) { // "Phường X, TP. Thủ Đức - Quận Thủ Đức, TP.HCM" → "Thủ Đức"
  const parts = String(addr || '').split(/[,\-]/).map((x) => x.trim()).filter(Boolean);
  const p = parts.find((x) => /^(quận|huyện|thị xã|tp\.?|thành phố)\s+/i.test(x) && !/(hồ chí minh|hcm|hà nội|đà nẵng)$/i.test(x));
  return p ? p.replace(/^(quận|huyện|thị xã|tp\.?|thành phố)\s+/i, (m) => (/^quận/i.test(m) && /^\d/.test(p.slice(m.length)) ? 'Quận ' : '')).trim() : '';
}

// Phường mới (sau sáp nhập 2025) và quận/huyện chưa có trên website → quận/huyện cũ. Chỉ ghi tên phường không trùng giữa các quận.
const WARDS = {
  'tp-hcm': { 'Quận 1': 'Sài Gòn, Tân Định, Bến Thành, Cầu Ông Lãnh', 'Quận 3': 'Bàn Cờ, Xuân Hòa, Nhiêu Lộc', 'Quận 4': 'Xóm Chiếu, Khánh Hội, Vĩnh Hội', 'Quận 5': 'Chợ Quán, An Đông, Chợ Lớn', 'Quận 6': 'Bình Tây, Bình Tiên, Bình Phú, Phú Lâm',
    'Quận 7': 'Tân Thuận, Phú Thuận, Tân Mỹ', 'Quận 8': 'Chánh Hưng, Phú Định, Bình Đông', 'Quận 10': 'Diên Hồng, Vườn Lài, Hòa Hưng', 'Quận 11': 'Minh Phụng, Bình Thới', 'Quận 12': 'Đông Hưng Thuận, Trung Mỹ Tây, Tân Thới Hiệp, Thới An, An Phú Đông',
    'Bình Tân': 'An Lạc, Tân Tạo, Bình Trị Đông, Bình Hưng Hòa', 'Bình Thạnh': 'Gia Định, Thạnh Mỹ Tây, Bình Lợi Trung, Bình Quới', 'Gò Vấp': 'Hạnh Thông, An Nhơn, An Hội Đông, Thông Tây Hội, An Hội Tây', 'Phú Nhuận': 'Đức Nhuận, Cầu Kiệu',
    'Tân Bình': 'Tân Sơn Hòa, Tân Sơn Nhất, Tân Hòa, Bảy Hiền', 'Tân Phú': 'Tây Thạnh, Tân Sơn Nhì, Phú Thọ Hòa, Phú Thạnh', 'Thủ Đức': 'Hiệp Bình, Tam Bình, Linh Xuân, Tăng Nhơn Phú, Long Trường, Cát Lái, Bình Trưng, An Khánh', 'Bình Chánh': 'Bình Hưng, Vĩnh Lộc, Tân Nhựt', 'Củ Chi': 'Củ Chi, Phú Hòa Đông, Tân An Hội', 'Nhà Bè': 'Nhà Bè, Hiệp Phước' },
  'ha-noi': { 'Ba Đình': 'Ngọc Hà, Giảng Võ', 'Hoàn Kiếm': 'Cửa Nam', 'Hai Bà Trưng': 'Bạch Mai, Vĩnh Tuy', 'Đống Đa': 'Kim Liên, Láng, Ô Chợ Dừa', 'Cầu Giấy': 'Nghĩa Đô, Yên Hòa', 'Thanh Xuân': 'Khương Đình, Phương Liệt', 'Hoàng Mai': 'Hoàng Mai, Định Công, Tương Mai, Lĩnh Nam, Yên Sở, Hoàng Liệt',
    'Tây Hồ': 'Tây Hồ, Phú Thượng', 'Nam Từ Liêm': 'Từ Liêm, Đại Mỗ, Tây Mỗ, Xuân Phương', 'Bắc Từ Liêm': 'Bắc Từ Liêm, Phú Diễn, Xuân Đỉnh, Đông Ngạc, Thượng Cát, Tây Tựu', 'Hà Đông': 'Kiến Hưng, Dương Nội, Yên Nghĩa', 'Long Biên': 'Bồ Đề, Việt Hưng, Phúc Lợi' },
  'da-nang': { 'Thanh Khê': 'Thanh Khê', 'Cẩm Lệ': 'Cẩm Lệ', 'Sơn Trà': 'An Hải', 'Liên Chiểu': 'Hòa Khánh', 'Hải Châu': 'Hòa Cường' },
  'binh-duong': { 'Thuận An': 'Lái Thiêu, Thuận Giao', 'Dĩ An': 'Tân Đông Hiệp', 'Thủ Dầu Một': 'Phú Lợi, Chánh Hiệp' },
  'dong-nai': { 'Biên Hòa': 'Trấn Biên, Trảng Dài, Hố Nai' },
  'bac-ninh': { 'TP Bắc Ninh': 'Kinh Bắc, Võ Cường, Vũ Ninh' }
};
// Chỉ nhận khi phường đứng riêng giữa hai dấu phẩy và địa chỉ có nhắc đúng tỉnh (Bình Dương nay thuộc TP.HCM)
function locateWard(addr) {
  const parts = fold(addr || '').split(/[,\-]/).map((x) => x.trim().replace(/^(phuong|xa|quan|huyen|p\.)\s*/, '')), f = fold(addr || '');
  const inProvince = (p) => REGION.some(([s, re]) => (s === p || (p === 'binh-duong' && s === 'tp-hcm')) && re.test(f));
  for (const [province, list] of Object.entries(WARDS)) if (inProvince(province)) for (const [district, names] of Object.entries(list)) {
    if (names.split(', ').some((n) => parts.includes(fold(n)))) return { province, district };
  }
  return null;
}
// Dòng "Địa điểm làm việc: ..." trong mô tả, dùng khi ô địa chỉ chỉ ghi tên tỉnh
const workLine = (desc) => (desc.match(/(?:địa điểm(?: làm việc)?|nơi làm việc|địa chỉ làm việc)\s*:\s*([^\n]{8,160})/i) || [])[1] || '';

/* ---------------- Phân loại ---------------- */
const TARGETS = [['kcn', /nha may|khu cong nghiep|\bkcn\b|xuong|kho hang|kho bai|\bkho\b|cong trinh|cang/], ['ngan-hang', /ngan hang|vietcombank|bidv|agribank|techcombank|vietinbank|atm/],
  ['truong-hoc', /truong hoc|truong mam non|truong tieu hoc|truong thcs|truong thpt|truong dai hoc|benh vien|phong kham/], ['su-kien', /su kien|trien lam|hoi cho/], ['ve-si', /\bve s[iy]\b|yeu nhan/],
  ['toa-nha', /chung cu|toa nha|van phong|cua hang|sieu thi|nha hang|khach san|quan nhau|\bkdc\b|khu dan cu|bai xe|giu xe|store|mart\b|shop/]];
const STRONG = /nha may|khu cong nghiep|\bkcn\b|ngan hang|benh vien|truong hoc|su kien|\bve s[iy]\b/;
// Ưu tiên tiêu đề; mô tả chỉ dùng khi có từ khoá rõ ràng (tránh "môi trường", "kho" trong câu mô tả)
const target = (title, desc) => (TARGETS.find(([, re]) => re.test(fold(title))) || (STRONG.test(fold(desc)) && TARGETS.find(([, re]) => re.test((fold(desc).match(STRONG) || [''])[0]))) || ['toa-nha'])[0];
const shift = (t) => { const f = fold(t); return /12 ?(tieng|h\b|gio)/.test(f) ? '12h' : /24 ?\/ ?24|truc 24|ca 24/.test(f) ? '24h' : /thoi vu|part ?time|ban thoi gian/.test(f.slice(0, 160)) ? 'gay' : /ca dem|truc dem/.test(f) ? 'dem' : /8 ?(tieng|h\b|gio)/.test(f) ? '8h' : ''; };
const housing = (t) => /bao o|ky tuc|cho o mien phi|ho tro cho o|bo tri cho o|nha o mien phi|o tai cho/.test(fold(t));
const meals = (t) => /bao an|com trua|suat an|bua an|ho tro an|an ca|bao com|tro cap com|phu cap com/.test(fold(t));
const r05 = (n) => Math.round(n * 2) / 2;
function salary(min, max, text) {
  let a = Number(min) || 0, b = Number(max) || 0;
  if (a > 1000) a /= 1e6; if (b > 1000) b /= 1e6;
  if (!a && !b) { // tìm trong chữ: "8 - 9 triệu", "8tr - 10tr", "12tr", "11.300.000"
    const f = fold(text).replace(/(\d)[.,](\d{3})[.,](\d{3})/g, (m, x, y) => String(Number(x + y) / 1000)).replace(/(\d),(\d)/g, '$1.$2');
    const m = f.match(/(\d+(?:\.\d+)?)\s*(?:tr(?:ieu)?)?\s*(?:-|den|toi|~)\s*(\d+(?:\.\d+)?)\s*(?:tr|trieu)/) || f.match(/(\d+(?:\.\d+)?)\s*(?:tr|trieu)/);
    if (m) { a = Number(m[1]); b = Number(m[2] || m[1]); }
    if (a > 1000) { a /= 1000; b /= 1000; }
  }
  if (!a && b) a = b; if (!b) b = a;
  if (!(a >= 3 && b <= 60 && b >= a)) return null;
  return [r05(a), r05(b)];
}
const phone = (t) => { const m = String(t).replace(/[.\s]/g, '').match(/(?:\+84|0)(3|5|7|8|9)\d{8}/); return m ? m[0].replace(/^\+84/, '0') : ''; };
const qtyOf = (n, t) => Number(n) > 0 ? Math.min(999, Number(n)) : (Number((fold(t).match(/tuyen\s+(\d{1,3})\s+(nv|nhan vien|bao ve|nam|nu)/) || [])[1]) || 1);
const ageOf = (t) => (oneLine(t).match(/(?:tuổi|độ tuổi)[^.;\n]{0,25}?\d{2}\s*(?:-|đến|tới)\s*\d{2}/i) || [''])[0].slice(0, 60);
const heightOf = (t) => (oneLine(t).match(/cao\s*(?:từ|trên|tối thiểu)?\s*1m\d{0,2}|cao\s*(?:từ|trên)?\s*1[.,]\d{1,2}\s*m/i) || [''])[0].slice(0, 60);

/* ---------------- Đọc trang chi tiết ---------------- */
function jsonLd(html) {
  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let d; try { d = JSON.parse(m[1].trim()); } catch { continue; }
    const list = Array.isArray(d) ? d : d['@graph'] || [d];
    const jp = list.find((x) => x && (x['@type'] === 'JobPosting' || (Array.isArray(x['@type']) && x['@type'].includes('JobPosting'))));
    if (jp) return jp;
  }
  return null;
}
function fromJobPosting(jp) {
  const loc = [].concat(jp.jobLocation || [])[0]?.address || {};
  const val = jp.baseSalary?.value || {};
  const unit = String(val.unitText || jp.baseSalary?.unitText || 'MONTH').toUpperCase();
  return {
    title: jp.title, desc: [jp.description, jp.jobBenefits, jp.qualifications, jp.experienceRequirements?.description].filter((x) => typeof x === 'string').join('\n'),
    company: jp.hiringOrganization?.name || jp.identifier?.name, address: [loc.streetAddress, loc.addressLocality].filter(Boolean).join(', '),
    region: [loc.addressRegion, loc.addressLocality].filter(Boolean).join(' '), salaryMin: unit === 'MONTH' ? val.minValue ?? val.value : 0, salaryMax: unit === 'MONTH' ? val.maxValue ?? val.value : 0,
    postedAt: jp.datePosted, deadline: jp.validThrough, qty: jp.totalJobOpenings,
    logo: typeof jp.hiringOrganization?.logo === 'string' ? jp.hiringOrganization.logo : jp.hiringOrganization?.logo?.url || ''
  };
}
function fromMuaban(html) {
  const m = html.match(/__NEXT_DATA__[^>]*>([\s\S]*?)<\/script>/); if (!m) return null;
  const c = JSON.parse(m[1])?.props?.pageProps?.classified; if (!c || String(c.is_expired) === 'True') return null;
  const orgStr = String(c.organization || '');
  const org = (orgStr.match(/'name':\s*'([^']+)'/) || [])[1] || '';
  const logo = (orgStr.match(/'logo':\s*'([^']+)'/) || [])[1] || '';
  return {
    title: c.title, desc: c.body, company: c.job_company_name || org, address: c.address || c.location, region: c.address_region || c.location,
    salaryMin: Number(c.job_min_salary) || 0, salaryMax: Number(c.job_max_salary) || Number(c.price) || 0, postedAt: c.publish_at, deadline: c.job_submission_expired || '', qty: 0, logo
  };
}

// JobOKO: dữ liệu JobPosting hay ghi địa chỉ trụ sở, nơi làm việc thật nằm ở ô "Nơi làm việc" / "Địa điểm làm việc" trên trang
function fromJoboko(html) {
  const jp = jsonLd(html); if (!jp) return null;
  const raw = fromJobPosting(jp);
  raw.desc = raw.desc.replace(/\[protected info\]/gi, ' ');
  const m = html.match(/job-work-places">\s*<ul>\s*<li>([\s\S]*?)<\/li>/) || html.match(/job-more-info">\s*Địa điểm làm việc\s*<br\s*\/?>([\s\S]*?)(?:<br|<\/div>)/);
  const place = m ? oneLine(m[1]) : '';
  if (place) {
    raw.region = place; // "TP.HCM:438 Quốc Lộ 13, Phường Bến Cát (Thị xã Bến Cát, Bình Dương cũ)": bỏ tên tỉnh ở đầu, mở ngoặc ra để đọc được quận/huyện cũ
    raw.address = place.replace(/^[^:,\d]{2,20}:\s*/, '').replace(/\s*\(([^()]*?)\s+cũ\)/g, ', $1').replace(/(thủ đức)\s*(\|\s*quận \d+\s*)+/gi, '$1');
  }
  return raw;
}

/* ---------------- Nguồn ---------------- */
// more: danh sách phụ [link, số trang], xem trước danh sách chính: tìm riêng tỉnh ít tin và từ khoá gần nghĩa.
// pages: số trang danh sách xem mỗi lượt (tin mới hay bị đẩy xuống trang 3-5). 123job.vn đã bỏ 28/12/2026: robots.txt cấm trang tìm kiếm và chặn máy quét.
const SOURCES = [
  { name: 'vieclam24h.vn', pages: 5, list: (p) => `https://vieclam24h.vn/viec-lam-an-ninh-bao-ve-o2.html${p > 1 ? '?page=' + p : ''}`,
    links: (h) => [...h.matchAll(/href="(\/[a-z0-9-]+\/[a-z0-9-]+id\d{9}\.html)[?"]/g)].map((m) => 'https://vieclam24h.vn' + m[1]), parse: (h) => { const jp = jsonLd(h); return jp && fromJobPosting(jp); } },
  { name: 'muaban.net', pages: 5, more: [['ha-noi', 3], ['da-nang', 2], ['dong-nai', 1], ['bac-ninh', 1], ['binh-duong', 3]].map(([p, n]) => ['https://muaban.net/viec-lam/an-ninh-bao-ve-' + p, n]), list: (p) => `https://muaban.net/viec-lam/an-ninh-bao-ve${p > 1 ? '?page=' + p : ''}`,
    links: (h) => [...h.matchAll(/href="((?:https:\/\/muaban\.net)?\/viec-lam\/an-ninh-bao-ve-[a-z0-9-]+\/[a-z0-9-]+-id\d+)"/g)].map((m) => (m[1].startsWith('http') ? m[1] : 'https://muaban.net' + m[1])), parse: fromMuaban },
  { name: 'careerlink.vn', list: (p) => `https://www.careerlink.vn/viec-lam/k/bao-ve${p > 1 ? '?page=' + p : ''}`,
    links: (h) => [...h.matchAll(/href="(\/tim-viec-lam\/[^"?#]+\/\d{6,})"/g)].map((m) => 'https://www.careerlink.vn' + m[1]), parse: (h) => { const jp = jsonLd(h); return jp && fromJobPosting(jp); } },
  // JobOKO: trang tìm kiếm lẫn nhiều nghề khác nên chỉ mở link có chữ bảo vệ / an ninh / vệ sĩ
  { name: 'joboko.com', pages: 5, more: ['bac-ninh', 'dong-nai', 'da-nang', 'ha-noi'].map((p) => ['https://vn.joboko.com/tim-viec-lam-bao-ve-tai-' + p, 1]).concat([['https://vn.joboko.com/tim-viec-lam-an-ninh', 1], ['https://vn.joboko.com/tim-viec-lam-ve-si', 1]]), list: (p) => `https://vn.joboko.com/tim-viec-lam-bao-ve${p > 1 ? '?p=' + p : ''}`,
    links: (h) => [...h.matchAll(/href="(\/viec-lam-[^"?#]*(?:bao-ve|an-ninh|security|ve-si)[^"?#]*xvi\d+)/g)].map((m) => 'https://vn.joboko.com' + m[1]), parse: fromJoboko },
  // Timviec365: chỉ tin ngày đăng gốc; ngày "Cập nhật" trên trang tự làm mới cho cả tin nhiều tháng trước nên không dùng
  { name: 'timviec365.vn', pages: 2, list: (p) => `https://timviec365.vn/viec-lam-bao-ve-c30v0${p > 1 ? '?page=' + p : ''}`,
    links: (h) => [...h.matchAll(/href="(?:https:\/\/timviec365\.vn)?(\/[^"?#]*(?:bao-ve|an-ninh|security|ve-si)[^"?#]*-p\d{5,}\.html)/g)].map((m) => 'https://timviec365.vn' + m[1]), parse: (h) => { const jp = jsonLd(h); return jp && fromJobPosting(jp); } }
];

// Tên người đăng phải là tổ chức (công ty, cửa hàng, trường...); tên cá nhân thì bỏ để không công khai tên người
export const isOrg = (name) => /(?<!\p{L})(?:c[oô]ng ty|\bcty\b|tnhh|\bcp\b|c[oổ] ph[aầ]n|t[aậ]p đo[aà]n|ng[aâ]n h[aà]ng|tr[uư][oờ]ng|b[eệ]nh vi[eệ]n|kh[aá]ch s[aạ]n|nh[aà] h[aà]ng|nh[aà] kh[aá]ch|h[oộ] kinh doanh|trung t[aâ]m|chi nh[aá]nh|si[eê]u th[iị]|x[uư][oở]ng|qu[aá]n|c[uử]a h[aà]ng|security|corp\p{L}*|group|\p{L}*bank|\bjsc\b|ltd|co\.|company|school|hotel|resort|bank|vi[eệ]n|b[aả]o v[eệ]|an ninh|v[eệ] s[iĩ]|đ[aạ]i l[yý]|showroom|spa|clinic)(?!\p{L})/iu.test(String(name));
const goodLogo = (u) => /^https?:\/\//.test(u || '') && !/default|no[-_]?logo|placeholder|avatar|noimage|no-image/i.test(u);

// Nhận ra cùng một tin ở nhiều trang. Tên công ty bỏ loại hình và chữ ngành ("Công ty TNHH", "CP DV Bảo vệ", "CPDV"...), không phân biệt dấu, hoa thường.
const words = (s) => slug(s).split('-').join(' ');
const coreName = (s) => words(s).replace(/\b(cong ty|cty|chi nhanh|trach nhiem huu han|tnhh|co phan|cp|mot thanh vien|1 thanh vien|mtv|1tv|dich vu|dv|dvbv|cpdv|bao ve|bv|thuong mai|tm)\b/g, ' ').replace(/\s+/g, ' ').trim() || words(s);
const districtKey = (d) => slug(String(d || '').replace(/\s*\(.*\)/, ''));
const phrases = (t) => { const w = words(t).split(' '); return new Set(w.slice(2).map((x, i) => `${w[i]} ${w[i + 1]} ${x}`)); };
function sameText(a, b) { // tỉ lệ cụm 3 chữ giống nhau, tính theo tin ngắn hơn; tin quá ngắn thì không kết luận
  const [s, l] = a.size < b.size ? [a, b] : [b, a];
  return s.size < 12 ? 0 : [...s].filter((x) => l.has(x)).length / s.size;
}
/** Bộ nhớ các tin đã có. find(tin): tin trùng đã có (hoặc undefined); add(tin). Tin: { company, title, district, province, desc | descr }. */
export function dupIndex(jobs = []) {
  const groups = new Map();
  const info = (j) => ({ job: j, title: slug(j.title), district: districtKey(j.district), text: null });
  const text = (x) => (x.text ||= phrases(x.job.descr ?? x.job.desc ?? ''));
  const group = (j) => { const k = coreName(j.company) + '|' + j.province; if (!groups.has(k)) groups.set(k, []); return groups.get(k); };
  const same = (a, b) => {
    const title = a.title === b.title;
    if (a.district === b.district) return title || sameText(text(a), text(b)) >= 0.8;
    if (!title) return false;
    // Khác quận: tiêu đề chung chung ("Tuyển nhân viên bảo vệ") có thể là nhiều chỗ làm khác nhau, nên nội dung phải gần y hệt
    return sameText(text(a), text(b)) >= (a.title.split('-').length >= 8 ? 0.5 : 0.85);
  };
  const add = (j) => { group(j).push(info(j)); };
  jobs.forEach(add);
  return { add, find: (j) => { const x = info(j); return group(j).find((y) => same(x, y))?.job; } };
}

/* ---------------- Chuẩn hoá 1 tin ---------------- */
export function normalize(raw, url, source) {
  const title = titleCase(oneLine(raw.title)).slice(0, 150);
  const desc = clean(raw.desc).slice(0, 3000);
  const company = titleCase(oneLine(raw.company)).slice(0, 150);
  const all = `${title}\n${raw.address || ''}\n${desc}`;
  if (!title || !isSecurityJob(title)) return { skip: 'Không phải tin bảo vệ' };
  if (!company) return { skip: 'Thiếu tên công ty' };
  if (!isOrg(company)) return { skip: 'Người đăng là cá nhân' };
  // Tiêu đề ghi rõ quận/huyện thì theo tiêu đề (ô địa chỉ có khi là trụ sở công ty)
  const byTitle = locate(title, '');
  let where = (byTitle?.district && byTitle) || locate(`${title} ${raw.address || ''}`, raw.region) || locate(all, raw.region);
  if (!where || !PROVINCES.some((p) => p.slug === where.province)) return { skip: 'Ngoài 6 tỉnh của website' };
  // TP.HCM: "Quận 11", "Q.11", "Q11" trong tiêu đề được ưu tiên (kể cả quận chưa có trên website)
  const qn = where.province === 'tp-hcm' && fold(title).match(/(?:^|[^a-z])(?:quan|q\.?)\s*(\d{1,2})(?![\d,])/);
  if (qn && Number(qn[1]) >= 1 && Number(qn[1]) <= 12 && !/,\s*q/i.test(title)) { const q = 'Quận ' + Number(qn[1]); where.district = PROVINCES[0].districts.concat(...PROVINCES.map((x) => x.districts)).find((d) => d === q || d.startsWith(q + ' (')) || q; }
  where.district ||= districtFromAddress(raw.address);
  if (!where.district) {
    const line = workLine(desc), byLine = line && locate(line, '');
    where = locateWard(`${raw.address || ''}, ${raw.region || ''}`) || (byLine?.district ? byLine : null) || locateWard(line) || where;
  }
  if (!where.district) return { skip: 'Không rõ quận/huyện' };
  const pay = salary(raw.salaryMin, raw.salaryMax, `${title}\n${desc}`);
  if (!pay) return { skip: 'Không có mức lương rõ ràng' };
  const deadline = raw.deadline ? String(raw.deadline).slice(0, 10) : '';
  if (deadline && deadline < today) return { skip: 'Tin gốc đã hết hạn' };
  return {
    province: where.province, district: where.district, address: oneLine(raw.address).slice(0, 200),
    company, companyPhone: phone(desc), title, target: target(title, desc), shift: shift(`${title} ${desc}`), qty: qtyOf(raw.qty, title),
    salaryMin: pay[0], salaryMax: pay[1], housing: housing(all), meals: meals(all), age: ageOf(desc), height: heightOf(desc), desc,
    postedAt: raw.postedAt ? String(raw.postedAt).slice(0, 10) : today, deadline, sourceName: source, sourceUrl: url,
    companyLogo: goodLogo(raw.logo) ? raw.logo : ''
  };
}

/* ---------------- Chạy một lượt ---------------- */
// seen: { url: 'YYYY-MM-DD' } các link đã xử lý (khỏi tải lại trong 30 ngày). Trả về tin đã chuẩn hoá + thống kê.
export async function crawl({ provinces, seen = {}, pages = 0, max = 40, only = null, log = () => {} }) {
  PROVINCES = provinces; today = vnDay(); last = 0;
  const items = [], known = dupIndex(), stats = {};
  for (const src of SOURCES) {
    if (only && !only.some((o) => src.name.startsWith(o))) continue;
    const st = (stats[src.name] = { links: 0, ok: 0, skip: {} });
    const bump = (r) => (st.skip[r] = (st.skip[r] || 0) + 1);
    const urls = new Set();
    retries = 6;
    const param = src.name === 'joboko.com' ? '?p=' : '?page=';
    const lists = (src.more || []).map(([u, n]) => [(p) => u + (p > 1 ? param + p : ''), n]).concat([[src.list, pages || src.pages || 2]]);
    for (const [link, count] of lists) for (let p = 1; p <= count; p++) {
      try {
        const found = src.links(await get(link(p)));
        found.forEach((u) => urls.add(u.split('#')[0]));
        if (!found.length) break; // hết trang
      } catch (e) { st.error = `Trang danh sách ${link(p)}: ${e.message}`; if (!isTemporary(e)) break; } // lỗi tạm thời: vẫn xem trang sau; bị từ chối: bỏ danh sách này, xem các danh sách còn lại
    }
    st.links = urls.size;
    let n = 0;
    for (const url of urls) {
      if (n >= max) break;
      if (seen[url]) { bump('Đã xử lý hôm trước'); continue; }
      n++;
      let res;
      try { const raw = src.parse(await get(url)); res = raw ? normalize(raw, url, src.name) : { skip: 'Không đọc được nội dung tin' }; }
      catch (e) { res = { skip: 'Lỗi tải: ' + e.message }; }
      if (!res.skip?.startsWith('Lỗi tải')) seen[url] = today;
      if (res.skip) { bump(res.skip); continue; }
      if (known.find(res)) { bump('Trùng tin ở nguồn khác'); continue; }
      known.add(res); items.push(res); st.ok++;
      log(`  + [${src.name}] ${res.title.slice(0, 70)} | ${res.salaryMin}-${res.salaryMax} tr | ${res.district}, ${res.province}`);
    }
  }
  const cut = vnDay(Date.now() - 30 * 864e5);
  for (const [u, d] of Object.entries(seen)) if (d < cut) delete seen[u];
  return { items, stats, seen };
}

// Lấy logo công ty từ trang tin gốc (để bổ sung logo cho công ty đã nhập trước đây)
export function logoFromPage(html, url) {
  const src = SOURCES.find((x) => url.includes(x.name.replace(/^www\./, '')));
  const raw = src ? src.parse(html) : null;
  return raw && goodLogo(raw.logo) ? raw.logo : '';
}

export const statsText = (stats) => Object.entries(stats).map(([k, s]) => `${k}: ${s.links} link, lấy được ${s.ok} tin` + Object.entries(s.skip).map(([r, c]) => `; ${r}: ${c}`).join('') + (s.error ? `; LỖI ${s.error}` : '')).join('\n');
