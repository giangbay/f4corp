# Mộc Nhiên Coffee

Ứng dụng React + Vite cho quán cà phê kết hợp cửa hàng vật phẩm, với API
Express và dịch vụ MySQL chạy riêng bằng Docker Compose.

## Chạy trên máy

Yêu cầu Node.js 22.13 trở lên, Docker Engine và Docker Compose hỗ trợ `--wait`.

```sh
cp .env.example .env
# Edit .env and set unique passwords before starting the database.
npm install
npm run db:up
npm run dev
```

Sao chép `.env.example` thành `.env` và điền mật khẩu dài, ngẫu nhiên cho
`MYSQL_PASSWORD` và `MYSQL_ROOT_PASSWORD` trước khi chạy. `npm run db:up` khởi
động MySQL 8.4; API chạy ở máy chủ Node riêng và kết nối qua `MYSQL_HOST`/
`MYSQL_PORT`. Bản Vite chuyển tiếp `/api` và `/socket.io` đến API ở
`http://localhost:3001`. Lần đầu API chạy, nó tạo schema và dữ liệu seed mẫu.
Điền `ADMIN_EMAIL` và `ADMIN_PASSWORD` (tối thiểu 14 ký tự) nếu cần tạo tài
khoản quản trị; để trống hai biến này thì không tạo admin.

Đặt lại mật khẩu gửi email qua SMTP. Cấu hình `SMTP_HOST`, `SMTP_PORT`,
`SMTP_SECURE`, `SMTP_USER` và `SMTP_PASSWORD` trong `.env`; `SMTP_FROM` có thể
để trống để dùng địa chỉ tài khoản SMTP. Khi chạy local chưa cấu hình SMTP,
liên kết dùng một lần có hiệu lực 15 phút được ghi ở terminal API để thử.
Production cần SMTP hoạt động và `SITE_URL` hoặc `APP_URL` là địa chỉ HTTPS
công khai của ứng dụng. Sau khi đổi mật khẩu, mọi phiên đăng nhập hiện tại bị
thu hồi.

Các lệnh cơ sở dữ liệu:

```sh
npm run db:logs
npm run db:down
```

`npm run db:up` đợi healthcheck MySQL thành công trước khi trả về. Volume
`mysql_data` lưu dữ liệu MySQL qua các lần khởi động. `npm run db:down` giữ
volume và dữ liệu. Chỉ khi cần xóa dữ liệu local hoàn toàn mới chạy
`docker compose down --volumes`; lệnh này sẽ xóa database local.

Tạo bản build và chạy bằng Express:

```sh
npm run build
npm start
```

## Đăng nhập và cộng đồng

- Khách hàng tạo tài khoản tại `/login`; vai trò được gán phía máy chủ và mật
  khẩu được băm bằng scrypt.
- Khu quản trị chia theo từng trang, có danh sách điều hướng tại `/admin`:
  tổng quan, `/admin/menu`, `/admin/orders`, `/admin/revenue`,
  `/admin/health`, `/admin/seo`, `/admin/analytics`, `/admin/payroll`,
  `/admin/staff` và `/admin/accounts`. Quản trị viên tạo tài khoản nhân viên
  tại `/admin/staff`; danh sách tài khoản ở trang riêng. Trang sức khỏe kiểm
  tra API và database; SEO hiển thị domain, sitemap, robots.txt và tình trạng
  metadata; lượt truy cập là lượt xem trang, không phải khách duy nhất.
- Nhân viên đăng nhập để đăng ký giờ làm tại `/shifts`, xem bảng công riêng ở
  `/payroll` và xử lý đơn tại `/orders`. Menu tài khoản hiển thị chức năng phù
  hợp với vai trò; khách hàng có liên kết đến cộng đồng. Nhân viên và quản trị
  viên đã đăng nhập đều có thể đăng ký ca. Chỉ nhân viên và quản trị viên
  được xem trang và dữ liệu lịch làm. Nhân viên xem lịch
  theo từng ngày trong 7 ngày tới, vuốt để xem ngày liền kề và xem lại hai ngày
  trước; chỉ được đăng ký ca chưa qua trong khung 7 ngày. Nhân viên xem lịch
  công theo tháng và lương tạm tính của mình; quản trị viên xem toàn bộ nhân
  sự và xác nhận ngày công. Lịch đăng ký cần quản trị viên xác nhận trước khi
  nhân viên check-in; nút check-in chỉ mở trong ngày ca từ giờ bắt đầu đến giờ
  kết thúc. Nhân viên checkout trong ngày làm, sau đó quản trị viên xác nhận
  ngày công.
  Tổng thời gian tính từ check-in đến check-out, không tự trừ giờ nghỉ. Mỗi ca
  chuẩn tối đa 5 giờ tính 20.000đ/giờ; phần thời gian vượt 5 giờ tính
  30.000đ/giờ. Ca chỉ được tính lương sau khi có đủ check-in/check-out và được
  quản trị viên xác nhận.
