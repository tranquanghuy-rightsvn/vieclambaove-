# GAS.md - Trang quản trị vieclambaove (Google Apps Script)

Nguồn quyết định CHỐT cho mọi code trong `gas/`. Đọc toàn bộ trước khi sửa `gas/*`.
Theo playbook `free-cms-static-site-pipeline`, mẫu gốc: xevip. Khác playbook ở 1 điểm lớn
(chốt với chủ dự án ngày 22/11/2026): **dữ liệu KHÔNG nằm trong Google Sheet/GitHub** mà nằm
trong Cloudflare D1 của Worker, vì website có tài khoản người dùng cuối (ứng viên, nhà tuyển
dụng). GAS chỉ là giao diện quản trị, gọi API quản trị của Worker bằng khoá bí mật.

```
Trình duyệt quản trị ──google.script.run──► GAS (Code.js) ──UrlFetchApp + Bearer ADMIN_API_KEY──► Worker /api/admin/* ──► D1 / R2
                                              │
                                              ├── Google Sheet "vieclambaove Admin": CHỈ danh sách quản trị viên (Users)
                                              └── Trigger hằng ngày 0h: dailyExpire() → Worker /api/admin/expire

Xuất bản (chốt 22/11/2026, "Triển khai thực tế"): mọi thay đổi nội dung công khai → Worker xuất bản NGAY
(không cron Cloudflare): 1 commit Git Data API gồm data/site.json + ảnh mới vào html/images/ (+ xoá ảnh
không còn dùng) → GitHub Actions (token sẵn của GitHub, KHÔNG secret Cloudflare) chạy scripts/build.mjs,
commit html/ → Cloudflare Workers Builds nối thẳng repo, deploy html/ + Worker.
```

## 0. Phạm vi (Phase 1, không làm rộng hơn)

Duyệt tin · Báo cáo vi phạm · Tin tức (bài viết) · Video YouTube · Công ty (xác thực/khoá) · Người dùng website
(khoá/mở) · Danh mục + chế độ duyệt · Quản trị viên. Không có: blog AI, gói/thanh toán,
AdSense, danh sách đen, email báo việc mới.

## I. Đăng nhập

1. OTP gửi qua email → xác nhận → vào admin. Không mật khẩu, không dựa session Google.
2. Chỉ email có trong Sheet `Users` mới xin được OTP.
3. Chủ script (người deploy) LUÔN là `root`, không lưu trong Sheet, không hiện trong UI.
4. Phân quyền 3 cấp `root > admin > moderator` (chốt 22/11/2026):
   | Chức năng | moderator (Kiểm duyệt) | admin | root |
   |---|---|---|---|
   | Tổng quan (kèm trạng thái xuất bản, nút Xuất bản ngay), Duyệt tin, Báo cáo vi phạm, Tin tức, Video | ✔ | ✔ | ✔ |
   | Công ty (xác thực, khoá), Người dùng website (khoá/mở) | | ✔ | ✔ |
   | Danh mục + chế độ duyệt tin | | ✔ | ✔ |
   | Quản trị viên: thêm/xoá moderator | | ✔ | ✔ |
   | Quản trị viên: thêm/xoá admin | | | ✔ |
   Không ai tự sửa/xoá chính mình. Dòng `root` không quản lý qua UI.
5. OTP sống 10 phút, cooldown 60 giây, tối đa 5 lần nhập sai. Token sống 30 ngày, lưu
   localStorage (`vlbv_admin_token`), thu hồi thật khi Đăng xuất.
6. Server (Code.js) tự `requireRole_` ở MỌI hàm. Ẩn menu chỉ để gọn giao diện.

## II. Duyệt tin

