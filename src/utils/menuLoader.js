import { menuApi } from '../services/apiService';
import { getFullImageUrl, getSelectedRestaurantId } from '../config/api';

const FALLBACK_DISH_IMAGE = '/assets/images/dishes/masala_dosa.png';

const normalizeCatKey = (name = '') =>
  name.trim().toLowerCase().replace(/\s+/g, ' ').replace(/varities/g, 'varieties');

/**
 * Fetches categories and menu items from MatrieD_backend, deduplicates repeated
 * categories and repeated items, and normalizes them for DineIn, TakeAway, and Delivery.
 */
export async function loadBackendMenu(restaurantId) {
  const rid = Number(restaurantId || getSelectedRestaurantId());
  const [rawCategories, rawItems] = await Promise.all([
    menuApi.getCategories(rid),
    menuApi.getItems(rid),
  ]);

  const catList = Array.isArray(rawCategories) ? rawCategories : [];

  // Group duplicate categories (e.g. "Soups", "Evening Snacks", "Dosa Varieties / Varities")
  const catGroupMap = new Map();
  const catIdToGroupKey = new Map();
  const catNameById = new Map();

  catList.forEach((c) => {
    const idStr = String(c.id);
    const key = normalizeCatKey(c.name);
    catIdToGroupKey.set(idStr, key);
    catNameById.set(idStr, c.name);

    if (!catGroupMap.has(key)) {
      catGroupMap.set(key, {
        id: key,
        name: c.name.trim(),
        ids: [idStr],
        image: getFullImageUrl(c.image_url) || '',
      });
    } else {
      const existing = catGroupMap.get(key);
      existing.ids.push(idStr);
      if (!existing.image && c.image_url) {
        existing.image = getFullImageUrl(c.image_url) || '';
      }
    }
  });

  // Deduplicate menu items by normalized name (prefer available + valid image)
  const itemByKey = new Map();
  (Array.isArray(rawItems) ? rawItems : []).forEach((it) => {
    const rawCatId = String(it.category_id);
    const groupKey = catIdToGroupKey.get(rawCatId) || rawCatId;
    const group = catGroupMap.get(groupKey);
    const catName = group?.name || catNameById.get(rawCatId) || 'Menu';
    const imgUrl = getFullImageUrl(it.image_url) || '';

    const formatted = {
      id: Number(it.id),
      name: it.name,
      tamilName: it.name,
      category: groupKey,
      rawCategoryId: rawCatId,
      categoryName: catName,
      price: Number(it.price) || 0,
      description: it.description || '',
      tamilDesc: it.description || '',
      image: imgUrl || FALLBACK_DISH_IMAGE,
      hasCustomImage: Boolean(imgUrl),
      available: it.is_available !== false,
      isVeg: it.is_veg !== false,
      food_type: it.food_type || (it.is_veg === false ? 'NON_VEG' : 'VEG'),
      serves: '1',
    };

    const itemKey = (it.name || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const prev = itemByKey.get(itemKey);
    if (!prev) {
      itemByKey.set(itemKey, formatted);
    } else if ((!prev.hasCustomImage && formatted.hasCustomImage) || (!prev.available && formatted.available)) {
      itemByKey.set(itemKey, formatted);
    }
  });

  const items = Array.from(itemByKey.values());

  // Pick a representative dish image for each deduplicated category
  const catImageByGroup = new Map();
  items.forEach((item) => {
    if (!catImageByGroup.has(item.category) && item.hasCustomImage) {
      catImageByGroup.set(item.category, item.image);
    }
  });

  // Keep only non-empty categories and exclude redundant "All Items" / "All Menu" DB categories
  const activeGroupKeys = new Set(items.map((it) => it.category));
  const categories = [
    { id: 'all', name: 'All Menu', iconType: 'pot' },
    ...Array.from(catGroupMap.values())
      .filter((g) => activeGroupKeys.has(g.id) && g.id !== 'all items' && g.id !== 'all menu')
      .map((g) => ({
        id: g.id,
        name: g.name,
        ids: g.ids,
        image: g.image || catImageByGroup.get(g.id) || FALLBACK_DISH_IMAGE,
      })),
  ];

  return { categories, items };
}
