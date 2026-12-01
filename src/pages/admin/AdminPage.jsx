import { Link, Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";

export default function AdminPage() {
  const { user, loading } = useAuth();

  if (loading) {
    return <section className="admin-page container"><p>Đang xác minh phiên đăng nhập…</p></section>;
  }
  if (!user) return <Navigate to="/login" replace state={{ from: "/admin" }} />;
  if (user.role !== "admin") {
    return <Navigate to={user.role === "staff" ? "/shifts" : "/chat"} replace />;
  }

  return (
    <section className="admin-page" id="khu-vuc-quan-tri" data-section-label="Không gian quản trị">
      <div className="container">
        <header className="admin-shell-heading">
          <div>
            <span className="eyebrow">Không gian làm việc</span>
            <h1>Quản trị Mộc Nhiên</h1>
            <p>Xin chào, {user.name}. Chọn một mục để quản lý riêng.</p>
          </div>
          <Link className="button button-outline" to="/">Xem website</Link>
        </header>
        <Outlet />
      </div>
    </section>
  );
}
