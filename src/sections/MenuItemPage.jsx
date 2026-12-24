import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { useOrder } from "../context/OrderContext.jsx";
import { useApiResource } from "../api.js";
import MenuItemSidebar from "../components/MenuItemSidebar.jsx";
import MenuReviews from "../components/MenuReviews.jsx";
import { RichTextContent } from "../components/RichTextEditor.jsx";
import ResourceStatus from "../components/ResourceStatus.jsx";
import SeoMetadata from "../components/SeoMetadata.jsx";
import NotFoundPage from "./NotFoundPage.jsx";
import { getMenuCategoryLabel, isShopCategory } from "../menuCategories.js";
import { getMenuItemPath } from "../menuSlug.js";
import { Photo, PhotoCredits } from "../components/Photo.jsx";
import { PHOTOS } from "../photos.js";

const DRINK_MOOD_PHOTOS = [PHOTOS.holdingMug, PHOTOS.bookAndCoffee, PHOTOS.eveningLights];
const SHOP_MOOD_PHOTOS = [PHOTOS.mugShelf, PHOTOS.cupOnWood, PHOTOS.vase];

export default function MenuItemPage() {
  const { slug } = useParams();
  const { addToOrder } = useOrder();
  const { user } = useAuth();
  const { data: items, loading, error } = useApiResource("/menu");
  const {
    data: blogPosts,
    loading: blogLoading,
    error: blogError,
  } = useApiResource("/blog");
  const item = items.find(
    (menuItem) => getMenuItemPath(menuItem).split("/").at(-1) === slug,
  );
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const galleryImages = item?.galleryImages?.length
    ? item.galleryImages
    : item
      ? [{ url: item.image, alt: item.imageAlt }]
      : [];

  useEffect(() => {
    setSelectedImageIndex(0);
  }, [item?.id]);

  if (loading || error) {
    return (
      <section className="menu-section menu-item-section">
        <div className="container">
          <ResourceStatus loading={loading} error={error} />
        </div>
      </section>
    );
  }
  if (!item) return <NotFoundPage />;

  const isShopItem = isShopCategory(item.category);
  const catalogPath = isShopItem ? "/shop" : "/menu";
  const catalogLabel = isShopItem ? "Cửa hàng" : "Thực đơn";
  const itemType = isShopItem ? "vật phẩm" : "món";
  const title = `${item.name} – ${catalogLabel} | Mộc Nhiên 448`;
  const introduction = item.introduction || item.description;
  const bestSellerItems = items.filter(
    (menuItem) =>
      Boolean(menuItem.bestSeller) &&
      isShopCategory(menuItem.category) === isShopItem &&
      menuItem.id !== item.id,
  );
  const sameCategoryItems = items
    .filter(
      (menuItem) =>
        menuItem.category === item.category && menuItem.id !== item.id,
    )
    .sort((left, right) => Number(right.bestSeller) - Number(left.bestSeller))
    .slice(0, 3);
  const suggestedItems = [
    ...sameCategoryItems,
    ...items.filter(
      (menuItem) =>
        isShopCategory(menuItem.category) === isShopItem &&
        menuItem.category !== item.category &&
        menuItem.id !== item.id &&
        !sameCategoryItems.some((suggestion) => suggestion.id === menuItem.id),
    ),
  ].slice(0, 3);
  const description = isShopItem
    ? `${introduction} Đặt trước ${item.name} và nhận tại Mộc Nhiên, 448 Tây Sơn, Đống Đa, Hà Nội.`
    : `${introduction} Thưởng thức ${item.name} tại Mộc Nhiên, 448 Tây Sơn, Đống Đa, Hà Nội.`;
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: item.name,
    description: introduction,
    image: galleryImages.map((galleryImage) => galleryImage.url),
    offers: {
      "@type": "Offer",
      price: item.price,
      priceCurrency: "VND",
      availability: "https://schema.org/InStock",
      url: window.location.href,
      seller: {
        "@type": "CafeOrCoffeeShop",
        name: "Mộc Nhiên Coffee",
      },
    },
  };

  return (
    <>
      <SeoMetadata
        title={title}
        description={description}
        image={galleryImages[0].url}
        structuredData={structuredData}
      />
      <section
        className="menu-item-section"
        id={isShopItem ? "chi-tiet-vat-pham" : "chi-tiet-mon"}
        data-section-label={isShopItem ? "Chi tiết vật phẩm" : "Chi tiết món"}
      >
        <div className="container">
          <nav className="menu-breadcrumb" aria-label="Điều hướng">
            <Link to="/">Trang chủ</Link>
            <span aria-hidden="true">/</span>
            <Link to={catalogPath}>{catalogLabel}</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{item.name}</span>
          </nav>
          <div
            className={`menu-item-page-layout${user?.role === "admin" ? " is-admin" : ""}`}
          >
            <div className="menu-item-main">
              <article className="menu-item-detail">
                <div className="menu-item-gallery">
                  <div className="menu-item-image-wrap">
                    <img
                      src={galleryImages[selectedImageIndex].url}
                      alt={galleryImages[selectedImageIndex].alt}
                    />
                  </div>
                  {isShopItem &&
                    galleryImages[selectedImageIndex].url.startsWith(
                      "https://images.unsplash.com/",
                    ) && (
                      <a
                        className="product-image-credit"
                        href="https://unsplash.com/license"
                        target="_blank"
                        rel="noreferrer"
                      >
                        Hình minh họa: Unsplash
                      </a>
                    )}
                  {galleryImages.length > 1 && (
                    <div
                      className="menu-item-gallery-thumbnails"
                      aria-label="Thư viện hình ảnh sản phẩm"
                    >
                      {galleryImages.map((galleryImage, index) => (
                        <button
                          aria-label={`Xem hình ${index + 1}: ${galleryImage.alt}`}
                          aria-pressed={selectedImageIndex === index}
                          className={selectedImageIndex === index ? "is-selected" : ""}
                          key={`${galleryImage.url}-${index}`}
                          onClick={() => {
                            setSelectedImageIndex(index);
                          }}
                          type="button"
                        >
                          <img src={galleryImage.url} alt="" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="menu-item-copy">
                  <span className="eyebrow">
                    {isShopItem
                      ? getMenuCategoryLabel(item.category)
                      : "Món ngon tại Mộc Nhiên"}
                  </span>
                  <h1>{item.name}</h1>
                  {Boolean(item.bestSeller) && (
                    <span className="best-seller-badge">
                      {isShopItem ? "Được yêu thích" : "Món bán chạy"}
                    </span>
                  )}
                  <p className="menu-item-description">{item.description}</p>
                  <p className="menu-item-price">
                    {item.price.toLocaleString("vi-VN")}đ
                  </p>
                  <p className="menu-item-location">
                    {isShopItem
                      ? "Đặt trước và nhận trực tiếp tại Mộc Nhiên, 448 Tây Sơn, Đống Đa, Hà Nội."
                      : "Pha mới tại Mộc Nhiên, 448 Tây Sơn, Đống Đa, Hà Nội."}
                  </p>
                  <div className="menu-item-actions">
                    <button
                      className="button"
                      type="button"
                      onClick={() => addToOrder(item, isShopItem)}
                    >
                      {isShopItem ? "Thêm vào giỏ hàng" : "Thêm vào đơn"}
                    </button>
                    <Link className="text-link" to={catalogPath}>
                      ← Quay lại {catalogLabel.toLowerCase()}
                    </Link>
                    {user?.role === "admin" && (
                      <Link
                        className="text-link"
                        to={`/admin?edit=${encodeURIComponent(item.id)}#admin-product-form`}
                      >
                        Chỉnh sửa sản phẩm →
                      </Link>
                    )}
                  </div>
                </div>
              </article>
              <section
                className="menu-item-introduction"
                id={isShopItem ? "gioi-thieu-vat-pham" : "gioi-thieu-mon"}
                data-section-label={`Giới thiệu ${itemType}`}
                aria-labelledby="menu-introduction-heading"
              >
                <span className="eyebrow">
                  {isShopItem ? "Vật phẩm và chất liệu" : "Câu chuyện hương vị"}
                </span>
                <h2 id="menu-introduction-heading">Tìm hiểu về {item.name}</h2>
                <RichTextContent
                  className="menu-item-introduction-content"
                  content={introduction}
                />
              </section>
              <section
                className="menu-item-mood"
                aria-label={isShopItem ? "Gợi ý sử dụng vật phẩm" : "Thưởng thức tại Mộc"}
              >
                <div className="menu-item-mood-heading">
                  <span className="eyebrow">
                    {isShopItem ? "Trong góc nhà bạn" : "Thưởng thức tại Mộc"}
                  </span>
                  <p>
                    {isShopItem
                      ? "Vài gợi ý để vật phẩm nhỏ trở thành một phần của nhịp sống mỗi ngày."
                      : "Một ly ngon hợp nhất khi đi cùng một góc ngồi dễ chịu."}
                  </p>
                </div>
                <div className="menu-item-mood-grid">
                  {(isShopItem ? SHOP_MOOD_PHOTOS : DRINK_MOOD_PHOTOS).map((photo) => (
                    <Photo
                      key={photo.key}
                      photo={photo}
                      sizes="(max-width: 760px) 100vw, 30vw"
                      width={800}
                    />
                  ))}
                </div>
                <PhotoCredits photos={isShopItem ? SHOP_MOOD_PHOTOS : DRINK_MOOD_PHOTOS} />
              </section>
              <MenuReviews
                menuId={item.id}
                menuName={item.name}
              />
              {bestSellerItems.length > 0 && (
                <section
                  className="best-seller-recommendations"
                  id={isShopItem ? "vat-pham-yeu-thich" : "mon-ban-chay"}
                  data-section-label={isShopItem ? "Vật phẩm được yêu thích" : "Món bán chạy"}
                  aria-labelledby="best-seller-heading"
                >
                  <div className="best-seller-heading">
                    <div>
                      <span className="eyebrow">Được yêu thích tại Mộc</span>
                      <h2 id="best-seller-heading">
                        {isShopItem ? "Vật phẩm được yêu thích" : "Món bán chạy"}
                      </h2>
                    </div>
                    <Link className="text-link" to={catalogPath}>
                      Xem toàn bộ {catalogLabel.toLowerCase()} →
                    </Link>
                  </div>
                  <div className="best-seller-grid">
                    {bestSellerItems.map((recommendedItem) => (
                      <Link
                        className="best-seller-card"
                        key={recommendedItem.id}
                        to={getMenuItemPath(recommendedItem)}
                      >
                        <img
                          src={recommendedItem.image}
                          alt={recommendedItem.imageAlt}
                          loading="lazy"
                        />
                        <div>
                          <span className="best-seller-badge">Bán chạy</span>
                          <h3>{recommendedItem.name}</h3>
                          <span className="price">
                            {recommendedItem.price.toLocaleString("vi-VN")}đ
                          </span>
                        </div>
                      </Link>
                    ))}
                  </div>
                </section>
              )}
            </div>
            <MenuItemSidebar
              products={suggestedItems}
              blogPosts={Array.isArray(blogPosts) ? blogPosts : []}
              blogLoading={blogLoading}
              blogError={blogError}
            />
          </div>
        </div>
      </section>
    </>
  );
}
