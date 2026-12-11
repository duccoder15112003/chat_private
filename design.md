# Design Specification — Web Nhắn Tin

> Tài liệu mô tả bố cục, tính năng, luồng tương tác và mô hình dữ liệu của một ứng dụng web nhắn tin thời gian thực, hỗ trợ chat 1-1 và chat nhóm.

---

## 1. Tổng quan & Bố cục (Layout)

Giao diện chính dùng bố cục **3 cột**, tối ưu cho thao tác thời gian thực và chuyển nhanh giữa các cuộc trò chuyện:

```
+------------------------+---------------------------------+-----------------------+
| Left Sidebar           | Main Conversation Area          | Right Info Sidebar    |
| (Danh sách chat)       | (Header + Thread + Composer)    | (Đóng/mở được)        |
|                        |                                 |                       |
| - Avatar & menu "..."  | - Header (Gọi, Video, Info)     | - Tóm tắt & thao tác  |
| - Tin nhắn mới         | - Luồng tin nhắn                | - Tin nhắn đã ghim    |
| - Tìm kiếm             |   - Bong bóng gom nhóm          | - Tùy chỉnh đoạn chat |
| - Tab lọc              |   - Trả lời / Ảnh / Emoji       | - Thành viên          |
| - Danh sách hội thoại  |   - Cảm xúc & Đã xem            | - Ảnh / File / Link   |
|                        | - Composer                      | - Quyền riêng tư      |
+------------------------+---------------------------------+-----------------------+
```

### 1.1 Responsive

| Màn hình            | Cách hiển thị                                               |
| :------------------ | :---------------------------------------------------------- |
| Desktop (≥ 1200px)  | Đủ 3 cột                                                    |
| Tablet (768–1199px) | 2 cột, bảng thông tin trượt đè lên từ bên phải              |
| Mobile (< 768px)    | 1 cột: danh sách → hội thoại → thông tin, có nút `Quay lại` |

### 1.2 Sơ đồ trang

| Đường dẫn                                 | Nội dung                                       |
| :---------------------------------------- | :--------------------------------------------- |
| `/login`, `/register`, `/forgot-password` | Xác thực                                       |
| `/chat`                                   | Danh sách hội thoại, chưa chọn cuộc trò chuyện |
| `/chat/new`                               | Soạn tin nhắn mới / tạo nhóm                   |
| `/chat/:threadId`                         | Cuộc trò chuyện đang mở                        |
| `/contacts`                               | Danh bạ                                        |

---

## 2. Xác thực & Hồ sơ

- **Đăng ký**: tên hiển thị, username, email, mật khẩu.
- **Đăng nhập**: email hoặc username, mật khẩu.
- **Quên mật khẩu**: gửi liên kết đặt lại qua email.
- **Hồ sơ cá nhân**: đổi ảnh đại diện, tên hiển thị, username.
- Người chưa đăng nhập luôn được chuyển về `/login`.

---

## 3. Left Sidebar — Danh sách cuộc trò chuyện

### 3.1 Header & Menu

- **Avatar của bạn**: mở hồ sơ cá nhân.
- **Tiêu đề**: `Đoạn chat`.
- **Nút `Tin nhắn mới`**.
- **Menu `...`**: `Danh bạ`, `Tin nhắn đang chờ`, `Đoạn chat đã lưu trữ`, `Cài đặt`, `Trợ giúp`, `Đăng xuất`.

### 3.2 Tin nhắn mới & Danh bạ

- Tìm người dùng theo tên, username hoặc email.
- Chọn **1 người** → mở chat 1-1 (dùng lại cuộc trò chuyện cũ nếu đã có).
- Chọn **từ 2 người** → tạo nhóm, đặt tên và ảnh (không bắt buộc).
- Thêm hoặc xóa người trong danh bạ.
- Tin nhắn từ người ngoài danh bạ nằm trong `Tin nhắn đang chờ` cho đến khi bạn chấp nhận.

### 3.3 Tìm kiếm & Bộ lọc

- **Ô tìm kiếm**: tìm người dùng, nhóm, nội dung tin nhắn.
- **Tab lọc**: `Tất cả` (mặc định), `Chưa đọc`, `Nhóm`.

### 3.4 Danh sách hội thoại

**Thành phần trên mỗi mục:**

- Avatar (chấm xanh nếu đang hoạt động).
- Tên cuộc trò chuyện.
- Xem trước tin nhắn mới nhất (`Bạn: ...`, `đã gửi một file đính kèm`, `đã bày tỏ cảm xúc về tin nhắn của bạn`).
- Thời gian tương đối (`18 phút`, `1 giờ`, `2 ngày`).
- Biểu tượng `🔇` nếu đã tắt thông báo.
- In đậm nếu chưa đọc; avatar nhỏ nếu người nhận đã xem.

