# Kế hoạch MVP karaoke

Tài liệu này ghi các quyết định đã chốt. Quy tắc viết code nằm trong [CLAUDE.md](../CLAUDE.md).

## App làm gì

- Màn hình chính (host) chạy trên máy tính nối TV và loa, hoặc trong trình duyệt của TV. Host phát lần lượt các video karaoke YouTube.
- Khách quét mã QR trên host bằng điện thoại, tìm bài và chọn. Bài vào hàng đợi trên server. Bài thêm trước hát trước (queue, không phải stack).
- App dùng cho cá nhân và bạn bè, chạy trên internet.

## Công nghệ

- Yarn workspaces, tất cả là TypeScript. Một app, một lần deploy, không microservices.
- `apps/web`: Next.js static export và Tailwind. Có trang `/host` và `/join?room=CODE`.
- `apps/worker`: một Cloudflare Worker phục vụ file tĩnh, API và WebSocket. Worker có hai Durable Object:
  - `Room`: mỗi phòng một cái, giữ hàng đợi và bài đang hát trong SQLite.
  - `Search`: một cái cho cả app. Nó gọi YouTube Data API v3, cache kết quả, đếm quota và nhớ video bị lỗi.
- `packages/shared`: type và bản dịch dùng chung.
- Cloudflare tự build từ GitHub. Không dùng GitHub Actions. Dùng `workers.dev` trước, domain riêng sau.

## Trạng thái và lệnh

```ts
type Entry = { id: string; videoId: string; title: string; singer: string }
type RoomState = { version: number; current: Entry | null; upcoming: Entry[] }
type Command =
	| { type: "add"; videoId: string }
	| { type: "rename"; name: string }
	| { type: "remove"; entryId: string } // bài đang chờ, khách chỉ xóa được bài của mình
	| { type: "finish"; entryId: string; reason: "ended" | "skipped" | "unplayable" } // chỉ host
```

- `Room` là nơi duy nhất giữ hàng đợi. Mỗi thay đổi gửi `RoomState` mới cho mọi máy trong phòng.
- Hết bài, bỏ qua và video lỗi đều dùng `finish`. Server bỏ qua `finish` nếu `entryId` không phải bài đang hát, để không mất hai bài.
- Mất mạng thì máy tự kết nối lại và nhận trạng thái mới nhất.
- Mở hai host thì host mở sau được phát.

Các quyết định khi làm bước 2:

- `Room` lưu nguyên `RoomState`. Mọi thay đổi đi qua các hàm thuần trong `packages/shared/src/room.ts`.
- Tên khách là duy nhất trong phòng. Nhờ vậy `singer` đủ để biết bài nào của ai. Đổi tên thì các bài đang chờ của người đó đổi theo.
- Host mở sau làm host trước bị ngắt. Host trước hiện nút để giành lại quyền phát.
- Mỗi máy có một token ngẫu nhiên trong `localStorage`. Token đi trong subprotocol của WebSocket, không nằm trong URL.
- `Room` hỏi `Search` tên video khi khách thêm bài. Khách chỉ thêm được video mà một lần tìm đã trả về.

## Vào phòng

- Tạo phòng cần mật khẩu host. Mã QR chứa link có mã phòng.
- Khách quét xong thì app hỏi tên trước, rồi mới hiện ô tìm bài. Khách không nhập mã phòng hay tài khoản.
- Trong một phòng không có hai người trùng tên. Refresh vẫn là khách cũ và không bị hỏi lại.
- Khách đổi tên được bất cứ lúc nào. Bài đang chờ cũng đổi theo tên mới.
- Điện thoại nhớ tên dùng lần trước và điền sẵn khi vào phòng khác.
- Host có nút **Tạo phòng mới** để đổi mã QR và vô hiệu link cũ.

## Tìm kiếm

- Khách chỉ gõ tên bài. Server tự thêm "karaoke" nếu chưa có.
- Server gửi chữ khách gõ nguyên văn cho YouTube. Ngôn ngữ giao diện không ảnh hưởng đến kết quả tìm: không dịch chữ tìm, không lọc theo ngôn ngữ. Khách để giao diện tiếng Đức vẫn gõ tên bài tiếng Việt và ngược lại.
- Chỉ giữ video có "karaoke" trong tiêu đề hoặc tên kênh.
- Ẩn video không cho nhúng hoặc bị chặn ở quốc gia của host.
- Video lỗi khi phát thật thì host tự qua bài, và server ẩn video đó khỏi các lần tìm sau.
- Không giới hạn độ dài video.
- Khách không dán link YouTube, chỉ gõ tên bài.
- Khách chọn bài bằng hai lần chạm, để không thêm nhầm. Chạm vào một bài chỉ đánh dấu bài đó. Nút **✓ Thêm bài này** hiện ra dưới bài, và bấm nút đó thì bài mới vào hàng đợi.
- Quota mặc định có thể chỉ khoảng 100 lượt tìm mỗi ngày. Vì vậy app chỉ tìm khi khách bấm Enter hoặc nút tìm, có cache, và giới hạn lượt tìm theo phòng.

