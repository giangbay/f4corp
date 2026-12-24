import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useApiResource } from "../api.js";
import ResourceStatus from "../components/ResourceStatus.jsx";
import { BEVERAGE_CATEGORIES, getMenuCategoryLabel, isShopCategory } from "../menuCategories.js";
import { getMenuItemPath } from "../menuSlug.js";
import { useOrder } from "../context/OrderContext.jsx";
import { Photo, PhotoCredits } from "../components/Photo.jsx";
import { PHOTOS, photoSrc } from "../photos.js";

const BREW_STEPS = [
  { step: "01", title: "Chọn hạt", text: "Hạt rang vừa, hương cân bằng, được xay ngay trước khi pha.", photo: PHOTOS.beans },
  { step: "02", title: "Chiết espresso", text: "Mỗi shot được canh thời gian để giữ vị ngọt hậu.", photo: PHOTOS.espressoMachine },
  { step: "03", title: "Pha thủ công", text: "Phin, pour-over hay Chemex — tuỳ bạn chọn cách thưởng thức.", photo: PHOTOS.pourOver },
  { step: "04", title: "Mang đến bàn", text: "Một ly làm riêng, nóng hổi hoặc mát lạnh theo ý bạn.", photo: PHOTOS.pouringMug },
];

const SORT_OPTIONS = [
  { value: "default", label: "Gợi ý của Mộc" },
  { value: "best-seller", label: "Bán chạy trước" },
  { value: "price-asc", label: "Giá thấp đến cao" },
  { value: "price-desc", label: "Giá cao đến thấp" },
];

// Bỏ dấu tiếng Việt để "ca phe" vẫn tìm ra "Cà phê".
function normalizeText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

function sortItems(items, sortBy) {
  const sorted = [...items];
  if (sortBy === "price-asc") sorted.sort((a, b) => a.price - b.price);
  if (sortBy === "price-desc") sorted.sort((a, b) => b.price - a.price);
  if (sortBy === "best-seller") {
    sorted.sort((a, b) => Number(Boolean(b.bestSeller)) - Number(Boolean(a.bestSeller)));
  }
  return sorted;
}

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
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState("default");
  const beverageItems = useMemo(
    () => items.filter((item) => !isShopCategory(item.category)),
    [items],
  );
  const normalizedQuery = normalizeText(searchQuery);
  const visibleItems = useMemo(() => {
    const inCategory =
      selectedCategory === "all"
        ? beverageItems
        : beverageItems.filter((item) => item.category === selectedCategory);
    const matched = normalizedQuery
      ? inCategory.filter((item) =>
          normalizeText(
            `${item.name} ${item.description} ${getMenuCategoryLabel(item.category)}`,
          ).includes(normalizedQuery),
        )
      : inCategory;
    return sortItems(matched, sortBy);
  }, [beverageItems, selectedCategory, normalizedQuery, sortBy]);

  return (
    <>
      <section
        className="menu-hero"
        style={{ "--menu-hero-image": `url("${photoSrc(PHOTOS.espressoShot, 1600)}")` }}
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
              <div className="menu-toolbar">
                <label className="menu-search">
                  <span className="visually-hidden">Tìm món</span>
                  <svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16">
                    <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
                    <path d="m20 20-4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder="Tìm món, ví dụ: ca phe sua, matcha…"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      className="menu-search-clear"
                      onClick={() => setSearchQuery("")}
                      aria-label="Xoá từ khoá tìm kiếm"
                    >
                      ×
                    </button>
                  )}
                </label>
                <label className="menu-sort">
                  <span>Sắp xếp</span>
                  <select value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
                    {SORT_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                <p className="menu-result-count" aria-live="polite">
                  {visibleItems.length} món
                  {normalizedQuery ? ` cho “${searchQuery.trim()}”` : ""}
                </p>
              </div>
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
                  {normalizedQuery ? (
                    <>
                      <p>Chưa có món nào khớp với “{searchQuery.trim()}”.</p>
                      <button
                        type="button"
                        className="text-link"
                        onClick={() => setSearchQuery("")}
                      >
                        Xoá tìm kiếm
                      </button>
                    </>
                  ) : (
                    <p>Danh mục này đang được cập nhật. Mời bạn quay lại sau nhé.</p>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </section>
      <section
        className="menu-brew-section"
        id="menu-nha-moc"
        data-section-label="Tinh thần quầy bar"
        aria-labelledby="menu-origin-heading"
      >
        <div className="container">
          <header className="menu-brew-heading">
            <span className="eyebrow">Một ly, làm riêng cho bạn</span>
            <h2 id="menu-origin-heading">Nguyên liệu rõ ràng. Pha chế chậm rãi.</h2>
            <p>
              Mộc chọn hạt rang có hương vị cân bằng, dùng trái cây tươi theo
              mùa và chuẩn bị từng phần khi khách gọi. Bạn có thể hỏi barista
              về độ ngọt, sữa hoặc cách pha để tìm ra món hợp với mình.
            </p>
          </header>
          <ol className="menu-brew-steps">
            {BREW_STEPS.map((item) => (
              <li key={item.step}>
                <Photo photo={item.photo} sizes="(max-width: 760px) 100vw, 25vw" width={800} />
                <span>{item.step}</span>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </li>
            ))}
          </ol>
          <div className="menu-brew-footer">
            <PhotoCredits photos={[PHOTOS.espressoShot, ...BREW_STEPS.map((item) => item.photo)]} />
            <Link className="text-link" to="/story">Tìm hiểu câu chuyện của Mộc →</Link>
          </div>
        </div>
      </section>
    </>
  );
}
