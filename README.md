# Karaoke

Host phát lần lượt các video karaoke YouTube trên TV. Khách quét mã QR và thêm bài từ điện thoại.

Thiết kế và thứ tự làm nằm trong [docs/PLAN.md](docs/PLAN.md).

## Chạy trên máy

Cần Node.js 24.15 trở lên và Yarn 4.

1. Cài đặt và tạo file `.env` ở thư mục gốc. Mọi mật khẩu và key nằm trong file này, và git bỏ qua nó.

   ```bash
   yarn install
   cp .env.example .env
   ```

2. Mở `.env` và điền mật khẩu sau `HOST_PASSWORD=`. Đừng điền vào `.env.example`, vì file đó lên GitHub.
3. Chạy app giống như khi đã deploy.

   ```bash
   yarn start
   ```

4. Mở http://localhost:8787/host và nhập mật khẩu.

Để điện thoại cùng Wi-Fi quét được mã QR, mở trang host bằng địa chỉ mạng của máy, không dùng `localhost`. Lệnh `yarn start` in địa chỉ này ra, ví dụ `http://192.168.1.20:8787`. Nếu điện thoại không vào được, tường lửa của máy đang chặn `workerd`. Trên macOS, cho phép nó trong **System Settings > Network > Firewall > Options**.

Khi sửa code, dùng `yarn dev` và mở http://localhost:3000. Trang tự cập nhật, còn API được chuyển tới Worker ở cổng 8787.

## Kiểm tra

```bash
yarn test
yarn typecheck
yarn lint
yarn build
```
