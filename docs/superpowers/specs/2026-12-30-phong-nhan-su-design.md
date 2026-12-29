# Phòng Nhân sự và người phụ trách từng phiên

Đã được duyệt trong trò chuyện ngày 30/12/2026.

**Mục đích:** mỗi phiên trong Văn phòng Claude có một agent chịu trách nhiệm, và có HR lo chọn, tuyển người.

## Các cách đã cân nhắc

- **Người phụ trách trực tiếp làm việc (đã chọn).** Không tốn thêm lượt chạy, câu trả lời đến từ đúng chuyên môn.
- Quản lý ngồi giám sát Claude: mỗi phòng tốn thêm hạn mức mà việc không nhanh hơn.

## Điều người dùng thấy

- Mọi phòng, kể cả phiên ở VS Code và phiên đã đóng, đều ghi người phụ trách. Đổi người ngay trong phòng.
- Phiên mới: mặc định Trưởng phòng nhân sự đọc việc rồi chọn người. Người dùng tự chọn thì bỏ qua bước này.
- Không ai hợp: người tuyển dụng soạn hồ sơ, người dùng duyệt thì mới nhận. Từ chối thì Claude làm như trước.
- Tầng 1 là Phòng Nhân sự: hai người HR đang làm gì, danh sách nhân viên và phòng họ lo, nút Tuyển người.
- Người mới vào việc từ tin nhắn tiếp theo gửi từ văn phòng. Phiên đang chạy ở nơi khác chỉ gắn tên.
- Một người lo được nhiều phòng, nội dung các phòng tách biệt.
- Không nhân viên nào gửi mail, tin nhắn hay lời mời khi chưa hỏi, kể cả ở chế độ Tự quyết.
- Đợt đầu: giao diện web, không gian 3D, máy chủ và dữ liệu, vận hành, kiểm thử, thư ký.

## Cách làm (đã thử trên Claude 2.1.358)

- Hồ sơ là tệp agent chuẩn trong `~/.claude/agents`, thêm hai khóa `office-name`, `office-title`.
- Phiên chạy với `--append-system-prompt` (giữ nguyên hiểu biết sẵn có của Claude Code) và `--system-prompt-snapshot off`. Không có cờ thứ hai thì phiên cũ giữ chỉ dẫn cũ và không nhận người mới.
- Khóa việc gửi đi bằng luật `permissions.ask` trong `--settings`.
- HR là lượt chạy ngắn: không công cụ, không lưu phiên, câu trả lời theo khuôn JSON. Chọn người dùng Haiku, soạn hồ sơ dùng Sonnet.
- HR lỗi hoặc chậm thì công việc vẫn chạy, chỉ là chưa có người phụ trách.

## Phần việc

1. `lib/staff.mjs`: đọc, kiểm, ghi hồ sơ; lời giới thiệu. `lib/roster.mjs`: ai lo phiên nào, ai đang thật sự làm.
2. `lib/hr.mjs`: chọn người, chia người cho các phòng, soạn hồ sơ.
3. `lib/claude.mjs`, `lib/building.mjs`, `server.mjs`: chạy phiên bằng hồ sơ, giữ tầng 1, các lệnh mới.
4. Trang: tầng nhân sự, tên người phụ trách, ô đổi người, thẻ tuyển dụng.
5. Sáu hồ sơ đầu tiên, README, thử với Claude thật.

## Dễ hỏng nhất, cần có bài kiểm tra

- Hồ sơ do người khác viết: thiếu khóa, mô tả nhiều dòng, tệp hỏng.
- HR trả về mã nhân viên không tồn tại hoặc trả lời không đúng khuôn.
- Hồ sơ tuyển dụng đè lên người đã có, hoặc tên tệp thoát ra ngoài thư mục.
- Đổi người khi Claude đang làm dở.
- Nhân viên bị xóa hồ sơ trong khi vẫn đang phụ trách một phòng.
