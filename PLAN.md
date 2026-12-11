# PLAN.md — Kiến trúc & Kế hoạch Triển khai Chat Private

> Tài liệu kiến trúc tổng thể cho **Chat Private** (Ứng dụng web nhắn tin thời gian thực, gọi thoại/video và thông báo đẩy Web Push).  
> Ngôn ngữ giao diện: **Tiếng Việt**. Mã nguồn, tên biến, comment kỹ thuật & migration: **Tiếng Anh**.

---

## 1. Tóm tắt Quy tắc Kỹ năng (Skill Governance)

Dự án tuân thủ nghiêm ngặt 3 bộ quy tắc cốt lõi từ `.agents/skills/`:

### 1.1 `ui-ux-pro-max` (UI/UX & Accessibility)

1. **WCAG 2.2 AA làm nền tảng:** Tỷ lệ tương phản chữ `>= 4.5:1` (`#FFFFFF` trên `#2563EB` = `5.17:1`; `#FFFFFF` trên `#047857` = `5.48:1`), tương phản thành phần UI `>= 3:1`, focus ring (`:focus-visible`) rõ ràng, điều hướng bàn phím đầy đủ, ARIA label cho mọi nút chỉ có biểu tượng, và vùng chạm tối thiểu `44x44px` trên thiết bị cảm ứng.
2. **Bố cục 3 cột Responsive & Hiệu năng:** Desktop (`>= 1200px`) 3 cột, Tablet (`768–1199px`) 2 cột + drawer trượt, Mobile (`< 768px`) 1 cột kèm nút `Quay lại`; không scroll ngang (`360px`–`1440px+`), ảo hóa danh sách tin nhắn/thành viên dài (`@tanstack/react-virtual`), chỉ dùng icon SVG (`lucide-react`), tôn trọng `prefers-reduced-motion`.
3. **Đồng nhất Design Token:** Toàn bộ màu sắc, font `Plus Jakarta Sans` (self-hosted qua `next/font/google`), khoảng cách 4/8px và 6 chủ đề chat (`classic`, `ocean`, `emerald`, `sunset`, `violet`, `graphite`) lấy từ `design-system/MASTER.md` và biến CSS trong `src/app/globals.css`.

### 1.2 `clean-code` (Chất lượng Mã nguồn)

1. **Tên gọi rõ ý định & Đơn trách nhiệm (SRP):** Đặt tên tự giải thích (`sanitizeNextPath`, `dispatchPushToUsers`), tách nhỏ component (`< 150` dòng/component) và Route Handler mỏng; logic nghiệp vụ nằm trong `src/features/*` và `src/lib/*`.
2. **Xử lý lỗi tường minh:** Dùng domain error và validation Zod rõ ràng, không nuốt exception (`catch` rỗng), không trả `null` mơ hồ gây lỗi runtime, không giữ `TODO` hoặc mock data trong đường chạy thật.
3. **Kiến trúc dễ đọc & Kiểm thử F.I.R.S.T.:** Tuân thủ thứ tự từ trên xuống (Stepdown Rule), unit test nhanh, độc lập, lặp lại được và tự kiểm chứng (`Vitest`), kèm E2E 2 tài khoản (`Playwright`) và pgTAP RLS (`supabase test db`).

### 1.3 `backend-security-coder` (Bảo mật Backend & Frontend)

1. **Kiểm tra đầu vào theo Allowlist & Truy vấn tham số hóa:** Mọi request/Server Action được validate bằng Zod ở biên; DB ràng buộc bằng `CHECK` constraint (MIME, kích thước, đuôi file nguy hiểm, URL `https://`); không nối chuỗi SQL.
2. **Phòng thủ nhiều lớp (Defense-in-Depth AuthN/AuthZ):** Luôn xác thực qua `supabase.auth.getUser()` / `getClaims()` (không tin `getSession()`), RLS mặc định từ chối (`deny-by-default`) với hàm `SECURITY DEFINER` trong schema `private` chống đệ quy, khóa bí mật bảo vệ bởi `import "server-only"`, và rate limit trượt lưu trong Postgres (`private.rate_limit_events`).
3. **Bảo vệ Transport, Header & Dữ liệu nhạy cảm:** CSP nghiêm ngặt (`font-src 'self'`, không `unsafe-eval`), HSTS, `X-Frame-Options: DENY`, chống Open Redirect (`sanitizeNextPath`), chống CSRF/SSRF, và tuyệt đối không trả `email`, `password_hash`, `last_active_at` (khi tắt trạng thái hoạt động) hay secret ra client.

---

## 2. Cấu trúc Thư mục (Folder Structure)

