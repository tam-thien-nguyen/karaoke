# Karaoke

Host phát lần lượt các video karaoke YouTube trên TV. Khách quét mã QR và thêm bài từ điện thoại.

Thiết kế và thứ tự làm nằm trong [docs/PLAN.md](docs/PLAN.md).

## Chạy trên máy

Cần Node.js 24.15 trở lên và Yarn 4.

```bash
yarn install
yarn dev
```

Mở http://localhost:3000/ad-test để thử quảng cáo.

## Kiểm tra

```bash
yarn test
yarn typecheck
yarn lint
yarn build
```