Cuộc trò chuyện có tin nhắn mới nhất được đưa lên đầu.

**Context menu (`...` khi hover):**

| Hành động                        | Chat nhóm | Chat 1-1 |
| :------------------------------- | :-------: | :------: |
| `Đánh dấu là chưa đọc`           |    ✅     |    ✅    |
| `Tắt / Bật thông báo`            |    ✅     |    ✅    |
| `Gọi thoại`                      |    ✅     |    ✅    |
| `Gọi video`                      |    ✅     |    ✅    |
| `Lưu trữ đoạn chat`              |    ✅     |    ✅    |
| `Xóa đoạn chat` (chỉ ở phía bạn) |    ✅     |    ✅    |
| `Báo cáo`                        |    ✅     |    ✅    |
| `Rời nhóm`                       |    ✅     |    ❌    |
| `Xem hồ sơ`                      |    ❌     |    ✅    |
| `Chặn`                           |    ❌     |    ✅    |

---

## 4. Main Conversation Area — Khu vực hội thoại

### 4.1 Chat Header

- Avatar, tên cuộc trò chuyện, trạng thái hoạt động, biểu tượng tắt thông báo.
- Nút `Gọi thoại`, `Gọi video`, `Thông tin` (`i`, đóng/mở Right Sidebar).

### 4.2 Luồng tin nhắn

- **Chủ đề**: hình nền và màu bong bóng tùy chỉnh theo từng cuộc trò chuyện.
- **Gom nhóm**: tin nhắn liên tiếp của cùng một người được gom lại, avatar nằm cạnh tin cuối, kèm mốc thời gian.
- **Loại tin nhắn**:
  - Văn bản.
  - Trả lời / trích dẫn: bấm vào khối trích dẫn để cuộn đến tin gốc.
  - Emoji cỡ lớn, nhãn dán, GIF.
  - Ảnh, video (bấm để mở trình xem), file, clip âm thanh.
  - Thăm dò ý kiến.
  - Tin hệ thống (đổi tên nhóm, thêm thành viên...).
- **Cảm xúc**: hiển thị dưới bong bóng, bấm để xem ai đã bày tỏ.
- **Trạng thái gửi**: `Đang gửi` → `Đã gửi` → `Đã nhận` → `Đã xem`. Nếu lỗi thì hiện `Gửi lại`.
- **Đang nhập**: hiện hiệu ứng `...` khi người khác đang gõ.
- **Tải lịch sử**: cuộn lên để tải thêm tin cũ; khi đang đọc tin cũ mà có tin mới thì hiện nút nhảy xuống cuối.
- **Trạng thái trống**: lời mời bắt đầu trò chuyện khi chưa có tin nhắn.

### 4.3 Thanh công cụ khi hover tin nhắn

1. **Thả cảm xúc**: `❤`, `😆`, `😮`, `😢`, `😡`, `👍` và nút `+` mở bảng emoji đầy đủ. Mỗi người có 1 cảm xúc trên mỗi tin nhắn.
2. **Trả lời**: gắn trích dẫn vào khung soạn.
3. **Khác (`⋮`)**:
   - `Thu hồi với mọi người` (chỉ tin của bạn)
   - `Xóa ở phía bạn`
   - `Chuyển tiếp`
   - `Ghim`
   - `Báo cáo` (tin của người khác)

Trên màn hình cảm ứng, nhấn giữ tin nhắn để mở các thao tác này.

### 4.4 Khung soạn tin (Composer)

Từ trái sang phải:

1. **Nút `+`**: `Gửi clip âm thanh`, `Tạo thăm dò ý kiến` (chat nhóm).
2. **Đính kèm file**: tối đa 25MB (ảnh, video, tài liệu), hỗ trợ kéo thả và dán ảnh.
3. **Nhãn dán**.
4. **GIF** (có ô tìm kiếm).
5. **Ô nhập tin nhắn**: `Enter` để gửi, `Shift + Enter` để xuống dòng.
6. **Emoji** (có ô tìm kiếm).
7. **Nút gửi**: ô trống thì gửi emoji nhanh của đoạn chat (mặc định 👍), có nội dung thì chuyển thành `Gửi`.

---

## 5. Right Sidebar — Thông tin cuộc trò chuyện

### 5.1 Tóm tắt & thao tác nhanh

- Avatar, tên, trạng thái hoạt động.
- Nút `Tắt / Bật thông báo`, `Tìm trong đoạn chat`, `Xem hồ sơ` (chat 1-1).

### 5.2 Các mục thu gọn/mở rộng

