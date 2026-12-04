import { Link } from "react-router-dom";
import { EDITORIAL_ARTICLES } from "../../data/editorialArticles.js";
import { getMenuItemPath } from "../../utils/menuSlug.js";

function formatPublishDate(value) {
  return new Date(value).toLocaleDateString("vi-VN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function MenuItemSidebar({
  products,
  blogPosts,
  blogLoading,
  blogError,
}) {
  const latestPosts = [
    ...EDITORIAL_ARTICLES,
    ...blogPosts.filter(
      (post) => !EDITORIAL_ARTICLES.some((article) => article.title === post.title),
    ),
  ]
    .sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt))
    .slice(0, 3);

  return (
    <aside className="menu-item-visitor-sidebar" aria-label="Sản phẩm gợi ý và bài viết mới">
      <section
        className="menu-item-sidebar-section"
        aria-labelledby="menu-suggestions-heading"
      >
        <span className="eyebrow">Có thể bạn sẽ thích</span>
        <h2 id="menu-suggestions-heading">Gợi ý tại Mộc</h2>
        {products.length ? (
          <div className="menu-item-suggestion-list">
            {products.map((product) => (
              <Link
                className="menu-item-suggestion"
                key={product.id}
                to={getMenuItemPath(product)}
              >
                <img src={product.image} alt={product.imageAlt} loading="lazy" />
                <span>
                  <strong>{product.name}</strong>
                  <span>{product.price.toLocaleString("vi-VN")}đ</span>
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <p className="menu-item-sidebar-empty">Chưa có sản phẩm cùng danh mục.</p>
        )}
      </section>

      <section
        className="menu-item-sidebar-section"
        aria-labelledby="menu-latest-blog-heading"
      >
        <span className="eyebrow">Từ nhật ký của Mộc</span>
        <h2 id="menu-latest-blog-heading">Bài viết blog mới</h2>
        {blogError && (
          <p className="menu-item-sidebar-empty" role="status">
            Bài viết mới chưa tải được; các cẩm nang của Mộc vẫn có thể đọc bên dưới.
          </p>
        )}
        {latestPosts.length ? (
          <div className="menu-item-latest-blog">
            {latestPosts.map((post) => (
              <article className="menu-item-latest-blog-post" key={post.slug || post.id}>
                <Link to={`/blog/${post.slug || post.id}`}>{post.title}</Link>
                <time dateTime={post.createdAt}>
                  {formatPublishDate(post.createdAt)}
                </time>
                <p>{post.excerpt}</p>
              </article>
            ))}
          </div>
        ) : (
          <p className="menu-item-sidebar-empty">
            {blogLoading ? "Đang tải bài viết…" : "Chưa có bài viết nào."}
          </p>
        )}
        <Link className="menu-item-blog-all" to="/blog">
          Xem tất cả bài viết →
        </Link>
      </section>
    </aside>
  );
}
