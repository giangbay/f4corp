import { useEffect, useRef } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";

const NAV_LINKS = {
  home: { to: "/", label: "Trang chủ", icon: "home", end: true },
  menu: { to: "/menu", label: "Thực đơn", icon: "menu" },
  shop: { to: "/shop", label: "Cửa hàng", icon: "shop" },
  visit: { to: "/visit", label: "Ghé quán", icon: "visit" },
  blog: { to: "/blog", label: "Bài viết", icon: "blog" },
  story: { to: "/story", label: "Câu chuyện", icon: "story" },
  space: { to: "/space", label: "Không gian", icon: "space" },
  login: {
    to: "/login",
    label: "Tài khoản",
    icon: "account",
    matches: ["/reset-password"],
  },
  community: { to: "/chat", label: "Cộng đồng", icon: "community" },
  shifts: { to: "/shifts", label: "Đăng ký ca", icon: "calendar", end: true },
  orders: { to: "/orders", label: "Đơn hàng", icon: "orders" },
  payroll: {
    to: "/shifts#bang-cong",
    label: "Theo dõi bảng công",
    icon: "payroll",
  },
  admin: { to: "/admin", label: "Tổng quan", icon: "home", end: true },
  adminOrders: {
    to: "/admin/orders",
    label: "Đơn hàng",
    icon: "orders",
    matches: ["/orders"],
  },
  revenue: { to: "/admin/revenue", label: "Doanh thu", icon: "revenue" },
  adminMenu: { to: "/admin/menu", label: "Sản phẩm", icon: "menu" },
  staff: { to: "/admin/staff", label: "Nhân viên", icon: "staff" },
  accounts: { to: "/admin/accounts", label: "Tài khoản", icon: "account" },
  analytics: { to: "/admin/analytics", label: "Lượt truy cập", icon: "analytics" },
  health: { to: "/admin/health", label: "Sức khỏe web", icon: "health" },
  seo: { to: "/admin/seo", label: "SEO", icon: "seo" },
};

const NAVIGATION_GROUPS = {
  public: {
    "Khám phá": ["home", "menu", "shop", "visit"],
    "Về Mộc": ["blog", "story", "space"],
    "Tài khoản": ["login"],
  },
  customer: {
    "Khám phá": ["home", "menu", "shop", "visit"],
    "Cộng đồng": ["community"],
    "Về Mộc": ["blog", "story", "space"],
  },
  staff: {
    "Đăng ký": ["shifts"],
    "Theo dõi": ["payroll"],
    "Công việc": ["orders"],
    "Cộng đồng": ["community"],
    "Website": ["home", "menu"],
  },
  admin: {
    "Điều hành": [
      "admin",
      "adminOrders",
      ["shifts", { label: "Duyệt lịch ca", end: true }],
    ],
    "Theo dõi": ["revenue", "payroll", "analytics", "health"],
    "Quản trị": ["adminMenu", "staff", "accounts", "seo"],
    "Website": [["home", { label: "Xem website", icon: "visit" }]],
  },
};

function getNavigationLinks(role) {
  const seenPaths = new Set();
  return Object.entries(NAVIGATION_GROUPS[role]).flatMap(([group, entries]) =>
    entries.flatMap((entry) => {
      const [key, overrides] = Array.isArray(entry) ? entry : [entry, {}];
      const link = { ...NAV_LINKS[key], ...overrides, group };
      if (seenPaths.has(link.to)) return [];
      seenPaths.add(link.to);
      return [link];
    }),
  );
}