- Danh sách theo trạng thái: `pending` (mặc định), `live`, `rejected`, `removed`, `expired`, `all`; ô tìm theo tiêu đề/công ty.
- Hiển thị cờ rủi ro (quy tắc, không AI) và số báo cáo đang mở.
- Thao tác: Duyệt (`pending` → `live`, hạn tính từ lúc duyệt theo số tuần NTD chọn), Từ chối
  (bắt nhập lý do, NTD thấy lý do), Gỡ (tin đang hiển thị → `removed`).
- Chế độ duyệt (`approve_mode`): `auto` (mặc định ban đầu) = tin không có cờ lên ngay; `manual` = mọi tin chờ duyệt.
- KHÔNG cho người dùng đưa link: tiêu đề, mô tả, địa chỉ, yêu cầu của tin, tên/giới thiệu công ty chứa
  đường link (http, www, tên miền, zalo.me, bit.ly…) bị từ chối ngay khi lưu (email và số điện thoại vẫn được).
- Ảnh: mỗi tin tối đa 3 ảnh đại diện; công ty có 1 logo. NTD tải lên (nén phía trình duyệt, cạnh dài ≤1200px,
  JPEG), lưu tạm R2 `img/…`; khi tin lên website ảnh được chép sang `html/images/jobs|companies/…` trên GitHub.
  Ảnh riêng 1-1 theo tin/công ty (tên `jobs/<id>-<băm>.jpg`, `companies/<id>-<băm>.jpg`) nên xoá kèm an toàn
  khi tin hết hạn/bị gỡ. Giấy tờ xác thực KHÔNG BAO GIỜ lên GitHub (chỉ ở R2 `verify/…`).
- Tin hết hạn: GAS trigger hằng ngày lúc 0h gọi Worker chuyển `expired` → xuất bản → trang + ảnh bị xoá.
  Trong ngày, trình duyệt tự ẩn tin quá hạn khỏi danh sách (dữ liệu trực tiếp).

## III. Báo cáo vi phạm

- Gom theo tin, hiện số lần, các lý do, ghi chú. Tin bị ≥3 người báo cáo đã tự ẩn (về `pending`).
- Gỡ tin (kèm lý do) hoặc Bỏ qua (tin đang tự ẩn vì báo cáo được hiển thị lại nếu còn hạn).

## IV. Video YouTube

- Field: Link YouTube (bắt buộc; nhận watch?v=, youtu.be, shorts, embed hoặc mã 11 ký tự),
  Tiêu đề (bắt buộc), Mô tả (tuỳ chọn), Hiển thị (bật/tắt).
- Slug tự sinh từ tiêu đề lúc tạo, BẤT BIẾN (URL `/video/<slug>`).
- Xoá có bước xác nhận.
- Chuyên mục (28/12/2026): Cẩm nang nghề nghiệp, Sức khoẻ đời sống, Quảng cáo doanh nghiệp (tên cũ: Tin tức doanh nghiệp; chỉ đổi ở Video, mục Tin tức vẫn là Tin tức doanh nghiệp). Đổi ở `assets/js/structure.js` thì sửa cả ô chọn trong `gas/app.html`.
- Soạn bài dưới video (30/12/2026): dùng CHUNG khối soạn thảo với Tin tức (`#content-block`, `mountEditor_()` chuyển khối vào form đang mở,
  `EDIT_CTX` = post | video): dán / nhập Word, chèn ảnh, HTML, Smart content, chấm SEO. Nội dung là HTML (`videos.content` bắt đầu bằng thẻ),
  bài cũ dạng văn bản tự đổi sang HTML khi mở form. Xuất bản ra `assets/content/video/<slug>.html`.
- Từ khoá video lưu ở `videos.kw` (migration 0029), báo trùng xét chung cả bài tin tức và video.
- Link nội bộ: nút "AI gắn link nội bộ" (cả Tin tức), video chưa có link nào thì tự gắn lúc bấm Lưu. AI chỉ chọn cụm từ có sẵn,
  máy chèn link (`/posts/smart/links`, `insertLinks` trong `worker/smart.js`) nên không đổi chữ; AI lỗi thì vẫn lưu bài.