```text
chat_private/
├── design-system/
│   ├── MASTER.md                 # Master Design System (Light + Dark, 6 chat themes, WCAG AA)
│   └── chat-private/             # Tokens CSS/JSON đồng bộ
├── public/
│   ├── stickers/                 # Self-drawn SVG sticker assets
│   └── sw.js                     # Service Worker xử lý Web Push & notificationclick
├── src/
│   ├── app/
│   │   ├── (auth)/               # /login, /register, /forgot-password, /reset-password
│   │   ├── (app)/                # /chat, /chat/new, /chat/[threadId], /contacts
│   │   ├── auth/callback/        # OAuth / recovery code exchange
│   │   ├── join/[inviteCode]/    # Tham gia nhóm qua liên kết mời
│   │   ├── api/                  # cloudinary, messages, calls, gifs, push Route Handlers
│   │   ├── globals.css           # Tailwind v4 + semantic Light/Dark tokens + 6 chat themes
│   │   ├── layout.tsx            # Plus Jakarta Sans + Providers
│   │   └── page.tsx              # Redirect -> /chat
│   ├── components/
│   │   ├── providers.tsx         # QueryClientProvider, ThemeProvider, Sonner Toaster
│   │   └── ui/                   # Radix + Tailwind v4 accessible primitives
│   ├── features/
│   │   ├── auth/                 # Server Actions & forms đăng ký/đăng nhập/quên mật khẩu
│   │   ├── chat/                 # Sidebar, MessageList (virtualized), Composer, InfoSidebar
│   │   ├── contacts/             # Danh bạ, tìm kiếm user theo tên/username/email chính xác
│   │   ├── settings/             # Modal cài đặt tài khoản, thông báo, giao diện, chặn, push hook
│   │   └── calls/                # CallsProvider, incoming modal, LiveKit room & device selector
│   ├── lib/
│   │   ├── env.ts                # Zod validation cho NEXT_PUBLIC_*
│   │   ├── env.server.ts         # server-only Zod validation cho server secrets
│   │   ├── utils.ts              # cn(), formatRelativeTimeVi(), file/URL helpers
│   │   ├── rate-limit.ts         # Postgres-backed sliding-window rate limiter
│   │   ├── security/             # sanitizeNextPath, HMAC attachment token
│   │   ├── supabase/             # client.ts, server.ts, admin.ts
│   │   ├── cloudinary/           # Signing, verify, private_download_url, ref-counted destroy
│   │   ├── livekit/              # AccessToken generator
│   │   ├── klipy/                # GIF trending & search client
│   │   ├── push/                 # @block65/webcrypto-web-push VAPID dispatcher
│   │   └── stickers/             # Static SVG sticker catalog
│   ├── types/
│   │   ├── database.ts           # Generated từ supabase gen types
│   │   └── domain.ts             # Shared DTOs
│   └── proxy.ts                  # Next.js 16 proxy: refresh session + bảo vệ route
├── supabase/
│   ├── config.toml               # Cấu hình local Supabase (schema private không expose)
│   ├── migrations/               # 4 migration SQL theo thứ tự
│   └── tests/                    # pgTAP RLS security tests
└── tests/
    ├── unit/                     # Vitest unit tests
    └── e2e/                      # Playwright 2-account realtime E2E tests
```

---

## 3. Lược đồ Cơ sở Dữ liệu (Database Schema)

### 3.1 Schema `private` (Không expose qua PostgREST)

- **`private.rate_limit_events`**: `(id, rate_key, action, created_at)` với index `(rate_key, action, created_at DESC)`.
- **`private.f_unaccent(text)`**: Hàm `IMMUTABLE` phục vụ tìm kiếm tiếng Việt không dấu với GIN `gin_trgm_ops`.
- **Hàm `SECURITY DEFINER` chống đệ quy RLS**:
  - `is_thread_member(uuid)`, `is_thread_admin(uuid)`, `is_blocked_between(uuid, uuid)`, `can_send_to_thread(uuid)`, `can_view_read_receipt(uuid, uuid)`, `is_message_accessible(uuid)`, `can_signal_user(uuid)`, `check_rate_limit(...)`, `check_server_rate_limit(...)`.

### 3.2 21 Bảng trong Schema `public`

