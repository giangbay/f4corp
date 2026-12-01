import { Link } from "react-router-dom";

export default function HomePage() {
  return (
    <>
      <section className="hero container" id="trang-chu" data-section-label="Chào Mộc">
        <div className="hero-copy">
          <span className="eyebrow">
            Một góc nhỏ giữa phố Hà Nội. Hôm nay bạn thế nào?
          </span>
          <h1>
            Chạm một 448 chút <em>bình yên.</em>
          </h1>
          <p>
            Có những ngày, điều bạn cần chỉ là một tách cà phê thơm và một nơi
            thật dễ chịu. Mộc Nhiên luôn dành sẵn cho bạn một góc như thế.
          </p>
          <div className="hero-actions">
            <Link className="button" to="/menu">
              Khám phá thực đơn <span aria-hidden="true">→</span>
            </Link>
            <Link className="button button-outline" to="/story">
              Chuyện của Mộc
            </Link>
          </div>
          <div className="hero-note">
            <span className="note-stars" aria-label="5 trên 5 sao">
              ★★★★★
            </span>
            <span>Cà phê tử tế, mỗi ngày từ 7:00 sáng</span>
          </div>
        </div>
        <div className="hero-visual">
          <img
            className="hero-image"
            src="https://images.unsplash.com/photo-1442512595331-e89e73853f31?auto=format&fit=crop&w=1200&q=75"
            srcSet={[
              "https://images.unsplash.com/photo-1442512595331-e89e73853f31?auto=format&fit=crop&w=480&q=75 480w",
              "https://images.unsplash.com/photo-1442512595331-e89e73853f31?auto=format&fit=crop&w=768&q=75 768w",
              "https://images.unsplash.com/photo-1442512595331-e89e73853f31?auto=format&fit=crop&w=1200&q=75 1200w",
            ].join(", ")}
            sizes="(max-width: 576px) calc(100vw - 54px), (max-width: 760px) 522px, (max-width: 1168px) 50vw, 560px"
            alt="Tách cà phê được pha trong không gian ấm áp"
            width="1200"
            height="800"
            fetchPriority="high"
          />
          <aside className="winter-feature-card">
            <span className="winter-feature-icon" aria-hidden="true">☕</span>
            <div className="winter-feature-copy">
              <span>GỢI Ý MÙA ĐÔNG</span>
              <strong>Latte dịu êm</strong>
              <p>Espresso cân bằng cùng sữa đánh mịn cho ngày lạnh.</p>
              <Link to="/menu">Khám phá thực đơn <span aria-hidden="true">→</span></Link>
            </div>
          </aside>
        </div>
      </section>
      <section
        className="home-discover-section"
        id="kham-pha-moc"
        data-section-label="Khám phá Mộc"
      >
        <div className="container">
          <header className="home-discover-heading">
            <span className="eyebrow">Mộc Nhiên 448 · Tây Sơn</span>
            <h2>Một góc nhỏ, nhiều điều để thương.</h2>
            <p>Chọn một nhịp riêng cho ngày của bạn.</p>
          </header>
          <div className="home-discover-grid">
            <Link className="home-discover-card is-menu" to="/menu">
              <span className="home-discover-number">01 / THƯỞNG VỊ</span>
              <span className="home-discover-icon" aria-hidden="true">☕</span>
              <strong>Từ quầy bar nhà Mộc</strong>
              <span>Khám phá thức uống được pha mới mỗi ngày.</span>
              <span className="home-discover-link">Xem thực đơn <b aria-hidden="true">↗</b></span>
            </Link>
            <Link className="home-discover-card is-space" to="/space">
              <span className="home-discover-number">02 / DỪNG CHÂN</span>
              <span className="home-discover-icon" aria-hidden="true">⌂</span>
              <strong>Tìm một góc thật yên</strong>
              <span>Góc cửa sổ, bàn đọc sách hay buổi hẹn thân quen.</span>
              <span className="home-discover-link">Xem không gian <b aria-hidden="true">↗</b></span>
            </Link>
            <Link className="home-discover-card is-visit" to="/visit">
              <span className="home-discover-number">03 / GHÉ MỘC</span>
              <span className="home-discover-icon" aria-hidden="true">⌖</span>
              <strong>Hẹn bạn ở Tây Sơn</strong>
              <span>Mộc luôn mở cửa đón bạn từ 7 giờ mỗi ngày.</span>
              <span className="home-discover-link">Tìm đường đến quán <b aria-hidden="true">↗</b></span>
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
