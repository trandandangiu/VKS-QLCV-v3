# PLAN: Chuẩn Hóa Xử Lý Lỗi `vapid-public-key` & Chống Treo Web Push / Fetch 401

> **Mục tiêu**: Giải đáp tên route `vapid-public-key`, xử lý triệt để lỗi thiếu `response.ok` / `try-catch` / timeout trong luồng gọi Web Push & thông báo ở Frontend để không bao giờ bị treo khi chưa đăng nhập (`401`) hoặc khi chạy không có Service Worker/HTTPS.

---

## 1. Phân Tích Hiện Trạng (Terrain Analysis)

### ❓ Có nên đổi `vapid-public-key` thành `valid-public-key` không?
> [!CAUTION]
> **KHÔNG ĐỔI sang `valid-public-key`!**
> - `VAPID` **không phải lỗi chính tả của từ `valid`**. Đây là từ viết tắt chuẩn quốc tế của giao thức Web Push (RFC 8292): **VAPID = Voluntary Application Server Identification**.
> - Backend hiện đã khai báo đúng `GET /api/push/vapid-public-key` (công khai, không yêu cầu đăng nhập) tại `backend/src/routes/push.routes.js` (dòng 12–17) và Frontend đang gọi khớp tại `frontend/src/services/pushService.ts` (dòng 32).
> - Nếu đổi sang `valid-public-key` sẽ vừa sai chuẩn Web Push vừa có nguy cơ gây `404 Not Found` nếu BE/FE lệch phiên bản.

### 🔍 4 Điểm Yếu Thực Tế Đã Tìm Thấy Trong Mã Nguồn

| # | File | Vấn đề thực tế | Hệ quả |
|---|---|---|---|
| **1** | `frontend/src/services/pushService.ts` (`getVapidPublicKey`, `subscribe`, `unsubscribe`, `testPush`) | Không kiểm tra `if (!res.ok)` trước khi `await res.json()`, không có `AbortController` timeout | Khi server/proxy trả `401`, `404`, `502` (HTML hoặc lỗi auth), hàm parse JSON lỗi hoặc không xử lý rõ ràng |
| **2** | `frontend/src/services/pushService.ts` (dòng 50, 76, 124) | Gọi thẳng `await navigator.serviceWorker.ready` không có timeout và không kiểm tra `window.isSecureContext` | Khi mở web bằng `http://` (không phải HTTPS) hoặc SW chưa kích hoạt, **`navigator.serviceWorker.ready` TREO VĨNH VIỄN (never resolves)** |
| **3** | `backend/src/routes/push.routes.js` (dòng 12–17) | Trả `success: true` ngay cả khi `process.env.VAPID_PUBLIC_KEY` bị thiếu/rỗng trên VPS | Frontend nhận `publicKey: undefined` nhưng tưởng thành công, gây lỗi khi decode Base64 |
| **4** | `frontend/src/hooks/useNotifications.ts` (dòng 23–41) | `loadInitial()` gọi `getNotifications()` & `getUnreadCount()` ngay khi mount mà không kiểm tra đã có `access_token` chưa | Nếu chưa đăng nhập vẫn bắn request dẫn đến `401 Unauthorized` trên console/network |

---

## 2. Kế Hoạch Triển Khai (Phase-by-Phase)

### Giai đoạn 1: Gia cố Frontend `pushService.ts` (Chống treo + Kiểm tra `res.ok` & `try/catch`)
- **File**: `frontend/src/services/pushService.ts`
- **Thay đổi**:
  1. Giữ nguyên đường dẫn chuẩn `/api/push/vapid-public-key`.
  2. Thêm helper `fetchWithTimeout(url, options, timeoutMs = 8000)` dùng `AbortController` để không bao giờ treo request.
  3. Thêm helper `getReadyServiceWorker(timeoutMs = 5000)` kiểm tra `window.isSecureContext` + `navigator.serviceWorker.getRegistration()` và dùng `Promise.race` chống treo vĩnh viễn tại `navigator.serviceWorker.ready`.
  4. Trong `getVapidPublicKey()`, `subscribe()`, `unsubscribe()`, `testPush()`:
     - Bắt buộc kiểm tra `if (!res.ok)` (đặc biệt xử lý êm `401`/`403`/`503` không làm đứng UI).
     - Kiểm tra `typeof data?.publicKey === 'string' && data.publicKey.trim().length > 0` trước khi decode Base64.
     - Bọc `try/catch` đầy đủ cho mọi thao tác `fetch` và `res.json()`.

### Giai đoạn 2: Chặn gọi API cần đăng nhập khi chưa có Token
- **File**: `frontend/src/hooks/useNotifications.ts`
- **Thay đổi**:
  - Kiểm tra `apiClient.getToken()` trước khi gọi `getNotifications()` / `getUnreadCount()` và bật `useSSE({ enabled: Boolean(token) })` để không bắn `401` khi khách chưa đăng nhập.

### Giai đoạn 3: Bảo vệ Backend `push.routes.js`
- **File**: `backend/src/routes/push.routes.js`
- **Thay đổi**:
  - Trong `GET /api/push/vapid-public-key`: nếu `process.env.VAPID_PUBLIC_KEY` chưa được cấu hình trên VPS, trả `200` với `{ success: false, publicKey: null, message: 'Web Push chưa được cấu hình trên server' }` thay vì `success: true` kèm `undefined`.

---

## 3. Kế Hoạch Kiểm Thử (Verification Plan)

1. **Chưa đăng nhập (Guest / không có token)**:
   - Mở trang chủ ở chế độ ẩn danh → kiểm tra tab Network & Console không có lỗi `401` hay Promise treo vô hạn.
   - Gọi `GET /api/push/vapid-public-key` không kèm `Authorization` header → trả `200 OK` (không bao giờ `401`).
2. **Giả lập lỗi `401` / `502` / không có HTTPS**:
   - `pushService.getVapidPublicKey()` trả về `null` sạch sẽ trong < 8s, không throw unhandled rejection, không treo trang.
   - `pushService.isSubscribed()` và `subscribe()` thoát an toàn trong <= 5s khi không có Service Worker.
3. **Build kiểm tra**:
   - `node --check backend/src/routes/push.routes.js` → exit 0.
   - `npm --prefix frontend run build` → exit 0.
