# Văn phòng Claude

Dashboard trên desktop: mỗi dự án là một tầng, mỗi phiên Claude Code là một phòng kính. f4corp ở tầng 4.

## Nhìn vào là biết

- **Dải đèn trên trần và nhãn góc phải**: xanh là đang làm việc, cam là cần bạn trả lời, xám là đang rảnh. Phiên đã đóng trong 7 ngày qua thành cửa kính tối (tối đa 4 cửa mỗi tầng).
- **Màn hình tường**: việc đang chạy kèm đồng hồ đếm giây, và 15 phút gần nhất chia bốn hàng Đọc, Sửa, Chạy, Khác. Vạch trắng là bước không thành công, mảng cam là lúc chờ bạn. Rê chuột vào một vạch để xem chi tiết.
- **Dưới mỗi phòng**: việc bạn giao, số bước, số tệp đã sửa, số lần không thành công. Tệp được sửa bằng lệnh (không qua công cụ sửa tệp) thì không đếm được.
- **Khung chat bên phải**: tin nhắn của mọi phiên gom một chỗ, kèm số phòng. Dải ngay dưới cho biết phòng nào đang làm gì. Đánh dấu **Hiện từng bước** để xem cả từng việc Claude làm.
- **Nút Tới phòng** trên đầu trang chỉ hiện khi có phòng cần bạn. Bấm vào phòng nào cũng xem được hội thoại trực tiếp, bấm Esc để rời phòng.

Trời ngoài cửa sổ đổi theo giờ thật.

## Nhắn cho Claude

Khung chat chung chỉ gửi tới một nơi: **phòng giám đốc** ở tầng trên cùng. Long, giám đốc, đọc tin cùng tình hình các phòng rồi chia việc, mất vài giây:

- Nói tiếp việc của một phòng đang có thì vào đúng phòng đó. Việc mới thì mở phiên mới và gọi người đúng chuyên môn.
- Nhiều phần thì chia nhiều người. Phần nào cần kết quả của phần khác thì đợi phần trước xong mới gọi, kèm kết quả phần trước. Dừng phần trước thì phần sau không được gọi.
- Ai được gọi thì vào phòng giám đốc ngồi làm, số phòng vẫn theo dự án. Làm xong và ngồi không 15 phút thì về.
- Chỉ một người nhận thì họ đọc nguyên văn lời bạn. Nhiều người thì mỗi người nhận phần của mình kèm nguyên văn.
- Long không chia được việc thì chữ và ảnh quay lại ô nhập, chưa ai được gọi.

Mọi thẻ xin phép và câu hỏi của các phòng mở từ văn phòng cũng hiện ở đây, kèm số phòng. **Dừng hết** dừng mọi phòng Claude đang làm cho văn phòng.

Muốn nói riêng với một phiên thì bấm vào phòng, hoặc bấm số phòng trên một tin nhắn. Xong bấm **Rời phòng** để về khung chung.

Bấm **Phiên mới** ở cột bên trái của một tầng để giao việc mới trong dự án đó, hoặc bấm vào một phòng rồi gõ vào ô ở cuối hội thoại. Enter để gửi, Shift+Enter để xuống dòng. Việc làm từ đây dùng chung tài khoản và hạn mức Claude của bạn.

Gửi ảnh: dán bằng Ctrl+V, kéo thả vào khung chat hoặc bấm **Thêm ảnh**, tối đa 10 ảnh mỗi tin. Ảnh lớn được thu nhỏ trước khi gửi. Bấm vào ảnh trong hội thoại để xem lớn.

Phòng bạn nhắn quyết định việc gì xảy ra:

| Phòng | Khi bạn nhắn |
| --- | --- |
| Phiên mở từ văn phòng | Claude trả lời ngay tại phòng |
| Phiên đã đóng | Phiên mở lại và làm tiếp trong cùng phòng |
| Phiên đang mở ở VS Code hay nơi khác | Một phòng mới tên "… (tiếp)" mở ra, nhớ toàn bộ nội dung cũ. Phiên gốc không đổi |

Ô chọn cạnh nút Gửi là cách Claude làm việc:

- **Hỏi tôi trước khi làm** (mặc định): sửa tệp hay chạy lệnh đều hiện thẻ xin phép, ghi đủ nội dung sắp làm.
- **Tự sửa tệp, còn lại thì hỏi**: chạy lệnh vẫn phải xin phép.
- **Tự xác nhận, trừ việc rủi ro**: ít bị hỏi nhất.
- **Chỉ lên kế hoạch**: Claude trình kế hoạch và chờ bạn duyệt. Duyệt xong, Claude chuyển về cách làm đầu tiên.

Văn phòng nhớ cách bạn chọn cho những lần sau, trừ "Chỉ lên kế hoạch". Chọn ở khung chat chung thì áp dụng ngay cho mọi phòng Claude đang làm việc cho văn phòng, trừ phòng đang lên kế hoạch.

Đóng cửa sổ khi Claude đang làm hoặc đang chờ bạn trả lời thì việc vẫn chạy tiếp. Mở lại từ desktop để xem.