- Video tự động (28/12/2026, tab Bài viết tự động, loại Video): quản trị dán link YouTube (mỗi dòng 1 link), Worker lấy tiêu đề
  video qua oEmbed, theo lịch 3h sáng AI viết bài theo tiêu đề rồi đăng. Đã bỏ cách nhập tiêu đề để AI tự tìm video (migration 0025).

## IV-b. Tin tức (bài viết) - thêm 24/11/2026

- Lưu ở D1 bảng `posts` (migration 0006, đã nạp sẵn 6 bài cũ). Quyền: moderator trở lên.
- Field: Tiêu đề, Đường dẫn (tự sinh từ tiêu đề, sửa được lúc tạo, BẤT BIẾN sau khi lưu - URL
  `/tin-tuc/<slug>`), Chủ đề (gõ tự do, gợi ý từ chủ đề đã có), Ngày đăng, Mô tả ngắn (bắt buộc,
  dùng làm mô tả Google), Ảnh đại diện (không bắt buộc), Nội dung, Hiển thị (bật/tắt). Xoá có xác nhận.
- Soạn nội dung: TinyMCE 6.8.5 TỰ HOST tại `assets/vendor/tinymce` của website (không CDN), nút
  "Chèn ảnh" nhanh (mở thẳng hộp chọn file, nén ≤1600px JPEG, chèn kèm chú thích; alt = chú thích
  hoặc tiêu đề). Có chế độ HTML: bài chứa svg/details/summary/style... TỰ mở ở chế độ HTML vì
  TinyMCE làm mất các phần này; chuyển sang Soạn thảo phải xác nhận.
- Ảnh bài viết: R2 `img/posts/<slug>-<băm>.jpg`, Worker phục vụ ngay `/images/posts/...`; khi xuất
  bản chép sang `html/images/posts/` (chỉ ảnh đang dùng ở bài hiển thị).
- Xuất bản: `data/site.json` có mảng `posts` (không kèm nội dung); nội dung mỗi bài hiển thị được
  commit thành `assets/content/tin-tuc/<slug>.html` (bài ẩn/xoá thì xoá file). Worker trả nội dung
  mới nhất từ D1 cho `/assets/content/tin-tuc/*` và trả khung trang cho bài mới chưa kịp build.
- Worker lọc nội dung khi lưu: bỏ script/iframe/form, thuộc tính on..., link javascript:.
- Link trong bài nên trỏ tới trang việc làm (khu vực, "Tìm kiếm nhiều"), không trỏ sang bài tin tức khác.

## IV-d2. Ảnh đại diện bài viết: mỗi bài 1 ảnh riêng - thêm 21/12/2026

- Ảnh đã làm ảnh đại diện của 1 bài thì không dùng làm ảnh đại diện bài khác. Lưu bài trong quản trị mà đổi sang ảnh
  đang là ảnh đại diện bài khác: Worker báo lỗi (bài cũ lỡ trùng vẫn sửa nội dung được, chỉ chặn khi đổi ảnh).
- Bài tự động (worker/auto-post.js, bước "3. chọn ảnh đại diện riêng"): Claude tra web tìm ảnh thật trên Pexels hợp
  bài (COVER_PROMPT), hệ thống tải bản 1200x750, bỏ mã ảnh đã dùng → R2 `img/posts/<slug>-px<mã>.jpg`. Không có ảnh
  hợp thì Workers AI (flux-1-schnell) vẽ ảnh mới `<slug>-ai<băm>.jpg`. Không được cả 2 thì vẫn đăng bài, ảnh trống.
  Trước đây lấy ảnh cố định theo chuyên mục nên bài cùng chuyên mục trùng ảnh.
- Nút "Đổi ảnh đại diện trùng" (tab Bài viết tự động) và mỗi lần chạy bài tự động: bài tự động có ảnh trống, ảnh
  chuyên mục kiểu cũ hoặc trùng bài khác được tìm ảnh mới (chạy nền, xuất bản luôn).

