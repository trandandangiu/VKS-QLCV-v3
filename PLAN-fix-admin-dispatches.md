# KẾ HOẠCH TỔNG THỂ: CHUẨN HÓA TOÀN DIỆN TRANG ADMIN, LUỒNG VĂN BẢN KHÔNG HẠN (VT) & HỆ THỐNG THÔNG BÁO

> **Mã kế hoạch**: `PLAN-fix-admin-dispatches` (Cập nhật v2 — Rà soát toàn diện)  
> **Phạm vi**: Toàn bộ 18 Module Admin (`AdminDashboard` & `components/admin`), `DispatchModal`, Backend `dispatches.service.js`, Hệ thống Thông báo (`notification.helper.js`, `sse.service.js`, `push.service.js`, `useNotifications.ts`)  
> **Trạng thái**: Sẵn sàng phê duyệt triển khai

---

## 1. BẢNG KIỂM TOÁN TOÀN BỘ 18 MODULE CỦA ADMIN

| Nhóm | Module (`activeModule`) | Tình trạng | Chi tiết vấn đề phát hiện |
| :--- | :--- | :---: | :--- |
| **Tổng quan** | `dashboard` (`AdminDashboardHome`) | 🟡 Cần chuẩn hóa ngày | Hoạt động với dữ liệu thật, nhưng tự viết `formatDateTime`/`formatTimeAgo` và dùng `toLocaleDateString('vi-VN')` không đủ 2 chữ số (`1/12/2026`). |
| **Người dùng** | `tab-users`, `create-user`, `transfer-dept`, `assign-pvt` | 🟢 Ổn định | Đã nối API thật (`/api/users`), CRUD & điều chuyển hoạt động bình thường. |
| **Phòng ban** | `departments` (`AdminDepartments`) | 🟢 Ổn định | Đã nối API thật (`/api/departments`). |
| **Công văn** | `tab-dispatches` | 🔴 Lỗi nghiêm trọng | 1) Không sửa được (`onSave={addDispatch}` + lỗi ngày ISO trong `DispatchModal`).<br>2) Giao diện dùng `DispatchTable` cũ, không đồng bộ với `PublicDesktopTable` của người dùng.<br>3) Thiếu luồng Chuyên đề (`ChuyenDeModal`/`ChuyenDeDrawer`) & thiếu props trên `DispatchDetailDrawer`. |
| **Công văn** | `export-leadership-excel` | 🟢 Ổn định | Xuất Excel từ danh sách công văn thật. |
| **Thống kê** | `stats-overview`, `stats-by-dept`, `stats-by-time` | 🔴 Sai dữ liệu & ngày | 1) Lọc trạng thái bằng chuỗi cũ (`da_giai_quyet`, `dang_giai_quyet`, `qua_han`) ➔ KPI luôn bằng `0`!<br>2) `stats-by-time` đọc sai field ngày (`ngayBanHanh`, `hanXuLy` thay vì `ngayPhatHanh`/`ngayGui`, `hanBaoCaoXuLy`) và không format `DD/MM/YYYY`.<br>3) `stats-by-dept` chưa kiểm tra quan hệ mới `dispatchTps`. |
| **Phân quyền** | `roles`, `permissions` | 🔴 Mock / Chưa nối API | Hardcode danh sách vai trò & 40 quyền tĩnh. Bấm "Lưu phân quyền" chỉ hiện toast giả, reload là mất! (Trong khi Backend đã có sẵn `/api/roles` và `/api/permissions`). |
| **CSDL & Log** | `database-tables` (`DatabaseBrowser`) | 🟡 Cần sửa ngày | Hoạt động thật, nhưng cột ngày thuần (`@db.Date`) bị cộng `+7h` hiển thị thừa `07:00 DD/MM/YYYY`. |
| **CSDL & Log** | `audit-logs`, `sessions` | 🟡 Cần chuẩn hóa ngày | Hoạt động thật, nhưng tự viết hàm `formatDateTime` riêng lẻ ở mỗi file. |
| **Cấu hình** | `custom-columns`, `system-settings` | 🟠 Mock / Local state | `system-settings` dùng `defaultValue` tĩnh, nút Lưu chỉ hiện toast giả; `custom-columns` chỉ lưu RAM, reload mất. |

---

## 2. KẾT QUẢ KIỂM TRA 2 VẤN ĐỀ NGHIỆP VỤ QUAN TRỌNG

### 2.1. Tạo văn bản mới ở tài khoản VT khi KHÔNG nhập hạn (`hanBaoCaoXuLy`)
> [!IMPORTANT]
> **Kết luận**: Hiện tại **KHÔNG tự động hiển thị "Hoàn thành"** sau khi tạo mới!

- **Tại Frontend (`DispatchModal.tsx:479-495`)**: Khi để trống `hanBaoCaoXuLy`, Frontend **đã tính đúng** `trangThai = 'HOAN_THANH'` và `tienDo = 100` để gửi lên API.
- **Tại Backend (`backend/src/services/dispatches.service.js:289-290`)**: Hàm `createDispatch` **bỏ qua** `data.trangThai` và `data.tienDo`, gán cứng:
  ```js
  trangThai: 'MOI_TAO',
  tienDo: 0,
  ```
