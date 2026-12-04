import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { fetchApi } from "./services/api.js";
import PageNavigation from "./components/layout/PageNavigation.jsx";
import SectionNavigator from "./components/layout/SectionNavigator.jsx";
import ScrollProgress from "./components/layout/ScrollProgress.jsx";
import ScrollToLocation from "./components/layout/ScrollToLocation.jsx";
import SiteFooter from "./components/layout/SiteFooter.jsx";
import SiteHeader from "./components/layout/SiteHeader.jsx";
import { useAuth } from "./context/AuthContext.jsx";
import { OrderProvider } from "./context/OrderContext.jsx";
import { ShiftNotificationProvider } from "./context/ShiftNotificationContext.jsx";
import AppRoutes from "./routes/AppRoutes.jsx";

export default function App() {
  const { user } = useAuth();
  const layoutRole = user?.role ?? "customer";
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  return (
    <OrderProvider>
      <ShiftNotificationProvider user={user}>
        <div className={`app-shell app-shell-role-${layoutRole}`}>
          <PageViewTracker />
          <ScrollProgress />
          <ScrollToLocation />
          <SiteHeader
            isMobileMenuOpen={isMobileMenuOpen}
            onMobileMenuToggle={() => setIsMobileMenuOpen((open) => !open)}
          />
          <div className={`app-content-layout app-content-layout-${layoutRole}`}>
            <PageNavigation
              isMobileMenuOpen={isMobileMenuOpen}
              setIsMobileMenuOpen={setIsMobileMenuOpen}
            />
            <main className="app-main">
              <AppRoutes />
              <SiteFooter />
            </main>
          </div>
          <SectionNavigator />
        </div>
      </ShiftNotificationProvider>
    </OrderProvider>
  );
}

function PageViewTracker() {
  const { pathname } = useLocation();
  const lastPath = useRef("");

  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    if (/^\/(admin|login|reset-password|chat|shifts|orders|payroll)(\/|$)/.test(pathname)) {
      return;
    }

    fetchApi("/analytics/page-view", {
      method: "POST",
      body: JSON.stringify({ path: pathname }),
    }).catch((error) => {
      console.error("Could not record the page view.", error);
    });
  }, [pathname]);

  return null;
}