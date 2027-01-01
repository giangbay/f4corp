# Văn phòng Claude

Văn phòng 3D trên desktop: mỗi dự án là một tầng, mỗi phiên Claude Code là một phòng kính có người ngồi làm. f4corp ở tầng 4, phòng Giám đốc ở trên cùng.

## Đi lại trong văn phòng 3D

| Phím, chuột | Để làm gì |
| --- | --- |
| W A S D hoặc phím mũi tên | Đi lại. Giữ Shift để chạy, Space để nhảy |
| Kéo chuột, lăn chuột | Xoay góc nhìn, phóng to thu nhỏ |
| Bấm xuống sàn, bấm vào một người | Tự đi tới đó |
| E | Nói chuyện với người đứng gần, mở lại phòng đã đóng, mở phiên mới ở bảng xanh cạnh thang máy, nhờ Thảo tuyển người |
| 1 đến 9, 0 | Đi thang máy. 0 là phòng Giám đốc. Bấm tên tầng ở góc trái cũng được |
| Enter, Esc | Gõ tin nhắn, thôi gõ để đi tiếp |
| Giữ V | Nói bằng micro, thả ra là gửi |

- Người đang gõ máy là đang làm việc, người đứng vẫy tay là cần bạn trả lời, người ngồi uống nước là đang rảnh. Đèn trên cửa phòng cùng màu với trạng thái.
- Được Giám đốc gọi thì người đó đi thang máy lên, đứng nhận việc trước bàn Minh rồi về bàn làm. Nhân viên chưa có việc đợi ở tầng 1.
- Một người lo nhiều phiên thì có mặt ở từng phòng của các phiên đó.
- **Xem dạng phẳng** trên đầu trang đổi về trang 2D bên dưới, có đủ mọi chức năng. Máy không mở được 3D thì tự hiện dạng này.
- Kích thước phòng, bàn ghế là ước lượng, không theo bản vẽ nào.

## Dạng phẳng: nhìn vào là biết

- **Dải đèn trên trần và nhãn góc phải**: xanh là đang làm việc, cam là cần bạn trả lời, xám là đang rảnh. Phiên vừa đóng thành cửa kính tối, sau 5 phút không có gì mới thì biến khỏi tầng, ở cả dạng 3D.
- **Màn hình tường**: việc đang chạy kèm đồng hồ đếm giây, và 15 phút gần nhất chia bốn hàng Đọc, Sửa, Chạy, Khác. Vạch trắng là bước không thành công, mảng cam là lúc chờ bạn. Rê chuột vào một vạch để xem chi tiết.
- **Dưới mỗi phòng**: việc bạn giao, số bước, số tệp đã sửa, số lần không thành công. Tệp được sửa bằng lệnh (không qua công cụ sửa tệp) thì không đếm được.
- **Khung chat bên phải**: tin nhắn của mọi phiên gom một chỗ, kèm số phòng. Dải ngay dưới cho biết phòng nào đang làm gì. Đánh dấu **Hiện từng bước** để xem cả từng việc Claude làm.
- **Nút Tới phòng** trên đầu trang chỉ hiện khi có phòng cần bạn. Bấm vào phòng nào cũng xem được hội thoại trực tiếp, bấm Esc để rời phòng.

Trời ngoài cửa sổ đổi theo giờ thật.

## Nhắn cho Claude

Khung chat bên phải chỉ gửi tới một nơi: **Giám đốc** (Minh). Minh đọc tin, chia việc, chọn người và gọi họ vào **phòng Giám đốc** ở tầng trên cùng. Việc nối tiếp thì về đúng phòng đang giữ việc đó, việc mới thì mở phòng mới. Hỏi "sao rồi?" thì Minh trả lời luôn, không giao thêm việc.