## Mỗi phòng một người phụ trách

Phòng Nhân sự ở tầng 1. Hà chọn người cho từng phòng, Thảo soạn hồ sơ khi cần người mới. Tên người phụ trách ghi ngay dưới tên phòng.

- **Phiên mới**: để nguyên "Phòng Nhân sự chọn giúp" hoặc tự chọn người trong ô **Phụ trách**. Hà mất vài giây để chọn.
- **Phiên có sẵn**, kể cả phiên mở ở VS Code: Hà cũng chọn người, một lần cho mỗi phiên. Người đó bắt đầu làm từ tin nhắn tiếp theo bạn gửi ở văn phòng, và vẫn nhớ nội dung cũ.
- **Đổi người**: chọn tên khác trong ô Phụ trách. Claude đang làm dở thì người mới vào từ việc sau.
- **Không ai hợp**: Thảo đưa hồ sơ một người mới. Bạn đọc rồi chọn tuyển hoặc để Claude làm như thường. Cũng có thể bấm **Tuyển người** ở tầng 1 bất cứ lúc nào.

Nhân viên báo hạn xong trước khi bắt tay vào việc, sắp trễ thì báo ngay kèm hạn mới.

Dù ở cách làm việc nào, nhân viên luôn phải xin phép trước khi gửi thư Gmail, nhắn Slack, tạo hay sửa lịch Google, chia sẻ tệp Drive và tạo bài trên Buffer. Các công cụ khác theo cách làm việc bạn chọn. Danh sách nằm ở `ASK_FIRST` trong `lib/staff.mjs`.

Mỗi nhân viên là một tệp trong `~/.claude/agents`, dùng được cả trong VS Code khi bạn gọi đích danh. Sửa tệp để đổi cách làm việc, xóa tệp để cho nghỉ; phòng của người đó được chọn lại người khác. Long, Hà và Thảo là những lượt Claude ngắn, có tính vào hạn mức của bạn.

## Mở

Bấm đúp **Văn phòng Claude** trên desktop. Sau khi sửa mã nguồn, đóng cửa sổ rồi mở lại: lối tắt tự nhận ra bản cũ và mở bản mới. Nếu chuyển thư mục này đi chỗ khác, tạo lại lối tắt:

```powershell
powershell -ExecutionPolicy Bypass -File tools\claude-office\create-shortcut.ps1
```

## Cách hoạt động

`server.mjs` đọc `~/.claude/sessions` và `~/.claude/projects`: báo cho trang ngay khi Claude ghi nhật ký, và vẫn đi kiểm tra lại mỗi giây. Khi bạn nhắn, nó chạy ngầm một Claude Code cho mỗi hội thoại, dùng bản đã cài trên máy hoặc bản đi kèm tiện ích VS Code mới nhất (muốn dùng bản khác, đặt đường dẫn vào biến `CLAUDE_OFFICE_CLI`). Claude ngồi không 15 phút thì tự về, nhắn lại là quay lại. Không cần cài thêm gói nào.

Máy chủ chỉ nghe trên `127.0.0.1` và tự tắt một phút sau khi đóng cửa sổ, nếu không còn việc đang chạy.

Ra lệnh cho Claude cần một khóa bí mật, lưu ở `%LOCALAPPDATA%\claude-office\key` và chỉ lối tắt trên desktop đưa cho cửa sổ. Trang web khác, hay chính trang này khi mở bằng cách gõ địa chỉ, không gửi lệnh được. Muốn đổi khóa: đóng cửa sổ, đợi một phút, xóa tệp `key` rồi mở lại.

- `lib/claude.mjs`: chạy Claude, chuyển lời nhắn, câu hỏi và xin phép. `lib/turns.mjs`: giữ cho tin nhắn vào đúng hội thoại. `lib/key.mjs`: khóa.
- `lib/director.mjs`: Long chia việc thế nào, sổ giao việc lưu trong `director.json`.
- `lib/staff.mjs`: hồ sơ nhân viên và danh sách việc luôn phải xin phép. `lib/hr.mjs`: Hà và Thảo. `lib/roster.mjs`: ai lo phiên nào, lưu trong `staffing.json`.
- `lib/transcript.mjs`: đọc nhật ký thành hội thoại và các bước có giờ bắt đầu, giờ xong.
- `lib/pictures.mjs`: kiểm tra ảnh và tìm lại ảnh trong nhật ký. `public/pictures.js`: dán, thả, xem trước, xem lớn.
- `lib/building.mjs`: xếp tầng, xếp phòng. Lưu trong `building.json`; muốn đổi tầng cho một dự án, sửa số trong mục `floors` khi dashboard đang tắt.
- `public/chat.js`: ô nhắn tin và các thẻ. `public/staff.js`: tầng Nhân sự, ô chọn người và phòng giám đốc. `public/scene.js`: hình vẽ người và nội thất. `public/style.css`: màu, vật liệu tường, bố cục.

Kiểm tra: `node --test` trong thư mục này.