Các quyết định khi làm bước 3:

- Web gọi `GET /api/rooms/:code/search?q=…` kèm mã của máy khách. Chỉ khách trong phòng mới tìm được.
- Mỗi lần tìm gọi YouTube hai lần. `search.list` tìm video, `videos.list` cho biết video có phát được không.
- Server cũng ẩn video giới hạn tuổi, vì player nhúng không phát được, và ẩn livestream, vì livestream không có hồi kết.
- Quốc gia của host lấy từ Cloudflare khi host kết nối.
- Cả app có 100 lượt mỗi ngày, mỗi phòng tối đa 60. Tên bài đã tìm rồi không tốn lượt. Ngày mới bắt đầu lúc nửa đêm giờ Thái Bình Dương, tức 9 giờ sáng ở Đức.
- Server giữ kết quả 28 ngày, vì YouTube chỉ cho lưu dữ liệu tối đa 30 ngày. Danh sách video lỗi thì giữ luôn.
- API key đi trong header, và log chỉ ghi mã lỗi. Một số thông báo lỗi của Google chứa chính API key.

## Giao diện host

- Thanh mỏng phía trên video hiện bài đang hát và 2-3 bài kế tiếp kèm tên người hát. Không đặt gì đè lên player YouTube.
- Fullscreen cả trang, không phải riêng player. Nút tự ẩn sau 3 giây, di chuột thì hiện lại.
- Các nút: **Mã QR**, **Danh sách** (xóa bài), **Bài kế tiếp**, **Tạo phòng mới**, **Toàn màn hình**.
- Nút chỉ tự ẩn khi đang phát bài và không có khung nào đang mở. Khi nút ẩn, tên bài dùng luôn chỗ trống.
- Di chuột trên video không làm nút hiện lại, vì trình duyệt không báo cho trang biết chuột đang ở trong player YouTube. Đưa chuột lên thanh phía trên video thì nút hiện.
- Bấm **Mã QR**: video thu nhỏ sang trái và vẫn phát, mã QR hiện bên phải và tự ẩn sau 30 giây.
- Giữa hai bài: màn hình mời người hát kế tiếp với mã QR lớn, đếm ngược 10 giây rồi tự phát, có nút **Hát ngay**.
- Bấm **Bài kế tiếp**: bài kế tiếp phát ngay, không có màn hình mời và không đếm ngược.
- Chưa có bài: hiện mã QR lớn. Trình duyệt chỉ cho phát tiếng sau khi có người bấm vào trang. Bấm **Mở phòng** cũng tính, nên bài đầu tiên tự đếm ngược rồi phát. Nút **Bắt đầu** chỉ cần sau khi tải lại trang.
- Bài nào YouTube từ chối thì host ghi rõ tên bài đó ở thanh trên, rồi mới qua bài.

## Giao diện điện thoại

Có hai tab: **Tìm bài** và **Hàng đợi**. Tab Hàng đợi hiện còn mấy bài trước lượt mình.

Cuối trang có một dòng bản quyền nhỏ theo kiểu Apple (`Footer`): vạch mảnh ở trên, canh trái. Năm trong đó là năm app lên mạng lần đầu. Trang host chỉ có dòng này ở màn đăng nhập. Mở phòng rồi thì không, để dành chỗ cho video.

Trong tab Hàng đợi, khách xóa được bài đang chờ của chính mình. Bài đang hát thì chỉ host bấm qua được.

- Điện thoại và tablet: vuốt bài sang trái thì lộ ra nút **Xóa** màu đỏ, cao hết dòng, sát mép phải.
- Máy dùng chuột: nút **Xóa** luôn hiện ở bên phải.
- Server kiểm tra bài là của ai, rồi gửi hàng đợi mới cho host và mọi khách.

## Phong cách

Điện thoại, tablet và desktop theo phong cách của mẫu Lightfold (Oddhand, xem trên Landbook), chốt ngày 2026-12-26. Chỉ mượn phong cách, không chép logo, ảnh hay nội dung. Các màu dưới đây lấy từ ảnh mẫu và nằm trong `apps/web/app/globals.css`.

| Tên | Màu | Dùng cho |
| --- | --- | --- |
| `background` | `#070918` | Nền trang |
| `surface` | `#0e1330` | Khung |
| `raised` | `#1a1f3c` | Nút phụ, dòng đang chọn |
| `line` | `#242946` | Viền 1px |
| `accent` | `#897bfd` | Dấu dòng đang hát, viền ô đang nhập |
| `danger` | `#d92f45` | Nút xóa khi vuốt |
| `strong` | `#f0f1f6` | Chữ chính |
| `muted` | `#a2a7c4` | Chữ phụ |
| `subtle` | `#7d83a3` | Dòng thứ hai của tiêu đề |
| `beam` | `#5fdfe8`, `#897bfd`, `#fcb76c` | Vạch chuyển màu trên tiêu đề |