- Việc cần kết quả của việc khác thì **đợi**: Bình làm xong API, Mai mới được gọi vào làm form, kèm lời Bình báo lại. Trong lúc đợi, dòng việc ghi "đợi Bình xong". Nếu phần trước bị dừng, gặp lỗi hoặc chưa làm xong thì những người sau không được gọi, và Giám đốc báo lý do. Nhắn lại để làm tiếp. Tắt máy giữa chừng thì những việc đang đợi cũng phải nhắn lại.
- Mỗi tin chia tối đa 5 việc. Những người làm cùng lúc được dặn không sửa tệp thuộc phần của nhau.
- Câu trả lời, thẻ xin phép và câu hỏi của mọi phòng mở từ văn phòng đều hiện ở khung này, kèm số phòng và tên người. **Dừng hết** dừng mọi phòng mở từ văn phòng.
- Muốn nói riêng với một người thì bấm vào phòng của họ. **Rời phòng** để quay lại với Giám đốc.
- Mỗi tin gửi Giám đốc tốn thêm một lượt Claude ngắn. Trao đổi với Giám đốc lưu trong `director.json`, ảnh gửi kèm thì không lưu ở đó.

Không qua Giám đốc cũng được: bấm **Phiên mới** ở cột bên trái của một tầng để giao việc mới trong dự án đó, hoặc bấm vào một phòng rồi gõ vào ô ở cuối hội thoại. Enter để gửi, Shift+Enter để xuống dòng. Việc làm từ đây dùng chung tài khoản và hạn mức Claude của bạn.

Gửi ảnh: dán bằng Ctrl+V, kéo thả vào khung chat hoặc bấm **Thêm ảnh**, tối đa 10 ảnh mỗi tin. Ảnh lớn được thu nhỏ trước khi gửi. Bấm vào ảnh trong hội thoại để xem lớn.

### Nói chuyện bằng giọng nói

Nói tiếng Việt vào micro, lời nói thành chữ và gửi tới đúng nơi khung chat đang mở: Giám đốc, hoặc người trong phòng bạn đang ghé. Câu trả lời được đọc thành tiếng, mỗi người một giọng. Người đang nói có nhãn "Đang nói với bạn" trên đầu.

- **Giữ V** rồi nói, thả ra là gửi. Đang gõ chữ thì giữ **F2**, chữ gõ dở vẫn còn nguyên.
- **Nói chuyện** để micro mở liên tục: nói xong, im khoảng 2 giây là tự gửi. Bấm **Bỏ** hoặc Esc trước lúc đó để không gửi. Micro tự tắt khi 5 phút không nghe thấy bạn.
- Đang nghe đọc mà muốn nói chen thì giữ V, muốn dừng thì bấm Esc. Trong lúc văn phòng đọc, micro không nghe, để nó không nghe nhầm tiếng của chính nó. **Tắt tiếng** để chỉ xem chữ.
- Ảnh đang chờ gửi thì đi kèm lời nói.
- Trong phòng, câu hỏi một ý trả lời bằng lời được. Xin phép thì phải **bấm nút**: nghe nhầm một chữ không được phép làm chạy một lệnh.
- Từ tiếng Anh, tên tệp và tên riêng dễ bị nghe sai. Claude được dặn trước điều này và sẽ hỏi lại khi chưa chắc.

Nghe và đọc đều chạy trên máy này: miễn phí, không cần khóa, giọng nói không gửi đi đâu và không được lưu. Chỉ phần chữ đi tới Claude, như khi bạn gõ. Bộ giọng nói nằm ở `%LOCALAPPDATA%\claude-office\voice`. Cài trên máy khác (Windows 64-bit, tải khoảng 200 MB một lần):

```powershell
node tools\claude-office\voice-setup.mjs
```

Phòng bạn nhắn quyết định việc gì xảy ra:

| Phòng | Khi bạn nhắn |
| --- | --- |
| Phiên mở từ văn phòng | Claude trả lời ngay tại phòng |
| Phiên đã đóng | Phiên mở lại và làm tiếp trong cùng phòng. Phòng đã khuất thì bấm số phòng trong khung chat, hoặc nhờ Minh giao tiếp việc đó |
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

Mỗi nhân viên là một tệp trong `~/.claude/agents`, dùng được cả trong VS Code khi bạn gọi đích danh. Sửa tệp để đổi cách làm việc, xóa tệp để cho nghỉ; phòng của người đó được chọn lại người khác. Hà và Thảo là những lượt Claude ngắn, có tính vào hạn mức của bạn.

## Mở

Bấm đúp **Văn phòng Claude** trên desktop. Sau khi sửa mã nguồn, đóng cửa sổ rồi mở lại: lối tắt tự nhận ra bản cũ và mở bản mới. Nếu chuyển thư mục này đi chỗ khác, tạo lại lối tắt:

```powershell
powershell -ExecutionPolicy Bypass -File tools\claude-office\create-shortcut.ps1
```

## Cách hoạt động

`server.mjs` đọc `~/.claude/sessions` và `~/.claude/projects`: báo cho trang ngay khi Claude ghi nhật ký, và vẫn đi kiểm tra lại mỗi giây. Khi bạn nhắn, nó chạy ngầm một Claude Code cho mỗi hội thoại, dùng bản đã cài trên máy hoặc bản đi kèm tiện ích VS Code mới nhất (muốn dùng bản khác, đặt đường dẫn vào biến `CLAUDE_OFFICE_CLI`). Claude ngồi không 15 phút thì tự về, nhắn lại là quay lại. Không cần cài thêm gói nào, trừ bộ giọng nói nếu muốn nói chuyện.

Máy chủ chỉ nghe trên `127.0.0.1` và tự tắt một phút sau khi đóng cửa sổ, nếu không còn việc đang chạy.

Ra lệnh cho Claude cần một khóa bí mật, lưu ở `%LOCALAPPDATA%\claude-office\key` và chỉ lối tắt trên desktop đưa cho cửa sổ. Trang web khác, hay chính trang này khi mở bằng cách gõ địa chỉ, không gửi lệnh được. Muốn đổi khóa: đóng cửa sổ, đợi một phút, xóa tệp `key` rồi mở lại.

- `lib/claude.mjs`: chạy Claude, chuyển lời nhắn, câu hỏi và xin phép. `lib/turns.mjs`: giữ cho tin nhắn vào đúng hội thoại. `lib/key.mjs`: khóa.
- `lib/director.mjs`: Giám đốc chia việc và sổ của Giám đốc. `public/director.js`: phòng Giám đốc.
- `lib/staff.mjs`: hồ sơ nhân viên và danh sách việc luôn phải xin phép. `lib/hr.mjs`: Hà và Thảo. `lib/roster.mjs`: ai lo phiên nào, lưu trong `staffing.json`.
- `lib/transcript.mjs`: đọc nhật ký thành hội thoại và các bước có giờ bắt đầu, giờ xong.
- `lib/pictures.mjs`: kiểm tra ảnh và tìm lại ảnh trong nhật ký. `public/pictures.js`: dán, thả, xem trước, xem lớn.
- `lib/building.mjs`: xếp tầng, xếp phòng. Lưu trong `building.json`; muốn đổi tầng cho một dự án, sửa số trong mục `floors` khi dashboard đang tắt.
- `public/world.js`: văn phòng 3D, đi lại, thang máy, bảng tên. `public/plan.js`: mặt bằng từng tầng, ai ngồi đâu, tìm đường đi (không vẽ gì nên kiểm tra được bằng `node --test`). `public/kit.js`: đồ đạc, người, thành phố, màn hình tường. `public/world.css`: phần nằm trên hình 3D.
- `public/vendor/three.js`: three.js 0.188.0 (giấy phép MIT) gộp thành một tệp, nên chạy không cần mạng. Muốn đổi bản: tải gói `three`, rồi chạy `esbuild build/three.module.js --bundle --minify --format=esm --outfile=three.js`.
- `lib/voice.mjs`: nghe và đọc, chạy ở tiến trình riêng `lib/voice-worker.mjs`, tự nghỉ sau 10 phút không dùng. `voice-setup.mjs`: tải và cài. `public/voice.js`: micro, thanh nói chuyện, đọc lần lượt. `public/mic.js`: cắt tiếng từ micro. `public/speech.js`: đổi chữ viết thành lời dễ nghe.
- Bộ giọng nói: [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) 2.0.4 (Apache 2.0), nghe bằng [viet_iter3_pseudo_label](https://huggingface.co/zzasdf/viet_iter3_pseudo_label) (Apache 2.0), đọc bằng [Supertonic 3](https://huggingface.co/Supertone/supertonic-3) (OpenRAIL-M), lọc tiếng ồn bằng Silero VAD (MIT).
- `public/chat.js`: ô nhắn tin và các thẻ. `public/staff.js`: tầng Nhân sự và ô chọn người. `public/scene.js`: hình vẽ người và nội thất. `public/style.css`: màu, vật liệu tường, bố cục.

Kiểm tra: `node --test` trong thư mục này.
