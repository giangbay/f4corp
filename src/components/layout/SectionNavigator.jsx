import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";

export default function SectionNavigator() {
  const [sections, setSections] = useState([]);
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef(null);
  const { pathname, search, hash } = useLocation();

  function getScrollBehavior() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "auto"
      : "smooth";
  }

  useEffect(() => {
    setIsOpen(false);
    const main = document.querySelector(".app-main");
    if (!main) {
      setSections([]);
      return undefined;
    }
    main.classList.toggle("is-home-page", pathname === "/");

    const updateSections = () => {
      const sectionItems = Array.from(main.querySelectorAll("section[id]"))
        .map((section) => ({
          id: section.id,
          label:
            section.dataset.sectionLabel ||
            section.querySelector("h1, h2, h3")?.textContent?.trim() ||
            section.id,
        }))
        .filter((section) => section.id);
      main.classList.toggle("has-multi-section-page", sectionItems.length >= 3);
      setSections((existing) =>
        existing.length === sectionItems.length &&
        existing.every(
          (section, index) =>
            section.id === sectionItems[index].id &&
            section.label === sectionItems[index].label,
        )
          ? existing
          : sectionItems,
      );
    };
    updateSections();
    const observer = new MutationObserver(updateSections);
    observer.observe(main, {
      attributes: true,
      attributeFilter: ["data-section-label", "id"],
      childList: true,
      subtree: true,
    });

    return () => observer.disconnect();
  }, [pathname, search, hash]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const closeOnOutsideClick = (event) => {
      if (!menuRef.current?.contains(event.target)) setIsOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("click", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("click", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isOpen]);

  if (sections.length < 3) return null;

  return (
    <div className="section-navigator" ref={menuRef}>
      <button
        className="section-menu-toggle"
        type="button"
        aria-label="Mục lục trang"
        aria-expanded={isOpen}
        aria-controls="page-section-menu"
        onClick={() => setIsOpen((open) => !open)}
      >
        <i className="bi bi-list-nested" aria-hidden="true" />
        <span>Mục lục</span>
      </button>
      <nav
        className="section-menu-panel"
        id="page-section-menu"
        aria-label="Đi đến một phần trên trang"
        hidden={!isOpen}
      >
        <strong className="section-menu-title">Các phần trên trang</strong>
        <button
          className="section-menu-link section-menu-top"
          type="button"
          onClick={() => {
            document.querySelector(".app-main")?.scrollTo({
              top: 0,
              behavior: getScrollBehavior(),
            });
            setIsOpen(false);
          }}
        >
          <span className="section-menu-index" aria-hidden="true">↑</span>
          <span className="section-menu-copy">
            <span>Cuộn lên đầu trang</span>
            <small>Đầu trang</small>
          </span>
          <span className="section-menu-arrow" aria-hidden="true">↑</span>
        </button>
        {sections.map((section, index) => (
          <button
            className="section-menu-link"
            key={section.id}
            type="button"
            onClick={() => {
              const target = document.getElementById(section.id);
              const main = document.querySelector(".app-main");
              if (!target || !main) return;
              const targetBounds = target.getBoundingClientRect();
              const mainBounds = main.getBoundingClientRect();
              main.scrollTo({
                top: main.scrollTop + targetBounds.top - mainBounds.top - 12,
                behavior: getScrollBehavior(),
              });
              setIsOpen(false);
            }}
          >
            <span className="section-menu-index">{String(index + 1).padStart(2, "0")}</span>
            <span className="section-menu-copy">
              <span>{section.label}</span>
              <small>#{section.id}</small>
            </span>
            <span className="section-menu-arrow" aria-hidden="true">↗</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
