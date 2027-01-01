# Văn phòng Claude

Dashboard trên desktop: mỗi dự án là một tầng, mỗi phiên Claude Code là một phòng kính. f4corp ở tầng 4.

## Nhìn vào là biết

- **Dải đèn trên trần và nhãn góc phải**: xanh là đang làm việc, cam là cần bạn trả lời, xám là đang rảnh. Phiên đã đóng trong 7 ngày qua thành cửa kính tối (tối đa 4 cửa mỗi tầng).
- **Màn hình tường**: việc đang chạy kèm đồng hồ đếm giây, và 15 phút gần nhất chia bốn hàng Đọc, Sửa, Chạy, Khác. Vạch trắng là bước không thành công, mảng cam là lúc chờ bạn. Rê chuột vào một vạch để xem chi tiết.
- **Dưới mỗi phòng**: việc bạn giao, số bước, số tệp đã sửa, số lần không thành công. Tệp được sửa bằng lệnh (không qua công cụ sửa tệp) thì không đếm được.
- **Cột Đang diễn ra**: từng việc của mọi phòng, mới nhất ở trên.
- **Nút Tới phòng** trên đầu trang chỉ hiện khi có phòng cần bạn. Bấm vào phòng nào cũng xem được hội thoại trực tiếp, bấm Esc để rời phòng.

Trời ngoài cửa sổ đổi theo giờ thật.

## Mở

Bấm đúp **Văn phòng Claude** trên desktop. Sau khi sửa mã nguồn, đóng cửa sổ rồi mở lại: lối tắt tự nhận ra bản cũ và mở bản mới. Nếu chuyển thư mục này đi chỗ khác, tạo lại lối tắt:

```powershell
powershell -ExecutionPolicy Bypass -File tools\claude-office\create-shortcut.ps1
```

## Cách hoạt động

`server.mjs` đọc (không ghi) `~/.claude/sessions` và `~/.claude/projects`: báo cho trang ngay khi Claude ghi nhật ký, và vẫn đi kiểm tra lại mỗi giây. Máy chủ chỉ nghe trên `127.0.0.1` và tự tắt một phút sau khi đóng cửa sổ. Không cần cài thêm gói nào.

- `lib/transcript.mjs`: đọc nhật ký thành hội thoại và các bước có giờ bắt đầu, giờ xong.
- `lib/building.mjs`: xếp tầng, xếp phòng. Lưu trong `building.json`; muốn đổi tầng cho một dự án, sửa số trong mục `floors` khi dashboard đang tắt.
- `public/scene.js`: hình vẽ người và nội thất. `public/style.css`: màu, vật liệu tường, bố cục.

Kiểm tra: `node --test` trong thư mục này.
