import { useEffect } from "react";
import { useLocation } from "react-router-dom";

export default function ScrollToLocation() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    const scrollContainer = document.querySelector(".app-main");
    if (!scrollContainer) return;

    if (!hash) {
      scrollContainer.scrollTo({ top: 0 });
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
        behavior: "smooth",
      });
    });
  }, [pathname, hash]);

  return null;
}
