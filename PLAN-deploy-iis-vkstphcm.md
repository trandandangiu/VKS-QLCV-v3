# PLAN: Triển Khai VKS-QLCV-v3 Lên Windows Server IIS (`https://vkstphcm.gov.vn/qlcv/`)

> **Mục tiêu**: Đưa toàn bộ hệ thống **VKS-QLCV-v3** (Frontend React/Vite/PWA + Backend Node.js/Express + PostgreSQL 16) lên máy chủ Windows Server `WIN-KK4NVG00ST2` dưới nhánh con **`https://vkstphcm.gov.vn/qlcv/`** của IIS, **hoàn toàn cô lập và không ảnh hưởng** đến website chính `vkstphcm.gov.vn`.

---

## 1. Kiến Trúc Triển Khai Trên Windows Server IIS

```mermaid
flowchart LR
    User["Trình duyệt / Điện thoại (HTTPS)"] --> IIS["IIS: https://vkstphcm.gov.vn/qlcv/"]
    IIS -- "File tĩnh (JS/CSS/Icons/SPA)" --> Dist["Thư mục qlcv/ (frontend/dist + web.config)"]
    IIS -- "URL Rewrite + ARR: /qlcv/api/*" --> BE["Node.js Backend (127.0.0.1:3000 - Windows Service / PM2)"]
    BE --> PG["PostgreSQL 16 (127.0.0.1:5432)"]
```

> [!IMPORTANT]
> **Lợi thế lớn trên máy chủ IIS hiện tại:**
> 1. Website `vkstphcm.gov.vn` đã có sẵn **HTTPS (cổng 443)** → PWA cài app lên điện thoại và thông báo đẩy Web Push (`VAPID`) sẽ hoạt động đầy đủ 100%.
> 2. IIS trên máy đã cài sẵn **URL Rewrite** và **Server Farms (ARR)** → có thể Reverse Proxy thẳng `/qlcv/api/*` vào Backend `127.0.0.1:3000` mà **không cần mở thêm cổng firewall** và **không đụng vào `/api` của website gốc `vkstphcm.gov.vn`**.

---

## 2. Phân Tích 6 Điểm Bắt Buộc Phải Chuẩn Hóa Trước Khi Build & Push

| # | Hạng mục | Hiện trạng trong code | Thay đổi cần làm |
|---|---|---|---|
| **1** | **Vite Base Path & PWA** (`frontend/vite.config.ts`) | Mặc định `base: '/'`, `scope: '/'`, `start_url: '/'` | Đọc `VITE_BASE_PATH` (mặc định `/`, build cho IIS đặt `/qlcv/`). Cập nhật `scope`, `start_url`, `icons`, `shortcuts` theo `base`. |
| **2** | **React Router** (`frontend/src/main.tsx`) | `<BrowserRouter>` không có `basename` | Đổi thành `<BrowserRouter basename={import.meta.env.BASE_URL}>` để điều hướng chuẩn `/qlcv/login`, `/qlcv/vt`, `/qlcv/admin`... |
| **3** | **Đường dẫn API Frontend** (`apiClient.ts`, `adminApi.ts`, `pushService.ts`, `useSSE.ts`, `attachments`) | Đang hardcode `/api` (sẽ gọi nhầm lên `vkstphcm.gov.vn/api`) | Gom về 1 hằng số dùng chung `API_BASE = import.meta.env.VITE_API_BASE || '/api'` (khi build IIS đặt `VITE_API_BASE=/qlcv/api`). |
| **4** | **CORS Backend** (`backend/src/server.js`) | Chưa có domain `vkstphcm.gov.vn` | Bổ sung `https://vkstphcm.gov.vn` và `http://vkstphcm.gov.vn` vào danh sách `allowed` CORS. |
| **5** | **Chống treo Push / 401** (`pushService.ts`, `useNotifications.ts`, `push.routes.js`) | Thiếu `res.ok`, timeout `AbortController`, dễ gọi 401 khi chưa đăng nhập | Giữ nguyên `vapid-public-key`, thêm kiểm tra `res.ok` + `try/catch` + timeout và chỉ gọi API thông báo/SSE khi đã có token. |
| **6** | **IIS `web.config`** (`frontend/public/web.config` hoặc template `deploy/iis/web.config`) | Chưa có file cấu hình URL Rewrite cho IIS | Tạo sẵn `web.config` gồm 2 rule: Proxy `^api/(.*)` → `http://127.0.0.1:3000/api/{R:1}` và SPA Fallback → `/qlcv/index.html`. |

