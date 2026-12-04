import { Link } from "react-router-dom";

export default function SiteFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className="site-footer">
      <div className="footer-inner container">
        <div className="footer-top">
          <div className="footer-brand-block">
            <Link className="footer-brand" to="/">
              Mộc Nhiên <span>448</span>
            </Link>
            <p className="footer-note">Coffee, objects & a slower everyday.</p>
            <span className="footer-address">448 Tây Sơn · Đống Đa · Hà Nội</span>
          </div>
          <nav className="footer-link-group" aria-label="Khám phá">
            <h2>Khám phá</h2>
            <Link to="/menu">Thực đơn cà phê</Link>
            <Link to="/shop">Cửa hàng Mộc</Link>
            <Link to="/space">Không gian</Link>
          </nav>
          <nav className="footer-link-group" aria-label="Về Mộc">
            <h2>Về Mộc</h2>
            <Link to="/story">Câu chuyện</Link>
            <Link to="/blog">Tạp chí Mộc</Link>
            <Link to="/visit">Địa chỉ & liên hệ</Link>
          </nav>
          <nav className="footer-link-group" aria-label="Hỗ trợ">
            <h2>Hỗ trợ</h2>
            <Link to="/chinh-sach">Chính sách đặt hàng</Link>
            <a href="tel:0348211711">0348 211 711</a>
            <span>Mỗi ngày · 07:00 — 22:00</span>
          </nav>
        </div>
        <div className="footer-bottom">
          <span>© {year} Mộc Nhiên 448 · Cà phê và những món đồ được chọn kỹ.</span>
          <span>Hình ảnh minh họa từ Unsplash.</span>
        </div>
      </div>
    </footer>
  );
}
