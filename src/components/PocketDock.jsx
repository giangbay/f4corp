import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { io } from "socket.io-client";
import { fetchApi } from "../api.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useOrder } from "../context/OrderContext.jsx";

const LAST_SEEN_KEY = "moc:phone-last-seen-post";
const HIDDEN_PATHS = /^\/(admin|login|reset-password)(\/|$)/;

function formatClock(date) {
  return date.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
}

function formatShortDate(value) {
  const date = new Date(value);
  const today = new Date();
  return date.toDateString() === today.toDateString()
    ? formatClock(date)
    : date.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" });
}

function initial(name) {
  return (name || "?").slice(0, 1).toLocaleUpperCase("vi-VN");
}

function BagIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 8h14l-1 12H6L5 8Z" />
      <path d="M9 8V6a3 3 0 0 1 6 0v2" />
    </svg>
  );
}

function PhoneIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="6.5" y="2.5" width="11" height="19" rx="2.5" />
      <path d="M10.5 18.5h3" />
    </svg>
  );
}

function BagPanel({ onClose }) {
  const { cartItems, cartCount, cartTotal, updateQuantity, setIsOrderPanelOpen } = useOrder();

  return (
    <section className="pocket-bag" id="pocket-bag" aria-label="Túi đồ của bạn">
      <header className="pocket-panel-heading">
        <div>
          <span className="eyebrow">Túi đồ</span>
          <h2>{cartCount > 0 ? `${cartCount} món trong túi` : "Túi đang trống"}</h2>
        </div>
        <button className="pocket-close" type="button" aria-label="Đóng túi đồ" onClick={onClose}>
          ×
        </button>
      </header>

      {cartItems.length === 0 ? (
        <div className="pocket-bag-empty">
          <span className="pocket-bag-empty-mark" aria-hidden="true"><BagIcon /></span>
          <p>Chưa có món nào. Chọn một ly quen hoặc một món đồ nhỏ cho góc của bạn.</p>
          <div className="pocket-bag-empty-links">
            <Link className="button" to="/menu" onClick={onClose}>Xem thực đơn</Link>
            <Link className="button button-outline" to="/shop" onClick={onClose}>Ghé cửa hàng</Link>
          </div>
        </div>
      ) : (
        <>
          <ul className="pocket-bag-grid">
            {cartItems.map((item) => (
              <li className="pocket-bag-slot" key={item.id}>
                <img src={item.image} alt="" loading="lazy" />
                <span className="pocket-bag-qty" aria-hidden="true">×{item.quantity}</span>
                <strong>{item.name}</strong>
                <span>{Number(item.price).toLocaleString("vi-VN")}đ</span>
                <div className="pocket-bag-stepper">
                  <button
                    type="button"
                    aria-label={`Bớt một ${item.name}`}
                    onClick={() => updateQuantity(item.id, item.quantity - 1)}
                  >
                    −
                  </button>
                  <span aria-label={`Số lượng ${item.name}`}>{item.quantity}</span>
                  <button
                    type="button"
                    aria-label={`Thêm một ${item.name}`}
                    onClick={() => updateQuantity(item.id, item.quantity + 1)}
                    disabled={item.quantity >= 20}
                  >
                    +
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <footer className="pocket-bag-footer">
            <div>
              <span>Tạm tính</span>
              <strong>{cartTotal.toLocaleString("vi-VN")}đ</strong>
            </div>
            <button
              className="button"
              type="button"
              onClick={() => {
                onClose();
                setIsOrderPanelOpen(true);
              }}
            >
              Đặt đơn
            </button>
          </footer>
        </>
      )}
    </section>
  );
}

function PhoneReplyForm({ postId, onComment }) {
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setSending(true);
    setError("");
    try {
      const comment = await fetchApi(`/posts/${postId}/comments`, {
        method: "POST",
        body: JSON.stringify({ message }),
      });
      onComment(postId, comment);
      setMessage("");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <form className="phone-reply" onSubmit={handleSubmit}>
      {error && <p className="phone-reply-error" role="alert">{error}</p>}
      <label className="visually-hidden" htmlFor={`phone-reply-${postId}`}>Trả lời</label>
      <input
        id={`phone-reply-${postId}`}
        value={message}
        onChange={(event) => setMessage(event.target.value)}
        maxLength={600}
        placeholder="Nhắn trả lời…"
        required
      />
      <button type="submit" disabled={sending} aria-label="Gửi trả lời">↑</button>
    </form>
  );
}

function PhonePanel({ posts, loading, error, onClose, onComment }) {
  const { user } = useAuth();
  const [openPostId, setOpenPostId] = useState(null);
  const [now, setNow] = useState(() => new Date());
  const threadEndRef = useRef(null);
  const openPost = posts.find((post) => post.id === openPostId);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ block: "end" });
  }, [openPost?.comments.length]);

  return (
    <section className="pocket-phone" id="pocket-phone" aria-label="Điện thoại · Tin nhắn">
      <div className="phone-frame">
        <div className="phone-screen">
          <div className="phone-status" aria-hidden="true">
            <span>{formatClock(now)}</span>
            <span className="phone-notch" />
            <span className="phone-status-icons">▂▄▆ ▮</span>
          </div>

          {openPost ? (
            <>
              <header className="phone-appbar">
                <button type="button" className="phone-back" onClick={() => setOpenPostId(null)}>
                  ‹ Tin nhắn
                </button>
                <strong>{openPost.author.name}</strong>
              </header>
              <div className="phone-thread" aria-live="polite">
                <div
                  className={`phone-bubble ${user && openPost.author.id === user.id ? "phone-bubble-out" : "phone-bubble-in"}`}
                >
                  <p>{openPost.content}</p>
                  <time dateTime={openPost.createdAt}>{formatShortDate(openPost.createdAt)}</time>
                </div>
                {openPost.comments.map((comment) => {
                  const isMine = user && comment.author.id === user.id;
                  return (
                    <div
                      key={comment.id}
                      className={`phone-bubble ${isMine ? "phone-bubble-out" : "phone-bubble-in"}`}
                    >
                      {!isMine && <span className="phone-bubble-author">{comment.author.name}</span>}
                      <p>{comment.message}</p>
                      <time dateTime={comment.createdAt}>{formatShortDate(comment.createdAt)}</time>
                    </div>
                  );
                })}
                <div ref={threadEndRef} />
              </div>
              {user ? (
                <PhoneReplyForm postId={openPost.id} onComment={onComment} />
              ) : (
                <p className="phone-login-hint">
                  <Link to="/login" onClick={onClose}>Đăng nhập</Link> để trả lời.
                </p>
              )}
            </>
          ) : (
            <>
              <header className="phone-appbar phone-appbar-home">
                <strong>Tin nhắn</strong>
                <Link to="/chat" onClick={onClose}>Mở bảng chat</Link>
              </header>
              <div className="phone-inbox">
                {loading && <p className="phone-empty">Đang tải tin nhắn…</p>}
                {!loading && error && <p className="phone-empty" role="alert">{error}</p>}
                {!loading && !error && posts.length === 0 && (
                  <p className="phone-empty">Chưa có tin nhắn nào.</p>
                )}
                {posts.map((post) => {
                  const lastComment = post.comments[post.comments.length - 1];
                  const preview = lastComment
                    ? `${lastComment.author.name}: ${lastComment.message}`
                    : post.content;
                  return (
                    <button
                      type="button"
                      className="phone-inbox-row"
                      key={post.id}
                      onClick={() => setOpenPostId(post.id)}
                    >
                      <span className="phone-avatar" aria-hidden="true">{initial(post.author.name)}</span>
                      <span className="phone-inbox-copy">
                        <strong>{post.author.name}</strong>
                        <span>{preview}</span>
                      </span>
                      <span className="phone-inbox-meta">
                        <time dateTime={lastComment?.createdAt ?? post.createdAt}>
                          {formatShortDate(lastComment?.createdAt ?? post.createdAt)}
                        </time>
                        {post.comments.length > 0 && <span>{post.comments.length}</span>}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          <button className="phone-home-bar" type="button" aria-label="Cất điện thoại" onClick={onClose} />
        </div>
      </div>
    </section>
  );
}

export default function PocketDock() {
  const { pathname } = useLocation();
  const { cartCount, setIsOrderPanelOpen } = useOrder();
  const [openPanel, setOpenPanel] = useState(null);
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastSeenId, setLastSeenId] = useState(() => Number(localStorage.getItem(LAST_SEEN_KEY)) || 0);
  const dockRef = useRef(null);
  const isHidden = HIDDEN_PATHS.test(pathname);
  const isPhoneOpen = openPanel === "phone";

  const loadPosts = useCallback(async () => {
    try {
      setPosts(await fetchApi("/posts"));
      setError("");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isHidden) loadPosts();
  }, [isHidden, loadPosts]);

  useEffect(() => {
    setOpenPanel(null);
  }, [pathname]);

  useEffect(() => {
    if (!isPhoneOpen) return undefined;
    loadPosts();
    const socket = io();
    socket.on("chat:post-created", (post) => {
      setPosts((existing) => [post, ...existing.filter((item) => item.id !== post.id)]);
    });
    socket.on("chat:comment-created", ({ postId, comment }) => {
      setPosts((existing) => existing.map((post) => post.id !== postId
        ? post
        : { ...post, comments: [...post.comments.filter((item) => item.id !== comment.id), comment] }));
    });
    socket.on("chat:post-deleted", ({ postId }) => {
      setPosts((existing) => existing.filter((post) => post.id !== postId));
    });
    socket.on("chat:comment-deleted", ({ postId, commentId }) => {
      setPosts((existing) => existing.map((post) => post.id !== postId
        ? post
        : { ...post, comments: post.comments.filter((item) => item.id !== commentId) }));
    });
    return () => socket.disconnect();
  }, [isPhoneOpen, loadPosts]);

  const newestPostId = posts[0]?.id ?? 0;

  useEffect(() => {
    if (!isPhoneOpen || newestPostId <= lastSeenId) return;
    localStorage.setItem(LAST_SEEN_KEY, String(newestPostId));
    setLastSeenId(newestPostId);
  }, [isPhoneOpen, newestPostId, lastSeenId]);

  useEffect(() => {
    if (!openPanel) return undefined;
    function handleKey(event) {
      if (event.key === "Escape") setOpenPanel(null);
    }
    function handlePointer(event) {
      if (!dockRef.current?.contains(event.target)) setOpenPanel(null);
    }
    document.addEventListener("keydown", handleKey);
    document.addEventListener("pointerdown", handlePointer);
    return () => {
      document.removeEventListener("keydown", handleKey);
      document.removeEventListener("pointerdown", handlePointer);
    };
  }, [openPanel]);

  function addComment(postId, comment) {
    setPosts((existing) => existing.map((post) => post.id !== postId
      ? post
      : { ...post, comments: [...post.comments.filter((item) => item.id !== comment.id), comment] }));
  }

  function toggle(panel) {
    if (openPanel !== panel) setIsOrderPanelOpen(false);
    setOpenPanel((current) => (current === panel ? null : panel));
  }

  if (isHidden) return null;

  const unreadCount = posts.filter((post) => post.id > lastSeenId).length;

  return (
    <div className="pocket-dock" ref={dockRef}>
      {openPanel === "bag" && <BagPanel onClose={() => setOpenPanel(null)} />}
      {isPhoneOpen && (
        <PhonePanel
          posts={posts}
          loading={loading}
          error={error}
          onClose={() => setOpenPanel(null)}
          onComment={addComment}
        />
      )}
      <div className="pocket-dock-buttons">
        <button
          type="button"
          className={`pocket-dock-button${openPanel === "bag" ? " is-active" : ""}`}
          aria-expanded={openPanel === "bag"}
          aria-controls="pocket-bag"
          aria-label={`Túi đồ, ${cartCount} món`}
          onClick={() => toggle("bag")}
        >
          <BagIcon />
          {cartCount > 0 && <span className="pocket-badge">{cartCount}</span>}
        </button>
        <button
          type="button"
          className={`pocket-dock-button${isPhoneOpen ? " is-active" : ""}`}
          aria-expanded={isPhoneOpen}
          aria-controls="pocket-phone"
          aria-label={unreadCount > 0 ? `Điện thoại, ${unreadCount} tin mới` : "Điện thoại"}
          onClick={() => toggle("phone")}
        >
          <PhoneIcon />
          {unreadCount > 0 && <span className="pocket-badge pocket-badge-alert">{unreadCount}</span>}
        </button>
      </div>
    </div>
  );
}
