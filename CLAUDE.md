# Karaoke

Host phát video karaoke YouTube trên TV. Khách quét mã QR và thêm bài từ điện thoại. Đọc [docs/PLAN.md](docs/PLAN.md) trước khi đổi hành vi của app.

@apps/web/AGENTS.md

## Quy tắc code

- Tất cả code là TypeScript, trong Yarn workspaces: `apps/web`, `apps/worker`, `packages/shared`.
- Component nằm trong `apps/web/components`.
- Component gần giống nhau thì gộp thành một, khác biệt là prop optional. Ví dụ một `SongRow` dùng cho kết quả tìm, hàng đợi và danh sách của host. Khác mục đích thì tách riêng.
- Component chỉ hiển thị. Kết nối server và trạng thái phòng nằm ở `page.tsx` và `lib/`.
- `Room` là nơi duy nhất giữ hàng đợi. Web chỉ gửi `Command` và hiển thị `RoomState`.
- Server chỉ trả mã lỗi. Web tự dịch.
- Không đặt gì đè lên player YouTube.

## Bảo mật

- Repo đang public. Không commit key, mật khẩu hay file `.env`, `.dev.vars`.
- Mọi mật khẩu và key trên máy nằm trong một file `.env` ở thư mục gốc. `.env.example` chỉ có tên biến, không có giá trị.
- Khi cần YouTube API key hay mật khẩu, chỉ cho người dùng chỗ nhập. Không bảo họ dán vào chat.

## Quy trình

- Mỗi bước có test cho phần logic, được chạy thử thật, rồi mới commit.
- Hỏi trước khi push.