---

## 3. Kế Hoạch Triển Khai Theo Từng Giai Đoạn (Phase-by-Phase)

### Giai đoạn 1: Chuẩn Hóa Code Hỗ Trợ Sub-path `/qlcv/` & Fix Push/401 (Tại máy Dev)
*Đảm bảo code chạy tốt ở cả 2 môi trường: Local/VPS gốc (`/`) và IIS sub-path (`/qlcv/`) thông qua biến môi trường.*

1. **Frontend**:
   - Tạo helper tập trung `frontend/src/config/env.ts` xuất `API_BASE` (`import.meta.env.VITE_API_BASE || '/api'`) và `BASE_PATH` (`import.meta.env.BASE_URL`).
   - Cập nhật `frontend/vite.config.ts` hỗ trợ `VITE_BASE_PATH` cho `base`, PWA `manifest` (`scope`, `start_url`, `icons`, `shortcuts`).
   - Cập nhật `frontend/src/main.tsx` dùng `<BrowserRouter basename={import.meta.env.BASE_URL}>`.
   - Thay toàn bộ đường dẫn hardcode `/api` trong `apiClient.ts`, `adminApi.ts`, `pushService.ts`, `useSSE.ts` (và các link tải file đính kèm) sang `API_BASE`.
   - Áp dụng bản sửa chống treo `fetch`/`res.ok`/timeout và chặn `401` khi chưa đăng nhập từ `PLAN-fix-vapid-push-and-fetch.md`.
   - Thêm script `build:iis` trong `frontend/package.json` (`VITE_BASE_PATH=/qlcv/ VITE_API_BASE=/qlcv/api vite build`) và file mẫu `deploy/iis/web.config`.
2. **Backend**:
   - Cập nhật whitelist CORS trong `backend/src/server.js` thêm `https://vkstphcm.gov.vn` và `http://vkstphcm.gov.vn` (cộng thêm hỗ trợ `process.env.CORS_ORIGINS`).
   - Cập nhật `GET /api/push/vapid-public-key` trong `backend/src/routes/push.routes.js` xử lý an toàn khi thiếu env `VAPID_PUBLIC_KEY`.
3. **Commit & Push lên Git**:
   - Kiểm tra build `npm run build` (chuẩn `/`) và `npm run build:iis` (chuẩn `/qlcv/`) đều PASS 100%, sau đó push sạch lên `origin main`.

---

### Giai đoạn 2: Cài Đặt Hạ Tầng Trên Windows Server (`WIN-KK4NVG00ST2`)
*Thực hiện 1 lần duy nhất trên máy chủ Windows Server:*

1. **Cài PostgreSQL 16 (Windows)** (nếu máy chủ chưa có):
   - Tạo database `qlcv_db` và user `qlcv_app` với mật khẩu mạnh.
2. **Cài Node.js 20 LTS (Windows)** và **PM2 + pm2-windows-startup** (hoặc **NSSM**) để chạy Backend như một Windows Service tự bật khi khởi động lại máy chủ.
3. **Bật Proxy trong IIS ARR**:
   - Mở IIS Manager → chọn node gốc `WIN-KK4NVG00ST2` → mở **Application Request Routing Cache** → **Server Proxy Settings** → tích **Enable proxy** → Apply.
   - *(Lưu ý: Bật Enable Proxy chỉ cho phép các rule Rewrite trỏ tới `http://127.0.0.1:3000` hoạt động, không làm ảnh hưởng các site đang chạy khác).*

---

### Giai đoạn 3: Deploy Backend & Dữ Liệu Lên Windows Server

