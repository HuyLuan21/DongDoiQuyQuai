# Đồng Đội Quỷ Quái (Co-op Platformer 2–10 Người)

Game đi cảnh phối hợp theo phong cách **Pico Park × Level Devil** với **50 màn chơi (5 Chương)**, đầy đủ bẫy troll, xếp chồng đầu nhau (totem), cầu phản bội, đảo trọng lực, đổi vị trí (`Space`), gió đẩy và chế độ **chơi chung 2–10 người qua Internet hoặc Mạng LAN**.

---

## Tính năng chính

- **2 chế độ chơi**:
  - **2 người trên 1 bàn phím (Local)**: P1 dùng `A / D / W`, P2 dùng `← / → / ↑`, đổi vị trí `Space`.
  - **2–10 người Online / Mạng LAN**: Mỗi người tự điều khiển 1 nhân vật riêng bằng `A / D / W` hoặc `← / → / ↑`.
- **Kiến trúc mạng mượt (Client-Authoritative)**:
  - Nhân vật của chính bạn chạy vật lý trực tiếp tại máy (**0ms độ trễ**, không bị server giật lùi).
  - Server đồng bộ nút bấm, cầu, gai, chìa khóa, cửa thoát ở 60Hz và nội suy mượt 40ms cho đồng đội.
- **Khóa mặc định 60 FPS** (tùy chỉnh `30 / 60 / 120 / Tối đa` ngay trong game).
- **Đóng gói sẵn `.exe` Windows (Electron Portable)**: mở file `.exe` là tự mở máy chủ LAN tại cổng `3000` (tự động hiển thị IP LAN `192.168.x.x:3000` để mời bạn bè).

---

## 1. Cách đóng gói file `.exe` (Windows) & `.deb` (Linux) tự động bằng GitHub Actions

Bạn **không cần cài gì nặng trên máy** — GitHub sẽ tự build song song cả bản **Windows Portable `.exe`** và **Linux `.deb` (Ubuntu / Debian / Mint)** miễn phí:

1. Đẩy mã nguồn dự án này lên kho (repository) GitHub của bạn (nhánh `main` hoặc `master`).
2. Vào kho GitHub → tab **Actions** → workflow **Build Windows EXE & Linux DEB (Đồng Đội Quỷ Quái)** sẽ tự chạy (hoặc bấm **Run workflow** để chạy thủ công).
3. Chờ khoảng 2–3 phút cho đến khi hiện dấu tích xanh ✔.
4. Vào mục **Releases** ở cột bên phải trang chủ kho GitHub để tải trực tiếp:
   - **Windows:** `DongDoiQuyQuai-Windows-Portable.exe` (bấm đúp chạy luôn).
   - **Linux (Ubuntu / Debian / Mint / Pop!_OS):** `DongDoiQuyQuai-Linux-amd64.deb`, cài bằng lệnh:
     ```bash
     sudo apt install ./DongDoiQuyQuai-Linux-amd64.deb
     ```
     *(Sau khi cài, mở từ menu ứng dụng hoặc chạy `dong-doi-quy-quai` trong terminal. Nếu trên Ubuntu 24.04 gặp lỗi sandbox, chạy `dong-doi-quy-quai --no-sandbox`.)*

---

## 2. Cách chạy & đóng gói thủ công trên máy của bạn

