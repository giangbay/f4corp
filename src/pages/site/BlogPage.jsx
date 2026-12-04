import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { fetchApi, useApiResource } from "../../services/api.js";
import RichTextEditor, {
  RichTextContent,
} from "../../components/shared/RichTextEditor.jsx";
import { EDITORIAL_ARTICLES } from "../../data/editorialArticles.js";

function formatPublishDate(value) {
  return new Date(value).toLocaleDateString("vi-VN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function BlogPostForm({ onCreated }) {
  const [title, setTitle] = useState("");
  const [excerpt, setExcerpt] = useState("");
  const [content, setContent] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function submitPost(event) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);
    try {
      const post = await fetchApi("/blog", {
        method: "POST",
        body: JSON.stringify({ title, excerpt, content }),
      });
      setTitle("");
      setExcerpt("");
      setContent("");
      onCreated(post);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="blog-editor" aria-labelledby="blog-editor-heading">
      <div>
        <span className="eyebrow">Khu vực quản trị</span>
        <h2 id="blog-editor-heading">Đăng bài viết mới</h2>
      </div>
      <form className="blog-editor-form" onSubmit={submitPost}>
        <label htmlFor="blog-title">Tiêu đề</label>
        <input
          id="blog-title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          minLength={3}
          maxLength={160}
          required
        />
        <label htmlFor="blog-excerpt">Mô tả ngắn</label>
        <textarea
          id="blog-excerpt"
          value={excerpt}
          onChange={(event) => setExcerpt(event.target.value)}
          maxLength={400}
          rows={2}
          placeholder="Một vài dòng giới thiệu cho danh sách blog…"
        />
        <RichTextEditor
          id="blog-content"
          label="Nội dung bài viết"
          value={content}
          onChange={setContent}
          minLength={20}
          maxLength={50000}
          rows={8}
          placeholder="Viết nội dung bài viết tại đây…"
          required
        />
        {error && <p className="form-message form-message-error" role="alert">{error}</p>}
        <button className="button" type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Đang đăng…" : "Đăng bài"}
        </button>
      </form>
    </section>
  );
}

function ArticleCard({ article }) {
  const excerpt = article.excerpt || `${article.content?.slice(0, 260) ?? ""}…`;
  const articlePath = `/blog/${article.slug || article.id}`;
  return (
    <article className="blog-card">
      {article.image && (
        <Link className="blog-card-image" to={articlePath} aria-label={`Đọc ${article.title}`}>
          <img src={article.image} alt={article.imageAlt || ""} loading="lazy" />
        </Link>
      )}
      <div className="blog-card-content">
        <span className="eyebrow">{article.slug ? "Cẩm nang nhà Mộc" : "Blog Mộc Nhiên"}</span>
        <h2><Link to={articlePath}>{article.title}</Link></h2>
        <p className="blog-card-excerpt">{excerpt}</p>
        <div className="blog-card-meta">
          <span>{article.authorName}</span>
          <time dateTime={article.createdAt}>{formatPublishDate(article.createdAt)}</time>
        </div>
        <Link className="text-link" to={articlePath}>Đọc bài viết →</Link>
        {article.imageCredit && (
          <a className="blog-image-credit" href={article.imageCreditUrl} target="_blank" rel="noreferrer">
            {article.imageCredit}
          </a>
        )}
      </div>
    </article>
  );
}

