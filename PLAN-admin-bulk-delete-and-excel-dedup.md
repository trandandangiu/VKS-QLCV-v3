# PLAN: Xóa Hàng Loạt Công Văn (Admin) & Tự Động Lọc Trùng Khi Nhập Excel

> **Mục tiêu**:
> 1. Cho phép Admin khi **tick chọn nhiều / tick toàn bộ** công văn có thể **xóa hàng loạt** với hộp thoại **hỏi xác nhận kỹ lưỡng** trước khi xóa.
> 2. Nâng cấp tính năng **Nhập Excel** với cơ chế **tự động lọc trùng 2 lớp** (trùng ngay bên trong file Excel + trùng với dữ liệu đã có trên hệ thống theo khóa tổ hợp `Số công văn + Đơn vị ban hành + Năm công tác`).

---

## 1. Phân Tích Hiện Trạng (Terrain Analysis)

| Hạng mục | Hiện trạng | Khoảng trống cần bổ sung |
|---|---|---|
| **Chọn hàng loạt ở Admin** (`AdminDashboard.tsx`) | Đã có `selectedIds`, checkbox từng dòng + tick toàn bộ ở Desktop (`PublicDesktopTable`) & Mobile (`PublicMobileCardList`), nhưng chỉ mới có nút `Xuất đã chọn (N)` | Thiếu nút **`Xóa đã chọn (N)`**, thiếu modal xác nhận an toàn khi xóa nhiều/toàn bộ, thiếu endpoint/luồng xóa hàng loạt nhanh |
| **API Xóa công văn** (`dispatches.routes.js`, `dispatches.service.js`) | Chỉ có `DELETE /api/dispatches/:id` và `DELETE /api/dispatches/:id/hard-delete` (xóa từng bản ghi) | Cần thêm endpoint `POST /api/dispatches/bulk-delete` (chỉ quyền `dispatch:delete` / Admin) để xóa nhanh nhiều bản ghi, tránh bắn hàng trăm request rời và ghi Audit Log rõ ràng |
| **Lọc trùng trong file Excel** (`excelService.ts`) | Chưa lọc dòng trùng ngay bên trong file Excel tải lên | Nếu file Excel có 2 dòng trùng `Số CV + Đơn vị + Năm`, cả 2 lọt vào `newItems` gây lỗi 400 khi lưu |
| **Lọc trùng với hệ thống** (`ExcelImportModal.tsx`) | Mặc định đang chọn `UPDATE_EXISTING` (ghi đè toàn bộ dòng trùng) | Cần đổi mặc định sang **tự động lọc bỏ dòng trùng (`SKIP_EXISTING`)** — chỉ nhập các văn bản mới, vẫn cho phép người dùng chủ động bật cập nhật nếu muốn |

---

## 2. Kế Hoạch Triển Khai Theo Từng Giai Đoạn (Phase-by-Phase)

### Giai đoạn 1: Backend — Thêm API Xóa Hàng Loạt An Toàn
* **File**:
  - `backend/src/routes/dispatches.routes.js`
  - `backend/src/controllers/dispatches.controller.js`
  - `backend/src/services/dispatches.service.js`
* **Chi tiết**:
  1. Thêm route `POST /api/dispatches/bulk-delete` (đặt **trước** `/:id`, yêu cầu `authenticate` + `requirePermission('dispatch:delete')`).
  2. Body nhận: `{ ids: string[], hard?: boolean }` (validate `ids` là mảng không rỗng, giới hạn an toàn tối đa 500 bản ghi/lần).
  3. Service `bulkDeleteDispatches(ids, currentUser, { hard })`:
     - Mặc định (`hard = false`): thực hiện **xóa mềm (`deletedAt = new Date()`)** bằng `prisma.dispatch.updateMany` để an toàn dữ liệu.
     - Nếu `hard = true` (chỉ cho phép role `ADMIN`): xóa vĩnh viễn theo transaction giống `hardDeleteDispatch`.
     - Ghi 1 bản ghi `AuditLog` (`action: 'BULK_DELETE_DISPATCH'`, lưu danh sách `ids` & số lượng đã xóa).
     - Trả về `{ success: true, deletedCount, skippedCount }`.

### Giai đoạn 2: Frontend — Nút "Xóa đã chọn" & Modal Xác Nhận Kỹ Ở Trang Admin
* **File**:
  - `frontend/src/services/apiClient.ts` (thêm `bulkDeleteDispatches(ids, hard?)`)
  - `frontend/src/pages/AdminDashboard.tsx`
  - `frontend/src/components/vt/MobileFab.tsx` (tùy chọn bổ sung xóa đã chọn trên mobile cho Admin)
