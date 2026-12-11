# Chat Private — Ứng dụng Nhắn tin & Gọi Thoại/Video Thời gian thực

**Chat Private** là ứng dụng web nhắn tin thời gian thực hỗ trợ chat 1-1, chat nhóm, đính kèm phương tiện bảo mật, thăm dò ý kiến, gọi thoại/video (LiveKit) và thông báo đẩy (Web Push), được thiết kế tối ưu cho tiếng Việt và triển khai hoàn toàn trên các gói **Free tier**.

---

## 1. Kiến trúc & Công nghệ

- **Frontend / Fullstack:** Next.js 16 (App Router, `proxy.ts`), React 19, TypeScript (`strict`), Tailwind CSS v4, Radix UI / shadcn/ui, TanStack Query & Virtual, `frimousse` (Emoji Picker).
- **Xác thực, CSDL & Realtime:** Supabase (PostgreSQL + RLS `private` schema + Realtime Private Broadcast).
- **Lưu trữ & Tối ưu Media:** Cloudinary (`type: authenticated`, signed thumbnails `f_auto,q_auto`, `private_download_url` 300s).
- **Cuộc gọi Thoại / Video:** LiveKit Cloud (WebRTC SFU).
- **GIF:** Klipy API (proxy an toàn qua Next.js Route Handlers).
- **Thông báo đẩy:** Web Push chuẩn VAPID (`@block65/webcrypto-web-push` + `public/sw.js`).
- **Hosting:** Vercel (Hobby, region Singapore `sin1`).

---

## 2. Chạy trên Máy cá nhân (Local Development)

### Yêu cầu trước khi bắt đầu

- Node.js `>= 22.x` (khuyến nghị LTS hoặc bản `24+`)
- Docker Desktop (bắt buộc để chạy `npx supabase start`)
- Tài khoản miễn phí tại: Cloudinary, LiveKit Cloud, Klipy

### Các bước cài đặt

1. **Cài đặt dependencies:**

   ```bash
   npm install
   ```

2. **Tạo file biến môi trường `.env.local`:**

   ```bash
   cp .env.example .env.local
   ```

   _(Trên Windows PowerShell: `Copy-Item .env.example .env.local`)_

3. **Khởi động Supabase local & chạy migration:**

   ```bash
   npx supabase start
   npx supabase db reset
   ```

   Lệnh `npx supabase status` sẽ hiển thị `API URL` (`http://127.0.0.1:54321`), `Publishable key` (`sb_publishable_...`) và `Secret key` (`sb_secret_...`). Điền các giá trị này cùng khóa Cloudinary, LiveKit, Klipy, VAPID vào `.env.local`.

4. **Tạo cặp khóa VAPID (dùng Node.js có sẵn, không cần cài thêm thư viện):**

   ```bash
   node -e "const c=require('crypto');const{publicKey,privateKey}=c.generateKeyPairSync('ec',{namedCurve:'prime256v1'});const pub=publicKey.export({format:'jwk'});const priv=privateKey.export({format:'jwk'});const b64=s=>Buffer.from(s,'base64url').toString('base64url');console.log('NEXT_PUBLIC_VAPID_PUBLIC_KEY='+Buffer.concat([Buffer.from([4]),Buffer.from(pub.x,'base64url'),Buffer.from(pub.y,'base64url')]).toString('base64url'));console.log('VAPID_PRIVATE_KEY='+b64(priv.d));"
   ```

