/**
 * menuMatching.js
 *
 * Phonetic, transliteration-aware menu item matcher + Veg/Non-Veg/Egg filter
 * for MaitreD Customer Web Assistant (shared by Vapi voice & chat).
 */

const TOKEN_SYNONYMS = {
  // Regional & Tamil/Tanglish translations -> Canonical DB names
  kozhi: 'chicken',
  koli: 'chicken',
  kodi: 'chicken',
  chikken: 'chicken',
  chiken: 'chicken',
  aatu: 'mutton',
  aattu: 'mutton',
  meen: 'fish',
  eral: 'prawn',
  iraal: 'prawn',
  jhinga: 'prawn',
  prawns: 'prawn',
  muttai: 'egg',
  mutta: 'egg',
  eggs: 'egg',
  thayir: 'curd',
  thair: 'curd',
  kaapi: 'coffee',
  kapi: 'coffee',
  kaafi: 'coffee',
  cofee: 'coffee',
  coffe: 'coffee',
  milagu: 'pepper',
  chai: 'tea',

  // South Indian & phonetic variants
  idli: 'idly',
  idlee: 'idly',
  iddli: 'idly',
  iddly: 'idly',
  idili: 'idly',
  iddali: 'idly',
  dosai: 'dosa',
  thosai: 'dosa',
  dhosa: 'dosa',
  thosa: 'dosa',
  dosaa: 'dosa',
  vadai: 'vada',
  wada: 'vada',
  vadda: 'vada',
  wadai: 'vada',
  medu: 'medhu',
  medhu: 'medhu',
  sambhar: 'sambar',
  sambaar: 'sambar',
  saambar: 'sambar',
  biriyani: 'biryani',
  briyani: 'biryani',
  parota: 'parotta',
  porotta: 'parotta',
  paratha: 'parotta',
  panner: 'paneer',
  panir: 'paneer',
  masal: 'masala',
  masaala: 'masala',
  manchuria: 'manchurian',
  uthappam: 'uttapam',
  uthapam: 'uttapam',
  oothappam: 'uttapam',
  pongle: 'pongal',
  pongel: 'pongal',
  rawa: 'rava',
  ravaa: 'rava',
  gobi: 'gobi',
  cauliflower: 'gobi',
};

const NON_VEG_PROTEIN_TOKENS = new Set([
  'chicken', 'mutton', 'fish', 'prawn', 'egg', 'seafood', 'crab', 'beef', 'pork', 'keema', 'lamb',
]);

const FILLER_WORDS = new Set([
  'a', 'an', 'the', 'of', 'for', 'and', 'with', 'in', 'to', 'on', 'or',
  'some', 'one', 'two', 'three', 'four', 'five', 'six', 'plate', 'plates',
  'piece', 'pieces', 'nos', 'cup', 'cups', 'portion', 'portions',
  'please', 'pls', 'add', 'order', 'want', 'give', 'me', 'my', 'cart',
  'kudunga', 'venum', 'sapadu',
]);

const NUMBER_WORDS = {
  one: 1, oru: 1, onnu: 1,
  two: 2, rendu: 2, irandu: 2,
  three: 3, moonu: 3, moondru: 3,
  four: 4, naalu: 4,
  five: 5, anju: 5,
  six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
};

const KNOWN_NUMBERED_DISHES = new Set(['65', '77', '99']);

export function normalizeText(raw = '') {
  return String(raw)
    .toLowerCase()
    .replace(/['"`]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenizeDish(raw = '') {
  const norm = normalizeText(raw);
  if (!norm) return [];
  return norm
    .split(' ')
    .filter((t) => t.length > 0 && !FILLER_WORDS.has(t))
    .map((t) => {
      let w = TOKEN_SYNONYMS[t] || t;
      if (w.length > 4 && w.endsWith('s') && !w.endsWith('ss') && w !== 'noodles' && w !== 'chips') {
        w = w.slice(0, -1);
      }
      return TOKEN_SYNONYMS[w] || w;
    });
}

export function isEggItem(item) {
  const name = (item?.name || '').toLowerCase();
  const ft = (item?.food_type || '').toUpperCase();
  return ft === 'EGG' || /\begg\b/.test(name) || name.includes('omelette');
}

export function isNonVegItem(item) {
  const ft = (item?.food_type || '').toUpperCase();
  if (ft === 'NON_VEG' || ft === 'NON-VEG') return true;
  if (item?.isVeg === false && !isEggItem(item)) return true;
  const toks = tokenizeDish(item?.name || '');
  return toks.some((t) => NON_VEG_PROTEIN_TOKENS.has(t) && t !== 'egg');
}

export function isVegItem(item) {
  return !isNonVegItem(item) && !isEggItem(item);
}

export function filterItemsByFoodType(items = [], foodType = '') {
  const ft = String(foodType || '').toUpperCase().trim();
  if (!ft || ft === 'ALL' || ft === 'BOTH') return items;
  if (ft === 'VEG' || ft === 'VEGETARIAN' || ft === 'PURE_VEG') {
    return items.filter(isVegItem);
  }
  if (ft === 'EGG') {
    return items.filter(isEggItem);
  }
  if (ft === 'NON_VEG' || ft === 'NON-VEG' || ft === 'NONVEG' || ft === 'NON_VEGETARIAN') {
    return items.filter((it) => isNonVegItem(it) || isEggItem(it));
  }
  return items;
}

function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
  }
  return dp[m][n];
}

