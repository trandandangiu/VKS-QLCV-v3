# PLAN: Triển Khai (Deploy) VKS-QLCV-v3 Lên Server Đang Có Dữ Liệu Sẵn (Zero Data Loss)

> **Mục tiêu**: Cập nhật toàn bộ các tính năng mới (Admin Dashboard 7 module, Giao diện Mobile, Xuất/Nhập Excel chuẩn 11 cột, Sửa số công văn, Quy tắc trùng số theo Năm + Đơn vị ban hành + Bộ lọc Năm công tác, Fix phân công & thông báo) lên Server Production **an toàn 100%, tuyệt đối không mất hay ghi đè dữ liệu hiện có**.

---

## 1. Phân Tích Rủi Ro & Tác Động Dữ Liệu (Terrain Analysis)

> [!IMPORTANT]
> **Tin tốt về Cơ sở dữ liệu (Database):**
> Toàn bộ các thay đổi trong đợt cập nhật này **KHÔNG thay đổi cấu trúc bảng (Schema)** trong `backend/prisma/schema.prisma` và **KHÔNG có Prisma Migration mới**.
> - Chỉ cập nhật mã nguồn Backend (`backend/src/services/...`) và Frontend (`frontend/src/...`, `frontend/vite.config.ts`).
> - Dữ liệu công văn, người dùng, phòng ban, phân quyền, lịch sử xử lý hiện có trên Server **hoàn toàn tương thích 100%** với phiên bản mới.

> [!CAUTION]
> **3 Lệnh TUYỆT ĐỐI CẤM CHẠY trên Server Production:**
> 1. ❌ `npx prisma migrate reset` (xóa sạch toàn bộ DB).
> 2. ❌ `npx prisma db push --force-reset` (xóa sạch bảng).
> 3. ❌ `npm run seed` / `node prisma/seed.js` (có nguy cơ ghi đè mật khẩu Admin hoặc dữ liệu mẫu lên dữ liệu thật).
> 4. ❌ `docker compose down -v` (cờ `-v` sẽ xóa toàn bộ Volume dữ liệu PostgreSQL!).

### Danh sách thay đổi sẽ đưa lên Server
- **Backend (3 file)**:
  - `backend/src/services/dispatches.service.js`: Quy tắc trùng số theo `Số CV + Đơn vị ban hành + Năm`, thêm `reopenDispatch`, tự động `HOAN_THANH` khi không có hạn xử lý.
  - `backend/src/services/assignments.service.js`: Cho phép phân công PVT/TP trên mọi trạng thái (kể cả `QUA_HAN`, `SAP_DEN_HAN`).
  - `backend/src/services/notification.helper.js`: Bỏ đẩy Web Push trùng lặp, đồng bộ ID thông báo thật qua SSE, hỗ trợ Admin.
- **Frontend (20+ file)**:
  - Bộ lọc Năm công tác (`VtFilterBar`, `VienTruongDashboard`, `AdminDashboard`, `filters.ts`).
  - Sửa số/ký hiệu công văn trong `DispatchDetailDrawer.tsx`.
  - Admin Dashboard tinh gọn 7 module (`AdminUsersManager`, `AdminRolesPermissions`, `AdminStatsView`).
  - Giao diện Mobile (Bottom Sheet filter, Card có checkbox & Sửa/Xóa, Bottom Nav Admin, Modal full-screen).
  - Xuất/Nhập Excel 11 cột chuẩn có đối chiếu khóa tổ hợp `Số CV | Đơn vị | Năm`.
  - `frontend/vite.config.ts`: Tăng giới hạn precache PWA lên `5 MiB`.

---

## 2. Kế Hoạch Triển Khai Theo Từng Giai Đoạn (Phase-by-Phase)

### Giai đoạn 1: Đóng gói & Đẩy mã nguồn sạch từ máy Local lên Git
*Mục tiêu: Đảm bảo chỉ đẩy code nguồn sạch lên `origin` (`github.com/trandandangiu/VKS-QLCV-v3.git`), không dính file `.env`, file test hay file rác.*

1. **Kiểm tra `.gitignore`**: Đảm bảo `.env`, `node_modules/`, `frontend/dist/`, `exports/` không bị track bởi Git.
2. **Kiểm tra lại bản build Frontend tại Local**:
   ```bash
   npm --prefix frontend run build
   ```
   *(Phải đạt exit code 0, không lỗi build Vite/Workbox)*.
3. **Commit & Push lên nhánh triển khai** (ví dụ `main`):
   - Chỉ `git add` các file mã nguồn trong `backend/src/` và `frontend/` (cân nhắc không đẩy `.agent/`, `PLAN-*.md` lên nhánh production nếu muốn repo gọn).
   - Tạo tag phiên bản trước khi deploy (ví dụ: `v3.1.0-year-filter-mobile`) để dễ dàng rollback.

---

### Giai đoạn 2: Sao Lưu Dữ Liệu Bắt Buộc Trên Server (Backup First)
*Mục tiêu: Có bản sao lưu toàn vẹn Database + file upload trước khi chạm vào bất kỳ tiến trình nào.*

> [!WARNING]
> **Không bao giờ bỏ qua bước này**, kể cả khi đợt update không đổi schema DB.

1. **Backup PostgreSQL (nếu DB chạy Docker container `qlcv_postgres`)**:
   ```bash
   mkdir -p ~/backups
   docker exec -t qlcv_postgres pg_dump -U qlcv_app -d qlcv_db --clean --if-exists > ~/backups/qlcv_db_$(date +%Y%m%d_%H%M%S).sql
   ```
   *(Nếu PostgreSQL cài trực tiếp trên Server: `pg_dump -U qlcv_app -h localhost -p 5432 qlcv_db > ~/backups/qlcv_db_$(date +%Y%m%d_%H%M%S).sql`)*
