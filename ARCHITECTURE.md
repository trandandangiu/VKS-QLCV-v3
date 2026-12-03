# KIẾN TRÚC HỆ THỐNG VKS-QLCV-v3
> **Hệ thống Quản lý Công văn & Điều hành Công việc Viện Kiểm Sát Nhân Dân (Phiên bản 3)**  
> *Tài liệu phân tích và mô tả kiến trúc kỹ thuật dự án trước khi thực hiện phát triển / refactor.*

---

## 1. TỔNG QUAN HỆ THỐNG (SYSTEM OVERVIEW)

Hệ thống **VKS-QLCV-v3** là giải pháp phần mềm chuyên biệt phục vụ công tác quản lý văn bản, điều hành phân công và giám sát tiến độ xử lý công văn, án vụ và chuyên đề công tác trong hệ thống Viện Kiểm sát Nhân dân (VKSND).

### Mục tiêu cốt lõi:
1. **Phân cấp điều hành chính xác**: Mô phỏng trung thực quy trình điều hành theo thứ bậc ngành: **Viện trưởng (VT) ➔ Phó Viện trưởng phụ trách khối (PVT) ➔ Trưởng phòng chuyên môn (TP) ➔ Kiểm sát viên / Cán bộ phụ trách**.
2. **Minh bạch tiến độ & Luân chuyển**: Ghi nhận toàn bộ vết lịch sử phân công (`assignments`), báo cáo tiến độ (`reports`), trả lại/từ chối giải quyết (`rejections`) và tài liệu đính kèm (`attachments`).
3. **Cảnh báo & Realtime**: Hỗ trợ đồng thời **Server-Sent Events (SSE)** và **Web Push Notifications (PWA)** giúp lãnh đạo và cán bộ nắm bắt chỉ đạo tức thời.
4. **Bảo mật & Kiểm toán**: Áp dụng RBAC (Role-Based Access Control) đa tầng kết hợp 2FA TOTP và ghi nhật ký kiểm toán hệ thống (`audit_logs`) toàn diện.

---

## 2. KIẾN TRÚC TỔNG THỂ (HIGH-LEVEL ARCHITECTURE)

Dự án được tổ chức theo mô hình **Client-Server Monorepo** tách bạch rõ ràng giữa Frontend và Backend, kết nối qua RESTful API, SSE Stream và Cloudflare Tunnel cho môi trường mạng nội bộ/public.

```mermaid
graph TD
    subgraph ClientLayer["Lớp Client / Giao diện người dùng"]
        WebDesktop["Trình duyệt Desktop (React 19 + Vite)"]
        MobilePWA["Thiết bị di động (PWA + Service Worker)"]
    end

    subgraph GatewayLayer["Mạng & Điều hướng (Gateway / Ingress)"]
        CFTunnel["Cloudflare Tunnel (vksqlcv.com)"]
        CorsLogger["CORS & Request Logger Middleware"]
    end

    subgraph BackendLayer["Lớp Máy chủ Backend (Node.js + Express 5)"]
        AuthModule["Xác thực & Phân quyền (JWT + RBAC + TOTP)"]
        ControllerLayer["Lớp Điều khiển (Controllers)"]
        ServiceLayer["Lớp Nghiệp vụ (Services)"]
        RealtimeHub["SSE Service & Web-Push Service"]
    end

    subgraph DataLayer["Lớp Dữ liệu & Lưu trữ (Data Tier)"]
        PrismaORM["Prisma ORM Client"]
        PostgresDB[("PostgreSQL 16 (qlcv_db)")]
        RedisCache[("Redis 7 Cache / Session")]
        FileSystem["Lưu trữ Tệp đính kèm (Uploads)"]
    end

    WebDesktop -->|HTTPS / REST API| CFTunnel
    MobilePWA -->|Web Push / PWA| CFTunnel
    CFTunnel --> CorsLogger
    CorsLogger --> BackendLayer

    ControllerLayer --> ServiceLayer
    ServiceLayer --> RealtimeHub
    ServiceLayer --> PrismaORM
    PrismaORM --> PostgresDB
    BackendLayer -.-> RedisCache
    ServiceLayer --> FileSystem
    RealtimeHub -.->|SSE Stream / VAPID Push| ClientLayer
```

---

## 3. TECH STACK CHI TIẾT

