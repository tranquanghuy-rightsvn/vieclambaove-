import { V, $, $$, esc, icon, url, mono, activeJobs, crumbs } from '../core.js';

// Danh sách tất cả nhà tuyển dụng (trang /cong-ty, link ở chân trang)
export const companyList = () => {
  const jobs = activeJobs();
  return V.companies.map((c) => ({ c, n: jobs.filter((j) => j.company === c.id).length }))
    .sort((a, b) => b.c.verified - a.c.verified || b.n - a.n || a.c.name.localeCompare(b.c.name, 'vi'));
};
// Mục "Công ty bảo vệ tuyển dụng tiêu biểu": vị trí đã mua đứng cố định, vị trí trống lấy ngẫu nhiên.
// Lúc dựng trang tĩnh giữ thứ tự cố định để mỗi lần dựng không đổi file.
const inBuild = !!globalThis.process?.versions?.node;
export function topCompanies(size) {
  const all = companyList();
  const paid = new Map((V.spots || []).filter((s) => (s.place || 'top') === 'top' && s.endsAt > Date.now()).map((s) => [s.pos, all.find((x) => x.c.id === s.company)]).filter((x) => x[1]));
  const held = new Set([...paid.values()]);
  const rand = (list) => (inBuild ? list : list.map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]));
  const free = all.filter((x) => !held.has(x));
  const pool = [...rand(free.filter((x) => x.n)), ...rand(free.filter((x) => !x.n))]; // công ty đang có tin tuyển được lấy trước
  const out = [];
  for (let pos = 1; pos <= size; pos++) {
    const p = paid.get(pos);
    if (p) out.push({ ...p, ad: true });
    else if (pool.length) out.push(pool.shift());
  }
  return out;
}
export const coBox = ({ c, n, ad }) => `<a class="cobox" href="${url.company(c)}" data-name="${esc(c.name.toLowerCase())}">
        ${ad ? '<i class="co-ad">Quảng cáo</i>' : ''}${mono(c, 'mono-l')}
        <b>${esc(c.name)}</b>
        <span>${c.verified ? `<i class="vtick">${icon('check')}</i>` : ''}${n} việc đang tuyển</span>
      </a>`;

export default function () {
  const list = companyList();
  const html = `<div class="wrap" style="padding-top:20px">
    ${crumbs([['Trang chủ', '/'], ['Nhà tuyển dụng', null]])}
    <h1 class="page-h">Công ty bảo vệ, dịch vụ bảo vệ đang tuyển dụng</h1>
    <section class="panel-box">
      <div class="pb-head"><label class="field" style="max-width:360px;width:100%;margin:0"><span class="sr">Tìm công ty</span><input class="input" id="coQ" placeholder="Tìm tên công ty…"></label><span class="mute">${list.length} công ty</span></div>
      <div class="cogrid" id="coAll">${list.map(coBox).join('')}</div>
      <p class="mute" id="coNone" hidden>Không tìm thấy công ty phù hợp.</p>
    </section>
  </div>`;
  const mount = (root) => $('#coQ', root).addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase();
    let shown = 0;
    $$('#coAll .cobox', root).forEach((a) => { const ok = !q || a.dataset.name.includes(q); a.hidden = !ok; shown += ok; });
    $('#coNone', root).hidden = shown > 0;
  });
  return { nav: '', html, mount, title: 'Công ty bảo vệ, dịch vụ bảo vệ đang tuyển dụng', desc: `Danh sách ${list.length} công ty bảo vệ, công ty dịch vụ bảo vệ đang tuyển nhân viên bảo vệ trên Việc Làm Bảo Vệ.` };
}