1. **Đặt mã nguồn Backend** tại thư mục riêng ngoài `wwwroot` (ví dụ `C:\VKS-QLCV\backend` — tuyệt đối không để `backend/` hay `.env` trong thư mục web public của IIS!).
2. **Tạo file `C:\VKS-QLCV\backend\.env`**:
   - Cấu hình `PORT=3000`, `DATABASE_URL`, `JWT_SECRET`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT=mailto:admin@vkstphcm.gov.vn`.
3. **Cài package & Khởi tạo DB**:
   ```powershell
   cd C:\VKS-QLCV\backend
   npm ci --omit=dev
   npx prisma generate
   npx prisma migrate deploy
   ```
   - **Nếu chuyển dữ liệu từ VPS cũ sang**: nạp file backup `qlcv_20261201_1653.sql` vào `qlcv_db` bằng `psql` (và copy thư mục `uploads/`).
   - **Nếu chạy mới tinh**: chạy `npm run seed` 1 lần duy nhất.
4. **Khởi chạy Backend chạy nền vĩnh viễn**:
   ```powershell
   pm2 start src/server.js --name vks-qlcv-backend
   pm2 save
   ```
   - Kiểm tra nhanh tại máy chủ: `curl http://127.0.0.1:3000/api/health` → trả `{"success":true,"message":"Backend đang chạy"}`.

---

### Giai đoạn 4: Deploy Frontend Lên Thư Mục IIS `vkstphcm.gov.vn\qlcv`

> [!WARNING]
> **Không xóa nhầm các thư mục của website chính (`bin`, `Content`, `Views`, `Scripts`...).** Chỉ thao tác bên trong thư mục vật lý của ứng dụng con **`qlcv`**.

1. **Chuyển `qlcv` thành IIS Application** (nếu hiện tại mới là thư mục thường — trên ảnh đã có biểu tượng quả cầu ứng dụng màu xanh ở `qlcv` nên đã là Application sẵn!).
2. **Build bản IIS**:
   ```powershell
   cd frontend
   npm run build:iis
   ```
3. **Copy toàn bộ nội dung trong `frontend/dist/*`** và file **`web.config`** vào thư mục vật lý của `qlcv` trên IIS (có thể chuột phải vào `qlcv` → *Explore* trên IIS Manager để mở đúng thư mục).
4. **Cấu hình `web.config` trong thư mục `qlcv`** gồm:
   - Rule 1: `^api/(.*)` → Reverse Proxy sang `http://127.0.0.1:3000/api/{R:1}`.
   - Rule 2: SPA Fallback (không phải file/thư mục thật, không phải `api/`) → Rewrite về `/qlcv/index.html`.
   - Khai báo MIME type cho `.webmanifest` (`application/manifest+json`) và `.mjs` (`application/javascript`) để PWA hoạt động chuẩn trên IIS.

---

## 4. Kế Hoạch Kiểm Thử Sau Triển Khai (Verification Plan)

1. **Kiểm tra website gốc không bị ảnh hưởng**:
   - Mở `https://vkstphcm.gov.vn/` → chạy bình thường 100%.
2. **Kiểm tra Backend qua Reverse Proxy IIS**:
   - Mở `https://vkstphcm.gov.vn/qlcv/api/health` → trả `200 OK` JSON.
   - Mở `https://vkstphcm.gov.vn/qlcv/api/push/vapid-public-key` → trả `200 OK` (không 401, không 404).
3. **Kiểm tra Frontend & SPA Routing**:
   - Mở `https://vkstphcm.gov.vn/qlcv/` → tự chuyển sang `https://vkstphcm.gov.vn/qlcv/login`, hiển thị đầy đủ CSS/icon, Console không lỗi 404/401.
   - Đăng nhập Admin / Viện trưởng → vào `/qlcv/vt`, bấm **F5 (Refresh)** → vẫn giữ đúng trang, không bị 404 IIS.
4. **Kiểm tra Realtime SSE & Mobile**:
   - Mở DevTools → tab Network kiểm tra `/qlcv/api/sse/stream` kết nối thành công (`200 text/event-stream`).
   - Mở `https://vkstphcm.gov.vn/qlcv/` trên điện thoại → kiểm tra cài PWA, bộ lọc Năm công tác, sửa Số công văn.

---

## 5. Cần Xác Nhận Trước Khi Thực Thi (`/create`)
1. Trên máy chủ `WIN-KK4NVG00ST2` hiện **đã cài sẵn Node.js và PostgreSQL** chưa, hay bạn đang định trỏ API sang VPS Linux cũ (`103.200.23.170`)?
2. Bạn muốn **dữ liệu mới tinh** hay **chuyển dữ liệu từ VPS cũ** sang máy chủ Windows này?
