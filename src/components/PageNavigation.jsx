import { useEffect, useRef, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";

const PUBLIC_LINKS = [
  { to: "/", label: "Trang chủ", icon: "home", end: true },
  { to: "/menu", label: "Thực đơn", icon: "menu" },
  { to: "/visit", label: "Ghé quán", icon: "visit" },
  { to: "/blog", label: "Bài viết", icon: "blog" },
  { to: "/story", label: "Câu chuyện", icon: "story" },
  { to: "/space", label: "Không gian", icon: "space" },
  { to: "/login", label: "Tài khoản", icon: "account", matches: ["/reset-password"] },
];

const CUSTOMER_LINKS = [
  ...PUBLIC_LINKS.slice(0, 3),
  { to: "/chat", label: "Cộng đồng", icon: "community" },
  ...PUBLIC_LINKS.slice(3, 6),
];

const STAFF_LINKS = [
  { to: "/shifts", label: "Đăng ký ca", icon: "calendar" },
  { to: "/orders", label: "Đơn hàng", icon: "orders" },
  { to: "/payroll", label: "Bảng công", icon: "payroll" },
  { to: "/chat", label: "Cộng đồng", icon: "community" },
  { to: "/", label: "Trang chủ", icon: "home", end: true },
  { to: "/menu", label: "Thực đơn", icon: "menu" },
];

const ADMIN_LINKS = [
  { to: "/admin", label: "Tổng quan", icon: "home", end: true },
  { to: "/admin/orders", label: "Đơn hàng", icon: "orders", matches: ["/orders"] },
  { to: "/admin/revenue", label: "Doanh thu", icon: "revenue" },
  { to: "/shifts", label: "Lịch ca", icon: "calendar" },
  { to: "/admin/menu", label: "Thực đơn", icon: "menu" },
  { to: "/admin/payroll", label: "Bảng công", icon: "payroll", matches: ["/payroll"] },
  { to: "/admin/staff", label: "Nhân viên", icon: "staff" },
  { to: "/admin/accounts", label: "Tài khoản", icon: "account" },
  { to: "/admin/analytics", label: "Lượt truy cập", icon: "analytics" },
  { to: "/admin/health", label: "Sức khỏe web", icon: "health" },
  { to: "/admin/seo", label: "SEO", icon: "seo" },
  { to: "/", label: "Xem website", icon: "visit", end: true },
];

const ICON_PATHS = {
  home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v11h14V9M9 20v-6h6v6" /></>,
  menu: <><path d="M4 5h16M4 12h16M4 19h16" /><circle cx="7" cy="5" r="1" /><circle cx="7" cy="12" r="1" /><circle cx="7" cy="19" r="1" /></>,
  story: <><path d="M5 4.5A2.5 2.5 0 0 1 7.5 2H20v17H7.5A2.5 2.5 0 0 0 5 21.5z" /><path d="M5 4.5v17M9 7h7M9 11h7" /></>,
  blog: <><path d="M5 3h10l4 4v14H5z" /><path d="M14 3v5h5M8 12h8M8 16h8" /></>,
  space: <><path d="M3 20h18M5 20V9l7-5 7 5v11" /><path d="M9 20v-6h6v6" /></>,
  visit: <><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
  account: <><circle cx="12" cy="8" r="3.5" /><path d="M5 21c.7-4 3-6 7-6s6.3 2 7 6" /></>,
  community: <><path d="M4 5h16v11H9l-5 4z" /><path d="M8 9h8M8 12h5" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4m10-4v4M3 10h18M8 14h3m-3 3h7" /></>,
  orders: <><path d="M5 3h14v18l-7-4-7 4z" /><path d="M9 8h6M9 12h6" /></>,
  payroll: <><rect x="3" y="5" width="18" height="15" rx="2" /><path d="M3 10h18m-13 5h4" /></>,
  revenue: <><path d="M4 19V5m0 14h17" /><path d="m7 15 4-4 3 2 6-7" /></>,
  staff: <><circle cx="9" cy="8" r="3" /><path d="M3 20c.5-3.5 2.5-5 6-5s5.5 1.5 6 5M16 5a3 3 0 0 1 0 6m2 3c2 .7 3 2 3 4" /></>,
  analytics: <><path d="M4 20V11h4v9M10 20V5h4v15M16 20v-8h4v8" /></>,
  health: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" /><path d="m9 12 2 2 4-4" /></>,
  seo: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5m-13-10h5" /></>,
  more: <><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>,
};

function PageNavIcon({ name }) {
  return (
    <svg
      aria-hidden="true"
      className="page-nav-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {ICON_PATHS[name]}
    </svg>
  );
}

function isCurrentLink(link, pathname) {
  if (link.matches?.includes(pathname)) return true;
  if (link.end) return pathname === link.to;
  return pathname === link.to || pathname.startsWith(`${link.to}/`);
}

function PageNavLink({ link, pathname, onNavigate }) {
  return (
    <NavLink
      className={({ isActive }) =>
        `page-nav-link${isActive || isCurrentLink(link, pathname) ? " active" : ""}`
      }
      to={link.to}
      end={link.end}
      aria-current={isCurrentLink(link, pathname) ? "page" : undefined}
      onClick={onNavigate}
    >
      <PageNavIcon name={link.icon} />
      <span>{link.label}</span>
    </NavLink>
  );
}

export default function PageNavigation() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const mobileNavigationRef = useRef(null);

  useEffect(() => {
    setIsMoreOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!isMoreOpen) return undefined;

    const closeOnOutsideClick = (event) => {
      if (!mobileNavigationRef.current?.contains(event.target)) {
        setIsMoreOpen(false);
      }
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setIsMoreOpen(false);
    };
    document.addEventListener("click", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("click", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isMoreOpen]);

  const allLinks =
    user?.role === "admin"
      ? ADMIN_LINKS
      : user?.role === "staff"
        ? STAFF_LINKS
        : user
          ? CUSTOMER_LINKS
          : PUBLIC_LINKS;
  const primaryCount = user?.role === "admin" ? 4 : user?.role === "staff" ? 3 : 4;
  const primaryLinks = allLinks.slice(0, primaryCount);
  const moreLinks = allLinks.slice(primaryCount);
  const isMoreCurrent = moreLinks.some((link) => isCurrentLink(link, pathname));

  return (
    <>
      <nav className="page-navigation-desktop" aria-label="Điều hướng trang">
        <div className="page-navigation-desktop-inner">
          {allLinks.map((link) => (
            <PageNavLink key={link.to} link={link} pathname={pathname} />
          ))}
        </div>
      </nav>
      <div className="page-navigation-mobile" ref={mobileNavigationRef}>
        <nav
          className="page-navigation-more"
          id="mobile-page-navigation-more"
          aria-label="Các trang khác"
          hidden={!isMoreOpen}
        >
          {moreLinks.map((link) => (
            <PageNavLink
              key={link.to}
              link={link}
              pathname={pathname}
              onNavigate={() => setIsMoreOpen(false)}
            />
          ))}
        </nav>
        <nav
          className="page-navigation-mobile-bar"
          aria-label="Điều hướng chính"
          style={{ "--page-nav-count": primaryLinks.length + 1 }}
        >
          {primaryLinks.map((link) => (
            <PageNavLink key={link.to} link={link} pathname={pathname} />
          ))}
          <button
            className={`page-nav-link page-nav-more-toggle${isMoreCurrent ? " is-current-context" : ""}`}
            type="button"
            aria-expanded={isMoreOpen}
            aria-controls="mobile-page-navigation-more"
            onClick={() => setIsMoreOpen((open) => !open)}
          >
            <PageNavIcon name="more" />
            <span>{isMoreOpen ? "Đóng" : "Thêm"}</span>
          </button>
        </nav>
      </div>
    </>
  );
}