| Phân hệ | Công nghệ | Phiên bản | Vai trò & Đặc điểm |
| :--- | :--- | :--- | :--- |
| **Backend Runtime** | Node.js | v20+ / ES Modules | Môi trường thực thi sử dụng chuẩn `"type": "module"` |
| **Backend Framework**| Express.js | 5.2.x | REST API Server tốc độ cao, middleware linh hoạt |
| **ORM / Data Access**| Prisma ORM | 6.19.x | Quản lý schema, migrations và truy vấn type-safe |
| **Cơ sở dữ liệu** | PostgreSQL | 16-Alpine | RDBMS chính, lưu trữ quan hệ phân cấp phức tạp |
| **Caching / Memory** | Redis | 7-Alpine | Cấu hình trong Docker phục vụ cache / queue |
| **Frontend Framework**| React | 19.0.x | UI Library phiên bản mới nhất, quản lý state hiện đại |
| **Ngôn ngữ Frontend**| TypeScript | 5.8.x | Đảm bảo tính chặt chẽ về dữ liệu và refactor an toàn |
| **Build Tool** | Vite | 6.2.x | Tốc độ dev server cực nhanh, bundle tối ưu |
| **Routing** | React Router | 7.18.x | Điều hướng client-side với route guards phân quyền |
| **Styling** | Tailwind CSS | 4.1.x | Tiện ích CSS hiện đại kết hợp CSS variables |
| **Motion & Icon** | Lucide-React / Motion | 0.546 / 12.23 | Biểu tượng chuẩn hóa và hiệu ứng giao diện mượt mà |
| **Xử lý Dữ liệu/File**| ExcelJS / XLSX | 4.4 / 0.18 | Import/Export báo cáo công văn ra bảng tính Excel |
| **PWA & Offline** | Vite-PWA / Workbox | 1.3 / 7.4 | Cài đặt ứng dụng như app mobile, cache offline |
| **Tài liệu API** | Swagger UI Express | 5.0.x | Tài liệu OpenAPI chuẩn hóa tại endpoint `/api-docs` |
| **Môi trường & Container**| Docker & Docker Compose | 3.8+ | Đóng gói Postgres, Redis, Adminer đồng bộ |

---

## 4. CẤU TRÚC THƯ MỤC DỰ ÁN (DIRECTORY TREE)

```
VKS-QLCV-v3/
├── .agent/                     # Tri thức, Rules, Skills & Workflows của trợ lý AI
├── backend/                    # Backend Source Code (Express + Prisma)
│   ├── prisma/
│   │   ├── migrations/         # Lịch sử migration cơ sở dữ liệu
│   │   ├── schema.prisma       # Định nghĩa 20 Data Models chính
│   │   └── seed.js             # Dữ liệu mẫu khởi tạo tài khoản, phòng ban, quyền
│   ├── src/
│   │   ├── config/             # Cấu hình Prisma, Multer, Swagger
│   │   ├── controllers/        # Điều hướng HTTP Request/Response (12 Controllers)
│   │   ├── middlewares/        # Auth, RBAC, Validate, Error Handlers
│   │   ├── routes/             # Định tuyến REST endpoints & SSE
│   │   ├── services/           # Logic nghiệp vụ xử lý dữ liệu (15 Services)
│   │   └── server.js           # Điểm khởi chạy máy chủ Express
│   └── package.json
│
├── frontend/                   # Frontend Source Code (React 19 + TypeScript + Vite)
│   ├── public/                 # Favicon, icons, PWA manifest, sound effects
│   ├── src/
│   │   ├── components/         # UI Components tái sử dụng (Bảng, Drawer, Modal)
│   │   │   ├── admin/          # Quản trị hệ thống, Database browser, Sessions
│   │   │   ├── attachments/    # Quản lý & upload tài liệu đính kèm
│   │   │   ├── chuyende/       # Quản lý chuyên đề, mốc công việc
│   │   │   └── header/         # Chuông thông báo, Profile, Đổi mật khẩu
│   │   ├── context/            # Global context (AuthContext, ThemeContext)
│   │   ├── hooks/              # Custom Hooks theo từng Dashboard (VT, PVT, Admin...)
│   │   ├── pages/              # Trang màn hình Dashboard (VT, PVT, TP, Admin, Login...)
│   │   ├── services/           # Gọi REST API (apiClient), WebPush, Excel, Sheet Sync
│   │   ├── types/              # Định nghĩa Interface TypeScript (Dispatch, User, Role...)
│   │   ├── utils/              # Tiện ích định dạng ngày tháng, TOTP, chuyên đề
│   │   ├── App.tsx             # Cấu hình Routes & ProtectedRoute
│   │   └── main.tsx            # Điểm khởi động ứng dụng React
│   └── package.json
│
├── cloudflared/                # Tệp cấu hình đường hầm Cloudflare Tunnel
├── init-db/                    # Script khởi tạo SQL ban đầu khi dựng Docker
├── docker-compose.yml          # Dịch vụ Postgres 16 (5433:5432), Redis 7 (6379), Adminer (8080)
├── ARCHITECTURE.md             # TÀI LIỆU NÀY
└── GEMINI.md                   # Hiến chương cấu hình Agent Alpha
```