1. `profiles` (`id`, `username`, `display_name`, `avatar_url`, `bio`, `created_at`, `updated_at`) — **không chứa email, password_hash hay last_active_at**.
2. `user_activity` (`user_id`, `last_active_at`, `updated_at`) — tách riêng để kiểm soát hiển thị trạng thái hoạt động.
3. `user_preferences` (`user_id`, `sound_enabled`, `browser_notifications`, `do_not_disturb`, `dark_mode`, `active_status_enabled`, `updated_at`).
4. `contacts` (`user_id`, `contact_user_id`, `created_at`).
5. `blocks` (`blocker_id`, `blocked_id`, `created_at`).
6. `threads` (`id`, `type`, `direct_pair_key`, `title`, `avatar_url`, `theme_id`, `custom_emoji`, `invite_code`, `created_by`, `last_message_at`, `created_at`, `updated_at`).
7. `thread_members` (`thread_id`, `user_id`, `nickname`, `role`, `added_by`, `joined_by_invite`, `joined_at`, `left_at`, `request_status`).
8. `thread_member_settings` (`thread_id`, `user_id`, `is_muted`, `mute_until`, `is_archived`, `marked_unread`, `cleared_at`, `read_receipts_enabled`, `updated_at`).
9. `thread_read_states` (`thread_id`, `user_id`, `last_delivered_message_id`, `last_delivered_at`, `last_read_message_id`, `last_read_at`, `updated_at`).
10. `messages` (`id`, `client_message_id`, `thread_id`, `sender_id`, `type`, `content`, `metadata`, `reply_to_message_id`, `is_unsent`, `created_at`, `updated_at`) với `UNIQUE (sender_id, client_message_id)`.
11. `attachments` (`id`, `message_id`, `cloudinary_public_id`, `resource_type`, `delivery_type`, `format`, `file_name`, `mime_type`, `size_bytes`, `width`, `height`, `duration_ms`, `created_at`).
12. `reactions` (`message_id`, `user_id`, `emoji`, `created_at`).
13. `pinned_messages` (`thread_id`, `message_id`, `pinned_by`, `pinned_at`).
14. `hidden_messages` (`message_id`, `user_id`, `created_at`).
15. `polls` (`id`, `message_id`, `question`, `allows_multiple`, `created_at`).
16. `poll_options` (`id`, `poll_id`, `text`, `position`).
17. `poll_votes` (`poll_id`, `option_id`, `user_id`, `created_at`).
18. `reports` (`id`, `reporter_id`, `target_type`, `target_id`, `reason`, `created_at`).
19. `calls` (`id`, `thread_id`, `initiator_id`, `call_type`, `room_name`, `status`, `max_participants`, `started_at`, `ended_at`) kèm partial unique index đảm bảo tối đa 1 cuộc gọi đang đổ chuông/hoạt động mỗi thread.
20. `call_participants` (`call_id`, `user_id`, `status`, `joined_at`, `left_at`).
21. `push_subscriptions` (`id`, `user_id`, `endpoint`, `p256dh`, `auth`, `user_agent`, `created_at`).

---

## 4. Ma trận Phân quyền RLS (21 Bảng `public` + `realtime.messages`)

Mọi bảng bật `ENABLE ROW LEVEL SECURITY` và **không có policy cho `anon`**:

| Bảng / Đối tượng              | SELECT                                                                     | INSERT                                                                            | UPDATE                                           | DELETE                              |
| :---------------------------- | :------------------------------------------------------------------------- | :-------------------------------------------------------------------------------- | :----------------------------------------------- | :---------------------------------- |
| `profiles`                    | Mọi `authenticated`                                                        | Trigger `auth.users`                                                              | Chính chủ (`id = auth.uid()`)                    | Không                               |
| `user_activity`               | Chính chủ hoặc `active_status_enabled = true` & không bị chặn              | Chính chủ                                                                         | Chính chủ                                        | Không                               |
| `user_preferences`            | Chính chủ                                                                  | Chính chủ                                                                         | Chính chủ                                        | Không                               |
| `contacts`                    | Chính chủ                                                                  | Chính chủ                                                                         | Không                                            | Chính chủ                           |
| `blocks`                      | Người chặn (`blocker_id = auth.uid()`)                                     | Người chặn                                                                        | Không                                            | Người chặn                          |
| `threads`                     | Thành viên active (`is_thread_member`)                                     | Qua RPC `create_*_thread`                                                         | `can_send_to_thread` + trigger khóa cột          | Không                               |
| `thread_members`              | `is_thread_member`                                                         | Admin nhóm (không chặn) / RPC                                                     | `is_thread_member` + trigger + bảo vệ last-admin | Không (dùng `left_at`)              |
| `thread_member_settings`      | Chính chủ & `is_thread_member`                                             | Chính chủ & `is_thread_member`                                                    | Chính chủ & `is_thread_member`                   | Chính chủ & `is_thread_member`      |
| `thread_read_states`          | Chính chủ hoặc `can_view_read_receipt`                                     | Chính chủ & `is_thread_member`                                                    | Chính chủ & `is_thread_member`                   | Không                               |
| `messages`                    | `is_thread_member` + chưa ẩn + `> cleared_at`                              | `sender_id = auth.uid()` + `can_send_to_thread` + rate limit + `type <> 'system'` | Chỉ qua RPC `unsend_message`                     | Không                               |
| `attachments`                 | `is_message_accessible(message_id)`                                        | Chỉ server (`supabaseAdmin` sau HMAC verify)                                      | Không                                            | Qua RPC `unsend_message`            |
| `reactions`                   | `is_message_accessible`                                                    | Chính chủ + accessible + `can_send_to_thread`                                     | Chính chủ + accessible + `can_send_to_thread`    | Chính chủ + accessible              |
| `pinned_messages`             | `is_thread_member`                                                         | `can_send_to_thread` + tin không unsent                                           | Không                                            | `can_send_to_thread`                |
| `hidden_messages`             | Chính chủ                                                                  | Chính chủ                                                                         | Không                                            | Chính chủ                           |
| `polls` / `poll_options`      | `is_message_accessible`                                                    | Người gửi tin `type = 'poll'` chưa unsent                                         | Không                                            | Không                               |
| `poll_votes`                  | `is_message_accessible`                                                    | Chính chủ + `is_message_accessible`                                               | Không                                            | Chính chủ + `is_message_accessible` |
| `reports`                     | `reporter_id = auth.uid()`                                                 | `reporter_id = auth.uid()` + rate limit                                           | Không                                            | Không                               |
| `calls` / `call_participants` | `is_thread_member(thread_id)`                                              | Server API (`supabaseAdmin`)                                                      | Server API (`supabaseAdmin`)                     | Không                               |
| `push_subscriptions`          | Chính chủ                                                                  | Chính chủ                                                                         | Không                                            | Chính chủ                           |
| `realtime.messages`           | Topic `thread:{id}` (`is_thread_member`) hoặc `user:{id}` (`= auth.uid()`) | `thread:{id}` (`is_thread_member`) hoặc `user:{id}` (`can_signal_user`)           | Không                                            | Không                               |

