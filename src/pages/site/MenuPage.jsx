import { useState } from "react";
import { Link } from "react-router-dom";
import { useApiResource } from "../../services/api.js";
import ResourceStatus from "../../components/shared/ResourceStatus.jsx";
import { BEVERAGE_CATEGORIES, getMenuCategoryLabel, isShopCategory } from "../../data/menuCategories.js";
import { getMenuItemPath } from "../../utils/menuSlug.js";
import { useOrder } from "../../context/OrderContext.jsx";

function MenuCard({ item, onAdd }) {
  return (
    <article className="menu-card">
      <Link
        className="menu-card-link"
        to={getMenuItemPath(item)}
        aria-label={`Xem chi tiết ${item.name}`}
      >
        <img src={item.image} alt={item.imageAlt} loading="lazy" />
        <div className="menu-card-body">
          <div className="menu-card-title">
            <div className="menu-card-name">
              <h2>{item.name}</h2>
              {Boolean(item.bestSeller) && (
                <span className="best-seller-badge">Bán chạy</span>
              )}
            </div>
            <span className="price">{item.price.toLocaleString("vi-VN")}đ</span>
          </div>
          <p>{item.description}</p>
          <span className="menu-card-more">Xem chi tiết món <span aria-hidden="true">→</span></span>
        </div>
      </Link>
      <button
        className="menu-card-add"
        type="button"
        onClick={() => onAdd(item, true)}
      >
        Chọn món
      </button>
    </article>
  );
}

export default function MenuPage() {
  const { data: items, loading, error } = useApiResource("/menu");
  const { addToOrder } = useOrder();
  const [selectedCategory, setSelectedCategory] = useState("all");
  const beverageItems = items.filter((item) => !isShopCategory(item.category));
  const visibleItems =
    selectedCategory === "all"
      ? beverageItems
      : beverageItems.filter((item) => item.category === selectedCategory);

  return (
    <>
      <section
        className="menu-hero"
        id="thuc-don"
        data-section-label="Thực đơn nhà Mộc"
        aria-labelledby="menu-page-heading"
      >
        <div className="menu-hero-copy container">
          <span className="eyebrow">Quầy bar Mộc Nhiên · 448 Tây Sơn</span>
          <h1 id="menu-page-heading">Món quen, vị thương.</h1>
          <p>
            Từ cà phê đậm đà đến chút ngọt dịu cho buổi chiều — mỗi món được
            pha mới khi bạn gọi, với vị ngon đủ thân quen để muốn quay lại.
          </p>
          <div className="menu-hero-actions">
            <Link className="button" to="/menu#menu-catalog">Xem thực đơn ↓</Link>
            <Link className="text-link" to="/shop">Ghé cửa hàng vật phẩm →</Link>
          </div>
        </div>
      </section>
      <section
        className="menu-section"
        id="menu-catalog"
        data-section-label="Chọn món"
        aria-labelledby="menu-catalog-heading"
      >
        <div className="container">
          <div className="section-heading">
            <div>
              <span className="eyebrow">Pha mới mỗi ngày</span>
              <h2 id="menu-catalog-heading">Chọn món bạn thích.</h2>
            </div>
            <p>Đặt trước để nhận tại quán hoặc chọn dùng tại bàn.</p>
          </div>
          <ResourceStatus loading={loading} error={error} />
          {!loading && !error && (
            <>
              <nav className="menu-category-nav" aria-label="Danh mục thực đơn">
                <button
                  type="button"
                  aria-pressed={selectedCategory === "all"}
                  onClick={() => setSelectedCategory("all")}
                >
                  Tất cả <span>{beverageItems.length}</span>
                </button>
                {BEVERAGE_CATEGORIES.map((category) => {
                  const count = beverageItems.filter(
                    (item) => item.category === category.value,
                  ).length;
                  return (
                    <button
                      type="button"
                      key={category.value}
                      aria-pressed={selectedCategory === category.value}
                      onClick={() => setSelectedCategory(category.value)}
                    >
                      {category.label} <span>{count}</span>
                    </button>
                  );
                })}
              </nav>
              {visibleItems.length > 0 ? (
                <div className="menu-grid">
                  {visibleItems.map((item) => (
                    <MenuCard item={item} key={item.id} onAdd={addToOrder} />
                  ))}
                </div>
              ) : (
                <div className="menu-category-empty">
                  <span className="eyebrow">
                    {getMenuCategoryLabel(selectedCategory)}
                  </span>
                  <p>Danh mục này đang được cập nhật. Mời bạn quay lại sau nhé.</p>
                </div>
              )}
            </>
          )}
        </div>
      </section>
      <section
        className="menu-origin-section"
        id="menu-nha-moc"
        data-section-label="Tinh thần quầy bar"
        aria-labelledby="menu-origin-heading"
      >
        <div className="menu-origin-content container">
          <span className="eyebrow">Một ly, làm riêng cho bạn</span>
          <h2 id="menu-origin-heading">Nguyên liệu rõ ràng. Pha chế chậm rãi.</h2>
          <p>
            Mộc chọn hạt rang có hương vị cân bằng, dùng trái cây tươi theo
            mùa và chuẩn bị từng phần khi khách gọi. Bạn có thể hỏi barista
            về độ ngọt, sữa hoặc cách pha để tìm ra món hợp với mình.
          </p>
          <Link className="text-link" to="/story">Tìm hiểu câu chuyện của Mộc →</Link>
        </div>
      </section>
    </>
  );
}