## IV-e. Chấm điểm SEO kiểu Rank Math cho Tin tức và Video - thêm 21/12/2026

Dùng lại bộ chấm điểm của adzo.vn (`adzo/gas/rank-math-seo-js.html`), file `gas/rank-math-seo-js.html`
(nạp SAU `js.html` trong `index.html`, có trong mã băm `clientBuild_()`). Chỉ HTML/CSS/JS chạy trên
trình duyệt: không gọi server, không đổi D1/Worker, KHÔNG chặn việc Lưu.

- Form bài viết và form video mỗi form có ô "Từ khoá chính", bộ đếm dưới Tiêu đề / Mô tả / Nội dung,
  nút nổi "Điểm SEO" góc phải → panel: vòng điểm 0-100, 4 ô thống kê, tiêu chí chia 4 nhóm (✓ đạt /
  ! một phần / ✕ chưa đạt / – không áp dụng, kèm số liệu và gợi ý). Phần hiển thị tìm theo
  `[data-seo]` TRONG `#post-form` / `#video-form`.
- Ô từ khoá: cụm đầu là từ khoá chính, các cụm sau dấu phẩy là từ khoá phụ. Bài viết (28/12/2026): lưu ở
  `posts.kw` (migration 0026), không hiện trên website; bài Smart content bắt buộc có, gửi kèm cho AI; từ khoá chính trùng bài
  khác thì cảnh báo ở form, danh sách, bảng điểm và lúc Lưu (vẫn cho lưu). Bài tự động: AI tự chọn, được đưa danh sách đã dùng để tránh.
  Video: lưu ở `videos.kw` (migration 0029), localStorage chỉ là bản nháp.
- Điểm có trọng số (nhóm Bắt buộc 4-10, nhóm khác 2-6), chia tổng trọng số tiêu chí áp dụng được;
  ≥ 80 Tốt · 50-79 Khá · < 50 Cần cải thiện. Tiêu đề trang tính cả " | Việc Làm Bảo Vệ"
  (`layout.docTitle`) 40-65 ký tự, mô tả 120-160, mật độ từ khoá 0,5-2,5%, ≥ 2 tiêu đề mục.
  Bài viết: 800-2.000 từ, ~1 ảnh/400 từ, ≥ 2 liên kết nội bộ, có nguồn ngoài. Video: 300-1.500 từ
  nội dung dưới video (đổi "## "/"- " sang HTML giống `prose()` ở `pages/video.js`), mô tả trống thì
  chấm theo 160 ký tự đầu nội dung như website; không có tiêu chí ảnh/liên kết (nội dung video không
  nhận HTML).

## IV-f. Nhập Word + Smart content ở Tin tức - thêm 25/12/2026

- Nhập Word (`gas/word-paste-js.html`): nút "Nhập file Word (.docx)", kéo thả file, hoặc dán thẳng từ Word / Google Docs. Bỏ
  font, màu của Word; giữ tiêu đề (kể cả đoạn in đậm cỡ lớn không dùng kiểu Heading), danh sách, bảng, đậm, nghiêng, link, ảnh
  kèm chú thích. Khối Meta Title / Meta Description / Từ khoá đầu file điền vào ô còn trống, không để trong bài.
  Ảnh khi dán lấy từ RTF của clipboard; thiếu ảnh thì báo và nhắc dùng nút nhập file (luôn đủ ảnh, trừ hình vẽ EMF/WMF).
