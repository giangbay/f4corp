import { isShopCategory } from "../data/menuCategories.js";

export function slugifyMenuName(name) {
  return name
    .toLowerCase()
    .replaceAll("đ", "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function getMenuItemPath(item) {
  const catalogPath = isShopCategory(item.category) ? "/shop" : "/menu";
  return `${catalogPath}/${slugifyMenuName(item.name)}-${item.id}`;
}