- Trang `/admin/menu` có form quản lý sản phẩm, xem trước ảnh,
  giới thiệu chi tiết từ 1.001 ký tự, thư viện đúng 3 ảnh, danh sách sản phẩm hiện
  tại, chỉnh sửa sản phẩm và tùy chọn đánh dấu nổi bật. Danh mục gồm bốn nhóm
  đồ uống và ba nhóm cửa hàng: cà phê hạt, ly & bình, dụng cụ pha. Cửa hàng ở
  `/shop` có trang chi tiết từng vật phẩm, giỏ hàng và đặt trước để nhận tại
  quán; hiện chưa hỗ trợ giao hàng tận nơi hoặc thanh toán trực tuyến. Dữ liệu
  seed có sẵn một số vật phẩm mẫu. Nội dung giới thiệu sản phẩm và bài Blog có
  trình soạn thảo hỗ trợ in đậm,
  in nghiêng, tiêu đề, danh sách, trích dẫn và đường dẫn.
- Blog tại `/blog` hiển thị các bài biên tập của Mộc cùng bài do quản trị viên
  đăng; chỉ quản trị viên đã đăng nhập mới có thể đăng bài. Trang chi tiết từng
  bài có đường dẫn `/blog/:blogId`;
  trang chi tiết hiển thị sản phẩm cùng danh mục và bài viết mới ở cột bên phải.
- Trang chi tiết món hiển thị phần giới thiệu, điểm trung bình và nhận xét của
  khách hàng. Tài khoản khách hàng đã đăng nhập có thể gửi hoặc cập nhật một
  đánh giá cho mỗi món; tài khoản chưa đăng nhập chỉ xem được đánh giá.
- Khách có thể thêm đồ uống hoặc vật phẩm vào giỏ, chọn cách nhận phù hợp và
  gửi đơn mà không cần đăng nhập; nếu đang đăng nhập, đơn được gắn với tài
  khoản. Đơn vật phẩm chỉ nhận tại quán. Khu vực đơn hàng mở từ nút nổi cạnh
  thanh cuộn; sau khi gửi, nhân viên liên hệ xác nhận và khách thanh toán khi
  nhận hàng.
- Nhân viên xử lý đơn tại `/orders` và quản trị viên tại `/admin/orders`,
  chuyển trạng thái từ chờ thanh toán sang đã xác nhận, đang chuẩn bị rồi hoàn
  tất. Trang `/admin/revenue` hiển thị tổng doanh thu chỉ tính các đơn đã hoàn
  tất.
- Quản trị viên được khởi tạo bằng `ADMIN_EMAIL` và `ADMIN_PASSWORD` (tối thiểu
  14 ký tự). Không có tài khoản/mật khẩu quản trị mặc định; đặt hai biến này
  trong `.env` hoặc môi trường chạy, không đưa bí mật vào Git.
- Phiên đăng nhập dùng cookie `HttpOnly`, `SameSite=Lax`, thời hạn 24 giờ; ở
  production cookie được đánh dấu `Secure`.
- Bảng chat tại `/chat` cập nhật bài đăng và bình luận qua Socket.IO. Người dùng
  chỉ xóa bài của mình; quản trị viên có thể xóa bài và bình luận. Trang
  `/admin/accounts` hiển thị danh sách tài khoản.
- Việc tạo tài khoản và đăng nhập được giới hạn tần suất. Các thao tác ghi API
  yêu cầu header cùng nguồn; không bật CORS công khai.

## Dữ liệu

API tự tạo các bảng MySQL cho thực đơn, tài khoản mẫu, đơn hàng, món trong đơn,
địa điểm, bài đăng, phiên đăng nhập và bình luận mẫu. API hiện tại gồm:

- `GET /api/menu`
- `POST /api/orders` (có thể dùng phiên đăng nhập; giá được xác thực từ thực
  đơn phía máy chủ)