1. **Thông tin đoạn chat**: `Tin nhắn đã ghim`.
2. **Tùy chỉnh đoạn chat**: đổi chủ đề, emoji nhanh, biệt danh; đổi tên và ảnh (chat nhóm).
3. **Thành viên** _(chat nhóm)_:
   - Danh sách cuộn: avatar, tên, vai trò, người đã thêm hoặc `Tham gia bằng liên kết mời`.
   - Menu `...`: `Nhắn tin`, `Xem hồ sơ`; quản trị viên có thêm `Đặt / Gỡ quản trị viên`, `Xóa khỏi nhóm`.
   - `Thêm người`, `Sao chép liên kết mời`.
4. **File phương tiện, file và liên kết**: mở panel con có nút `Quay lại` và 3 tab tương ứng.
5. **Quyền riêng tư và hỗ trợ**: thông báo (kèm thời hạn tắt), bật/tắt thông báo đã đọc, `Báo cáo`, `Rời nhóm` (nhóm) hoặc `Chặn` (1-1), `Xóa đoạn chat`.

---

## 6. Cài đặt (Modal)

Mở từ `Menu ... → Cài đặt`:

1. **Tài khoản**: hồ sơ, đổi mật khẩu, bật/tắt trạng thái hoạt động.
2. **Thông báo**: âm thanh thông báo, thông báo trên trình duyệt, `Không làm phiền`.
3. **Giao diện**: chế độ tối `Tắt` | `Bật` | `Tự động` (theo hệ thống).
4. **Quyền riêng tư**: danh sách đã chặn.
5. **Đăng xuất**.

---

## 7. Thời gian thực (Realtime)

Dùng WebSocket cho các sự kiện:

| Sự kiện                                             | Khi nào                          |
| :-------------------------------------------------- | :------------------------------- |
| `message:new`                                       | Có tin nhắn mới                  |
| `message:updated`                                   | Thu hồi, ghim                    |
| `message:delivered`, `message:read`                 | Đã nhận, đã xem                  |
| `reaction:updated`                                  | Thêm, đổi, bỏ cảm xúc            |
| `typing:start`, `typing:stop`                       | Đang nhập                        |
| `presence:update`                                   | Online, offline                  |
| `thread:updated`                                    | Đổi tên, ảnh, chủ đề, thành viên |
| `call:offer`, `call:answer`, `call:ice`, `call:end` | Tín hiệu cuộc gọi (WebRTC)       |

Khi kết nối lại, client tải bù các tin nhắn bị lỡ. Mỗi tin gửi đi có `clientMessageId` để tránh trùng khi gửi lại.

---

## 8. Mô hình dữ liệu (Đề xuất)

- **User**: `id`, `username`, `email`, `passwordHash`, `name`, `avatarUrl`, `lastActiveAt`, `createdAt`.
- **UserPreferences**: `userId`, `soundEnabled`, `browserNotifications`, `doNotDisturb`, `darkMode` (`off` | `on` | `auto`), `activeStatusEnabled`.
- **Contact**: `userId`, `contactUserId`, `createdAt`.
- **Block**: `blockerId`, `blockedId`, `createdAt`.
- **Thread**: `id`, `type` (`direct` | `group`), `title`, `avatarUrl`, `themeId`, `customEmoji`, `inviteCode`, `createdBy`, `lastMessageAt`, `createdAt`.
- **ThreadMember** (trạng thái riêng của từng người): `threadId`, `userId`, `nickname`, `role` (`admin` | `member`), `addedBy`, `joinedAt`, `leftAt`, `requestStatus` (`pending` | `accepted`), `isMuted`, `muteUntil` (`null` = vô thời hạn), `isArchived`, `clearedAt`, `readReceiptsEnabled`, `lastDeliveredMessageId`, `lastReadMessageId`.
- **Message**: `id`, `clientMessageId`, `threadId`, `senderId`, `type` (`text` | `image` | `video` | `file` | `audio` | `sticker` | `gif` | `emoji` | `poll` | `system`), `content`, `replyToMessageId`, `isUnsent`, `createdAt`.
- **Attachment**: `id`, `messageId`, `url`, `fileName`, `mimeType`, `size` (≤ 25MB).
- **Reaction**: `messageId`, `userId`, `emoji`.
- **PinnedMessage**: `threadId`, `messageId`, `pinnedBy`, `pinnedAt`.
- **HiddenMessage** (xóa ở phía bạn): `messageId`, `userId`.
- **Poll**: `messageId`, `question`; **PollOption**: `id`, `pollId`, `text`; **PollVote**: `optionId`, `userId`.
- **Report**: `id`, `reporterId`, `targetType`, `targetId`, `reason`, `createdAt`.