- Smart content (`gas/smart-content-js.html`, `worker/smart.js`, theo cách làm của adzo): AI dàn bài bằng các khối tv- có sẵn,
  giữ chữ, ảnh, link; thiếu ảnh hoặc hụt quá 20% chữ thì coi là lỗi. Chạy nền (workflow AutoPostFlow), CHỈ lên website khi bấm Lưu.
  `posts.content` = bản hiện trên website, `posts.origin` = bản gốc; "Bỏ Smart content" + Lưu là quay về bản gốc.
  Sửa bằng góp ý (bôi đen đoạn cần sửa) hoặc sửa mã HTML; các bản AI đã làm lưu ở `smart_runs`, dùng lại được.
  Bài AI viết tự động / bài cũ có khối tv- không có bản gốc: chỉ sửa bằng góp ý hoặc mã HTML.
  Dùng chung khoá Claude và hướng dẫn smart content ở tab Bài viết tự động.
- Chi phí AI tính THEO TỪNG BÀI (khách chốt, không theo tháng): cột "Chi phí AI" ở danh sách = tiền AI viết bài (auto_topics) +
  tiền Smart content (smart_runs, gồm cả lần lỗi). Lượt của bài chưa lưu / đã xoá ghi riêng ở dòng tổng.

## IV-c. Quảng cáo công ty bảo vệ, link kết nối - thêm 03/12/2026 (khách yêu cầu, sửa lần 3)

- Quảng cáo: bảng `partners`, quyền admin. `slots` = JSON {vị trí: thứ tự}; xếp bằng ↑ ↓ theo từng vị trí. Danh sách vị trí
  phải khớp ở `worker/publish.js` (SLOTS) và `gas/js.html`. Mọi quảng cáo luôn có ở `/quang-cao-cong-ty-bao-ve`.
- Link "Kết nối với chúng tôi" ở chân trang: kv `social`, sửa trong Danh mục & cấu hình.
- Ca làm mã `gay` nay mang tên "Thời vụ" (giữ mã vì tin cũ đang dùng).

## IV-d. Nạp tiền và vị trí "Công ty bảo vệ tuyển dụng tiêu biểu" - thêm 04/12/2026
- Top 1: 100.000đ/ngày, mỗi bậc dưới giảm 10.000đ, đến Top 10: 10.000đ (`assets/js/ads-data.js`). Vị trí trống: công ty ngẫu nhiên, miễn phí.
- Công ty chỉ mua được vị trí trống, mỗi lúc giữ 1 vị trí, tối đa 30 ngày/lần, không hoàn tiền.
- Nạp tiền: công ty tạo lệnh, chuyển khoản theo mã nội dung, quản trị (admin) đối chiếu rồi xác nhận số tiền đã nhận. Chưa tự động đối soát.
- Tài khoản nhận tiền: quản trị nhập (kv `bank`). Chưa nhập thì chưa nạp được.
- Menu "Quảng cáo" (thêm lại 28/12/2026, ai cũng xem được) mở trang giới thiệu các gói `/quang-cao-cong-ty-bao-ve`. Khối quảng cáo thủ công (IV-c) chỉ còn ở trang Tin tức và Video.

## V. Công ty, Người dùng website

- Công ty: lọc chờ xác thực lên đầu; xem giấy tờ qua link ký 15 phút; Xác thực / Từ chối (lý
  do) / Khoá / Mở khoá. Khoá công ty = khoá mọi tài khoản NTD thuộc công ty, tin bị ẩn.
- Người dùng website: lọc theo vai trò, tìm theo tên/SĐT/email; Khoá / Mở khoá.

## VI. Danh mục

- Tỉnh/thành (mã, tên, tên ngắn, danh sách quận/huyện cách nhau dấu phẩy), Loại mục tiêu (mã,
  tên, icon), Ca làm (mã, tên). Mã tự sinh từ tên nếu để trống. KHÔNG đổi mã của mục đã có tin
  (URL khu vực và tin cũ dùng mã này).

## VII. UX