- **Hậu quả**: Khi tải lại danh sách, `resolveDispatchStatus` và `calculateTimeRemaining` thấy `hanBaoCaoXuLy = null` & `trangThai = 'MOI_TAO'` nên hiển thị thành **"Chưa có hạn" / "Đang xử lý"** thay vì **"Hoàn thành"**.

### 2.2. Kiểm tra Hệ thống Thông báo (DB + SSE + Web Push)
> [!WARNING]
> Phát hiện **4 lỗi thực tế** trong luồng thông báo hiện tại:

1. **Bắn TRÙNG Web Push 2 lần** cho mỗi công văn mới (`dispatches.service.js:368` và `387-393`):
   - Khối 1 gọi `pushService.broadcast({ title: '📋 Công văn mới', content: ... })`.
   - Khối 2 ngay bên dưới lại gọi tiếp `createAndPushNotification(null, { broadcast: true, title: 'Có thông báo mới' })` ➔ Người dùng nhận 2 thông báo đẩy liên tiếp cho 1 văn bản!
2. **SSE gửi `id` giả (`temp-${Date.now()}-${u.id}`)** (`dispatches.service.js:356`):
   - Khi người dùng click vào thông báo vừa nhận qua SSE, lời gọi `markNotificationRead(id)` sẽ lỗi `404` vì ID giả không khớp với bản ghi đã tạo trong bảng `notifications`.
3. **Mất nội dung thông báo trong `notification.helper.js` (dòng 17, 31, 45)**:
   - Helper đang hardcode `content: null` / `content: ''` và `title: 'Có thông báo mới'`, bỏ qua `params.content` khi lưu DB và đẩy SSE/Push.
4. **Thiếu `ADMIN` trong đối tượng nhận thông báo & trùng thông báo trên trình duyệt**:
   - `dispatches.service.js:335` chỉ lọc `['VIEN_TRUONG', 'PHO_VIEN_TRUONG', 'TRUONG_PHONG']` (bỏ qua `ADMIN`).
   - Khi người dùng đang mở tab trình duyệt và đã đăng ký Web Push, cả Service Worker (Web Push) lẫn `useNotifications.ts:64` (`new Notification(...)`) đều có thể bắn popup cùng lúc nếu `tag` không đồng nhất theo `dispatchId`/`notificationId`.

---

## 3. LỘ TRÌNH THỰC THI THEO ĐỘ ƯU TIÊN (PHASE-BY-PHASE)

### 🔴 ĐỢT 1 (P0 — KHẨN CẤP): Sửa lỗi cốt lõi & Chuẩn hóa ngày tháng
- **Phase 1.1 — Chuẩn hóa Helper ngày (`@frontend-specialist`)**:
  - `frontend/src/utils/format.ts`: Bổ sung `toISODateOnly(...)` và `formatDateTimeVN(...)` (UTC+7, kiểm tra `Invalid Date`), chuẩn hóa `formatRelativeTime` dùng `formatDate` (`DD/MM/YYYY`).
- **Phase 1.2 — Sửa `DispatchModal.tsx` (`@frontend-specialist`)**:
  - Normalize `ngayGui`, `ngayVanBan`, `ngayPhatHanh`, `hanBaoCaoXuLy` về `YYYY-MM-DD` khi nạp `dispatchToEdit` và trong `DateInput`, `diffDays`, `formatDMY` ➔ Chấm dứt lỗi `Invalid Date` và lỗi chặn submit.
- **Phase 1.3 — Sửa luồng Tạo văn bản không hạn ở Backend (`@backend-specialist`)**:
  - `backend/src/services/dispatches.service.js`: Trong `createDispatch`, nếu `!hanBaoCaoXuLy` (không có hạn xử lý), tự động lưu `trangThai: 'HOAN_THANH'`, `tienDo: 100`, `completedAt: new Date()`.
  - Trong `updateDispatch`: xử lý an toàn trường hợp gửi chuỗi ngày rỗng `""` và đảm bảo cập nhật đầy đủ `thoiHanXuLy`, `trangThai`, `tienDo`.
- **Phase 1.4 — Sửa lỗi Hệ thống Thông báo (`@backend-specialist` + `@frontend-specialist`)**:
  - `backend/src/services/dispatches.service.js`: Xóa khối gọi trùng `createAndPushNotification` ở dòng 386-398; dùng ID thật của bản ghi `Notification` khi bắn SSE (tránh `temp-...` gây 404 khi đánh dấu đã đọc); bổ sung `ADMIN` vào danh sách nhận thông báo.
  - `backend/src/services/notification.helper.js`: Tôn trọng `params.title` và `params.content` thay vì gán cứng `null`/rỗng.
  - `frontend/src/hooks/useNotifications.ts`: Chuẩn hóa `tag` thông báo (ví dụ `dispatch-${notif.dispatchId || notif.id}`) để trình duyệt tự gộp chống trùng popup giữa SSE và Service Worker.