export default function BlogPage() {
  const { blogId } = useParams();
  const { user } = useAuth();
  const editorialArticle = EDITORIAL_ARTICLES.find((article) => article.slug === blogId);
  const resource = useApiResource(
    blogId && !editorialArticle ? `/blog/${blogId}` : "/blog",
  );
  const [notice, setNotice] = useState("");
  const isAdmin = user?.role === "admin";

  if (blogId) {
    const article = editorialArticle || (resource.data?.id ? resource.data : null);
    return (
      <>
        <section
          className="blog-article-intro"
          id="blog-bai-viet"
          data-section-label="Bài viết"
        >
          <div className="blog-container">
            <Link className="text-link" to="/blog">← Tất cả bài viết</Link>
            {!editorialArticle && resource.loading && (
              <p className="resource-message">Đang tải bài viết…</p>
            )}
            {!editorialArticle && resource.error && (
              <p className="form-message form-message-error" role="alert">{resource.error}</p>
            )}
            {article && (
              <header className="blog-article-heading">
                <span className="eyebrow">
                  {editorialArticle ? "Cẩm nang nhà Mộc" : "Blog Mộc Nhiên"}
                </span>
                <h1>{article.title}</h1>
                <div className="blog-card-meta">
                  <span>{article.authorName}</span>
                  <time dateTime={article.createdAt}>
                    {formatPublishDate(article.createdAt)}
                  </time>
                </div>
                {article.excerpt && (
                  <p className="blog-article-excerpt">{article.excerpt}</p>
                )}
              </header>
            )}
          </div>
        </section>
        <section
          className="blog-article-body-section"
          id="noi-dung-bai-viet"
          data-section-label="Nội dung bài viết"
        >
          <div className="blog-container">
            {article?.image && (
              <figure className="blog-article-cover">
                <img src={article.image} alt={article.imageAlt || ""} />
                {article.imageCredit && (
                  <figcaption>
                    Hình minh họa:{" "}
                    <a href={article.imageCreditUrl} target="_blank" rel="noreferrer">
                      {article.imageCredit}
                    </a>
                  </figcaption>
                )}
              </figure>
            )}
            {article && (
              <RichTextContent
                className="blog-article-content"
                content={article.content}
              />
            )}
          </div>
        </section>
        <section
          className="blog-related-section"
          id="doc-tiep"
          data-section-label="Đọc tiếp"
        >
          <div className="blog-related-content container">
            <span className="eyebrow">Cùng một nhịp chậm</span>
            <h2>Còn nhiều điều nhỏ để khám phá.</h2>
            <div className="blog-related-links">
              <Link to="/blog">Đọc thêm chuyện từ Mộc <span aria-hidden="true">↗</span></Link>
              <Link to="/shop">Xem cà phê hạt & vật phẩm <span aria-hidden="true">↗</span></Link>
              <Link to="/visit">Ghé quán tại 448 Tây Sơn <span aria-hidden="true">↗</span></Link>
            </div>
          </div>
        </section>
      </>
    );
  }

  const publishedArticles = Array.isArray(resource.data) ? resource.data : [];
  const articles = [
    ...EDITORIAL_ARTICLES,
    ...publishedArticles.filter(
      (article) => !EDITORIAL_ARTICLES.some((editorial) => editorial.title === article.title),
    ),
  ].sort(
    (left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt),
  );

  return (
    <>
      <section
        className="blog-landing"
        id="blog-danh-sach"
        data-section-label="Tạp chí Mộc"
      >
        <div className="blog-container">
          <span className="eyebrow">Nhật ký từ Mộc</span>
          <h1>Tạp chí Mộc</h1>
          <p>
            Câu chuyện về cà phê, góc quán và những món đồ nhỏ giúp ngày
            thường trở nên dễ chịu hơn.
          </p>
          <Link className="button" to="/blog#blog-bai-moi">Đọc chuyện mới ↓</Link>
        </div>
      </section>
      <section
        className="blog-page"
        id="blog-bai-moi"
        data-section-label="Bài viết mới"
      >
        <div className="blog-container">
        {isAdmin && (
          <BlogPostForm
            onCreated={(post) => {
              resource.setData((existing) => [
                post,
                ...(Array.isArray(existing) ? existing : []),
              ]);
              setNotice("Bài viết đã được đăng.");
            }}
          />
        )}
        {notice && <p className="form-message form-message-success" role="status">{notice}</p>}
        {resource.loading && <p className="resource-message">Đang tải bài viết…</p>}
        {resource.error && (
          <p className="form-message form-message-error" role="alert">{resource.error}</p>
        )}
        {!resource.loading && !resource.error && articles.length === 0 && (
          <p className="blog-empty">Chưa có bài viết nào. Mời bạn quay lại sau nhé.</p>
        )}
        {articles.length > 0 && (
          <div className="blog-grid">
            {articles.map((article) => (
              <ArticleCard article={article} key={article.slug || article.id} />
            ))}
          </div>
        )}
        </div>
      </section>
      <section
        className="blog-related-section"
        id="blog-ghe-moc"
        data-section-label="Ghé Mộc"
      >
        <div className="blog-related-content container">
          <span className="eyebrow">Đọc, uống, dừng chân</span>
          <h2>Ghé Mộc khi bạn muốn một khoảng nghỉ.</h2>
          <div className="blog-related-links">
            <Link to="/menu">Xem thực đơn cà phê <span aria-hidden="true">↗</span></Link>
            <Link to="/shop">Khám phá cửa hàng <span aria-hidden="true">↗</span></Link>
            <Link to="/visit">Địa chỉ & giờ mở cửa <span aria-hidden="true">↗</span></Link>
          </div>
        </div>
      </section>
    </>
  );
}
