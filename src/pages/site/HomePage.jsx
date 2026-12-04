import { Link } from "react-router-dom";
import { EDITORIAL_ARTICLES } from "../../data/editorialArticles.js";

export default function HomePage() {
  return (
    <>
      <section className="hero container" id="trang-chu" data-section-label="Chào Mộc">
        <div className="hero-copy">
          <span className="eyebrow">
            Mộc Nhiên 448 · Coffee, objects & a slower everyday
          </span>
          <h1>
            Cà phê, vật phẩm <em>và những khoảng dừng.</em>
          </h1>
          <p>
            Một quán cà phê nhỏ ở Tây Sơn, cùng những chiếc cốc, hạt rang và
            dụng cụ pha được chọn để mang cảm giác dễ chịu về nhà.
          </p>
          <div className="hero-actions">
            <Link className="button" to="/menu">
              Gọi một món quen <span aria-hidden="true">→</span>
            </Link>
            <Link className="button button-outline" to="/shop">
              Ghé cửa hàng
            </Link>
          </div>
          <div className="hero-note">
            <span className="note-stars" aria-label="5 trên 5 sao">
              ★★★★★
            </span>
            <span>448 Tây Sơn · Mỗi ngày 07:00–22:00</span>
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
          <a
            className="home-image-credit"
            href="https://unsplash.com/license"
            target="_blank"
            rel="noreferrer"
          >
            Ảnh minh họa: Unsplash
          </a>
          <aside className="winter-feature-card">
            <span className="winter-feature-icon" aria-hidden="true">☕</span>
            <div className="winter-feature-copy">
              <span>CỬA HÀNG NHÀ MỘC</span>
              <strong>Món nhỏ, dùng mỗi ngày</strong>
              <p>Cà phê hạt, cốc gốm và dụng cụ pha cho góc quen của bạn.</p>
              <Link to="/shop">Xem bộ sưu tập <span aria-hidden="true">→</span></Link>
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
            <Link className="home-discover-card is-shop" to="/shop">
              <span className="home-discover-number">02 / MANG MỘC VỀ NHÀ</span>
              <span className="home-discover-icon" aria-hidden="true">◌</span>
              <strong>Đồ dùng cho góc cà phê</strong>
              <span>Hạt rang, cốc gốm và dụng cụ pha được chọn kỹ.</span>
              <span className="home-discover-link">Ghé cửa hàng <b aria-hidden="true">↗</b></span>
            </Link>
            <Link className="home-discover-card is-space" to="/space">
              <span className="home-discover-number">03 / DỪNG CHÂN</span>
              <span className="home-discover-icon" aria-hidden="true">⌂</span>
              <strong>Tìm một góc thật yên</strong>
              <span>Góc cửa sổ, bàn đọc sách hay buổi hẹn thân quen.</span>
              <span className="home-discover-link">Xem không gian <b aria-hidden="true">↗</b></span>
            </Link>
            <Link className="home-discover-card is-visit" to="/visit">
              <span className="home-discover-number">04 / GHÉ MỘC</span>
              <span className="home-discover-icon" aria-hidden="true">⌖</span>
              <strong>Hẹn bạn ở Tây Sơn</strong>
              <span>Mộc luôn mở cửa đón bạn từ 7 giờ mỗi ngày.</span>
              <span className="home-discover-link">Tìm đường đến quán <b aria-hidden="true">↗</b></span>
            </Link>
          </div>
        </div>
      </section>
      <section
        className="home-journal-section"
        id="nhat-ky-moc"
        data-section-label="Tạp chí Mộc"
        aria-labelledby="home-journal-heading"
      >
        <div className="container">
          <header className="home-journal-heading">
            <div>
              <span className="eyebrow">Nhật ký từ Mộc</span>
              <h2 id="home-journal-heading">Một chút cảm hứng cho ngày thường.</h2>
            </div>
            <Link className="text-link" to="/blog">Đọc tất cả bài viết →</Link>
          </header>
          <div className="home-journal-grid">
            {EDITORIAL_ARTICLES.slice(0, 2).map((article) => (
              <Link
                className="home-journal-card"
                key={article.slug}
                to={`/blog/${article.slug}`}
              >
                <img src={article.image} alt={article.imageAlt} loading="lazy" />
                <div>
                  <span>{article.imageCredit}</span>
                  <h3>{article.title}</h3>
                  <p>{article.excerpt}</p>
                  <strong>Đọc câu chuyện <span aria-hidden="true">↗</span></strong>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
      <section
        className="home-pickup-section"
        id="hen-ban-o-moc"
        data-section-label="Hẹn bạn ở Mộc"
        aria-labelledby="home-pickup-heading"
      >
        <div className="home-pickup-content container">
          <span className="eyebrow">Đặt trước · Nhận tại quán</span>
          <h2 id="home-pickup-heading">Món ngon sẵn sàng. Một góc quen chờ bạn.</h2>
          <p>
            Chọn đồ uống hoặc vật phẩm trên website, gửi đơn cho Mộc và ghé
            448 Tây Sơn để nhận. Nhân viên sẽ xác nhận đơn trước khi chuẩn bị.
          </p>
          <div className="hero-actions">
            <Link className="button" to="/visit">Tìm đường đến Mộc</Link>
            <Link className="button button-outline" to="/chinh-sach">
              Cách đặt & nhận hàng
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
