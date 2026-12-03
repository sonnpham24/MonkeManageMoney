# Quy Trình Đóng Gói & Phát Hành Cập Nhật (MonkeManageMoney)

## 1. Cấu hình GitHub Repository (làm 1 lần đầu)
1. Tạo repository trên GitHub (ví dụ `username/MonkeManageMoney`).
2. Mở [package.json](package.json), sửa `YOUR_GITHUB_USERNAME` (và `repo` nếu khác) trong mục `build.publish` thành tên tài khoản GitHub của bạn (khi build bằng GitHub Actions, workflow cũng tự điền nếu bạn quên sửa).
3. Kết nối repo local với GitHub:
   ```bash
   git remote add origin https://github.com/<username>/MonkeManageMoney.git
   git push -u origin main
   ```

## 2. Đóng gói file `.exe` trên máy cá nhân (Local Build)
Chạy lệnh:
```bash
npm run dist:win
```
Kết quả xuất ra trong thư mục `release/`:
- `MonkeManageMoney-Setup-<version>.exe`: Bộ cài Windows chuẩn (có tạo shortcut Desktop/Start Menu và hỗ trợ tự động cập nhật).
- `MonkeManageMoney-Portable-<version>.exe`: Bản chạy thẳng không cần cài đặt.
- `latest.yml`: Metadata phục vụ `electron-updater`.

## 3. Quy trình sửa lỗi & phát hành bản cập nhật mới (GitHub Releases)
Mỗi khi bạn sửa code/vá lỗi xong và muốn đẩy bản cập nhật tới app:
1. Commit các thay đổi:
   ```bash
   git add .
   git commit -m "fix: mô tả bản vá"
   ```
2. Tăng phiên bản & đẩy tag lên GitHub (chọn 1 trong 3):
   - Bản vá nhỏ (`1.0.0 -> 1.0.1`): `npm run release:patch`
   - Tính năng mới (`1.0.0 -> 1.1.0`): `npm run release:minor`
   - Thay đổi lớn (`1.0.0 -> 2.0.0`): `npm run release:major`
3. GitHub Actions ([.github/workflows/release.yml](.github/workflows/release.yml)) tự chạy `typecheck`, `test`, `build` và tạo GitHub Release mới đính kèm `Setup.exe`, `Portable.exe`, `latest.yml` (Windows) và `MonkeManageMoney.apk` (Android).
4. Trên Desktop, mở **Cài đặt** -> **Kiểm tra cập nhật** để tải bản mới (dữ liệu SQLite trong `%APPDATA%\MonkeManageMoney\monke-money.db` được giữ nguyên).
5. Trên Android, mở mục **Đồng bộ ĐT** trên app Desktop để quét QR tải `MonkeManageMoney.apk` và đồng bộ dữ liệu 2 chiều qua Wi-Fi nội bộ.