5. **Chạy server phát triển:**
   ```bash
   npm run dev
   ```
   Mở trình duyệt tại [http://localhost:3000](http://localhost:3000).

### Các lệnh kiểm tra chất lượng

```bash
npm run lint          # Kiểm tra ESLint
npm run typecheck     # Kiểm tra TypeScript strict
npm run format:check  # Kiểm tra định dạng Prettier
npm run build         # Build production Next.js
npm run test          # Chạy unit tests (Vitest)
npm run db:test       # Chạy pgTAP RLS security tests trên Supabase local
npm run test:e2e      # Chạy E2E 2 tài khoản (Playwright)
```

---

## 3. Hướng dẫn Triển khai Production (Từng bước trên Gói Miễn phí)

> **CẢNH BÁO QUAN TRỌNG VỀ GÓI MIỄN PHÍ:**
>
> - **Supabase Free tier** sẽ **tự động tạm dừng (auto-pause)** sau **7 ngày không có hoạt động**. Nếu bị pause, hãy vào Supabase Dashboard để khôi phục (Restore) project.
> - **Vercel Hobby plan** chỉ dành cho **mục đích cá nhân / phi thương mại (non-commercial use)** theo điều khoản của Vercel. Không dùng Vercel Hobby cho sản phẩm thương mại.

### Bước 1: Tạo Project Supabase tại Singapore (`ap-southeast-1`)

1. Truy cập [Supabase Dashboard](https://supabase.com/dashboard) → **New Project**.
2. Chọn Region **Southeast Asia (Singapore) — `ap-southeast-1`** để độ trễ về Việt Nam thấp nhất.
3. Lấy URL (`https://<project-ref>.supabase.co`), **Publishable key** (`sb_publishable_...`) và **Secret key** (`sb_secret_...`) trong **Project Settings → API Keys**. _(Không dùng legacy `anon` / `service_role` keys)._

### Bước 2: Đẩy Schema & RLS lên Supabase Production

```bash
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase db push
```

### Bước 3: Cấu hình Auth, Google OAuth & Custom SMTP trên Supabase

1. Vào **Authentication → URL Configuration**:
   - **Site URL:** `https://<your-app>.vercel.app`
   - **Redirect URLs:** thêm đủ cả hai đường dẫn:
     - `https://<your-app>.vercel.app/auth/callback`
     - `https://<your-app>.vercel.app/reset-password`
2. _(Tùy chọn)_ **Google OAuth:** Vào **Authentication → Providers → Google**, bật provider và điền Client ID / Secret từ Google Cloud Console (Authorized redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`).
3. **Custom SMTP (Khuyến nghị):** SMTP mặc định của Supabase Free giới hạn rất thấp. Vào **Project Settings → Authentication → SMTP Settings** để kết nối Resend/Brevo/SMTP riêng cho email đặt lại mật khẩu và xác nhận tài khoản.

### Bước 4: Cấu hình Cloudinary (Gói Free)

1. Đăng ký/đăng nhập [Cloudinary](https://cloudinary.com/) → vào **Dashboard** lấy `Cloud Name`, `API Key`, `API Secret`.
2. **BẮT BUỘC:** Vào **Settings → Security**, cuộn xuống và **BẬT (tick) mục `"Allow delivery of PDF and ZIP files"`**, sau đó bấm **Save**. Nếu bỏ qua bước này, tính năng gửi và tải file `.pdf` / `.zip` trong đoạn chat sẽ bị chặn lỗi `401/403`.

### Bước 5: Cấu hình LiveKit Cloud (Gói Build / Free)

1. Tạo project mới trên [LiveKit Cloud](https://cloud.livekit.io/) (chọn region gần Singapore nếu có).
2. Vào **Settings → Keys** tạo API Key để lấy `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` và `wss://...` URL (`NEXT_PUBLIC_LIVEKIT_URL`).

### Bước 6: Lấy Klipy API Key & Tạo Khóa VAPID

1. Đăng ký [Klipy Developer](https://klipy.com/) để lấy `KLIPY_API_KEY`.
2. Chạy lệnh Node.js ở Mục 2 để tạo cặp `NEXT_PUBLIC_VAPID_PUBLIC_KEY` và `VAPID_PRIVATE_KEY`. Đặt `VAPID_SUBJECT=mailto:email-cua-ban@domain.com`.

### Bước 7: Đẩy Mã nguồn lên GitHub & Triển khai Vercel (Singapore `sin1`)

1. Push nhánh code lên GitHub repository của bạn.
2. Vào [Vercel Dashboard](https://vercel.com/new) → Import repository.
3. Trong **Project Settings → Functions**, chọn Region **Singapore (`sin1`)** để đồng bộ với Supabase `ap-southeast-1`.
4. Khai báo đầy đủ bảng biến môi trường dưới đây trong **Settings → Environment Variables**:

| Biến môi trường                        | Phạm vi         | Mô tả / Giá trị                             |
| :------------------------------------- | :-------------- | :------------------------------------------ |
| `NEXT_PUBLIC_SUPABASE_URL`             | Client & Server | `https://<project-ref>.supabase.co`         |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Client & Server | Khóa `sb_publishable_...` từ Supabase       |
| `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME`    | Client & Server | Cloud name của Cloudinary                   |
| `NEXT_PUBLIC_LIVEKIT_URL`              | Client & Server | `wss://<project>.livekit.cloud`             |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`         | Client & Server | Public VAPID key (Base64URL)                |
| `NEXT_PUBLIC_APP_URL`                  | Client & Server | `https://<your-app>.vercel.app`             |
| `SUPABASE_SECRET_KEY`                  | **Chỉ Server**  | Khóa `sb_secret_...` từ Supabase            |
| `CLOUDINARY_API_KEY`                   | **Chỉ Server**  | Cloudinary API Key                          |
| `CLOUDINARY_API_SECRET`                | **Chỉ Server**  | Cloudinary API Secret                       |
| `LIVEKIT_API_KEY`                      | **Chỉ Server**  | LiveKit API Key                             |
| `LIVEKIT_API_SECRET`                   | **Chỉ Server**  | LiveKit API Secret                          |
| `CALL_MAX_PARTICIPANTS`                | **Chỉ Server**  | Số người gọi tối đa (`2`–`8`, mặc định `8`) |
| `KLIPY_API_KEY`                        | **Chỉ Server**  | Klipy API Key                               |
| `VAPID_PRIVATE_KEY`                    | **Chỉ Server**  | Private VAPID key (Base64URL)               |
| `VAPID_SUBJECT`                        | **Chỉ Server**  | `mailto:admin@yourdomain.com`               |

5. Bấm **Deploy**. Sau khi triển khai xong, kiểm tra lại URL ứng dụng trùng khớp với `NEXT_PUBLIC_APP_URL` và `Site URL` trên Supabase.

---

## 4. Giấy phép (License)

Dự án phát hành theo giấy phép **MIT License** — xem chi tiết tại file [`LICENSE`](./LICENSE) và [`SECURITY.md`](./SECURITY.md).
