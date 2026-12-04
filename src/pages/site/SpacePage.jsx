import CommentsSection from "../../components/content/CommentsSection.jsx";

export default function SpacePage() {
  return (
    <>
      <section className="intro space-page" id="khong-gian" data-section-label="Không gian">
        <div className="intro-grid container">
          <div className="intro-copy">
            <span className="eyebrow">Không gian Mộc Nhiên</span>
            <h1>
              Một góc yên,
              <br />
              để ở lại lâu.
            </h1>
            <p>
              Không gian của Mộc Nhiên được chăm chút bằng chất liệu gỗ mộc,
              ánh sáng dịu và những chỗ ngồi quen thuộc. Bạn có thể chọn góc
              yên đọc sách, bàn gần cửa sổ hay khu vực trò chuyện cùng bạn bè.
            </p>
            <p>
              Chúng mình giữ không gian vừa đủ ấm áp để bạn làm việc, gặp gỡ
              và thưởng thức cà phê thật chậm rãi.
            </p>
          </div>
          <div className="intro-photo-wrap">
            <img
              className="intro-photo"
              src="https://images.unsplash.com/photo-1445116572660-236099ec97a0?auto=format&fit=crop&w=1100&q=85"
              alt="Góc không gian quán cà phê Mộc Nhiên"
              loading="lazy"
            />
          </div>
        </div>
      </section>
      <section
        className="space-moments-section"
        id="nhung-goc-nho"
        data-section-label="Những góc nhỏ"
        aria-labelledby="space-moments-heading"
      >
        <div className="container">
          <header className="space-moments-heading">
            <span className="eyebrow">Một nơi cho nhiều nhịp riêng</span>
            <h2 id="space-moments-heading">Chọn góc hợp với khoảnh khắc của bạn.</h2>
          </header>
          <div className="space-moments-grid">
            <article>
              <img
                src="https://images.unsplash.com/photo-1445116572660-236099ec97a0?auto=format&fit=crop&w=1000&q=85"
                alt="Bàn cạnh cửa sổ trong quán cà phê"
                loading="lazy"
              />
              <h3>Góc cửa sổ</h3>
              <p>Đón ánh sáng dịu, đọc vài trang sách hoặc bắt đầu ngày mới.</p>
            </article>
            <article>
              <img
                src="https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=1000&q=85"
                alt="Bàn cà phê ấm cúng dành cho buổi trò chuyện"
                loading="lazy"
              />
              <h3>Bàn chuyện trò</h3>
              <p>Gặp một người bạn, gọi món quen và để câu chuyện thong thả.</p>
            </article>
          </div>
        </div>
      </section>
      <CommentsSection />
    </>
  );
}