### Yêu cầu
- Cài **Node.js 20 hoặc 22** (tải tại [nodejs.org](https://nodejs.org)).

### Chạy để chỉnh sửa & test nhanh (Web + Server)
```bash
npm install --legacy-peer-deps
npm run dev
```
Sau đó mở trình duyệt vào `http://localhost:3000`. Sửa code xong lưu lại rồi tải lại trang (F5) để xem kết quả.

### Tự đóng gói trên máy Windows hoặc Linux
```bash
npm install --legacy-peer-deps
npm install --save-dev --legacy-peer-deps electron electron-builder
# Trên Windows (ra release/DongDoiQuyQuai-Windows-Portable.exe):
npm run dist:win
# Trên Linux (ra release/DongDoiQuyQuai-Linux-amd64.deb):
npm run dist:linux
```

---

## 3. Hướng dẫn tự Host chơi Mạng LAN (giống Minecraft LAN)

### Chơi cùng Wi-Fi / Mạng nội bộ
1. **Chủ phòng (Host)** mở game (`.exe` trên Windows hoặc app đã cài từ `.deb` trên Linux).
   - **Windows Firewall** (chạy PowerShell bằng Administrator 1 lần):
     ```powershell
     netsh advfirewall firewall add rule name="DongDoiQuyQuai LAN 3000" dir=in action=allow protocol=TCP localport=3000
     ```
   - **Linux UFW Firewall** (nếu máy Linux bật tường lửa `ufw`):
     ```bash
     sudo ufw allow 3000/tcp
     ```
2. Bấm **Chơi Online / Mạng LAN** → **Tạo phòng mới** (chọn 2–10 người & màn bắt đầu).
3. Trong sảnh phòng sẽ hiện sẵn địa chỉ dạng:
   `http://192.168.1.15:3000/?room=K7M2`
4. **Bạn bè vào phòng theo 1 trong 2 cách**:
   - **Cách 1 (nhanh nhất, không cần tải `.exe`):** Mở trình duyệt (Chrome/Edge/Safari trên máy tính hoặc điện thoại cùng Wi-Fi) và mở đúng link `http://192.168.1.15:3000/?room=K7M2`.
   - **Cách 2 (cũng dùng file `.exe`):** Mở app → chọn tab **Vào bằng mã phòng** → nhập mã `K7M2` và điền ô **IP máy chủ LAN** là `192.168.1.15:3000` → bấm **Vào phòng ngay**.

### Chơi qua Internet với bạn bè ở nhà khác (1 bấm ngay trong app!)
1. Trong sảnh phòng của app `.exe` (Windows) hoặc `.deb` (Linux), bấm nút xanh lá **Mở link Internet**.
2. Lần bấm đầu tiên, app sẽ tự tải công cụ **Cloudflare Quick Tunnel** chính chủ (miễn phí, không cần tài khoản, lưu vào `~/.dong-doi-quy-quai/bin/` để các lần sau mở trong 2 giây).
3. Chờ vài giây app hiện link công khai dạng `https://xxxx.trycloudflare.com/?room=K7M2` → bấm **Chép link Internet** gửi cho bạn bè.
4. Bạn bè ở bất kỳ đâu (Windows, Linux, macOS, điện thoại) chỉ cần bấm link mở trình duyệt là vào chơi chung luôn — **không cần mở port modem, không cần cài Radmin VPN**. *(Ngoài ra vẫn hỗ trợ chơi qua Radmin VPN / ZeroTier / Tailscale bằng IP `26.x.x.x:3000` nếu muốn.)*

---

## 4. Bản đồ mã nguồn — Hướng dẫn tự chỉnh sửa thủ công

Tất cả phần quan trọng nhất của game đều tách gọn thành từng file riêng biệt:

| File | Vai trò | Bạn có thể sửa gì ở đây? |
|---|---|---|
| `src/game/levels.ts` | **50 màn chơi & 5 Chương** | Sửa bố cục sàn, thêm/bớt gai troll, nút bấm, cầu, chìa khóa, cửa, thêm màn 51+, sửa câu cà khịa (`TROLL_QUOTES`). |
| `src/game/engine.ts` | **Vật lý & logic game** | Sửa tốc độ chạy, độ cao nhảy, trọng lực, thời gian hồi `Space` đổi chỗ, quy tắc va chạm & đồng bộ mạng. |
| `src/game/types.ts` | **Hằng số & bảng màu** | Sửa kích thước nhân vật (`PLAYER_SIZE`), số người tối đa (`MAX_PLAYERS`), màu 10 nhân vật (`PLAYER_PALETTE`), tùy chọn FPS (`FPS_OPTIONS`). |
| `src/game/renderer.ts` | **Vẽ đồ họa 2D Canvas** | Sửa hình dáng nhân vật, biểu cảm mắt, màu nền, hiệu ứng gai/nút bấm/cửa/dây nối/gió. |
| `src/game/audio.ts` | **Âm thanh Web Audio** | Sửa âm lượng, cao độ tiếng nhảy, tiếng bấm nút, tiếng chết, tiếng qua màn (không cần file mp3). |
| `src/components/TitleOverlay.tsx` | **Màn hình chính** | Sửa tiêu đề, mô tả, nút chọn Chương/Màn chơi, nút FPS. |
| `src/components/OnlineLobbyModal.tsx` | **Sảnh phòng Online/LAN** | Sửa giao diện tạo/vào phòng, hiển thị IP LAN, danh sách thành viên. |
| `src/components/GameHud.tsx` | **Thanh thông số khi chơi** | Sửa HUD tên màn, số lần chết, trạng thái chìa khóa. |
| `src/components/GameModals.tsx` | **Menu Tạm dừng & Chiến thắng** | Sửa popup Pause, chọn màn, bảng cài đặt FPS. |
| `server.ts` | **Máy chủ WebSocket & LAN** | Sửa cổng mặc định (`3000`), tần số tick (`TICK_RATE = 60`), logic phòng & phát hiện IP LAN. |
| `electron/main.cjs` | **Vỏ ứng dụng Windows `.exe`** | Sửa kích thước cửa sổ (`1280x760`), phím tắt (`F11` toàn màn hình, `F12` DevTools). |
| `electron/icon.png` | **Biểu tượng file `.exe`** | Thay bằng ảnh PNG vuông `256×256` (hoặc `512×512`) của riêng bạn. |

---

## 5. Các chỗ hay chỉnh sửa nhất (Kèm ví dụ)

### A. Chỉnh độ nhạy di chuyển, tốc độ chạy, độ cao nhảy
Mở `src/game/engine.ts` (ngay đầu file, khoảng dòng 25–39):
```ts
const MOVE_SPEED = 248;       // Tốc độ chạy ngang (tăng = chạy nhanh hơn)
const GRAVITY = 1320;         // Trọng lực (giảm = nhảy lơ lửng hơn)
const JUMP_VEL = -508;        // Lực nhảy (số càng âm = nhảy càng cao, VD: -560)
const COYOTE_TIME = 0.11;     // Thời gian "nhảy trễ" sau khi rời mép sàn (giây)
const SWAP_COOLDOWN = 0.85;   // Thời gian hồi chiêu đổi chỗ phím Space (giây)
```

### B. Đổi màu nhân vật hoặc tăng số người tối đa
Mở `src/game/types.ts` (đầu file, dòng 1–24):
```ts
export const WORLD_W = 960;      // Chiều rộng bản đồ logic
export const WORLD_H = 540;      // Chiều cao bản đồ logic
export const PLAYER_SIZE = 34;   // Kích thước ô vuông nhân vật (px)
export const MAX_PLAYERS = 10;   // Số người tối đa trong 1 phòng

export const PLAYER_PALETTE = [
  { color: '#E5484D', darkColor: '#9E1F24', label: 'Đỏ' },
  { color: '#2E7CF6', darkColor: '#1649A8', label: 'Xanh dương' },
  // ... thêm hoặc đổi mã màu HEX tùy ý
];
```

### C. Chỉnh hoặc tự tạo màn chơi mới
Mở `src/game/levels.ts`. Hệ tọa độ màn chơi có gốc `(0, 0)` ở **góc trên bên trái**, rộng `960`, cao `540`:
- `platforms`: Danh sách sàn/tường (`kind` có thể là `'wall'`, `'bridge'`, `'gate'`, `'crumble'`, `'slider'`, `'mover'`, `'bounce'`, `'ice'`).
- `buttons`: Nút bấm kích hoạt cầu/cửa (`latch: true` là bấm 1 lần giữ luôn, `false` là phải đứng đè).
- `spikes`: Gai bẫy (`mode`: `'static'` hiện sẵn, `'popup'` trồi bất ngờ khi lại gần, `'falling'` rơi từ trên xuống, `'key_trap'` bật lên sau khi nhặt chìa khóa).
- `gravityOrbs`: Quả cầu đảo trọng lực (`mode: 'self'` đảo riêng người chạm, `'both'` đảo cả đội).
- `ropeLength`: Nếu đặt số (ví dụ `170`), người chơi bị buộc dây nối vào nhau.
- `allowSwap: true`: Cho phép bấm `Space` đổi vị trí cho nhau.
- `invertControlsOnKey: true`: Nhặt chìa khóa xong bị đảo ngược phím trái/phải.

Ví dụ 1 sàn bật nảy (lò xo) trong `platforms`:
```ts
{ id: 'pad1', x: 320, y: 416, w: 70, h: 14, kind: 'bounce', bounceVel: 690 }
```

### D. Đổi câu cà khịa khi chết
Mở `src/game/levels.ts`, tìm mảng `TROLL_QUOTES` và thêm/sửa câu tiếng Việt tùy thích.

### E. Đổi icon cho file `.exe`
Thay file `electron/icon.png` bằng ảnh PNG vuông kích thước tối thiểu `256×256` (nhớ giữ đúng tên `electron/icon.png` và định dạng PNG thật), sau đó chạy lại GitHub Actions hoặc `npm run dist:win`.

---

## Phím tắt trong app Windows (`.exe`)

- **`F11`**: Bật / tắt toàn màn hình (Fullscreen).
- **`F12`**: Mở / đóng DevTools (xem log lỗi nếu bạn đang tự mod game).
- **`Esc`**: Tạm dừng / mở menu chọn màn & chỉnh FPS.
- **`M`**: Tắt / bật âm thanh.
- **`R`**: Chơi lại màn hiện tại (ở chế độ Online chỉ chủ phòng bấm được).