function scoreMatch(queryTokens, itemName) {
  const itemTokens = tokenizeDish(itemName);
  if (queryTokens.length === 0 || itemTokens.length === 0) return 0;

  // Protein compatibility guard: never match chicken onto paneer/veg biryani
  const qProteins = queryTokens.filter((t) => NON_VEG_PROTEIN_TOKENS.has(t));
  const iProteins = new Set(itemTokens.filter((t) => NON_VEG_PROTEIN_TOKENS.has(t)));
  if (qProteins.length > 0 && !qProteins.some((p) => iProteins.has(p))) {
    return 0;
  }
  const qVegMarkers = queryTokens.filter((t) => ['veg', 'vegetarian', 'paneer', 'mushroom', 'gobi'].includes(t));
  if (qVegMarkers.length > 0 && qProteins.length === 0 && iProteins.size > 0) {
    return 0;
  }

  const qJoin = queryTokens.join(' ');
  const iJoin = itemTokens.join(' ');
  if (qJoin === iJoin) return 100;

  // Exact subset match (e.g. "Filter Coffee" vs "Coffee")
  let matchedCount = 0;
  let fuzzyBonus = 0;

  for (const qt of queryTokens) {
    if (itemTokens.includes(qt)) {
      matchedCount++;
    } else {
      let bestSim = 0;
      for (const it of itemTokens) {
        if (it.startsWith(qt) || qt.startsWith(it)) {
          bestSim = Math.max(bestSim, 0.85);
        } else if (qt.length >= 4 && it.length >= 4) {
          const dist = levenshtein(qt, it);
          const maxLen = Math.max(qt.length, it.length);
          const sim = 1 - dist / maxLen;
          if (sim >= 0.72) bestSim = Math.max(bestSim, sim);
        }
      }
      if (bestSim > 0) {
        matchedCount += bestSim;
        fuzzyBonus += bestSim * 10;
      }
    }
  }

  const queryCoverage = matchedCount / queryTokens.length;
  const itemCoverage = matchedCount / itemTokens.length;
  if (queryCoverage < 0.65) return 0;

  let score = queryCoverage * 65 + itemCoverage * 25 + fuzzyBonus;
  if (iJoin.startsWith(qJoin)) score += 10;
  return Math.min(99, score);
}

/**
 * Match spoken/typed dish query against live menu items.
 * Returns { status: 'exact' | 'fuzzy' | 'ambiguous' | 'none', item, candidates, score }
 */
export function matchMenuItem(query, menuItems = [], options = {}) {
  const pool = options.foodType ? filterItemsByFoodType(menuItems, options.foodType) : menuItems;
  const queryTokens = tokenizeDish(query);
  if (!queryTokens.length || !pool.length) {
    return { status: 'none', item: null, candidates: [], score: 0 };
  }

  const scored = pool
    .map((item) => ({ item, score: scoreMatch(queryTokens, item.name || '') }))
    .filter((x) => x.score >= 58)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) {
    return { status: 'none', item: null, candidates: [], score: 0 };
  }

  const top = scored[0];
  if (top.score >= 95) {
    return { status: 'exact', item: top.item, candidates: [top.item], score: top.score };
  }

  // Detect true ambiguity (e.g. "Chicken Rice" matching both "Chicken Fried Rice" and "Chicken Schezwan Rice")
  const closeContenders = scored.filter((s) => top.score - s.score <= 8 && s.score >= 65);
  if (closeContenders.length > 1) {
    return {
      status: 'ambiguous',
      item: null,
      candidates: closeContenders.slice(0, 4).map((c) => c.item),
      score: top.score,
    };
  }

  return { status: 'fuzzy', item: top.item, candidates: [top.item], score: top.score };
}

/**
 * Extract multiple compound dishes & quantities from one utterance
 * e.g. "two chicken biryanis and one gobi manchurian"
 */
export function extractDishesAndQuantities(text = '') {
  if (!text || typeof text !== 'string') return [];
  let cleaned = text.replace(/[\r\n]+/g, ' ').trim();
  for (const [word, num] of Object.entries(NUMBER_WORDS)) {
    cleaned = cleaned.replace(new RegExp(`\\b${word}\\b`, 'gi'), String(num));
  }

  const results = [];
  const parts = cleaned.split(/\s+and\s+|,\s*|;\s*|\.\s*/i);
  for (const rawPart of parts) {
    let p = rawPart
      .trim()
      .replace(/^(?:please\s+add|add|also\s+add|order|i\s+want|give\s+me)\s+/i, '')
      .replace(/\s+(?:to\s+(?:the\s+)?cart|in\s+(?:the\s+)?cart)[.?!]*$/i, '')
      .trim();
    if (!p || p.length < 2) continue;

    const m1 = p.match(/^(\d+)\s+(.+)$/);
    if (m1) {
      results.push({ name: m1[2].trim(), quantity: parseInt(m1[1], 10) });
      continue;
    }
    const m2 = p.match(/^(.+?)\s+(\d+)$/);
    if (m2 && !KNOWN_NUMBERED_DISHES.has(m2[2])) {
      results.push({ name: m2[1].trim(), quantity: parseInt(m2[2], 10) });
      continue;
    }
    results.push({ name: p, quantity: 1 });
  }
  return results;
}
