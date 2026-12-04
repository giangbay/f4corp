import { Link } from "react-router-dom";

const policies = [
  {
    id: "nhan-hang",
    label: "Nhận hàng tại quán",
    title: "Đặt trước, nhận trực tiếp ở 448 Tây Sơn.",
    paragraphs: [
      "Cửa hàng hiện phục vụ nhận hàng trực tiếp tại Mộc Nhiên, 448 Tây Sơn, Đống Đa, Hà Nội. Sau khi gửi đơn, vui lòng chờ nhân viên xác nhận thời gian nhận và tình trạng sản phẩm.",
      "Đơn chưa được xem là đã xác nhận cho đến khi bạn nhận được phản hồi từ quán. Nếu cần đổi thời gian nhận, hãy gọi 0348211711 để được hỗ trợ.",
    ],
  },
  {
    id: "thanh-toan",
    label: "Thanh toán",
    title: "Thanh toán tại quán sau khi xác nhận đơn.",
    paragraphs: [
      "Website hiện ghi nhận yêu cầu đặt hàng và chưa xử lý thanh toán trực tuyến. Bạn thanh toán tại quán khi nhận sản phẩm hoặc đồ uống, theo phương thức được nhân viên xác nhận.",
      "Tổng tiền hiển thị trong giỏ là tạm tính theo giá niêm yết. Nếu có thay đổi về tình trạng sản phẩm hoặc giá, nhân viên sẽ trao đổi với bạn trước khi hoàn tất đơn.",
    ],
  },
  {
    id: "doi-tra",
    label: "Đổi sản phẩm",
    title: "Mộc cùng bạn kiểm tra sản phẩm khi nhận.",
    paragraphs: [
      "Bạn vui lòng kiểm tra sản phẩm cùng nhân viên tại quán. Nếu sản phẩm bị lỗi hoặc không đúng với đơn đã xác nhận, hãy báo ngay để Mộc kiểm tra và hỗ trợ đổi sản phẩm phù hợp.",
      "Với sản phẩm đã qua sử dụng hoặc hư hỏng do bảo quản không đúng cách, việc hỗ trợ sẽ được xem xét theo tình trạng thực tế. Mộc sẽ trao đổi rõ ràng trước khi xử lý, không tự động áp dụng phí phát sinh.",
    ],
  },
];

export default function ShopPoliciesPage() {
  return (
    <>
      <section
        className="policy-hero"
        id="chinh-sach"
        data-section-label="Chính sách cửa hàng"
        aria-labelledby="policy-heading"
      >
        <div className="container">
          <span className="eyebrow">Cửa hàng Mộc Nhiên</span>
          <h1 id="policy-heading">Rõ ràng từ lúc đặt đến khi nhận.</h1>
          <p>
            Thông tin về nhận hàng, thanh toán và hỗ trợ đổi sản phẩm để bạn
            yên tâm chọn món mình yêu.
          </p>
        </div>
      </section>
      {policies.map((policy, index) => (
        <section
          className={`policy-section${index % 2 ? " is-tinted" : ""}`}
          id={policy.id}
          data-section-label={policy.label}
          key={policy.id}
          aria-labelledby={`${policy.id}-heading`}
        >
          <div className="policy-section-inner container">
            <span className="policy-index">0{index + 1}</span>
            <div>
              <span className="eyebrow">{policy.label}</span>
              <h2 id={`${policy.id}-heading`}>{policy.title}</h2>
              {policy.paragraphs.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>
          </div>
        </section>
      ))}
      <section
        className="policy-contact-section"
        id="ho-tro-dat-hang"
        data-section-label="Cần Mộc hỗ trợ"
        aria-labelledby="policy-contact-heading"
      >
        <div className="container">
          <span className="eyebrow">Mộc luôn sẵn lòng</span>
          <h2 id="policy-contact-heading">Bạn cần hỏi thêm điều gì?</h2>
          <p>Gọi cho quán trước khi đặt hoặc ghé Mộc để xem sản phẩm trực tiếp.</p>
          <div className="policy-contact-actions">
            <a className="button" href="tel:0348211711">Gọi 0348 211 711</a>
            <Link className="text-link" to="/visit">Xem thông tin ghé quán →</Link>
          </div>
        </div>
      </section>
    </>
  );
}
