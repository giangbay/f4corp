import { useEffect } from "react";

export default function ScrollProgress() {
  useEffect(() => {
    const scrollContainer = document.querySelector(".app-main");
    if (!scrollContainer) return undefined;

    const updateProgress = () => {
      const scrollableHeight =
        scrollContainer.scrollHeight - scrollContainer.clientHeight;
      const progress =
        scrollableHeight > 0
          ? scrollContainer.scrollTop / scrollableHeight
          : 0;
      document.documentElement.style.setProperty(
        "--scroll-progress",
        String(progress),
      );
    };

    scrollContainer.addEventListener("scroll", updateProgress, { passive: true });
    window.addEventListener("resize", updateProgress);
    updateProgress();
    return () => {
      scrollContainer.removeEventListener("scroll", updateProgress);
      window.removeEventListener("resize", updateProgress);
    };
  }, []);

  return <div className="scroll-progress" aria-hidden="true" />;
}
