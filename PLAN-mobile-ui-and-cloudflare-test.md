# KẾ HOẠCH THIẾT KẾ GIAO DIỆN ĐIỆN THOẠI DI ĐỘNG (MOBILE-FIRST) & CHẠY CLOUDFLARE TUNNEL TEST THỰC TẾ

> **Mã kế hoạch**: `PLAN-mobile-ui-and-cloudflare-test`  
> **Phạm vi**: Tối ưu trải nghiệm Mobile/PWA toàn hệ thống (Người dùng VT/PVT/TP + Admin) & Triển khai Cloudflare Quick Tunnel HTTPS để test trực tiếp trên điện thoại thật  
> **Trạng thái**: Sẵn sàng phê duyệt triển khai

---

## 1. MỤC TIÊU (CLEAR GOALS)

1. **Thiết kế giao diện Mobile chuẩn cảm ứng (Touch-First, 360px – 430px)**:
   - Thao tác thoải mái bằng 1 tay, vùng chạm tối thiểu `44×44px`, không bị tràn ngang (zero horizontal overflow), không bị vỡ chữ hay tràn dropdown ra khỏi mép màn hình.
2. **Đồng bộ đầy đủ chức năng giữa Desktop và Mobile**:
   - Người dùng (VT/PVT/TP) và Admin trên điện thoại có thể lọc dữ liệu mượt mà, xem/tạo/sửa/xóa văn bản, nhập/xuất Excel (tất cả & đã chọn), quản lý người dùng và phân quyền dễ dàng.
3. **Chạy Cloudflare Tunnel HTTPS công khai tạm thời để test trực tiếp trên điện thoại thật**:
   - Khởi chạy `cloudflared tunnel --url http://localhost:5173` (đã cài sẵn tại `C:\Program Files (x86)\cloudflared\cloudflared.exe`) tạo link `https://<random>.trycloudflare.com` hỗ trợ đầy đủ **HTTPS, PWA, SSE realtime, Web Push Notification** qua mạng 4G/5G/WiFi thực tế.

---

## 2. ĐÁNH GIÁ HIỆN TRẠNG (TERRAIN ANALYSIS)

### 2.1. Hạ tầng Cloudflare & Vite (Đã sẵn sàng 100%)
- **Cloudflared CLI**: Đã cài sẵn tại `C:\Program Files (x86)\cloudflared\cloudflared.exe`.
- **Vite Dev Server** (`frontend/vite.config.ts:97-107`): Đã bật `host: '0.0.0.0'`, `allowedHosts: true` và proxy `/api` ➔ `http://localhost:3000`. Do đó chỉ cần mở **1 tunnel duy nhất** vào cổng `5173` là cả Frontend + Backend API + SSE đều đi qua cùng 1 domain HTTPS (không gặp lỗi Mixed Content hay CORS).
- **Backend CORS** (`backend/src/server.js:36`): Đã cấu hình cho phép `origin.endsWith('.trycloudflare.com')`.

### 2.2. Các điểm yếu giao diện Mobile hiện tại cần khắc phục
> [!WARNING]
> Khi mở trên điện thoại thật (`360px – 430px`), các khu vực sau sẽ gây khó thao tác hoặc tràn khung:

1. **Thanh bộ lọc `VtFilterBar.tsx`**:
   - Các nút dropdown xếp `flex-wrap` chiếm 2–3 dòng trên màn hình nhỏ; dropdown `w-80` (`320px`) mở từ cạnh trái/phải dễ bị tràn ra ngoài màn hình `360px`.
2. **Danh sách thẻ văn bản `PublicMobileCardList.tsx`**:
   - Thiếu hỗ trợ **chọn nhiều (checkbox)** để xuất Excel các văn bản đã chọn trên điện thoại.
   - Thiếu nút **Sửa / Xóa nhanh** cho Admin ngay trên card.
   - Đang dùng hàm `formatDateVN` viết riêng thay vì `formatDate` chuẩn từ `utils/format.ts`.
3. **Nút nổi `MobileFab.tsx` (trang VT)**:
   - Thiếu nút **Nhập Excel**; trên trang Admin chưa có thanh thao tác nhanh cố định ở đáy màn hình.
4. **Các màn hình Admin (`AdminUsersManager`, `AdminRolesPermissions`, `AdminStatsView`, `AdminDepartments`)**:
   - `AdminUsersManager` và `AdminStatsView` đang dùng `<table>` phải cuộn ngang trên điện thoại thay vì **Card List** thân thiện ngón tay.
   - `AdminRolesPermissions` trên mobile cần thanh chọn vai trò cuộn ngang và thanh nút **Lưu phân quyền** dính đáy (sticky bottom bar) khi có thay đổi.
