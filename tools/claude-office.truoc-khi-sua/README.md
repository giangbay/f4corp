# Văn phòng Claude

Dashboard trên desktop: mỗi dự án là một tầng, mỗi phiên Claude Code là một văn phòng. f4corp ở tầng 4.

- **Đèn vàng**: Claude đang làm việc. **Đèn đỏ, giơ tay**: cần bạn trả lời. **Nửa sáng**: đang rảnh. **Tối**: phiên đã đóng trong 7 ngày qua (tối đa 4 phòng mỗi tầng).
- Bấm vào một phòng để xem hội thoại trực tiếp. Bấm Esc để rời phòng.

## Mở

Bấm đúp **Văn phòng Claude** trên desktop. Nếu chuyển thư mục này đi chỗ khác, tạo lại lối tắt:

```powershell
powershell -ExecutionPolicy Bypass -File tools\claude-office\create-shortcut.ps1
```

## Cách hoạt động

`server.mjs` đọc (không ghi) `~/.claude/sessions` và `~/.claude/projects` mỗi giây, chỉ nghe trên `127.0.0.1`, và tự tắt một phút sau khi đóng cửa sổ. Không cần cài thêm gói nào.

Số tầng và số phòng được lưu trong `building.json`. Muốn đổi tầng cho một dự án, sửa số trong mục `floors` khi dashboard đang tắt.

Kiểm tra: `node --test` trong thư mục này.
