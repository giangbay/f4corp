import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";

export default function SiteHeader({ isMobileMenuOpen, onMobileMenuToggle }) {
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const [signOutError, setSignOutError] = useState("");
  const headerRef = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, authError, signOut } = useAuth();

  useEffect(() => {
    setIsAccountOpen(false);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    if (!isAccountOpen) return undefined;

    const closeOnOutsideClick = (event) => {
      if (!headerRef.current?.contains(event.target)) {
        setIsAccountOpen(false);
      }
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") {
        setIsAccountOpen(false);
      }
    };

    document.addEventListener("click", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("click", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isAccountOpen]);

  async function handleSignOut() {
    try {
      await signOut();
      navigate("/");
    } catch (requestError) {
      setSignOutError(requestError.message);
    }
  }

  return (
    <header className="site-header" ref={headerRef}>
      <div className="nav container">
        <Link
          className="brand"
          to="/"
          aria-label="Mộc Nhiên Coffee - Trang chủ"
        >
          <span className="brand-mark" aria-hidden="true">
            m
          </span>
          <span>Mộc Nhiên 448</span>
        </Link>
        <div className="nav-actions">
          {user && (
            <button
              className="nav-account-toggle"
              type="button"
              aria-label={`Menu tài khoản của ${user.name}`}
              aria-expanded={isAccountOpen}
              aria-controls="account-navigation"
              onClick={() => {
                setIsAccountOpen((open) => !open);
              }}
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="8" r="3.5" />
                <path d="M5 20c.7-3.5 3.2-5.3 7-5.3s6.3 1.8 7 5.3" />
              </svg>
            </button>
          )}
          <button
            className="mobile-menu-toggle"
            type="button"
            aria-label={isMobileMenuOpen ? "Đóng menu điều hướng" : "Mở menu điều hướng"}
            aria-expanded={isMobileMenuOpen}
            aria-controls="mobile-page-navigation-more"
            onClick={() => {
              setIsAccountOpen(false);
              onMobileMenuToggle();
            }}
          >
            <span />
            <span />
            <span />
          </button>
        </div>
        {user && (
          <div
            className={`account-menu-panel${isAccountOpen ? " is-open" : ""}`}
            id="account-navigation"
            aria-label="Menu tài khoản"
            hidden={!isAccountOpen}
          >
            <div className="account-menu-identity">
              <span className="account-menu-name">{user.name}</span>
              <span className="account-menu-role">
                {user.role === "admin"
                  ? "Quản trị viên"
                  : user.role === "staff"
                    ? "Nhân viên"
                    : "Khách hàng"}
              </span>
            </div>
            <button
              className="account-menu-sign-out"
              type="button"
              onClick={handleSignOut}
            >
              Đăng xuất
            </button>
          </div>
        )}
      </div>
      {(signOutError || authError) && (
        <p className="nav-error container" role="alert">
          {signOutError || authError}
        </p>
      )}
    </header>
  );
}
