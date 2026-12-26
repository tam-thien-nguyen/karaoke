import type { CloseReason, ErrorCode } from "./protocol";

/** `offline` comes from the web app itself, when there is no connection to send on. */
export type FailureCode = ErrorCode | "offline";

type Messages = {
  errors: Record<FailureCode, string>;
  closed: Record<CloseReason, string>;
};

export const vi: Messages = {
  errors: {
    invalid_command: "Yêu cầu không hợp lệ.",
    not_allowed: "Chỉ máy host làm được việc này.",
    name_taken: "Tên này đã có người dùng.",
    queue_full: "Hàng đợi đã đầy. Đợi hát bớt rồi thêm tiếp.",
    video_not_found: "Không tìm thấy video này.",
    video_blocked: "Video này không cho phát ngoài YouTube. Chọn bản khác nhé.",
    video_check_failed: "Chưa kiểm tra được video. Thử lại sau ít giây.",
    wrong_password: "Sai mật khẩu.",
    password_not_set: "Server chưa có mật khẩu host.",
    too_many_attempts: "Thử quá nhiều lần. Đợi một phút rồi thử lại.",
    offline: "Đang mất kết nối. Thử lại khi có mạng.",
  },
  closed: {
    host_replaced: "Phòng đang phát ở một màn hình khác.",
    not_host: "Màn hình này không còn là host của phòng.",
    room_closed: "Phòng này đã đóng. Quét mã QR mới trên TV.",
  },
};