- `GET /api/orders`, `PATCH /api/orders/:orderId/status` (yêu cầu phiên nhân
  viên hoặc quản trị viên)
- `GET /api/menu/:menuId/reviews`
- `POST /api/menu/:menuId/reviews` (yêu cầu phiên khách hàng; gửi hoặc cập nhật
  điểm 1–5 sao và nhận xét)
- `POST /api/admin/menu` (yêu cầu phiên admin; tạo món với `name`,
  `category`, `description`, `introduction` dài ít nhất 1.001 ký tự, `price`,
  `galleryImages` gồm đúng 3 URL/alt ảnh khác nhau và `bestSeller`)
- `PUT /api/admin/menu/:menuId` (yêu cầu phiên admin; cập nhật thông tin món)
- Đồ uống có trang riêng tại `/menu/<ten-mon>-<id>`; vật phẩm cửa hàng có
  trang riêng tại `/shop/<ten-san-pham>-<id>`. `/sitemap.xml` liệt kê trang
  cửa hàng, sản phẩm và bài viết biên tập.
- Trang chính sách đặt và nhận hàng ở `/chinh-sach`. Hình minh họa biên tập
  được tải từ Unsplash; trang có ghi nguồn và liên kết giấy phép sử dụng.
- `GET /api/locations`
- `GET /api/comments`
- `GET /api/blog`, `GET /api/blog/:blogId`, `POST /api/blog` (POST yêu cầu
  phiên quản trị viên)
- `GET /api/staff-shifts` (yêu cầu phiên nhân viên hoặc quản trị viên; thêm
  `?month=YYYY-MM` để nhân viên xem bảng công của mình hoặc quản trị viên xem
  toàn bộ)
- `POST /api/staff-shifts` (yêu cầu tài khoản nhân viên hoặc quản trị viên),
- `POST /api/staff-shifts/:shiftId/check-in` và
  `POST /api/staff-shifts/:shiftId/check-out` (nhân viên chấm công cho ca của
  mình trong ngày làm)
- `PATCH /api/staff-shifts/:shiftId/attendance` (yêu cầu quản trị viên; sửa
  giờ chấm công), `PATCH /api/staff-shifts/:shiftId/completion` (yêu cầu quản
  trị viên; duyệt hoặc bỏ duyệt ca)
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`,
  `GET /api/auth/me`
- `GET /api/admin/website/health`, `GET /api/admin/website/seo` và
  `GET /api/admin/analytics/page-views` (yêu cầu phiên admin)
- `POST /api/analytics/page-view` (ghi lượt xem theo ngày và đường dẫn; không
  lưu IP hoặc thông tin nhận dạng cá nhân, bỏ qua các trang quản trị/đăng nhập)
- `GET /api/posts`, `POST /api/posts`, `POST /api/posts/:postId/comments`,
  `POST /api/admin/staff` (yêu cầu phiên admin)
- Các thao tác quản trị tài khoản/bình luận yêu cầu phiên admin.

Tài khoản và đơn hàng mẫu cũ không có mật khẩu đăng nhập. Tài khoản admin chỉ
được tạo lần đầu khi cấu hình biến môi trường; nếu email admin đã tồn tại với
vai trò khác, máy chủ sẽ dừng thay vì tự nâng quyền tài khoản đó.

## Triển khai trên VPS

Ứng dụng production cần Node.js 22.13 trở lên, MySQL 8.4 (local hoặc managed)
và HTTPS qua reverse proxy. Clone mã nguồn, cấu hình `.env`, build frontend rồi
chạy API phục vụ cả giao diện lẫn các endpoint `/api` và Socket.IO:

```sh
git clone <URL-repository-Git> moc-nhien-coffee
cd moc-nhien-coffee
cp .env.example .env
nano .env
npm ci
npm run build
NODE_ENV=production npm start
```

Trong `.env`, bắt buộc cấu hình `MYSQL_HOST`, `MYSQL_DATABASE`, `MYSQL_USER`
và `MYSQL_PASSWORD` trỏ đến database có thể truy cập từ VPS. Nếu dùng MySQL
trong Docker Compose trên cùng máy, giữ `MYSQL_HOST=127.0.0.1`,
`MYSQL_BIND_ADDRESS=127.0.0.1` và đặt cả `MYSQL_PASSWORD` lẫn
`MYSQL_ROOT_PASSWORD` thành giá trị riêng, đủ mạnh; `npm run db:up` chờ MySQL
sẵn sàng. Nếu dùng dịch vụ MySQL managed, hãy tạo trước database
`MYSQL_DATABASE` và cấp `MYSQL_USER` quyền đọc/ghi dữ liệu cũng như tạo, sửa
bảng. Không mở cổng MySQL ra Internet.

Đặt `SITE_URL=https://ten-mien-cua-ban` và tạo admin lần đầu bằng
`ADMIN_EMAIL` cùng `ADMIN_PASSWORD` (14–128 ký tự). Cấu hình SMTP nếu cần chức
năng gửi email đặt lại mật khẩu. Production start mặc định nghe cổng `3001`
(có thể đổi bằng `PORT`) và yêu cầu build `dist` đã tồn tại; nếu chưa build,
tiến trình sẽ dừng với thông báo hướng dẫn thay vì chạy mà không có giao diện.