- Chỉ có chế độ tối.
- Font Geist cho chữ thường, Geist Mono cho nhãn và thông tin phụ. Cả hai có bộ chữ tiếng Việt.
- Tiêu đề có vạch chuyển màu ở trên, một dòng trắng và một dòng mờ (`Heading`).
- Nội dung nằm trong khung bo góc 16px, có thanh tiêu đề và nhãn ở bên phải (`Panel`).
- Nút bo tròn. Mỗi màn hình có một nút chính màu trắng, các nút khác dùng màu `raised`.
- Player YouTube giữ góc vuông để không cắt mất phần nào của video.

## Ngôn ngữ

- Host và điện thoại đều có tiếng Việt, Anh và Đức. Mỗi máy chọn riêng.
- Mặc định theo trình duyệt. Ngôn ngữ khác thì dùng tiếng Anh.
- Chỉ giao diện được dịch. Tên bài hát và chữ tìm kiếm giữ nguyên.
- Server chỉ trả mã lỗi, web tự dịch.
- Bản dịch nằm trong `packages/shared/src/messages/`. Tiếng Việt viết trước. TypeScript báo lỗi nếu bản tiếng Anh hoặc tiếng Đức thiếu câu nào.

## Chưa làm

- Lịch sử hát và đồng bộ NAS Synology: sau MVP.
- Đăng nhập YouTube trong app: không làm. Ai có Premium thì đăng nhập YouTube trong trình duyệt của host.

## Thứ tự làm

1. Trang thử phát lần lượt 10-20 video karaoke, để xem quảng cáo trên máy host. Dừng lại chờ kết quả. **Xong ngày 2026-12-26.** Sáu bài phát được, không bài nào có quảng cáo. Xem lại bằng app thật trên `workers.dev` sau khi deploy, vì `localhost` có thể khác. Trang thử đã bỏ sau bước 4.
2. Room, hàng đợi, mã QR, bỏ qua và xóa bài. **Xong ngày 2026-12-26.**
3. Tìm kiếm YouTube. **Xong ngày 2026-12-27.**
4. Hoàn thiện giao diện và ba ngôn ngữ. **Xong ngày 2026-12-27.**
5. Deploy lên Cloudflare. **Lên `workers.dev` ngày 2026-12-27.** Cách làm nằm trong [README.md](../README.md#deploy). Tên miền riêng đã gắn cùng ngày, trong tab **Domains** của Worker. Còn lại: xem quảng cáo trên máy host.

Mỗi bước có test cho phần logic, được chạy thử thật, rồi mới commit. Hỏi trước khi push.

## Ghi chú kỹ thuật

- Yarn dùng `nodeLinker: node-modules`. Turbopack không tìm thấy Next.js khi Yarn dùng PnP.
- `cacheComponents` và `partialPrefetching` phải tắt. Next.js 16.5 chưa hỗ trợ hai tùy chọn này với `output: "export"`.
- YouTube báo lỗi 100, 101 hoặc 150 khi video bị xóa hoặc chặn nhúng. Server chỉ ẩn video khỏi các lần tìm sau với những lỗi này.
- YouTube cũng báo lỗi 150 khi địa chỉ trang là số IP. Ngày 2026-12-27, 4 trong 5 bài thử bị từ chối ở `http://192.168…`, còn ở `localhost` và tên miền thì cả 5 bài đều phát. Vì vậy trang host không mở phòng khi địa chỉ là số IP.
- YouTube báo lỗi 5 cả khi luồng video đứt giữa bài. Host vẫn qua bài, nhưng server không ẩn video đó.
- Ngày 2026-12-26, cả 9 video tìm được với từ khóa "Sing King" đều từ chối nhúng, nên kênh này có vẻ chặn nhúng. Các video thử của Party Tyme Karaoke và Zoom Karaoke cho nhúng.
- Chrome do Playwright điều khiển bị YouTube ngắt video sau khoảng 55 giây. Khi thử tự động, dùng video ngắn hơn 50 giây. Chrome bình thường không bị.
- Trang host phải chạy được trên Chromium 79, vì đó là trình duyệt của TV LG đời 2021 (webOS 6, ví dụ OLED C1). `browserslist` lo phần cú pháp JavaScript, `postcss.config.ts` lo `@layer` và `padding-inline`. Next.js không thêm các hàm mới của trình duyệt như `replaceChildren`.
- Chromium 79 cũng không có `space-y-*`, `gap` trong hàng flex, `aspect-ratio`, `:has()`, `dvh` và container query. Trong component của trang host, dùng `grid gap-*` thay cho `space-y-*`, và thêm class với tiền tố `old:` cho các phần còn lại. Tiền tố này nằm trong `globals.css` và chỉ có tác dụng trên trình duyệt cũ.
- Muốn thử không cần TV thì tải Chromium 79 (bản snapshot 706915).
