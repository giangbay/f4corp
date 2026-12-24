import CommentsSection from "./CommentsSection.jsx";
import { Photo, PhotoCredits } from "../components/Photo.jsx";
import { PHOTOS } from "../photos.js";

const SPACE_CORNERS = [
  { title: "Góc cửa sổ", text: "Đón ánh sáng dịu, đọc vài trang sách hoặc bắt đầu ngày mới.", photo: PHOTOS.sunlitWindow },
  { title: "Bàn chuyện trò", text: "Gặp một người bạn, gọi món quen và để câu chuyện thong thả.", photo: PHOTOS.friendsTalking },
  { title: "Góc đọc sách", text: "Bàn nhỏ yên tĩnh cho những buổi đọc sách hay làm việc.", photo: PHOTOS.bookAndCoffee },
  { title: "Hiên ngoài trời", text: "Cây xanh, gió nhẹ và một ly mát cho buổi chiều Hà Nội.", photo: PHOTOS.patio },
];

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
            <Photo
              className="intro-photo"
              photo={PHOTOS.eveningLights}
              alt="Không gian quán ấm áp dưới ánh đèn vàng"
              sizes="(max-width: 760px) 100vw, 50vw"
              loading="eager"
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
          <div className="space-moments-grid is-four">
            {SPACE_CORNERS.map((corner) => (
              <article key={corner.title}>
                <Photo photo={corner.photo} sizes="(max-width: 760px) 100vw, 50vw" width={1200} />
                <h3>{corner.title}</h3>
                <p>{corner.text}</p>
              </article>
            ))}
          </div>
          <PhotoCredits photos={[PHOTOS.eveningLights, ...SPACE_CORNERS.map((corner) => corner.photo)]} />
        </div>
      </section>
      <CommentsSection />
    </>
  );
}
