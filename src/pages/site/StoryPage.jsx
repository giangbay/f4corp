import { Link } from "react-router-dom";

export default function StoryPage() {
  return (
    <>
      <section className="intro" id="cau-chuyen" data-section-label="Câu chuyện của Mộc">
        <div className="intro-grid container">
          <div className="intro-copy">
            <span className="eyebrow">Chuyện của Mộc</span>
            <h1>
              Cà phê ngon.
              <br />
              Khoảnh khắc lành.
            </h1>
            <p>
              Mộc Nhiên bắt đầu từ tình yêu với những điều giản dị: hạt cà phê
              được chọn kỹ, góc bàn ngập nắng và một lời chào thân quen. Chúng
              mình tin một ngày dễ chịu có thể bắt đầu từ những điều nhỏ như vậy.
            </p>
            <p>
              Mỗi tách đều được pha chậm rãi; những vật phẩm ở cửa hàng cũng
              được chọn để dùng thật, từ quán đến góc cà phê trong nhà.
            </p>
            <Link className="text-link" to="/visit">
              Tìm đường đến Mộc <span aria-hidden="true">→</span>
            </Link>
          </div>
          <div className="intro-photo-wrap">
            <img
              className="intro-photo"
              src="https://images.unsplash.com/photo-1445116572660-236099ec97a0?auto=format&fit=crop&w=1100&q=85"
              alt="Quán cà phê Mộc Nhiên"
              loading="lazy"
            />
          </div>
        </div>
      </section>
      <section
        className="story-values-section"
        id="dieu-moc-tin"
        data-section-label="Điều Mộc tin"
        aria-labelledby="story-values-heading"
      >
        <div className="container">
          <header className="story-section-heading">
            <span className="eyebrow">Điều làm nên một ngày dễ chịu</span>
            <h2 id="story-values-heading">Ít điều thôi, nhưng làm bằng sự chăm chút.</h2>
          </header>
          <div className="story-values-grid">
            <article>
              <span>01</span>
              <h3>Chọn kỹ điều gần gũi</h3>
              <p>Hạt cà phê, nguyên liệu và vật phẩm đều hướng đến trải nghiệm dùng thật mỗi ngày.</p>
            </article>
            <article>
              <span>02</span>
              <h3>Làm mới khi bạn gọi</h3>
              <p>Mỗi tách được chuẩn bị tại quầy, giữ vị tươi và cho bạn quyền chọn theo khẩu vị.</p>
            </article>
            <article>
              <span>03</span>
              <h3>Để ai cũng có chỗ</h3>
              <p>Mộc mong là nơi để gặp nhau, đọc vài trang sách hoặc đơn giản là nghỉ một chút.</p>
            </article>
          </div>
        </div>
      </section>
      <section
        className="story-shop-section"
        id="moc-trong-can-nha"
        data-section-label="Mộc trong căn nhà"
        aria-labelledby="story-shop-heading"
      >
        <div className="story-shop-grid container">
          <img
            src="https://images.unsplash.com/photo-1514228742587-6b1558fcca3d?auto=format&fit=crop&w=1200&q=85"
            alt="Những chiếc cốc gốm dùng cho cà phê và trà"
            loading="lazy"
          />
          <div>
            <span className="eyebrow">Coffee & objects</span>
            <h2 id="story-shop-heading">Một chút tinh thần Mộc mang về nhà.</h2>
            <p>
              Bên cạnh đồ uống tại quán, Mộc chọn thêm cà phê hạt, cốc gốm và
              dụng cụ pha cho góc quen của bạn. Tất cả đều có thể đặt trước
              và nhận tại cửa hàng.
            </p>
            <Link className="button" to="/shop">Khám phá cửa hàng</Link>
          </div>
        </div>
      </section>
    </>
  );
}