---

## 5. MÔ HÌNH DỮ LIỆU CỐT LÕI (DATA SCHEMA)

Hệ thống quản lý dữ liệu qua 20 bảng thực thể quan hệ chặt chẽ:

```mermaid
erDiagram
    Department ||--o{ User : "thuộc về"
    User ||--o{ UserRole : "gán vai trò"
    Role ||--o{ UserRole : "vai trò"
    Role ||--o{ RolePermission : "chứa"
    Permission ||--o{ RolePermission : "quyền"

    User ||--o{ Dispatch : "tạo công văn"
    Dispatch ||--o{ DispatchPvt : "giao PVT (1-N)"
    Dispatch ||--o{ DispatchTp : "giao TP (1-N)"
    Dispatch ||--o{ Assignment : "lịch sử luân chuyển"
    Dispatch ||--o{ Attachment : "tệp đính kèm"
    Dispatch ||--o{ Report : "báo cáo tiến độ"
    Dispatch ||--o{ Rejection : "từ chối / trả lại"
    Dispatch ||--o{ Notification : "thông báo liên quan"

    User ||--o{ Assignment : "giao / nhận"
    User ||--o{ Notification : "nhận thông báo"
    User ||--o{ AuditLog : "nhật ký thao tác"
    User ||--o{ Session : "phiên đăng nhập"
    User ||--o{ PushSubscription : "đăng ký web-push"
```

### Các nhóm thực thể chính:
1. **Quản trị người dùng & Tổ chức**:
   - `Department`: Phòng ban nghiệp vụ (Văn phòng, Phòng 1, Phòng 2, v.v.).
   - `User`: Cán bộ, lãnh đạo, lưu chức vụ (`position`), tài khoản, mã phòng cũ và cấu hình bảo mật (TOTP).
   - `Role`, `Permission`, `RolePermission`, `UserRole`: Hệ thống phân quyền động (RBAC).

2. **Nghiệp vụ Quản lý Công văn**:
   - `Dispatch`: Thực thể trung tâm lưu số hiệu, trích yếu, hạn xử lý, mức độ khẩn, tiến độ (`0-100%`), ý kiến chỉ đạo của Viện trưởng (`vtChiDao`) và Phó Viện trưởng (`pvtChiDao`).
   - `DispatchPvt`: Danh sách các Phó Viện trưởng được giao (vai trò CHÍNH hoặc PHỐI HỢP).
   - `DispatchTp`: Danh sách các Trưởng phòng được phân công xử lý trực tiếp.
   - `Assignment`: Ghi nhận bước luân chuyển nghiệp vụ (`VT_TO_PVT`, `PVT_TO_TP`, `TP_TO_CB`).
   - `Report`: Cán bộ/Trưởng phòng cập nhật kết quả xử lý và tỷ lệ hoàn thành.
   - `Rejection`: Cơ chế trả lại công văn khi không đúng thẩm quyền hoặc hồ sơ chưa đủ điều kiện.

3. **Hạ tầng, Tệp & Tương tác**:
   - `Attachment`: Tệp đính kèm theo nhiều giai đoạn (`ORIGINAL`, `DRAFT`, `REPORT`).
   - `Notification`: Thông báo ứng dụng cho người dùng theo từng sự kiện.
   - `PushSubscription`: Lưu trữ endpoint và khóa mã hóa (p256dh, auth) nhận Web Push.
   - `AuditLog`: Giám sát toàn bộ request thay đổi dữ liệu (ai làm gì, thời gian, IP, giá trị cũ/mới).
   - `Column`: Cấu hình cột hiển thị động theo nhu cầu từng đơn vị.

---

## 6. QUY TRÌNH LUÂN CHUYỂN NGHIỆP VỤ (BUSINESS WORKFLOWS)

### 6.1. Luồng Giao việc & Chỉ đạo (Dispatch Assignment Workflow)
```mermaid
sequenceDiagram
    autonumber
    actor VT as Viện Trưởng
    actor PVT as Phó Viện Trưởng
    actor TP as Trưởng Phòng
    participant API as Backend API
    participant SSE as SSE / Push Hub

    VT->>API: 1. Tạo công văn mới & giao việc cho PVT (kèm ý kiến chỉ đạo)
    API->>SSE: 2. Phát thông báo realtime tới PVT
    SSE-->>PVT: 3. Nhận thông báo "Được giao công văn mới"
    PVT->>API: 4. Xem chi tiết & giao tiếp cho Trưởng phòng (kèm ý kiến PVT)
    API->>SSE: 5. Phát thông báo realtime tới TP
    SSE-->>TP: 6. Nhận thông báo phân công
    TP->>API: 7. Cập nhật tiến độ & nộp báo cáo kết quả kèm file đính kèm
    API->>SSE: 8. Thông báo tiến độ ngược lên cho PVT & VT
    VT->>API: 9. Phê duyệt hoàn thành hoặc yêu cầu bổ sung
```

