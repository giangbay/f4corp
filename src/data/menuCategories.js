export const BEVERAGE_CATEGORIES = [
  { value: "juice", label: "Nước ép" },
  { value: "coffee", label: "Cà phê" },
  { value: "smoothie", label: "Sinh tố" },
  { value: "milk-tea", label: "Trà sữa" },
];

export const SHOP_CATEGORIES = [
  { value: "coffee-goods", label: "Cà phê hạt" },
  { value: "drinkware", label: "Ly & bình" },
  { value: "coffee-tools", label: "Dụng cụ pha" },
];

export const MENU_CATEGORIES = [...BEVERAGE_CATEGORIES, ...SHOP_CATEGORIES];

export function isShopCategory(value) {
  return SHOP_CATEGORIES.some((category) => category.value === value);
}

export function getMenuCategoryLabel(value) {
  return MENU_CATEGORIES.find((category) => category.value === value)?.label ?? "";
}
