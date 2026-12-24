import { Link } from "react-router-dom";
import { EDITORIAL_ARTICLES } from "../editorialArticles.js";
import { Photo, PhotoCredits } from "../components/Photo.jsx";
import { PHOTOS, photoCreditUrl } from "../photos.js";

const DISCOVER_PHOTOS = {
  menu: PHOTOS.latteArt,
  shop: PHOTOS.cupOnWood,
  space: PHOTOS.woodenRoom,
  visit: PHOTOS.outdoorSeat,
};

const DAY_MOMENTS = [
  { time: "07:00", title: "Ly phin đầu ngày", text: "Từng giọt chậm rãi cho buổi sáng tỉnh táo.", photo: PHOTOS.phin, layout: "tall" },
  { time: "09:30", title: "Vài trang sách", text: "Góc bàn yên, nắng sớm và một tách nóng.", photo: PHOTOS.bookAndCoffee, layout: "wide" },
  { time: "14:00", title: "Hẹn một người bạn", text: "Câu chuyện thong thả bên bàn quen.", photo: PHOTOS.friendsTalking, layout: "square" },
  { time: "17:00", title: "Quầy bar rộn ràng", text: "Những ly latte nối nhau rời quầy.", photo: PHOTOS.latteCups, layout: "square" },
  { time: "20:00", title: "Đèn vàng lên", text: "Mộc dịu lại cho những cuộc trò chuyện tối.", photo: PHOTOS.eveningLights, layout: "tall" },
];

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
          <Photo
            className="hero-image"
            photo={PHOTOS.sunlitWindow}
            sizes="(max-width: 576px) calc(100vw - 54px), (max-width: 760px) 522px, (max-width: 1168px) 50vw, 560px"
            loading="eager"
            fetchPriority="high"
          />
          <a
            className="home-image-credit"
            href={photoCreditUrl(PHOTOS.sunlitWindow)}
            target="_blank"
            rel="noreferrer"
          >
            Ảnh: {PHOTOS.sunlitWindow.author} / Unsplash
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
              <Photo className="home-discover-photo" photo={DISCOVER_PHOTOS.menu} sizes="(max-width: 760px) 100vw, 25vw" width={800} alt="" />
              <span className="home-discover-number">01 / THƯỞNG VỊ</span>
              <span className="home-discover-icon" aria-hidden="true">☕</span>
              <strong>Từ quầy bar nhà Mộc</strong>
              <span>Khám phá thức uống được pha mới mỗi ngày.</span>
              <span className="home-discover-link">Xem thực đơn <b aria-hidden="true">↗</b></span>
            </Link>
            <Link className="home-discover-card is-shop" to="/shop">
              <Photo className="home-discover-photo" photo={DISCOVER_PHOTOS.shop} sizes="(max-width: 760px) 100vw, 25vw" width={800} alt="" />
              <span className="home-discover-number">02 / MANG MỘC VỀ NHÀ</span>
              <span className="home-discover-icon" aria-hidden="true">◌</span>
              <strong>Đồ dùng cho góc cà phê</strong>
              <span>Hạt rang, cốc gốm và dụng cụ pha được chọn kỹ.</span>
              <span className="home-discover-link">Ghé cửa hàng <b aria-hidden="true">↗</b></span>
            </Link>
            <Link className="home-discover-card is-space" to="/space">
              <Photo className="home-discover-photo" photo={DISCOVER_PHOTOS.space} sizes="(max-width: 760px) 100vw, 25vw" width={800} alt="" />
              <span className="home-discover-number">03 / DỪNG CHÂN</span>
              <span className="home-discover-icon" aria-hidden="true">⌂</span>
              <strong>Tìm một góc thật yên</strong>
              <span>Góc cửa sổ, bàn đọc sách hay buổi hẹn thân quen.</span>
              <span className="home-discover-link">Xem không gian <b aria-hidden="true">↗</b></span>
            </Link>
            <Link className="home-discover-card is-visit" to="/visit">
              <Photo className="home-discover-photo" photo={DISCOVER_PHOTOS.visit} sizes="(max-width: 760px) 100vw, 25vw" width={800} alt="" />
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
        className="home-day-section"
        id="mot-ngay-o-moc"
        data-section-label="Một ngày ở Mộc"
        aria-labelledby="home-day-heading"
      >
        <div className="container">
          <header className="home-day-heading">
            <div>
              <span className="eyebrow">Từ 7 giờ sáng đến 10 giờ tối</span>
              <h2 id="home-day-heading">Một ngày ở Mộc.</h2>
            </div>
            <p>
              Mỗi khung giờ có một nhịp riêng. Ghé lúc nào, bạn cũng sẽ tìm được
              một góc hợp với mình.
            </p>
          </header>
          <div className="home-day-grid">
            {DAY_MOMENTS.map((moment) => (
              <figure className={`home-day-card is-${moment.layout}`} key={moment.time}>
                <Photo photo={moment.photo} sizes="(max-width: 760px) 100vw, 40vw" width={1200} />
                <figcaption>
                  <span>{moment.time}</span>
                  <strong>{moment.title}</strong>
                  <p>{moment.text}</p>
                </figcaption>
              </figure>
            ))}
          </div>
          <PhotoCredits photos={DAY_MOMENTS.map((moment) => moment.photo)} />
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