### 6.2. Luồng Từ chối / Trả lại Công văn (Rejection Workflow)
- Khi Trưởng phòng nhận thấy công văn không thuộc thẩm quyền phòng mình hoặc không đủ căn cứ:
  - TP lập lệnh `Từ chối` kèm lý do cụ thể và tài liệu căn cứ.
  - Hệ thống ghi nhận vào bảng `rejections`, tăng biến đếm `soLanTraLai`.
  - Trạng thái công văn chuyển về `TRA_LAI_PVT` hoặc `TRA_LAI_VT`.
  - Thông báo tức thời gửi tới cấp giao việc để điều phối lại.

---

## 7. CƠ CHẾ BẢO MẬT & PHÂN QUYỀN (SECURITY & RBAC)

1. **Xác thực (Authentication)**:
   - Sử dụng **JSON Web Token (JWT)** với Access Token gửi qua Header `Authorization: Bearer <token>` hoặc fallback qua Query Parameter (cho kết nối SSE `EventSource`).
   - Hỗ trợ **2FA TOTP (Time-based One-Time Password)** kích hoạt qua mã QR cho các tài khoản lãnh đạo và quản trị viên.
   - Quản lý phiên làm việc tập trung qua bảng `sessions` (cho phép đăng xuất từ xa hoặc thu hồi phiên).

2. **Phân quyền (Authorization - RBAC)**:
   - Middleware `authenticate` giải mã token, nạp vai trò (`roles`) và quyền chi tiết (`permissions`).
   - Middleware `authorize(...roles)` bảo vệ endpoint ở mức vai trò (`ADMIN`, `VIEN_TRUONG`, `PHO_VIEN_TRUONG`, `TRUONG_PHONG`).
   - Middleware `requirePermission(perm)` kiểm tra quyền cụ thể theo chức năng (`user:create`, `dispatch:edit`...).

3. **Bảo vệ toàn vẹn dữ liệu (Audit Trail)**:
   - Ghi nhật ký tự động vào bảng `audit_logs` đối với mọi thao tác CRUD quan trọng.
   - Xóa mềm (`deletedAt`) trên bảng `users` và `dispatches` để ngăn chặn mất mát dữ liệu vô ý.

---

## 8. ĐÁNH GIÁ HIỆN TRẠNG & LƯU Ý KHI SỬA ĐỔI CODE

### 8.1. Điểm mạnh của kiến trúc hiện tại:
- **Cấu trúc rõ ràng**: Tách biệt mạch lạc Controller - Service - Route ở Backend; Component - Page - Hook - Service ở Frontend.
- **Realtime đa phương thức**: Kết hợp nhịp nhàng giữa SSE (khi mở web) và Web Push Notification (khi đóng trình duyệt/trên di động).
- **TypeScript ở Frontend**: Giảm thiểu lỗi sai định dạng dữ liệu truyền tải giữa Client và Server.

### 8.2. Các lưu ý & Điểm chuyển giao kỹ thuật (Technical Debt) cần thận trọng:
1. **Các trường dữ liệu Legacy đang tồn tại song song**:
   - Trong `schema.prisma`, một số trường cũ như `role`, `roomCode`, `assignedPvtId`, `assignedTpId` được chú thích "GIỮ TẠM để migrate".
   - *Lưu ý*: Khi sửa code, cần kiểm tra logic nghiệp vụ đang đọc từ quan hệ mới (`userRoles`, `dispatchPvts`, `dispatchTps`) hay từ các trường cũ này để tránh sai lệch dữ liệu.
2. **Cấu hình Port Database**:
   - `docker-compose.yml` mở port Postgres ra ngoài host ở cổng `5433:5432`.
   - Chuỗi kết nối `DATABASE_URL` trong file `.env` của backend cần trỏ đúng `localhost:5433` (khi chạy backend trực tiếp ngoài host) hoặc `postgres:5432` (nếu chạy trong docker network).
3. **Quản lý Kết nối SSE trong bộ nhớ**:
   - `sse.service.js` lưu trữ các kết nối client trong `Map()` tại bộ nhớ RAM của một Node process duy nhất.
   - Nếu trong tương lai triển khai cụm nhiều instance (cluster/load balancing), cần dùng Redis Pub/Sub để phát tán sự kiện giữa các máy chủ.

---
*Tài liệu được khởi tạo và chuẩn hóa tự động bởi **Alpha** (Antigravity Orchestrator).*