2. **Kiểm tra kích thước file backup** (phải > 0 bytes):
   ```bash
   ls -lh ~/backups/qlcv_db_*.sql
   ```
3. **Backup thư mục file đính kèm (nếu có)** (`backend/uploads`) và lưu lại commit hash hiện tại đang chạy trên server:
   ```bash
   git rev-parse HEAD > ~/backups/last_good_commit.txt
   ```

---

### Giai đoạn 3: Cập Nhật Code & Build Trên Server (Downtime < 15 giây)
*Mục tiêu: Kéo code mới, giữ nguyên file `.env` và dữ liệu thật của Server, build lại Frontend rồi khởi động lại Backend.*

1. **Giữ nguyên cấu hình môi trường Server**:
   - Đảm bảo file `backend/.env` và `frontend/.env.production` (nếu có) không bị ghi đè.
   - Nếu trên server có sửa tay file nào, chạy `git status` để kiểm tra trước khi `git pull`.
2. **Kéo mã nguồn mới**:
   ```bash
   git pull origin main
   ```
3. **Cập nhật Backend (không đụng DB)**:
   ```bash
   cd backend
   npm ci --omit=dev
   npx prisma generate
   # Chỉ kiểm tra trạng thái migration (KHÔNG chạy reset/seed):
   npx prisma migrate status
   # Nếu server thiếu migration cũ nào đó (như add_ngay_van_ban), chạy lệnh an toàn:
   npx prisma migrate deploy
   ```
   > [!NOTE]
   > `npx prisma migrate deploy` là lệnh **an toàn cho Production**: nó chỉ áp dụng các migration chưa chạy (nếu có) và tuyệt đối không xóa dữ liệu. Nếu Server đã đủ 5 migration hiện tại, lệnh này sẽ báo *"No pending migrations to apply"* và không sửa gì cả.
4. **Build lại Frontend Production**:
   ```bash
   cd ../frontend
   npm ci
   npm run build
   ```
   - Nếu dùng Nginx phục vụ trực tiếp thư mục `frontend/dist`, bản build mới sẽ có hiệu lực ngay (hoặc copy `dist/` sang `/var/www/...` tùy cấu hình Nginx hiện tại).
5. **Khởi động lại Backend (Zero/Minimal Downtime)**:
   - Nếu dùng **PM2**:
     ```bash
     pm2 reload vks-qlcv-backend --update-env
     pm2 logs vks-qlcv-backend --lines 50
     ```
   - Nếu dùng **systemd**:
     ```bash
     sudo systemctl restart vks-qlcv-backend
     sudo journalctl -u vks-qlcv-backend -n 50 --no-pager
     ```
   - Nếu dùng **Docker** cho app:
     ```bash
     docker compose up -d --build --no-deps backend frontend
     ```
     *(Lưu ý: dùng `--no-deps` để **không khởi động lại** container `postgres` đang chạy).*

---

### Giai đoạn 4: Lưu Ý Quan Trọng Về PWA & Cache Trình Duyệt
- Vì dự án dùng `vite-plugin-pwa` (Service Worker), người dùng cũ mở web có thể vẫn thấy bản cache cũ trong vài giây đầu cho đến khi reload.
- Hướng dẫn cán bộ/người dùng bấm **Ctrl + Shift + R** (trên máy tính) hoặc đóng hẳn app/tab mở lại (trên điện thoại) để nạp giao diện mới.

---

## 3. Kế Hoạch Kiểm Tra Sau Deploy (Verification Plan)

### Kiểm tra tự động / CLI trên Server
1. Kiểm tra Health API:
   ```bash
   curl -s http://localhost:3000/api/health
   ```
2. Kiểm tra số lượng bản ghi DB trước & sau deploy phải **khớp 100%**:
   ```bash
   docker exec -t qlcv_postgres psql -U qlcv_app -d qlcv_db -c "SELECT count(*) FROM dispatches; SELECT count(*) FROM users;"
   ```

### Kiểm tra thủ công trên trình duyệt (Desktop & Mobile)
1. **Đăng nhập bằng tài khoản thật** (Admin & Viện trưởng) → Xác nhận danh sách công văn cũ hiển thị đầy đủ, không mất dữ liệu.
2. **Kiểm tra bộ lọc Năm công tác**: Chọn năm `2026` / `Tất cả các năm` → lọc chính xác.
3. **Kiểm tra sửa Số công văn**: Mở chi tiết 1 công văn thử nghiệm → thấy ô sửa Số/Ký hiệu văn bản hoạt động.
4. **Kiểm tra trùng số khác năm / khác đơn vị**: Thử tạo 1 công văn test cùng số nhưng khác năm → cho phép; cùng năm + cùng đơn vị → báo lỗi chặn đúng; sau đó xóa bản ghi test.
5. **Kiểm tra trên điện thoại**: Mở trình duyệt điện thoại kiểm tra Bottom Sheet bộ lọc, danh sách dạng thẻ, thanh điều hướng Admin.

---

## 4. Phương Án Rollback Khẩn Cấp (Trong 2 Phút Nếu Có Lỗi)

Nếu phát hiện lỗi nghiêm trọng sau khi deploy:
1. **Quay lại commit cũ**:
   ```bash
   git checkout $(cat ~/backups/last_good_commit.txt)
   cd frontend && npm run build
   pm2 reload vks-qlcv-backend
   ```
2. **Chỉ khôi phục DB nếu dữ liệu bị ảnh hưởng** (thực tế đợt update này không đổi schema nên hầu như không cần):
   ```bash
   docker exec -i qlcv_postgres psql -U qlcv_app -d qlcv_db < ~/backups/qlcv_db_YYYYMMDD_HHMMSS.sql
   ```