### 🟡 ĐỢT 2 (P1 — QUAN TRỌNG): Đồng bộ UI Văn bản Admin & Sửa Thống kê Admin
- **Phase 2.1 — Sửa luồng Edit & Đồng bộ UI Văn bản trên `AdminDashboard.tsx` (`@frontend-specialist`)**:
  - Sửa `onSave` của `DispatchModal` trên `AdminDashboard.tsx`: phân nhánh rõ `if (dispatchToEdit)` gọi `updateDispatch` + cập nhật PVT/TP + upload file mới.
  - Thay `DispatchTable` cũ bằng **`PublicDesktopTable`** (Desktop/Tablet) + **`PublicMobileCardList`** (Mobile) + **`VtFilterBar`** đồng bộ hoàn toàn với trang Viện trưởng / Người dùng, giữ lại thanh công cụ Admin (Import/Export Excel, Google Sheets, Tạo công văn, Tạo chuyên đề).
  - Tích hợp `ChuyenDeModal`, `ChuyenDeDrawer` và truyền đầy đủ `canEdit={true}`, `onMarkComplete`, `onDelete` cho `DispatchDetailDrawer`.
  - Bổ sung tham số `includeDeleted` vào query string trong `apiClient.ts:getDispatches`.
- **Phase 2.2 — Sửa sai lệch dữ liệu & ngày tháng ở 3 Module Thống kê & các Component Admin (`@frontend-specialist`)**:
  - `AdminDashboard.tsx` (`stats-overview`, `stats-by-dept`, `stats-by-time`): Thay toàn bộ kiểm tra trạng thái cũ (`da_giai_quyet`, `qua_han`...) bằng `resolveDispatchStatus(d)` (`HOAN_THANH`, `QUA_HAN`, `SAP_DEN_HAN`, `DANG_XU_LY`); sửa tên trường ngày (`ngayPhatHanh || ngayGui || createdAt`, `hanBaoCaoXuLy`) và hiển thị qua `formatDate(...)`; khớp phòng ban qua cả `dispatchTps` lẫn `assignedTpId`.
  - `DatabaseBrowser.tsx`, `AdminAuditLogs.tsx`, `,   AdminSessions.tsx`, `AdminDashboardHome.tsx`: Chuyển sang dùng chung `formatDate` & `formatDateTimeVN` từ `utils/format.ts`; không hiển thị thừa `07:00` đối với cột ngày thuần (`@db.Date`).

### 🔵 ĐỢT 3 (P2 — NÂNG CẤP HOÀN THIỆN ADMIN): Nối API thật cho Phân quyền & Cấu hình
- **Phase 3.1 — Nối API thật cho Module `roles` và `permissions` (`@frontend-specialist` + `@backend-specialist`)**:
  - Tải danh sách Role & Permission thật từ `GET /api/roles` và `GET /api/permissions` thay cho mảng hardcode.
  - Kết nối nút "Lưu phân quyền" với API cập nhật quyền vai trò trên Backend (không chỉ hiển thị toast giả).
- **Phase 3.2 — Xử lý Module `system-settings` và `custom-columns` (`@frontend-specialist` + `@backend-specialist`)**:
  - Nối `system-settings` với bảng `SystemSetting` đã có sẵn trong Prisma (hoặc ẩn/tinh gọn những mục chưa dùng nếu không cần thiết để giao diện Admin gọn sạch).

---

## 4. KẾ HOẠCH KIỂM THỬ & XÁC MINH (VERIFICATION PLAN)

1. **Automated**:
   - `frontend`: `npm run lint` (`tsc --noEmit`) và `npm run build` đạt 0 lỗi.
   - `backend`: Khởi động server không lỗi syntax/import, kiểm tra API bằng test request.
2. **Manual Checklist**:
   - [ ] **VT tạo văn bản không nhập hạn**: Lưu xong tự động hiển thị badge xanh **"Hoàn thành"** (`trangThai = HOAN_THANH`, `tienDo = 100`) ở cả VT, PublicHome và Admin.
   - [ ] **Thông báo**: Tạo 1 văn bản mới ➔ Chỉ nhận **đúng 1 thông báo** (không lặp 2 lần), nội dung hiển thị đủ Số CV & Trích yếu, click vào thông báo đánh dấu đã đọc thành công (không lỗi 404).
   - [ ] **Admin sửa văn bản**: Mở modal sửa hiển thị ngày `DD/MM/YYYY` chuẩn, lưu gọi `PUT /api/dispatches/:id` thành công, không tạo bản sao.
   - [ ] **Giao diện Admin đồng bộ**: Bảng văn bản, lọc Công văn/Chuyên đề, Drawer chi tiết khớp hoàn toàn với trang VT.
   - [ ] **Thống kê & Ngày tháng Admin**: Số liệu KPI > 0 chính xác theo DB, toàn bộ ngày tháng hiển thị chuẩn `DD/MM/YYYY` (và `HH:mm DD/MM/YYYY` cho log/session).

---
*Kế hoạch tổng thể v2 được lập bởi **Alpha** (Antigravity Orchestrator).*
