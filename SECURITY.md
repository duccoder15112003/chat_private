# SECURITY.md — Kiến trúc Bảo mật Chat Private

Tài liệu này mô tả các cơ chế phòng thủ nhiều lớp (Defense-in-Depth) của **Chat Private**, cách xử lý tệp đính kèm có chữ ký, và các giới hạn kỹ thuật cần lưu ý khi vận hành trên hạ tầng Free tier.

---

## 1. Xác thực & Quản lý Phiên (Authentication & Proxy)

- **Chuẩn xác thực SSR (`@supabase/ssr`):** Mọi Server Component, Server Action, Route Handler và `src/proxy.ts` luôn xác thực người dùng bằng `supabase.auth.getUser()` / `getClaims()` để xác minh chữ ký JWT với Supabase Auth server. Tuyệt đối **không** tin `getSession()` cho quyết định phân quyền.
- **Bảo vệ Open Redirect:** Tham số `?next=` khi chuyển hướng đăng nhập/OAuth bắt buộc đi qua `sanitizeNextPath()` (chỉ chấp nhận đường dẫn tương đối bắt đầu bằng `/`, từ chối `//`, `/\`, hoặc URL chứa protocol như `http:`, `javascript:`).
- **Cô lập dữ liệu cá nhân (PII):** Bảng `public.profiles` chỉ chứa `id`, `username`, `display_name`, `avatar_url`, `bio` — **không** lưu `email`, `password_hash`, hay `last_active_at`. Đăng nhập bằng `username` hoặc tìm kiếm email chính xác chỉ tra cứu qua `supabaseAdmin` ở phía server và không bao giờ trả `email` về trình duyệt.
- **Trạng thái hoạt động (Active Status Privacy):** `last_active_at` tách riêng sang `public.user_activity`; RLS và RPC chỉ trả về giá trị này khi chủ tài khoản bật `user_preferences.active_status_enabled = true` và hai bên không chặn nhau.

---

## 2. Phân quyền Cơ sở Dữ liệu (RLS & Schema `private`)

- **Deny-by-Default:** Toàn bộ 21 bảng `public` và bảng `realtime.messages` đều bật `ROW LEVEL SECURITY` và không cấp bất kỳ policy nào cho vai trò `anon`.
- **Schema `private` chống đệ quy RLS:**
  - Schema `private` **không** được khai báo trong `[api].schemas` của `supabase/config.toml` (không truy cập được từ PostgREST).
  - Các hàm kiểm tra quyền (`is_thread_member`, `is_thread_admin`, `is_blocked_between`, `can_send_to_thread`, `can_view_read_receipt`, `is_message_accessible`, `can_signal_user`) chạy với `SECURITY DEFINER`, `SET search_path = public, private, pg_temp`, và tự đọc `auth.uid()` ở bên trong để tránh giả mạo danh tính hoặc đệ quy RLS vô hạn.
- **Trigger khóa cột & Toàn vẹn dữ liệu:**
  - `enforce_threads_update`: ngăn client sửa trực tiếp `id`, `type`, `direct_pair_key`, `created_by`, `created_at`, `last_message_at`; chỉ quản trị viên nhóm mới được đổi `title`, `avatar_url`, `invite_code`.
  - `enforce_thread_member_update`: ngăn thành viên tự nâng quyền `role`, tự bỏ `left_at`, hoặc bỏ nhóm không còn quản trị viên (tự động thăng cấp thành viên lâu năm nhất khi admin cuối cùng rời nhóm).
  - `messages`: chỉ cho phép thu hồi (`is_unsent = true`) qua RPC `public.unsend_message(uuid)` (có kiểm tra `sender_id = auth.uid()`).
- **Realtime Broadcast tối giản:** Trigger `realtime.send` chỉ phát payload `{ id, thread_id }` lên kênh riêng tư (`private: true`); client tự fetch dữ liệu qua RLS nên luôn tôn trọng `hidden_messages`, `cleared_at`, `blocks` và `read_receipts_enabled`.

---

## 3. Chống Lạm dụng & Giới hạn Tốc độ (Rate Limiting)

- **Postgres-backed Sliding Window:** Lưu vết tại `private.rate_limit_events` qua `private.check_rate_limit()` (DB RLS/RPC) và `private.check_server_rate_limit()` (server Route Handlers & Server Actions qua `supabaseAdmin`), đảm bảo giới hạn có hiệu lực đồng bộ trên mọi Vercel Serverless instance và không bị mất khi cold start:
  - Gửi tin nhắn (`send_message`): 30 tin / 10 giây
  - Tìm kiếm người dùng (`search_users`): 30 lần / 60 giây; tìm theo email (`user_email_search`): 15 lần / 60 giây
  - Tạo nhóm (`create_group`) & Báo cáo (`create_report`): 10 lần / 3600 giây
  - Đăng nhập (`login`): 10 lần / 5 phút; Đăng ký (`register`): 5 lần / 10 phút
  - Ký/xác thực upload Cloudinary (`cloudinary_sign`, `cloudinary_verify`): 30 lần / phút
  - Tạo token cuộc gọi (`call_token`): 15 lần / phút
  - Tìm GIF (`gif_search`): 60 lần / phút

---

## 4. Bảo mật Tệp Đính kèm & Cloudinary (`type: authenticated`)

### 4.1 Luồng tải lên & xác thực

1. Client gọi `POST /api/cloudinary/sign` — server kiểm tra auth, rate limit, allowlist MIME (tách hậu tố codec như `audio/webm;codecs=opus` -> `audio/webm`), chặn phần mở rộng thực thi/script (`.exe`, `.bat`, `.sh`, `.js`, `.html`, `.svg`, `.php`...), kiểm tra dung lượng (`<= 10MB` cho ảnh/tài liệu, `<= 25MB` cho video/audio), và ký upload vào thư mục `chat_private/{userId}/{threadId|avatars}` với `type: 'authenticated'`.
2. Sau khi tải lên Cloudinary, client gọi `POST /api/cloudinary/verify` — server gọi `cloudinary.api.resource(...)` xác minh dung lượng, định dạng và tiền tố sở hữu thật trên Cloudinary, rồi cấp một **`attachmentToken` ký bằng HMAC-SHA256** có thời hạn ngắn.
3. `POST /api/messages` chỉ ghi bản ghi vào `public.attachments` sau khi xác minh chữ ký HMAC-SHA256 hợp lệ của `attachmentToken` và quyền gửi vào thread.

### 4.2 Cấu hình bắt buộc trên Cloudinary Dashboard

> **LƯU Ý QUAN TRỌNG:** Trong Cloudinary Console → **Settings → Security**, bạn **BẮT BUỘC phải bật tùy chọn "Allow delivery of PDF and ZIP files"** (nếu để tắt theo mặc định của tài khoản Free mới, Cloudinary sẽ trả về lỗi `401`/`403` khi người dùng tải xuống tệp `.pdf` hoặc `.zip`).

### 4.3 Giới hạn Hết hạn & Thu hồi URL Ký Cloudinary (Signed URL Expiration & Revocation Limits)

Để cân bằng giữa bảo mật truy cập và khả năng cache của trình duyệt/CDN trên gói Cloudinary Free:

- **Tài liệu thô (`resource_type: 'raw'`):** Sử dụng `cloudinary.utils.private_download_url(...)` với thời gian sống ngắn **TTL = 300 giây (5 phút)** thông qua endpoint `GET /api/cloudinary/asset?attachmentId=...`. Endpoint này luôn kiểm tra lại quyền RLS của người dùng (`is_message_accessible`) trước khi cấp link tải.
- **Ảnh và Video (`resource_type: 'image' | 'video'`):** Sử dụng URL giao nhận xác thực đã ký (`type: 'authenticated', sign_url: true`) kèm biến đổi tối ưu (`fetch_format: 'auto', quality: 'auto'`).
  - **Giới hạn thu hồi URL đã cấp:** Khác với `private_download_url` 300s, một URL ảnh/video đã được ký từ Cloudinary sẽ **vẫn có hiệu lực cho tới khi hết hạn chữ ký (hoặc hết TTL cache CDN)** nếu người dùng đã nhận được URL đó trước thời điểm bị thu hồi quyền.
  - **Cơ chế giảm thiểu rủi ro:**
    1. Mọi yêu cầu cấp URL mới qua `/api/cloudinary/asset` đều kiểm tra quyền RLS thời gian thực (`blocks`, `left_at`, `hidden_messages`, `cleared_at`, `is_unsent`).
    2. Khi người gửi thực hiện **Thu hồi với mọi người** (`POST /api/messages/[id]/unsend`), server gọi `unsend_message` RPC và kiểm tra số tham chiếu (`SELECT count(*) FROM public.attachments WHERE cloudinary_public_id = $1`). Khi số tham chiếu bằng `0` (không còn bản sao chuyển tiếp nào), server gọi ngay `cloudinary.uploader.destroy(...)` để **xóa vĩnh viễn tài sản khỏi Cloudinary**, vô hiệu hóa hoàn toàn asset gốc.

---

## 5. Bảo mật Cuộc gọi LiveKit, GIF Proxy & Header HTTP

- **LiveKit (`POST /api/calls/start`, `/token`, `/respond`):** Kiểm tra tư cách thành viên, trạng thái chặn hai chiều, giới hạn `max_participants` (mặc định 8), và tự động hết hạn cuộc gọi `'ringing'` quá 35 giây sang `'missed'`. Chỉ cấp `AccessToken` ngắn hạn (`ttl: 2h`) cho đúng `room_name`.
- **Klipy GIF Proxy (`/api/gifs/*`):** `KLIPY_API_KEY` giữ hoàn toàn ở server; đầu ra lọc chỉ giữ các URL `https://` hợp lệ.
- **HTTP Security Headers (`next.config.ts`):**
  - `Content-Security-Policy`: `default-src 'self'`, không dùng `unsafe-eval`, `font-src 'self'` (font `Plus Jakarta Sans` self-hosted qua `next/font/google`), `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`.
  - `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(self), microphone=(self), notifications=(self)`.

---

## 6. Báo cáo Lỗ hổng Bảo mật

Nếu phát hiện vấn đề bảo mật, vui lòng không tạo issue công khai chứa chi tiết khai thác; hãy liên hệ trực tiếp với chủ repository để được xử lý và vá lỗi kịp thời.