5. **Modal & Drawer (`DispatchModal`, `DispatchDetailDrawer`, `ExcelImportModal`)**:
   - Cần tối ưu thành **Full-screen / Bottom-Sheet** trên `< sm` với phần header & footer dính cố định (`sticky`), hỗ trợ `env(safe-area-inset-bottom)` cho iPhone có tai thỏ/thanh Home ảo.

---

## 3. CHUỖI PHỤ THUỘC (DEPENDENCY CHAIN)

```mermaid
flowchart LR
    P1["Phase 1: Chuẩn hóa Mobile Shell & Filter (Header, VtFilterBar)"] --> P2["Phase 2: Nâng cấp Mobile Card Văn bản & MobileFab (VT + Admin)"]
    P1 --> P3["Phase 3: Mobile Card View cho Admin (Users, Roles, Stats)"]
    P2 --> P4["Phase 4: Tối ưu Modal & Drawer Full-screen / Bottom-Sheet"]
    P3 --> P4
    P4 --> P5["Phase 5: Khởi chạy Cloudflare Tunnel HTTPS & Test trên điện thoại thật"]
```

---

## 4. KẾ HOẠCH THỰC THI CHI TIẾT (PHASE-BY-PHASE BREAKDOWN)

### Phase 1: Tối ưu Thanh lọc Mobile (`VtFilterBar.tsx`) & Header (`@frontend-specialist`)
- **File tác động**:
  - `frontend/src/components/vt/VtFilterBar.tsx`
  - `frontend/src/components/Header.tsx`
- **Hành động**:
  1. Trên Mobile (`< md`): chuyển hàng nút lọc (**Loại văn bản**, **Đơn vị**, **Phó viện trưởng**, **Tiến độ**, **Xóa lọc**) thành **thanh chip cuộn ngang mượt** (`overflow-x-auto no-scrollbar whitespace-nowrap`) thay vì xuống nhiều dòng.
  2. Chuyển menu dropdown của các nút lọc trên Mobile thành **Bottom Sheet** (trượt từ đáy màn hình lên với nền mờ `bg-slate-900/40`, nút chạm lớn `py-3`), giải quyết triệt để lỗi tràn mép màn hình `360px`!
  3. Rà soát `Header.tsx` đảm bảo không bị tràn chữ, chuông thông báo và menu người dùng dễ chạm trên màn hình nhỏ.

### Phase 2: Nâng cấp `PublicMobileCardList.tsx` & `MobileFab.tsx` (`@frontend-specialist`)
- **File tác động**:
  - `frontend/src/components/vt/PublicMobileCardList.tsx`
  - `frontend/src/components/vt/MobileFab.tsx`
  - `frontend/src/pages/VienTruongDashboard.tsx`
  - `frontend/src/pages/AdminDashboard.tsx`
- **Hành động**:
  1. Thay `formatDateVN` cục bộ bằng `formatDate` chuẩn từ `utils/format.ts` và dùng `resolveDispatchStatus` đồng bộ 100% với Desktop.
  2. Bổ sung vào `PublicMobileCardList`:
     - Hỗ trợ `selectedIds` / `onToggleSelectRow` (checkbox chọn văn bản ngay trên card Mobile để xuất Excel đã chọn).
     - Hỗ trợ `onEdit` / `onDelete` (hiển thị 2 nút Sửa / Xóa gọn gàng ở chân card cho Admin).
     - Hiển thị rõ **Badge Loại văn bản**, **Badge Trạng thái tiến độ** (màu đỏ/vàng/xanh), **PVT + Đơn vị thực hiện**, **Ngày tiếp nhận & Hạn hoàn thành**.
  3. Nâng cấp `MobileFab.tsx`: bổ sung nút **Nhập Excel** (và hiển thị nút **Xuất đã chọn (N)** khi có tick chọn trên Mobile).

### Phase 3: Giao diện Mobile Card cho các Module Quản trị Admin (`@frontend-specialist`)
- **File tác động**:
  - `frontend/src/components/admin/AdminUsersManager.tsx`
  - `frontend/src/components/admin/AdminRolesPermissions.tsx`
  - `frontend/src/components/admin/AdminStatsView.tsx`
  - `frontend/src/pages/AdminDashboard.tsx`
- **Hành động**:
  1. `AdminUsersManager`: Thêm **Mobile Card List (`md:hidden`)** hiển thị từng tài khoản thành 1 thẻ rõ ràng (Họ tên, `@username`, badge Vai trò, Phòng ban, PVT phụ trách, trạng thái) kèm hàng 4 nút thao tác lớn dễ bấm (*Sửa*, *Reset MK*, *Khóa/Mở*, *Xóa*).
  2. `AdminRolesPermissions`: Trên Mobile hiển thị danh sách 4 vai trò dạng **pill cuộn ngang** gọn ở trên, danh sách quyền hiển thị 1 cột rộng rãi dễ tick, kèm **sticky bottom bar** nút *"Lưu phân quyền"* khi có thay đổi chưa lưu.
  3. `AdminStatsView`: Thêm Card View cho bảng *Theo phòng ban* và *Theo thời gian* trên màn hình `< md`.
  4. `AdminDashboard`: Bổ sung **Bottom Navigation Bar** cố định ở đáy màn hình Mobile cho 5 mục hay dùng nhất (*Tổng quan*, *Công văn*, *Người dùng*, *Phân quyền*, *Menu thêm*) giúp Admin chuyển màn hình bằng ngón cái cực nhanh.