const ICON_PATHS = {
  home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v11h14V9M9 20v-6h6v6" /></>,
  menu: <><path d="M4 5h16M4 12h16M4 19h16" /><circle cx="7" cy="5" r="1" /><circle cx="7" cy="12" r="1" /><circle cx="7" cy="19" r="1" /></>,
  shop: <><path d="M4 8h16l-1 12H5L4 8Z" /><path d="M9 8a3 3 0 0 1 6 0" /><path d="M8 12v1m8-1v1" /></>,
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

function isCurrentLink(link, pathname, hash) {
  const [linkPath, linkHash] = link.to.split("#");
  if (linkHash) return pathname === linkPath && hash === `#${linkHash}`;
  if (link.end) return pathname === linkPath && !hash;
  if (link.matches?.includes(pathname)) return true;
  return pathname === linkPath || pathname.startsWith(`${linkPath}/`);
}

function closeOtherPageNavGroups(event) {
  const currentGroup = event.currentTarget;
  if (!currentGroup.open) return;

  Array.from(currentGroup.parentElement?.children ?? [])
    .filter(
      (group) =>
        group !== currentGroup &&
        group.matches("details.page-nav-group[open]"),
    )
    .forEach((group) => {
      group.open = false;
    });
}

function PageNavLink({ link, pathname, hash, onNavigate }) {
  return (
    <NavLink
      className={() => `page-nav-link${isCurrentLink(link, pathname, hash) ? " active" : ""}`}
      to={link.to}
      end={link.end}
      aria-current={isCurrentLink(link, pathname, hash) ? "page" : undefined}
      onClick={onNavigate}
    >
      <PageNavIcon name={link.icon} />
      <span>{link.label}</span>
    </NavLink>
  );
}

function PageNavGroups({
  links,
  pathname,
  hash,
  onNavigate,
  className = "",
  isSidebarLayout = false,
}) {
  const groups = links.reduce((result, link) => {
    const title = link.group || "Khác";
    const group = result.find((item) => item.title === title);
    if (group) group.links.push(link);
    else result.push({ title, links: [link] });
    return result;
  }, []);

  return groups.map((group) => {
    const isCurrent = group.links.some((link) => isCurrentLink(link, pathname, hash));
    return (
      <details
        className={`page-nav-group${isSidebarLayout ? " is-sidebar-group" : ""} ${className}`}
        key={group.title}
        onToggle={closeOtherPageNavGroups}
      >
        <summary className={`page-nav-group-toggle${isCurrent ? " is-current-context" : ""}`}>
          <span>{group.title}</span>
          <span className="page-nav-group-chevron" aria-hidden="true">⌄</span>
        </summary>
        <nav className="page-nav-group-menu" aria-label={group.title}>
          {group.links.map((link) => (
            <PageNavLink
              key={link.to}
              link={link}
              pathname={pathname}
              hash={hash}
              onNavigate={onNavigate}
            />
          ))}
        </nav>
      </details>
    );
  });
}

export default function PageNavigation({ isMobileMenuOpen, setIsMobileMenuOpen }) {
  const { pathname, hash } = useLocation();
  const { user } = useAuth();
  const isSidebarLayout = user?.role === "staff" || user?.role === "admin";
  const mobileNavigationRef = useRef(null);
  const desktopNavigationRef = useRef(null);

  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [pathname, setIsMobileMenuOpen]);

  useEffect(() => {
    document.body.classList.toggle("page-navigation-more-open", isMobileMenuOpen);
    return () => document.body.classList.remove("page-navigation-more-open");
  }, [isMobileMenuOpen]);

  useEffect(() => {
    if (!isMobileMenuOpen) return undefined;

    const closeOnOutsideClick = (event) => {
      const target = event.target;
      const clickedMenuButton =
        target instanceof Element && target.closest(".mobile-menu-toggle");
      if (!mobileNavigationRef.current?.contains(target) && !clickedMenuButton) {
        setIsMobileMenuOpen(false);
      }
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setIsMobileMenuOpen(false);
    };
    document.addEventListener("click", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("click", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isMobileMenuOpen, setIsMobileMenuOpen]);

  const navigationRole =
    user?.role === "admin"
      ? "admin"
      : user?.role === "staff"
        ? "staff"
        : user
          ? "customer"
          : "public";
  const allLinks = getNavigationLinks(navigationRole);
  const closeDesktopGroups = () => {
    desktopNavigationRef.current
      ?.querySelectorAll("details[open]")
      .forEach((group) => {
        group.open = false;
      });
  };
  const closeMobileGroups = () => {
    mobileNavigationRef.current
      ?.querySelectorAll("details[open]")
      .forEach((group) => {
        group.open = false;
      });
    setIsMobileMenuOpen(false);
  };

  return (
    <>
      <nav
        className={`page-navigation-desktop${user?.role === "staff" ? " is-staff-layout" : user?.role === "admin" ? " is-admin-layout" : ""}`}
        aria-label="Điều hướng trang"
      >
        <div className="page-navigation-desktop-inner" ref={desktopNavigationRef}>
          {isSidebarLayout && (
            <div className="page-nav-role-heading">
              <span>{user.role === "admin" ? "KHÔNG GIAN QUẢN LÝ" : "KHÔNG GIAN NHÂN VIÊN"}</span>
              <strong>{user.role === "admin" ? "Điều hành Mộc" : "Ca làm của tôi"}</strong>
            </div>
          )}
          <PageNavGroups
            links={allLinks}
            pathname={pathname}
            hash={hash}
            onNavigate={isSidebarLayout ? undefined : closeDesktopGroups}
            isSidebarLayout={isSidebarLayout}
          />
        </div>
      </nav>
      <div className="page-navigation-mobile" ref={mobileNavigationRef}>
        <nav
          className="page-navigation-more"
          id="mobile-page-navigation-more"
          aria-label="Menu điều hướng"
          data-role={user?.role ?? "customer"}
          hidden={!isMobileMenuOpen}
        >
          <PageNavGroups
            links={allLinks}
            pathname={pathname}
            hash={hash}
            className="is-mobile-group"
            onNavigate={closeMobileGroups}
          />
        </nav>
      </div>
    </>
  );
}
