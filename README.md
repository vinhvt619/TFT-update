# ĐTCL Meta · Mùa 19 Nhạc Hội Muôn Màu

Trang web tiếng Việt theo dõi và so sánh sức mạnh meta Đấu Trường Chân Lý (Mùa 19 — *Prismatic Tour*) qua các bản cập nhật chính (`19.1`, `19.2`) và bản vá/hotfix (`19.1b`, `19.1c`, `19.1d`, `19.2b`).

## Khởi chạy cục bộ

Yêu cầu **Node.js `^20.19.0` hoặc `>= 22.12.0`** (theo trường `engines` của Vite 7; đã kiểm thử với Node 24).

```bash
npm install
npm run dev        # Máy chủ phát triển Vite
npm run typecheck  # Kiểm tra TypeScript (tsc --noEmit)
npm run build      # Kiểm tra kiểu + build bản production vào dist/
npm run preview    # Xem trước bản production cục bộ
```

## Tính năng chính

- **Chọn riêng bản lớn và bản nhỏ/hotfix** ở cả hai chiều (`Từ` ↔ `Đến`), nút **Đảo chiều**, các nút chọn nhanh và xử lý trung thực chiều ngược, cùng phiên bản, hoặc thiếu số liệu.
- **Thay đổi chính thức từ Riot** (tự mở khi chọn hotfix chưa có số liệu riêng như `19.2b`), giữ nguyên thông số `trước → sau`.
- **4 danh mục đầy đủ**:
  - **Đội hình**: Xếp hạng tổng hợp từ **3 nguồn bỏ phiếu** (**TFTAcademy**, **TFT Flex**, **MetaTFT**) với 1 chữ hạng minh bạch (**trung vị** của 3 phiếu `S/A/B → A`, **mức thấp hơn** của 2 phiếu `A/B → B`, **đúng hạng công bố** khi chỉ 1 phiếu `A → A (1/3)`), trên một danh sách từ ba nguồn. Hạng tổng hợp dùng bản chính mới nhất có dữ liệu và các hotfix của bản đó. Mỗi phiếu giữ mã bản riêng. Các bài trùng khung tướng, chủ lực và điều kiện được gộp, các biến thể còn lại giữ nguồn riêng. **Tactics.Tools** (`19.2`, Kim Cương+) chỉ đóng vai trò **số liệu bổ sung** (Hạng TB, Top 4%, Top 1%, số trận và sắp xếp tùy chọn), không tính phiếu hạng; cụm chưa khớp nguồn xếp hạng hiển thị nhãn *Chưa xếp hạng · Số liệu Tactics.Tools*.
  - **Lõi nâng cấp**: Hạng biên tập TFTAcademy (`19.2`) theo bậc hiếm (`Bạc`, `Vàng`, `Kim Cương`) và vòng chọn (`2-1`, `3-2`, `4-2`), kèm mô tả tiếng Việt Data Dragon và nhãn chỉnh sửa Riot.
  - **Trang bị**: So sánh cặp `19.1d` vs `19.2` (Kim Cương+) với `Δ` Hạng TB (âm là tốt), phân loại (`Trang bị ghép`, `Tạo Tác`, `Ánh Sáng`, `Ấn Tộc/Hệ`), hạng biên tập và tướng dùng tốt nhất.
  - **Đồ theo tướng**: Toàn bộ 94 tướng Mùa 19 có tìm kiếm không dấu, bộ lọc giá vàng/hạng/xu hướng, và cửa sổ chi tiết hiển thị so sánh Top 5 trang bị, bộ đồ theo bối cảnh đội hình 19.2 và ghi chú Riot.

## Nguồn dữ liệu & quy tắc minh bạch

Tất cả dữ liệu được đóng gói tĩnh trong [`src/data/snapshot.json`](src/data/snapshot.json) với dấu thời gian và liên kết gốc:

1. **Riot Official Patch Notes**: Bản `19.2` & hotfix `19.2b` (18/12) từ trang `vi-vn`; bản `19.1` từ `vi-vn` và các cập nhật giữa bản `19.1b/c/d` (02, 07, 08/12) từ `en-gb`.
2. **Riot Data Dragon** (`16.24.1`): Tên tiếng Việt/Anh, mô tả lõi nâng cấp và biểu tượng chính thức.
3. **Tactics.Tools** (công khai, `Kim Cương+`, Xếp hạng `queue 1100`):
   - `19.1d` (mã bản `16243`, cập nhật cuối `2026-12-15T23:11:11Z`) ↔ `19.2` (mã bản `16250`, cập nhật cuối `2026-12-19T00:10:21Z`).
   - Cụm đội hình `19.2` (Kim Cương+).