---

## 5. Kiến trúc Realtime

- **Broadcast Private Channels (`private: true`):**
  - `thread:{threadId}`: Nhận thông báo ID-only từ trigger `realtime.send` khi có `messages`, `reactions`, `pinned_messages`, `thread_read_states` (tôn trọng `read_receipts_enabled`), `threads`, `thread_members`, `calls`, `call_participants`, plus typing indicator từ client.
  - `user:{userId}`: Nhận `thread:ping` (cập nhật danh sách hội thoại realtime khi tin nhắn mới tới ở thread khác) và sự kiện cuộc gọi đến (`calls`).
- **Bảo mật Payload:** Trigger DB chỉ broadcast `{ id, thread_id }` — không truyền nội dung nhạy cảm qua socket broadcast; client tự fetch qua RLS (để áp dụng `hidden_messages`, `cleared_at`, `read_receipts_enabled`).
- **Độ tin cậy:** Gửi tin kèm `client_message_id` (`UNIQUE (sender_id, client_message_id)`) để deduplicate optimistic UI; khi kết nối lại (reconnect), client tự tải bù tin nhắn mới hơn mốc `created_at` cuối cùng.

---

## 6. Lộ trình Milestone (M0 – M6)

| Milestone | Phạm vi chính                                                                                                                                                             | Trạng thái      |
| :-------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :-------------- |
| **M0**    | Foundation, tài liệu (`LICENSE`, `PLAN.md`, `README.md`, `SECURITY.md`), Design System Light/Dark WCAG AA, Next.js 16 + Tailwind v4 + shadcn/ui shell, env Zod validation | Đang hoàn thiện |
| **M1**    | 4 SQL migrations (`private`, 21 bảng, RLS, RPC, triggers, Realtime), pgTAP tests, `src/types/{database,domain}.ts`                                                        | Chờ M0          |
| **M2**    | `src/proxy.ts`, Supabase clients, Postgres rate limiter, Auth (`login`, `register`, `OAuth`, `forgot/reset password`), `/join/[inviteCode]`                               | Chờ M1          |
| **M3**    | Cloudinary (`sign`, `verify`, `asset`), Messages API (`send`, `forward`, `unsend`), LiveKit Call APIs, Klipy GIF proxy, Web Push VAPID & `sw.js`                          | Chờ M2          |
| **M4**    | Giao diện 3 cột (`LeftSidebar`, `MessageList` virtualized, `Composer`, `RightInfoSidebar`), Danh bạ, Cài đặt                                                              | Chờ M3          |
| **M5**    | `CallsProvider`, thông báo cuộc gọi đến (ringtone + 30s timeout), phòng gọi LiveKit (audio/video/device switcher)                                                         | Song song M4    |
| **M6**    | Vitest unit tests, Playwright 2-account E2E, kiểm tra SPDX & license, `THIRD_PARTY_NOTICES.md`, kiểm thử tích hợp thực tế                                                 | Chờ M4 & M5     |
