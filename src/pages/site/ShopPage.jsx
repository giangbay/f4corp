import { useState } from "react";
import { Link } from "react-router-dom";
import { useApiResource } from "../../services/api.js";
import { useOrder } from "../../context/OrderContext.jsx";
import { isShopCategory, SHOP_CATEGORIES } from "../../data/menuCategories.js";
import { getMenuItemPath } from "../../utils/menuSlug.js";
import ResourceStatus from "../../components/shared/ResourceStatus.jsx";

function ShopProductCard({ item, onAdd }) {
  return (
    <article className="shop-product-card">
      <Link
        className="shop-product-image"
        to={getMenuItemPath(item)}
        aria-label={`Xem chi tiết ${item.name}`}
      >
        <img src={item.image} alt={item.imageAlt} loading="lazy" />
        <span>{SHOP_CATEGORIES.find((category) => category.value === item.category)?.label}</span>
      </Link>
      {item.image.startsWith("https://images.unsplash.com/") && (
        <a
          className="shop-image-credit"
          href="https://unsplash.com/license"
          target="_blank"
          rel="noreferrer"
        >
          Ảnh Unsplash
        </a>
      )}
      <div className="shop-product-copy">
        <div className="shop-product-heading">
          <h2>
            <Link to={getMenuItemPath(item)}>{item.name}</Link>
          </h2>
          <strong>{item.price.toLocaleString("vi-VN")}đ</strong>
        </div>
        <p>{item.description}</p>
        <div className="shop-product-actions">
          <Link className="text-link" to={getMenuItemPath(item)}>
            Chi tiết <span aria-hidden="true">↗</span>
          </Link>
          <button className="button" type="button" onClick={() => onAdd(item, true)}>
            Thêm vào giỏ
          </button>
        </div>
      </div>
    </article>
  );
}

export default function ShopPage() {
  const { data: items, loading, error } = useApiResource("/menu");
  const { addToOrder, cartCount, setIsOrderPanelOpen } = useOrder();
  const [selectedCategory, setSelectedCategory] = useState("all");
  const products = items.filter((item) => isShopCategory(item.category));
  const visibleProducts =
    selectedCategory === "all"
      ? products
      : products.filter((item) => item.category === selectedCategory);

  return (
    <>
      <section
        className="shop-hero"
        id="shop-intro"
        data-section-label="Cửa hàng Mộc"
        aria-labelledby="shop-heading"
      >
        <div className="shop-hero-copy">
          <span className="eyebrow">Mộc Nhiên · Coffee & objects</span>
          <h1 id="shop-heading">Những món nhỏ cho nhịp sống chậm.</h1>
          <p>
            Cà phê hạt, cốc gốm và dụng cụ pha được chọn để đồng hành cùng
            khoảng nghỉ của bạn — đặt trước, nhận trực tiếp tại quán.
          </p>
          <Link className="button" to="/shop#shop-products">
            Khám phá bộ sưu tập <span aria-hidden="true">↓</span>
          </Link>
          <p className="shop-hero-note">448 Tây Sơn · Đống Đa · Hà Nội</p>
        </div>
        <div className="shop-hero-image">
          <img
            src="https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=1400&q=85"
            alt="Tách cà phê và dụng cụ pha trên bàn gỗ"
            fetchPriority="high"
          />
          <span>Chọn kỹ · Dùng mỗi ngày</span>
          <a
            className="shop-hero-credit"
            href="https://unsplash.com/license"
            target="_blank"
            rel="noreferrer"
          >
            Ảnh Unsplash
          </a>
        </div>
      </section>

      <section
        className="shop-products-section"
        id="shop-products"
        data-section-label="Bộ sưu tập"
        aria-labelledby="shop-products-heading"
      >
        <div className="shop-content container">
          <header className="shop-section-heading">
            <div>
              <span className="eyebrow">Cửa hàng nhà Mộc</span>
              <h2 id="shop-products-heading">Đồ dùng cho nghi thức cà phê của bạn.</h2>
            </div>
            <button
              className="shop-cart-link"
              type="button"
              onClick={() => setIsOrderPanelOpen(true)}
              disabled={cartCount === 0}
            >
              Giỏ hàng <span>{cartCount}</span>
            </button>
          </header>

          <nav className="shop-category-nav" aria-label="Danh mục cửa hàng">
            <button
              type="button"
              aria-pressed={selectedCategory === "all"}
              onClick={() => setSelectedCategory("all")}
            >
              Tất cả <span>{products.length}</span>
            </button>
            {SHOP_CATEGORIES.map((category) => (
              <button
                type="button"
                key={category.value}
                aria-pressed={selectedCategory === category.value}
                onClick={() => setSelectedCategory(category.value)}
              >
                {category.label}
                <span>
                  {products.filter((item) => item.category === category.value).length}
                </span>
              </button>
            ))}
          </nav>

          <ResourceStatus loading={loading} error={error} />
          {!loading && !error && visibleProducts.length > 0 && (
            <div className="shop-product-grid">
              {visibleProducts.map((item) => (
                <ShopProductCard item={item} key={item.id} onAdd={addToOrder} />
              ))}
            </div>
          )}
          {!loading && !error && visibleProducts.length === 0 && (
            <div className="shop-empty-state">
              <span className="eyebrow">Đang chọn thêm</span>
              <p>
                Bộ sưu tập này đang được cập nhật. Bạn có thể xem các món đang
                có tại cửa hàng hoặc ghé quán để được tư vấn.
              </p>
              <Link className="text-link" to="/visit">Thông tin ghé quán →</Link>
            </div>
          )}
        </div>
      </section>

      <section
        className="shop-pickup-section"
        id="shop-pickup"
        data-section-label="Nhận hàng tại quán"
        aria-labelledby="shop-pickup-heading"
      >
        <div className="shop-pickup-card container">
          <span className="eyebrow">Đặt trực tuyến · Nhận tại Mộc</span>
          <h2 id="shop-pickup-heading">Để món đồ bạn chọn sẵn sàng khi ghé quán.</h2>
          <p>
            Hiện cửa hàng nhận đơn và giao sản phẩm trực tiếp tại 448 Tây Sơn.
            Nhân viên sẽ liên hệ xác nhận trước khi chuẩn bị đơn; Mộc chưa hỗ
            trợ giao hàng tận nơi.
          </p>
          <div className="shop-pickup-actions">
            <Link className="button" to="/visit">Xem địa chỉ & giờ mở cửa</Link>
            <Link className="text-link" to="/chinh-sach">Chính sách đặt hàng →</Link>
          </div>
        </div>
      </section>
    </>
  );
}