Đặt Nginx hoặc reverse proxy tương đương trước Node, chuyển tiếp mọi đường dẫn
đến `127.0.0.1:3001` và giữ header `Host`, `X-Forwarded-Proto`. Bật
`proxy_http_version 1.1`, `Upgrade` và `Connection` để Socket.IO có thể nâng
cấp kết nối WebSocket; đặt `client_max_body_size` ít nhất `6m` nếu cần tải ảnh
lên (giới hạn phía ứng dụng là 5 MB). Chỉ mở cổng HTTPS của proxy ra Internet;
không mở trực tiếp cổng Node hoặc MySQL. Dùng systemd/PM2 để tự khởi động lại
ứng dụng sau khi VPS reboot. Tài khoản chạy Node phải có quyền ghi vào
`public/uploads`; sao lưu thư mục này cùng database vì ảnh tải lên không nằm
trong database.

Mỗi lần cập nhật mã nguồn, cài dependencies theo `package-lock.json`, chạy
`npm run build`, rồi khởi động lại tiến trình Node. Không cần chạy Vite hoặc
public thư mục `dist` riêng: Express phục vụ SPA và API cùng origin để đăng
nhập, đặt hàng và cập nhật Socket.IO hoạt động đúng.

## Git, triển khai và dữ liệu hiện có

Git nên lưu `docker-compose.yml`, `.env.example`, schema/seed và mã nguồn; không
commit `.env`, mật khẩu, bản dump database hoặc thư mục/volume MySQL. Database
local không tự được đẩy lên Git. Khi triển khai, tạo MySQL riêng trên server
hoặc dịch vụ managed, cấu hình các biến `MYSQL_*` và `ADMIN_*` trong secret
manager của môi trường đó, rồi chạy API. Không mở cổng MySQL ra Internet công
cộng. Đặt `SITE_URL` thành URL HTTPS chính thức của website để sitemap dùng
đúng domain khi triển khai.

SQLite local cũ (nếu có) vẫn nằm trên máy và không được tự chuyển sang MySQL;
MySQL mới sẽ được khởi tạo bằng dữ liệu seed mẫu. Cần xuất/nhập dữ liệu riêng
nếu muốn giữ các đăng ký, bài viết hoặc dữ liệu phát sinh trên SQLite.

## Triển khai trên VPS

Ứng dụng chạy một tiến trình Node duy nhất (API, Socket.IO và giao diện đã
build), đặt sau Nginx. Không chạy nhiều tiến trình (PM2 cluster) vì giới hạn
đăng nhập và Socket.IO lưu trong bộ nhớ.

```sh
cp .env.example .env      # điền mật khẩu, SMTP, SITE_URL=https://ten-mien-cua-ban
npm ci
npm run db:up
npm run build
sudo cp deploy/moc-nhien.service /etc/systemd/system/   # sửa User và WorkingDirectory
sudo systemctl daemon-reload && sudo systemctl enable --now moc-nhien
sudo cp deploy/nginx.conf /etc/nginx/sites-available/moc-nhien  # sửa tên miền
sudo ln -s /etc/nginx/sites-available/moc-nhien /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d ten-mien-cua-ban
```

`TRUST_PROXY=loopback` (mặc định) cho phép Node đọc IP thật của khách từ Nginx
chạy cùng máy. Nếu dùng thêm Cloudflare, đặt `TRUST_PROXY=2`. Khi cập nhật code:
`git pull && npm ci && npm run build && sudo systemctl restart moc-nhien`.

Nhớ sao lưu định kỳ cơ sở dữ liệu MySQL (volume `mysql_data`) và thư mục
`public/uploads` chứa ảnh món ăn tải lên.