4. **TFTAcademy** (`19.2`, công khai): Chỉ trích xuất trường cấu trúc (`tier`, `style`, đội hình, ID lõi và trang bị). Không sao chép văn bản hướng dẫn.

**Giới hạn dữ liệu đã công bố rõ:**
- Mã dữ liệu `16250` của Tactics.Tools (`19.2`) bao phủ ngày `15–18/12/2026` (cập nhật `2026-12-19T00:10:21Z`), giao cắt thời điểm ra mắt hotfix `19.2b` (`18/12`) nên **có thể bao gồm trận sau hotfix**, không phải mốc trước hotfix sạch.
- Tất cả các tuyến công khai `/team-compositions/*` của Tactics.Tools hiện chỉ trả về mã `16250`, không có cụm đội hình `19.1d` (`16243`) để tính `Δ` cả cụm. Tab **Đội hình** thực hiện đối chiếu thực tế bằng **thay đổi Riot chính thức** (khớp theo mã tướng/tộc ổn định) và **`Δ` Hạng TB cá nhân của tướng nòng cốt** từ `trends/latest` khi đủ cặp dữ liệu.
- `19.2b`, `19.1`, `19.1b`, và `19.1c` chưa có dữ liệu tách riêng trên Tactics.Tools. Khi xem các bản này, danh sách `19.2` được gắn nhãn **Tham khảo 19.2**, không mạo danh số liệu của bản đang chọn.
- Không tính `Δ` khi thiếu một bên số liệu, khác phạm vi xếp hạng, hoặc xem cùng phiên bản.
- Hạng số liệu đội hình/tướng dùng ngưỡng cố định: `S < 4.10`, `A 4.10–4.25`, `B 4.26–4.40`, `C > 4.40`. Hạng biên tập TFTAcademy chỉ nhập các đội hình công khai đang hoạt động (`isPublic === true`, loại bỏ các mục hết meta/không công khai) và giữ nguyên nhãn `X` (**Tình huống / Theo lõi**), không tự chuyển thành `B`.
- `starCount` / `starPlace` trên Tactics.Tools là thống kê khi tướng đạt **3 sao** (đã kiểm chứng trên tướng reroll 1–2 vàng và 4–7 vàng), tách biệt với tổng lượt chọn tướng (`count`).
- Tọa độ bàn cờ 4×7 của 47 đội hình TFTAcademy được ánh xạ từ `finalComp[].boardIndex` (`0–27`, không trùng ô; `row = Math.floor(boardIndex / 7)` với `0` là hàng tiền tuyến / `3` là hàng hậu tuyến, `col = boardIndex % 7`). Các vật thể không phải tướng (`TFT19_Demonvision_InfernalIdol`, `TFT19_Maracas`, `TFT19_Ukelele`) hiển thị nhãn riêng. Đội hình Tactics.Tools không kèm tọa độ nên dùng **Gợi ý xếp cờ** và liên kết tới bản TFTAcademy tương đương khi khớp đúng 8/8 tướng.
- Kiểm tra hồi quy màu ngữ nghĩa ghi chú Riot (xanh lá = tăng, đỏ = giảm, vàng = chỉnh sửa): `node scripts/check-change-colors.mjs`.
- Lõi nâng cấp không có số liệu vị trí công khai do hạn chế từ Riot API.
- Hai ấn (`DA_Manager19_Emblem`, `DA_GlitterBomb19_Emblem`) có trong số liệu Tactics.Tools nhưng không có trong từ điển Data Dragon `16.24.1`, nên hiển thị fallback tên gốc tiếng Anh không biểu tượng.

## Cập nhật dữ liệu tự động (Fail-closed theo từng nguồn)

Script [`scripts/sync-data.mjs`](scripts/sync-data.mjs) (dùng lõi kiểm chứng [`scripts/lib/refresh-core.mjs`](scripts/lib/refresh-core.mjs)) cập nhật độc lập từng nguồn công khai mà **không ghi đè dữ liệu tốt gần nhất** nếu một nguồn lỗi, đổi schema hoặc nhảy sang bản vá/mùa chưa được rà soát:

| Nguồn | Tự động hóa | Phạm vi & giới hạn |
| --- | --- | --- |
| **Riot Data Dragon** | Tự động (`ok`) | Tự phát hiện bản `16.x.y`, kiểm chứng từ điển Mùa 19. |
| **TFTAcademy** | Tự động (`ok`) | Đội hình công khai (`isPublic=true`), trang bị & lõi Mùa 19; chấp nhận nâng bản vá Mùa 19 (VD: `19.2 → 19.2b`), giữ nguyên nhãn `X`. |
| **Tactics.Tools** | Tự động (`ok`) | `trends/latest` + `team-compositions` (`Kim Cương+`, `queue 1100`). **Fail-closed (`needs_review`)** nếu gặp mã bản vá chưa ánh xạ trong `KNOWN_TT_PATCH_CODES`. |
| **Riot Patch Notes** | Tự động (`ok`) | Ghi chú `19.1–19.2b` (VI + EN); chỉ thăm dò `patch-19-3` để báo discovery, không tự gắn nhãn sai. |
| **TFT Flex** | Tự động mở (`ok`) | Đọc SSR tier list trên `/en/meta` (1 request duy nhất, kiểm chứng chéo HTML vs `groups` — từ chối payload cắt cụt/xung đột): lưu **toàn bộ dòng Set 19 hợp lệ** vào `snapshot.comps.tftFlex` (không bịa sao hay tọa độ 4×7, không gộp mờ/không gộp biến thể Ấn). Khi đổi bản vá hoặc đổi chủ lực, phiếu cũ tự tạm giữ (`Cần đối chiếu lại`) và dòng mới hiện độc lập. |
| **MetaTFT** | Tự động DOM có giới hạn (`ok`) / fallback an toàn | Dùng trình duyệt Chrome headless chuẩn (không phụ thuộc npm mới, không click quảng cáo, không sao chép công thức điểm, không đăng nhập) qua [`scripts/lib/metatft-dom.mjs`](scripts/lib/metatft-dom.mjs) để đọc bảng công khai `/comps` với bộ lọc đã xác minh `Ranked` · `Last 3 Days` · `Diamond+` (0 placeholder). Lưu toàn bộ dòng hợp lệ vào `snapshot.comps.metaTft`, giữ tách riêng biến thể có Ấn (`hasEmblem`). Nếu thiếu Chrome/lỗi/bị chặn, tự fallback về thăm dò JSON (`manual_review_required`) và giữ nguyên dữ liệu tốt gần nhất. *Lưu ý: `robots.txt` của MetaTFT hiện để trống `Disallow:`; ToS (`/tos`) không có điều khoản cấm riêng cho crawl nhưng khẳng định quyền sở hữu dữ liệu và cấm gây nhiễu dịch vụ — luôn giữ tần suất tối đa 2 giờ/lần.* |

### Lệnh kiểm tra cục bộ

```bash
npm run refresh:dry   # Thăm dò live không ghi file
npm run sync-data     # Chạy cập nhật (no-op nếu không có thay đổi ngữ nghĩa)
npm test              # Chạy check-refresh, check-consensus, check-change-colors
npm run build         # Kiểm tra TypeScript + build bản production
```

### Quy trình GitHub Actions & Vercel Preview

- Workflow [`.github/workflows/refresh-data.yml`](.github/workflows/refresh-data.yml) chạy **2 giờ/lần** (`17 */2 * * *` UTC) và hỗ trợ chạy tay (`workflow_dispatch` kèm tùy chọn `dry_run`).
- Luôn checkout và đẩy dữ liệu **chỉ vào nhánh `preview`** (`concurrency: refresh-data-preview`, không bao giờ push `main` hay force-push, dùng `permissions: contents: write` tối thiểu).
- Khi không có thay đổi ngữ nghĩa (bỏ qua dấu thời gian `capturedAt`), job bỏ qua bước commit và redeploy.
- **Triển khai Preview:** Vercel đã nhận commit dữ liệu từ GitHub Actions trên nhánh `preview` qua kết nối Git. Cấu hình `vercel.json` tắt triển khai tự động từ `main`. Khi cần chạy lại build, chọn `retrigger_preview` trong GitHub Actions để dùng Deploy Hook dành riêng cho `preview`. URL hook được lưu trong secret `VERCEL_PREVIEW_DEPLOY_HOOK`.
- **Xử lý khi nguồn nhảy sang bản vá/mùa mới (`needs_review`):** mở tóm tắt `GITHUB_STEP_SUMMARY` của lần chạy, rà soát payload gốc trước khi thêm mã bản vá mới vào `KNOWN_TT_PATCH_CODES` hoặc cập nhật đối chiếu MetaTFT trong `src/data/curatedSources.json`.
