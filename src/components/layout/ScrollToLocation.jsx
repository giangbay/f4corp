import { useEffect } from "react";
import { useLocation } from "react-router-dom";

export default function ScrollToLocation() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    const scrollContainer = document.querySelector(".app-main");
    if (!scrollContainer) return;
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "auto"
      : "smooth";

    if (!hash) {
      scrollContainer.scrollTo({ top: 0, behavior });
      return;
    }

    requestAnimationFrame(() => {
      const target = document.getElementById(hash.slice(1));
      if (!target) return;
      const containerBounds = scrollContainer.getBoundingClientRect();
      const targetBounds = target.getBoundingClientRect();
      scrollContainer.scrollTo({
        top:
          scrollContainer.scrollTop +
          targetBounds.top -
          containerBounds.top -
          12,
        behavior,
      });
    });
  }, [pathname, hash]);

  return null;
}
