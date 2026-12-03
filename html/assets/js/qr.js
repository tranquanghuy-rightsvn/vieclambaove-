// Mã QR chuyển khoản (chuẩn VietQR), vẽ ngay trên trình duyệt, không gửi thông tin ra dịch vụ ngoài
const ECC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26]; // mức M, phiên bản 1-10
const BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
const rawBits = (v) => { let n = (16 * v + 128) * v + 64; if (v >= 2) { const a = Math.floor(v / 7) + 2; n -= (25 * a - 10) * a - 55; if (v >= 7) n -= 36; } return n; };
const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; } return z; };
function divisor(deg) {
  const r = Array(deg).fill(0); r[deg - 1] = 1;
  let root = 1;
  for (let i = 0; i < deg; i++) { for (let j = 0; j < deg; j++) { r[j] = mul(r[j], root); if (j + 1 < deg) r[j] ^= r[j + 1]; } root = mul(root, 2); }
  return r;
}
function remainder(data, div) {
  const r = Array(div.length).fill(0);
  for (const b of data) { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= mul(c, f); }); }
  return r;
}

export function qrMatrix(text) {
  const bytes = [...new TextEncoder().encode(text)];
  let v = 1, cap;
  for (; v <= 10; v++) { cap = Math.floor(rawBits(v) / 8) - ECC[v] * BLOCKS[v]; if (4 + (v < 10 ? 8 : 16) + bytes.length * 8 <= cap * 8) break; }
  if (v > 10) throw new Error('Nội dung QR quá dài');
  const bits = [];
  const put = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
  put(4, 4); put(bytes.length, v < 10 ? 8 : 16); bytes.forEach((b) => put(b, 8));
  put(0, Math.min(4, cap * 8 - bits.length)); put(0, (8 - bits.length % 8) % 8);
  for (let p = 0xec; bits.length < cap * 8; p ^= 0xec ^ 0x11) put(p, 8);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  // Chia khối + sửa lỗi + xen kẽ
  const nb = BLOCKS[v], raw = Math.floor(rawBits(v) / 8), short = nb - raw % nb, len = Math.floor(raw / nb), div = divisor(ECC[v]);
  const blocks = [];
  for (let i = 0, k = 0; i < nb; i++) { const d = data.slice(k, k + len - ECC[v] + (i < short ? 0 : 1)); k += d.length; const e = remainder(d, div); if (i < short) d.push(null); blocks.push([...d, ...e]); }
  const code = [];
  for (let i = 0; i < blocks[0].length; i++) for (const b of blocks) if (b[i] !== null) code.push(b[i]);

  const size = v * 4 + 17;
  const m = Array.from({ length: size }, () => Array(size).fill(false)), fn = Array.from({ length: size }, () => Array(size).fill(false));
  const set = (x, y, on) => { if (x >= 0 && y >= 0 && x < size && y < size) { m[y][x] = !!on; fn[y][x] = true; } };
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const d = Math.max(Math.abs(dx), Math.abs(dy)); set(cx + dx, cy + dy, d !== 2 && d !== 4); }
  const al = [];
  if (v > 1) { const n = Math.floor(v / 7) + 2, step = Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2; al.push(6); for (let i = 0, p = size - 7; i < n - 1; i++, p -= step) al.splice(1, 0, p); }
  al.forEach((x, i) => al.forEach((y, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === al.length - 1) || (i === al.length - 1 && j === 0)) return;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }));
  // Thông tin định dạng: mức M, mặt nạ 0
  let rem = 0; // dữ liệu 5 bit = 00 (M) + 000
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  const f = ((0 << 10) | rem) ^ 0x5412, bit = (i) => (f >>> i) & 1;
  for (let i = 0; i <= 5; i++) set(8, i, bit(i));
  set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
  for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
  for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
  set(8, size - 8, true);
  if (v >= 7) {
    let r = v;
    for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
    const b = (v << 12) | r;
    for (let i = 0; i < 18; i++) { const a = size - 11 + i % 3, c = Math.floor(i / 3); set(a, c, (b >>> i) & 1); set(c, a, (b >>> i) & 1); }
  }
  let i = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let k = 0; k < size; k++) for (let j = 0; j < 2; j++) {
      const x = right - j, y = ((right + 1) & 2) === 0 ? size - 1 - k : k;
      if (fn[y][x]) continue;
      const on = i < code.length * 8 ? (code[i >>> 3] >>> (7 - (i & 7))) & 1 : 0;
      i++;
      m[y][x] = !!(on ^ ((x + y) % 2 === 0 ? 1 : 0));
    }
  }
  return m;
}
export function qrSvg(text) {
  const m = qrMatrix(text), n = m.length;
  return `<svg class="ad-qr" viewBox="-4 -4 ${n + 8} ${n + 8}" shape-rendering="crispEdges" role="img" aria-label="Mã QR chuyển khoản"><rect x="-4" y="-4" width="${n + 8}" height="${n + 8}" fill="#fff"/><path d="${m.map((r, y) => r.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : '')).join('')).join('')}" fill="#000"/></svg>`;
}
const tlv = (id, v) => id + String(v.length).padStart(2, '0') + v;
export function vietQr({ bin, account, amount, memo }) {
  const s = tlv('00', '01') + tlv('01', '12') + tlv('38', tlv('00', 'A000000727') + tlv('01', tlv('00', bin) + tlv('01', account)) + tlv('02', 'QRIBFTTA')) + tlv('53', '704') + tlv('54', String(amount)) + tlv('58', 'VN') + tlv('62', tlv('08', memo)) + '6304';
  let c = 0xffff;
  for (const ch of s) { c ^= ch.charCodeAt(0) << 8; for (let i = 0; i < 8; i++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff; }
  return s + c.toString(16).toUpperCase().padStart(4, '0');
}