- Modal XÁC NHẬN (Huỷ/Đồng ý) và modal THÔNG BÁO (Đóng) riêng, không alert()/confirm().
- Mọi nút async: `withLoading` (disable + spinner).
- Sau thao tác thành công: danh sách tự cập nhật, không F5.
- Chuyển tab chỉ ẩn/hiện; dữ liệu tab tải khi mở tab, hiện ngay bản đã lưu trong localStorage.
- Boot 1 lượt; lần sau hiện từ cache rồi làm mới ngầm (stale-while-revalidate).
- Key localStorage (trừ token) mang hậu tố `CLIENT_BUILD` do server băm từ app.html + js.html.
- Website cập nhật NGAY: Worker dựng lại `/data/site.js` trực tiếp từ D1 và trả khung trang cho nội dung chưa có file tĩnh; đồng thời commit data/site.json lên GitHub → Actions build HTML tĩnh đầy đủ (cho Google) sau vài phút. Thông báo kết quả: "Website đã cập nhật ngay."

- Giao diện admin KHÔNG nhắc tên công nghệ/dịch vụ (GitHub, Cloudflare, Worker, commit, Sheet, trang tĩnh…), kể cả trong thông báo lỗi: Code.js lọc dữ liệu (`publishView_`, `wkParse_`) trước khi gửi xuống, chi tiết kỹ thuật chỉ ghi Logger.log. Dùng từ nghiệp vụ: "Cập nhật website", "trang tối ưu cho Google".

## VIII. Lưu trữ

- Google Sheet `vieclambaove Admin` (tự tạo lần đầu), sheet `Users`: cột `email`, `role`
  (`admin` | `moderator`).
- Mọi dữ liệu nghiệp vụ: Cloudflare D1 qua Worker. GAS không lưu bản sao.
- Dữ liệu công khai được Worker commit vào repo tại `data/site.json` (file trigger CI); `scripts/build.mjs` sinh HTML tĩnh vào `html/` (thư mục site trên GitHub, Cloudflare deploy thư mục này).
- Ảnh công khai: `html/images/jobs/`, `html/images/companies/` (Worker commit). Danh sách ảnh đã xuất bản lưu ở D1 kv `published_images`.
- Script Properties `token_<uuid>`: phiên đăng nhập admin, tự dọn khi hết hạn.

## IX. Bug đã gặp ở dự án này

- (chưa có)

## X. Script Properties (tên cố định)

- `WORKER_URL` - địa chỉ gọi API (không có `/` cuối). Link "Xem website", link bài/tin KHÔNG lấy từ đây mà cố định `https://vieclambaove.vn` (`siteUrl` trong `gas/Code.js`).
- `ADMIN_API_KEY` - trùng secret `ADMIN_API_KEY` của Worker (`wrangler secret put ADMIN_API_KEY`).
- `SPREADSHEET_ID` - KHÔNG cần điền, tự tạo lần đầu.
- Trigger: chạy tay `installTriggers()` 1 lần để cài trigger `dailyExpire` 0h-1h mỗi ngày (giờ VN).

## Trang công ty bằng AI (người dùng yêu cầu, mở rộng ngoài Phase 1)
- Nhà tuyển dụng viết tự do 1 ô + tối đa 5 ảnh + logo (KHÔNG bắt điền từng ô) → AI dựng trang → xem trước → tự bấm đăng lên `/cong-ty/<id>`.
- Tạo lần đầu không tính lượt. Mỗi lần nhờ AI sửa tính 1 lượt, tối đa 3 (`company_pages.edits_max`). AI lỗi không trừ lượt.
- Nâng cấp bằng nạp thẻ: làm sau (chỉ cần tăng `edits_max` cho công ty).
- AI xem ảnh, chọn màu, bố cục, kiểu chữ, khối nội dung; website tự vẽ HTML/CSS/JS, không chạy mã do AI viết. Máy chủ bỏ câu có con số công ty không nhập, bỏ link, chặn nội dung thu tiền người xin việc.
- Tối đa 80 lần gọi AI/ngày cho cả website (`worker/company-page.js`). Đổi nhà cung cấp AI: chỉ sửa `worker/ai.js`.
