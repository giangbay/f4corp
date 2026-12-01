import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { fetchApi } from "./api.js";
import PageNavigation from "./components/PageNavigation.jsx";
import SectionNavigator from "./components/SectionNavigator.jsx";
import ScrollProgress from "./components/ScrollProgress.jsx";
import ScrollToLocation from "./components/ScrollToLocation.jsx";
import SiteFooter from "./components/SiteFooter.jsx";
import SiteHeader from "./components/SiteHeader.jsx";
import { OrderProvider } from "./context/OrderContext.jsx";
import AppRoutes from "./routes/AppRoutes.jsx";

export default function App() {
  return (
    <OrderProvider>
      <div className="app-shell">
        <PageViewTracker />
        <ScrollProgress />
        <ScrollToLocation />
        <SiteHeader />
        <PageNavigation />
        <main className="app-main">
          <AppRoutes />
          <SiteFooter />
        </main>
        <SectionNavigator />
      </div>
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