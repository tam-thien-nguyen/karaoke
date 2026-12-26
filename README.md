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
3. Điền YouTube API key sau `YOUTUBE_API_KEY=`. Cách lấy key:
   1. Mở [Google Cloud Console](https://console.cloud.google.com/) và tạo một project.
   2. Trong **APIs & Services > Library**, bật **YouTube Data API v3**.
   3. Trong **APIs & Services > Credentials**, tạo một API key và giới hạn nó cho YouTube Data API v3.
4. Chạy app.

   ```bash
   yarn dev
   ```

5. Mở http://localhost:3000/host và nhập mật khẩu.
6. Quét mã QR bằng điện thoại dùng cùng Wi-Fi. Mã QR tự chứa địa chỉ mạng của máy.

Nếu đổi sang Wi-Fi khác, chạy lại `yarn dev` để mã QR có địa chỉ mới. Nếu điện thoại không vào được, tường lửa của máy có thể đang chặn `node`. Trên macOS, xem trong **System Settings > Network > Firewall > Options**.

`yarn start` chạy bản build giống như khi đã deploy, ở http://localhost:8787. Mã QR của bản này chứa `localhost`, nên muốn thử bằng điện thoại thì dùng `yarn dev`.

Luôn mở trang host bằng `localhost`, đừng dùng địa chỉ IP. YouTube không cho phát nhiều bài khi địa chỉ trang là số IP.

## Kiểm tra

```bash
yarn test
yarn typecheck
yarn lint
yarn build
```