* **Chi tiết**:
  1. Tại thanh thao tác `tab-dispatches` trong `AdminDashboard.tsx`, ngay cạnh nút `Xuất đã chọn ({selectedIds.length})`:
     - Hiện nút đỏ **`Xóa đã chọn ({selectedIds.length})`** kèm icon `Trash2` (chỉ hiện khi `selectedIds.length > 0`).
     - Thêm nút phụ **`Bỏ chọn`** để dễ hủy nhanh nếu lỡ tick nhầm.
  2. **Hộp thoại xác nhận xóa hàng loạt (Confirm Modal)**:
     - Hiển thị rõ: *"Bạn có chắc chắn muốn xóa **N công văn** đã chọn?"*
     - Liệt kê xem trước tối đa **5 số công văn đầu tiên** (ví dụ: `12/CV-VKS`, `15/BC-UBND`... và `+ X văn bản khác`).
     - **Cơ chế chống bấm nhầm khi xóa toàn bộ / xóa nhiều (≥ 5 văn bản)**:
       - Hiển thị cảnh báo màu đỏ nổi bật (nếu đang tick toàn bộ danh sách đang lọc).
       - Nút xác nhận có trạng thái loading `"Đang xóa..."` và khóa chống bấm đúp.
     - Sau khi xóa thành công: reset `selectedIds = []`, reload danh sách công văn & thống kê, hiện Toast `"Đã xóa thành công N công văn"`.

> [!WARNING]
> Chức năng xóa hàng loạt chỉ bật trong trang **Admin (`AdminDashboard.tsx`)**, **không** bật trên các trang PVT/TP để tránh thao tác xóa nhầm từ người dùng không có quyền.

### Giai đoạn 3: Frontend — Tự Động Lọc Trùng 2 Lớp Khi Nhập Excel
* **File**:
  - `frontend/src/types/dispatch.ts` (bổ sung trường `inFileDuplicates` vào `ExcelImportAnalysis`)
  - `frontend/src/services/excelService.ts`
  - `frontend/src/components/ExcelImportModal.tsx`
* **Chi tiết**:
  1. **Lớp 1 — Tự động lọc trùng ngay trong file Excel (`excelService.ts`)**:
     - Dùng khóa tổ hợp chuẩn **`soCongVan | donViBanHanh | year`** (đồng nhất với Phương án 1 đã triển khai).
     - Khi duyệt các dòng Excel, nếu gặp dòng có khóa tổ hợp đã xuất hiện trước đó trong cùng file:
       - Giữ dòng đầu tiên, **tự động loại bỏ dòng trùng lặp** khỏi `parsedItems`.
       - Lưu danh sách dòng đã loại vào `inFileDuplicates` (`rowIndex`, `soCongVan`, `tenCongVan`, `donViBanHanh`, `year`).
  2. **Lớp 2 — Tự động lọc trùng với hệ thống (`ExcelImportModal.tsx`)**:
     - Đổi chiến lược mặc định từ `'UPDATE_EXISTING'` sang **`'SKIP_EXISTING'`** (nhãn rõ ràng: *"Tự động bỏ qua dòng trùng — Chỉ nhập văn bản mới"*).
     - Khi có `inFileDuplicates.length > 0`, hiển thị thông báo nổi bật: **"Đã tự động lọc bỏ X dòng bị trùng ngay trong file Excel"** kèm nút mở xem nhanh danh sách các dòng đã lọc.
     - Vẫn giữ tùy chọn cho người dùng chuyển sang *"Cập nhật các dòng trùng"* nếu họ chủ đích muốn ghi đè dữ liệu cũ bằng file Excel mới.
     - Ở bước commit import: đảm bảo không bao giờ gọi `createDispatch` cho dòng bị đánh dấu `SKIP`, và hiển thị tổng kết rõ: *"Đã nhập mới X văn bản, bỏ qua Y văn bản trùng (Z trùng hệ thống, W trùng trong file)"*.

---

## 3. Kế Hoạch Kiểm Thử (Verification Plan)

### Kiểm thử tự động (API & Build)
1. Test API `POST /api/dispatches/bulk-delete`:
   - Tạo 3 công văn test `QA-BULK-1..3` → gọi `POST /api/dispatches/bulk-delete` với 3 ID → trả `200 OK`, `deletedCount: 3`.
   - Kiểm tra user không có quyền (`tp1`) gọi `bulk-delete` → bị chặn `403 Forbidden`.
   - Kiểm tra `GET /api/dispatches` không còn 3 công văn vừa xóa, AuditLog có ghi nhận `BULK_DELETE_DISPATCH`.
2. Kiểm tra `node --check` cho các file backend và `npm --prefix frontend run lint` + `build` đạt 0 lỗi mới.

### Kiểm thử thủ công (UI Admin & Excel)
1. **Admin Bulk Delete**:
   - Vào Admin → Công văn → tick chọn 2 dòng → bấm **Xóa đã chọn (2)** → xác nhận hộp thoại hỏi lại hiện đúng 2 số công văn → bấm Hủy (không xóa) → bấm lại và xác nhận Xóa → 2 dòng biến mất, Toast báo thành công.
   - Tick checkbox **chọn toàn bộ** → bấm **Xóa đã chọn (N)** → kiểm tra cảnh báo xóa toàn bộ hiện rõ ràng.
2. **Excel Tự động lọc trùng**:
   - Tạo file Excel test chứa: 2 dòng mới hoàn toàn + 1 dòng bị lặp 2 lần ngay trong file + 1 dòng trùng với công văn đã có trên hệ thống.
   - Tải lên modal Nhập Excel → xác nhận hệ thống báo **tự động lọc bỏ 1 dòng trùng trong file**, mặc định **bỏ qua 1 dòng trùng hệ thống**, và chỉ nhập đúng **2 văn bản mới** không báo lỗi 400.
