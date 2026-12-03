# PLAN: Chẩn Đoán & Khắc Phục Lỗi `502 Bad Gateway (nginx/1.31.6)` Sau Deploy

> **Bối cảnh**: Sau khi `git pull` và chạy `docker compose -f docker-compose.prod.yml up -d --build` trên VPS `/opt/vks-qlcv`, truy cập `http://vksqlcv.com` trả về `502 Bad Gateway (nginx/1.31.6)`.
> **Mục tiêu**: Xác định chính xác nguyên nhân trong < 1 phút, khôi phục dịch vụ **không ảnh hưởng dữ liệu PostgreSQL**.

---

## 1. Phân Tích 3 Nguyên Nhân Khả Dĩ Nhất

> [!IMPORTANT]
> Lỗi `502 Bad Gateway` nghĩa là **Nginx vẫn đang sống**, nhưng **không kết nối được tới container Upstream (`backend` hoặc `frontend`)**. Dữ liệu trong PostgreSQL hoàn toàn an toàn.

| # | Nguyên nhân | Dấu hiệu nhận biết | Cách xử lý nhanh |
|---|---|---|---|
| **1** | **Nginx cache IP nội bộ cũ** của container `backend`/`frontend` sau khi recreate | `docker compose ps` thấy tất cả container đều `Up`, không lỗi | Restart riêng container Nginx |
| **2** | **Container `backend` bị crash / Restarting loop** (lỗi env, Prisma, import) | `docker compose ps` thấy `backend` ở trạng thái `Restarting` hoặc `Exited` | Xem `logs backend` để fix đúng lỗi |
| **3** | **Container `frontend` build lỗi / OOM hết RAM VPS** khi chạy `vite build` trong Docker | `docker compose ps` thấy `frontend` không `Up`, hoặc `nginx` log báo `connect() failed (111: Connection refused)` | Kiểm tra `logs frontend` & `free -m`, xử lý lỗi case-sensitive hoặc thêm swap |

---

## 2. Quy Trình Chẩn Đoán 10 Giây Trên VPS (Phase 1)

Chạy lệnh sau tại `/opt/vks-qlcv`:
```bash
cd /opt/vks-qlcv
docker compose -f docker-compose.prod.yml ps
docker compose -f docker-compose.prod.yml logs --tail=40 backend
docker compose -f docker-compose.prod.yml logs --tail=30 nginx
```
*(Nếu Nginx chạy trực tiếp trên máy chủ VPS chứ không nằm trong Docker, thay dòng cuối bằng: `sudo tail -n 30 /var/log/nginx/error.log`)*

---

## 3. Kế Hoạch Xử Lý Theo Kết Quả Chẩn Đoán (Phase 2)

### Kịch bản A: Tất cả container đều `Up` (90% do Nginx cache IP cũ)
```bash
docker compose -f docker-compose.prod.yml restart nginx
# Hoặc nếu Nginx cài trực tiếp trên VPS:
sudo systemctl reload nginx
```

### Kịch bản B: Container `backend` bị `Restarting` / `Exited`
1. Đọc 40 dòng log từ `docker compose -f docker-compose.prod.yml logs --tail=40 backend`.
2. Gửi log đó lên để sửa đúng dòng lỗi (thường là lỗi import/Prisma/biến môi trường trong container).

### Kịch bản C: Container `frontend` hoặc `backend` không chạy / thiếu cổng
1. Kiểm tra file `docker-compose.prod.yml` và log build.
2. Nếu cần khôi phục website chạy ngay lập tức cho người dùng trong lúc xử lý lỗi, dùng **Rollback 30 giây** ở Mục 4.

---

## 4. Phương Án Rollback Khẩn Cấp (Nếu Cần Web Chạy Lại Ngay Trong 30 Giây)

> [!WARNING]
> Chỉ quay lại mã nguồn commit trước (`3908f1f`), **KHÔNG** đụng vào Database.

```bash
cd /opt/vks-qlcv
git checkout 3908f1f
docker compose -f docker-compose.prod.yml up -d --build
```
*(Sau khi xác định và sửa xong lỗi từ log, chạy lại `git checkout main && git pull origin main && docker compose -f docker-compose.prod.yml up -d --build`.)*

---

## 5. Xác Minh Sau Khi Khắc Phục (Verification)
- `docker compose -f docker-compose.prod.yml ps` → Tất cả service `Up`.
- `curl -I http://localhost:3000/api/health` (hoặc cổng backend tương ứng) → `200 OK`.
- Mở `http://vksqlcv.com` → Tải trang bình thường, không còn `502`.
