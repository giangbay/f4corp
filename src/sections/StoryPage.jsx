import { Link } from "react-router-dom";
import { Photo, PhotoCredits } from "../components/Photo.jsx";
import { PHOTOS } from "../photos.js";

const STORY_VALUES = [
  { number: "01", title: "Chọn kỹ điều gần gũi", text: "Hạt cà phê, nguyên liệu và vật phẩm đều hướng đến trải nghiệm dùng thật mỗi ngày.", photo: PHOTOS.beans },
  { number: "02", title: "Làm mới khi bạn gọi", text: "Mỗi tách được chuẩn bị tại quầy, giữ vị tươi và cho bạn quyền chọn theo khẩu vị.", photo: PHOTOS.pourOver },
  { number: "03", title: "Để ai cũng có chỗ", text: "Mộc mong là nơi để gặp nhau, đọc vài trang sách hoặc đơn giản là nghỉ một chút.", photo: PHOTOS.plantsInterior },
];
const STORY_STRIP = [PHOTOS.sunbeam, PHOTOS.vase, PHOTOS.phin];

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
            <Photo
              className="intro-photo"
              photo={PHOTOS.holdingMug}
              sizes="(max-width: 760px) 100vw, 50vw"
              loading="eager"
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
          <div className="story-values-grid has-photos">
            {STORY_VALUES.map((value) => (
              <article key={value.number}>
                <Photo photo={value.photo} sizes="(max-width: 760px) 100vw, 33vw" width={800} />
                <span>{value.number}</span>
                <h3>{value.title}</h3>
                <p>{value.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section className="photo-strip-section" aria-label="Khoảnh khắc ở Mộc">
        <div className="photo-strip container">
          {STORY_STRIP.map((photo) => (
            <Photo key={photo.key} photo={photo} sizes="(max-width: 760px) 100vw, 33vw" width={800} />
          ))}
        </div>
      </section>
      <section
        className="story-shop-section"
        id="moc-trong-can-nha"
        data-section-label="Mộc trong căn nhà"
        aria-labelledby="story-shop-heading"
      >
        <div className="story-shop-grid container">
          <Photo photo={PHOTOS.mugShelf} sizes="(max-width: 760px) 100vw, 50vw" />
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
        <div className="container">
          <PhotoCredits
            photos={[PHOTOS.holdingMug, ...STORY_VALUES.map((value) => value.photo), ...STORY_STRIP, PHOTOS.mugShelf]}
          />
        </div>
      </section>
    </>
  );
}