### Phase 4: Tối ưu Modal & Drawer trên Điện thoại (`@frontend-specialist`)
- **File tác động**:
  - `frontend/src/components/DispatchModal.tsx`
  - `frontend/src/components/DispatchDetailDrawer.tsx`
  - `frontend/src/components/ExcelImportModal.tsx`
- **Hành động**:
  1. Trên màn hình `< sm`: Modal chiếm toàn màn hình (`h-[100dvh] sm:h-auto rounded-none sm:rounded-2xl`) với header & footer cố định (`sticky`), nội dung cuộn mượt bên trong, tránh bị bàn phím ảo che mất nút **Lưu**.
  2. Đảm bảo `padding-bottom: env(safe-area-inset-bottom)` trên các thanh đáy cho iOS/Android.

### Phase 5: Khởi chạy Cloudflare Tunnel HTTPS để Test trên Điện thoại thực tế (`@devops` / Local Runner)
> [!IMPORTANT]
> Cloudflare Quick Tunnel chạy trực tiếp ngoài sandbox (`BypassSandbox: true`) trỏ vào `http://localhost:5173`. Link `https://*.trycloudflare.com` là link HTTPS hợp lệ có chứng chỉ SSL của Cloudflare, nên điện thoại mở trực tiếp qua 4G/5G/WiFi và test được cả **PWA + Web Push Notification**!

- **Quy trình chạy**:
  1. Đảm bảo Backend (`http://localhost:3000`) và Frontend (`http://localhost:5173`) đang chạy.
  2. Chạy daemon: `cloudflared tunnel --url http://localhost:5173`.
  3. Đọc URL công khai `https://<subdomain>.trycloudflare.com` từ log của `cloudflared` và gửi trực tiếp cho người dùng mở trên điện thoại (kèm kiểm tra `GET https://<subdomain>.trycloudflare.com/api/health` trả về `200 OK`).

---

## 5. KẾ HOẠCH KIỂM THỬ & XÁC MINH (VERIFICATION PLAN)

### 5.1. Kiểm tra tự động (Automated)
- Chạy `npm --prefix frontend run lint` (`tsc --noEmit`) đạt 0 lỗi mới.
- Kiểm tra health endpoint qua URL Cloudflare Tunnel (`https://<subdomain>.trycloudflare.com/api/health`).

### 5.2. Checklist Test trực tiếp trên Điện thoại thực tế (iOS Safari & Android Chrome)
1. **Đăng nhập & Điều hướng**:
   - [ ] Mở link `https://<subdomain>.trycloudflare.com` trên điện thoại (4G/WiFi) tải nhanh, không lỗi CORS / Mixed Content.
   - [ ] Đăng nhập `thammuu` / `vks@2026` và `admin` / `vks@2026` mượt mà.
2. **Giao diện Người dùng (VT) trên Mobile**:
   - [ ] Thanh lọc cuộn ngang mượt, bấm chọn bộ lọc mở Bottom Sheet gọn gàng, không tràn mép.
   - [ ] Danh sách công văn hiển thị dạng Card rõ nét, sắp xếp đúng *Quá hạn ➔ Đang xử lý ➔ Hoàn thành*.
   - [ ] Bấm FAB (`+`) tạo công văn mới / nhập Excel / xuất Excel dễ thao tác; nút Lưu trong Modal không bị bàn phím che.
3. **Giao diện Admin trên Mobile**:
   - [ ] Thanh Bottom Navigation ở đáy chuyển nhanh giữa *Tổng quan / Công văn / Người dùng / Phân quyền / Hệ thống*.
   - [ ] Card công văn Admin có nút **Sửa / Xóa** trực tiếp; Card Người dùng dễ bấm Sửa/Khóa/Reset MK không cần cuộn ngang bảng.
   - [ ] Màn hình Phân quyền tick chọn mượt và lưu thật xuống DB qua thanh nút dính đáy.
4. **Realtime & PWA**:
   - [ ] Nhận thông báo SSE / Web Push trên điện thoại qua HTTPS Cloudflare.

---
*Kế hoạch được xây dựng theo quy trình `/plan` bởi **Alpha** (Antigravity Orchestrator).*
