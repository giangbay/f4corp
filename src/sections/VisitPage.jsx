import { Link } from "react-router-dom";
import { Photo, PhotoCredits } from "../components/Photo.jsx";
import { PHOTOS } from "../photos.js";

const VISIT_PHOTOS = [
  { photo: PHOTOS.streetFront, caption: "Hẹn bạn ở 448 Tây Sơn, Đống Đa" },
  { photo: PHOTOS.outdoorSeat, caption: "Có chỗ ngồi ngoài trời" },
  { photo: PHOTOS.hanoiStreet, caption: "Nhịp phố Hà Nội quanh quán" },
];

export default function VisitPage() {
  return (
    <>
      <section className="visit" id="ghe-choi" data-section-label="Ghé chơi">
        <div className="visit-grid container">
          <div className="visit-copy">
            <span className="eyebrow">Mộc ở đây nè</span>
            <h1>Ghé chơi một chút, ở lại thật lâu.</h1>
            <p>
              Cửa tiệm nhỏ luôn mở cửa đón bạn. Rủ một người thương, mang theo
              cuốn sách hay — phần còn lại để Mộc lo.
            </p>
            <a
              className="button"
              href="https://maps.google.com/?q=448+Tay+Son,+Dong+Da,+Ha+Noi"
              target="_blank"
              rel="noreferrer"
            >
              Xem đường đến quán <span aria-hidden="true">↗</span>
            </a>
          </div>
          <div className="visit-info">
            <div className="visit-details">
              <div className="detail">
                <span className="detail-icon" aria-hidden="true">⌖</span>
                <div><strong>Địa chỉ</strong><span>448 Tây Sơn</span><span>Đống Đa, Hà Nội</span></div>
              </div>
              <div className="detail">
                <span className="detail-icon" aria-hidden="true">◷</span>
                <div><strong>Giờ mở cửa</strong><span>Mỗi ngày · 07:00 — 22:00</span></div>
              </div>
              <div className="detail">
                <span className="detail-icon" aria-hidden="true">✆</span>
                <div><strong>Gọi cho Mộc</strong><a href="tel:0348211711">0348211711</a><span>Luôn sẵn lòng nghe bạn</span></div>
              </div>
              <div className="detail">
                <span className="detail-icon" aria-hidden="true">♡</span>
                <div><strong>Góc dễ thương</strong><span>Wifi miễn phí</span><span>Có chỗ ngồi ngoài trời</span></div>
              </div>
            </div>
            <iframe
              className="visit-map"
              src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3724.7302975413368!2d105.81749967408538!3d21.003445580639546!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3135ad6bac255e3b%3A0xe3d95a386e62264d!2sCafe%20448!5e0!3m2!1svi!2s!4v1795255518413!5m2!1svi!2s"
              title="Bản đồ Cafe 448 trên Google Maps"
              allowFullScreen
              loading="lazy"
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>
        </div>
      </section>
      <section className="visit-photos-section" aria-label="Hình ảnh quanh quán">
        <div className="container">
          <div className="visit-photos">
            {VISIT_PHOTOS.map((item) => (
              <figure key={item.photo.key}>
                <Photo photo={item.photo} sizes="(max-width: 760px) 100vw, 33vw" width={800} />
                <figcaption>{item.caption}</figcaption>
              </figure>
            ))}
          </div>
          <PhotoCredits photos={VISIT_PHOTOS.map((item) => item.photo)} />
        </div>
      </section>
      <section
        className="visit-pickup-section"
        id="nhan-don-tai-moc"
        data-section-label="Nhận đơn tại Mộc"
        aria-labelledby="visit-pickup-heading"
      >
        <div className="container">
          <header className="visit-secondary-heading">
            <span className="eyebrow">Đặt trước · Ghé nhận</span>
            <h2 id="visit-pickup-heading">Đơn hàng được chuẩn bị tại quán.</h2>
            <p>Hiện Mộc tiếp nhận đơn trực tuyến và phục vụ nhận trực tiếp tại 448 Tây Sơn.</p>
          </header>
          <div className="visit-pickup-steps">
            <article><span>01</span><h3>Chọn món</h3><p>Thêm đồ uống hoặc vật phẩm vào giỏ trên website.</p></article>
            <article><span>02</span><h3>Gửi thông tin</h3><p>Cho Mộc biết tên và số điện thoại để xác nhận đơn.</p></article>
            <article><span>03</span><h3>Ghé nhận</h3><p>Nhân viên báo thời gian nhận; bạn thanh toán trực tiếp tại quán.</p></article>
          </div>
          <Link className="text-link" to="/chinh-sach">Đọc chính sách đặt hàng →</Link>
        </div>
      </section>
      <section
        className="visit-faq-section"
        id="cau-hoi-ghe-quan"
        data-section-label="Câu hỏi thường gặp"
        aria-labelledby="visit-faq-heading"
      >
        <div className="visit-faq-layout container">
          <div>
            <span className="eyebrow">Trước khi ghé</span>
            <h2 id="visit-faq-heading">Một vài điều bạn có thể muốn biết.</h2>
          </div>
          <div className="visit-faq-list">
            <details>
              <summary>Quán mở cửa vào thời gian nào?</summary>
              <p>Mộc Nhiên mở cửa mỗi ngày từ 07:00 đến 22:00 tại 448 Tây Sơn.</p>
            </details>
            <details>
              <summary>Tôi có thể đặt vật phẩm trên website không?</summary>
              <p>Có. Bạn gửi đơn trực tuyến, đợi nhân viên xác nhận rồi nhận và thanh toán tại quán. Hiện Mộc chưa giao tận nơi.</p>
            </details>
            <details>
              <summary>Tôi cần hỗ trợ nhanh thì liên hệ thế nào?</summary>
              <p>Gọi 0348 211 711 hoặc mở bản đồ ở phần đầu trang để tìm đường đến quán.</p>
            </details>
          </div>
        </div>
      </section>
    </>
  );
}
