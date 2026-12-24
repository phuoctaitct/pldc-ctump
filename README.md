# Cổng Tự Học & Nghiên Cứu Pháp Luật Đại Cương — Trường Đại học Y Dược Cần Thơ (CTUMP)

> **Thượng tôn pháp luật – Vững vàng y đức.**

Hệ thống học tập trực tuyến bảo mật cao dành cho sinh viên và giảng viên học phần **Pháp luật Đại cương** tại Trường Đại học Y Dược Cần Thơ.

## Tính năng nổi bật

1. **Học liệu đa dạng (PPTX & Video YouTube tương tác)**:
   - **Upload bài giảng `.pptx`**: Tự động trích xuất nội dung từng slide (tiêu đề, ý chính, ghi chú, hình ảnh) để sinh viên xem trực tiếp trên web, theo dõi tiến độ đọc slide trước khi mở khóa câu hỏi chuyên cần cuối bài.
   - **Video YouTube dừng đúng mốc thời gian (5–10 giây)**: Giảng viên dán link YouTube, cấu hình linh hoạt số câu hỏi (4–5 câu hoặc tùy chỉnh từng video), mốc giây dừng và thời gian làm bài 5–10 giây. Tự động chống tua vượt mốc câu hỏi; hết giờ không làm bài sẽ **tự động trừ điểm chuyên cần**.
2. **Đăng nhập chuẩn CTUMP & Bảo mật tối cao**:
   - Sinh viên đăng nhập bằng email đuôi `@student.ctump.edu.vn`, mật khẩu mặc định lần đầu `123456`, **bắt buộc đổi mật khẩu mới** ngay sau khi đăng nhập.
   - Mật khẩu mã hóa bằng thuật toán **hàm băm `scrypt`** (16-byte salt ngẫu nhiên cho từng tài khoản + so sánh hằng thời gian `timingSafeEqual`).
   - Phiên đăng nhập bằng `HttpOnly` signed JWT cookie + giới hạn tần suất chống dò mật khẩu.
   - **Cách ly dữ liệu tuyệt đối**: Sinh viên A hoàn toàn không thể nhìn thấy thông tin, điểm chuyên cần hay câu hỏi của sinh viên B.
3. **Điểm danh, Chấm điểm chuyên cần & Đồng bộ Google Sheet**:
   - Kết nối trực tiếp **Google Sheet** qua Google Apps Script Web App (có sẵn mã nguồn mẫu copy-paste trong giao diện Giảng viên) kèm tùy chọn tự động đồng bộ.
   - Hỗ trợ tải xuống file **CSV UTF-8 BOM** mở ngay trong Google Sheets / Excel.
4. **Giao diện thương hiệu CTUMP & Menu sổ gọn gàng**:
   - Tông màu Trắng – Xanh dương CTUMP (`#004389`) – Đỏ học thuật (`#C8102E`).
   - Logo Trường Đại học Y Dược Cần Thơ nổi bật lớn hơn logo môn học, tích hợp **hiệu ứng con rắn di chuyển bò lên cây cân** mượt mà 60fps.
   - Mọi chức năng chính mở qua **Menu sổ (Dropdown)** + bộ lọc & tìm kiếm tức thời + mục **Đặt câu hỏi riêng tư cho giảng viên**.

## Tài khoản dùng thử mặc định

- **Giảng viên**: `giangvien@ctump.edu.vn` / Mật khẩu: `Ctump@2026`
- **Sinh viên mẫu**: `2153010001@student.ctump.edu.vn` (hoặc bất kỳ email `@student.ctump.edu.vn` nào) / Mật khẩu mặc định lần đầu: `123456`

## Chạy cục bộ (Local Development)

```bash
npm install
npm run dev
```

Mở trình duyệt tại `http://localhost:3000`.

## Triển khai lên Vercel + Supabase (PostgreSQL)

1. Tạo cơ sở dữ liệu PostgreSQL trên Supabase (hoặc Neon) và chạy tệp SQL tại [`supabase/schema.sql`](./supabase/schema.sql).
2. Đẩy mã nguồn lên GitHub và Import vào **Vercel**.
3. Trong mục **Environment Variables** của Vercel, thiết lập:
   - `AUTH_SECRET`: chuỗi bí mật ngẫu nhiên dài ít nhất 32 ký tự.
   - `DATABASE_URL`: chuỗi kết nối PostgreSQL từ Supabase/Neon.
   - `GOOGLE_SHEET_WEBHOOK_URL` *(tùy chọn)*: link Google Apps Script Web App.
