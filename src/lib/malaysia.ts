import type { InventoryItem, MenuItem, RecipeIngredient, UnitType } from '../types';

export const MALAYSIA_CITIES = [
  'Shah Alam',
  'Kuala Lumpur',
  'Petaling Jaya',
  'Bangi',
  'Kajang',
  'Putrajaya',
  'Johor Bahru',
  'George Town',
  'Ipoh',
  'Melaka',
  'Seremban',
  'Kuantan',
  'Kota Bharu',
  'Kuala Terengganu',
  'Alor Setar',
  'Kuching',
  'Kota Kinabalu',
];

export const HERO_IMAGE_URL = '/images/hero_nasi_lemak.jpg';

export const MENU_IMAGES = {
  nasiLemak: '/images/menu_nasi_lemak.jpg',
  nasiAyam: '/images/menu_nasi_ayam.jpg',
  karipap: '/images/menu_karipap.jpg',
};

export function formatRM(value: number): string {
  const abs = Math.abs(value).toFixed(2);
  return value < 0 ? `-RM ${abs}` : `RM ${abs}`;
}

export function todayISO(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }).format(new Date());
}

export function offsetDateISO(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }).format(d);
}

export function formatShortDate(dateStr: string, lang: 'ms' | 'en' = 'en'): string {
  if (!dateStr) return '—';
  const [y, m, d] = dateStr.split('-');
  if (!y || !m || !d) return dateStr;
  const months =
    lang === 'en'
      ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
      : ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogo', 'Sep', 'Okt', 'Nov', 'Dis'];
  const monthIdx = Math.max(0, Math.min(11, Number(m) - 1));
  return `${Number(d)} ${months[monthIdx]}`;
}

export function daysUntil(dateStr?: string): number | null {
  if (!dateStr) return null;
  const target = new Date(`${dateStr}T00:00:00+08:00`);
  const now = new Date(`${todayISO()}T00:00:00+08:00`);
  return Math.round((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

export function calcMarginPct(sellingPrice: number, costPerServing: number): number {
  if (sellingPrice <= 0) return 0;
  return ((sellingPrice - costPerServing) / sellingPrice) * 100;
}

const UNIT_CONVERSION_FACTORS: Partial<Record<UnitType, Partial<Record<UnitType, number>>>> = {
  g: { kg: 0.001 },
  kg: { g: 1000 },
  ml: { liter: 0.001 },
  liter: { ml: 1000 },
};

/**
 * Returns the multiplier to convert a quantity from `fromUnit` to `toUnit`,
 * or `null` if the two units are incompatible (e.g. kg vs liter, g vs biji).
 */
export function getUnitConversionFactor(fromUnit: UnitType, toUnit: UnitType): number | null {
  if (fromUnit === toUnit) return 1;
  const factor = UNIT_CONVERSION_FACTORS[fromUnit]?.[toUnit];
  return typeof factor === 'number' ? factor : null;
}

export function areUnitsCompatible(fromUnit: UnitType, toUnit: UnitType): boolean {
  return getUnitConversionFactor(fromUnit, toUnit) !== null;
}

export function convertUnitQty(qty: number, fromUnit: UnitType, toUnit: UnitType): number | null {
  const safeQty = Number.isFinite(qty) ? qty : 0;
  const factor = getUnitConversionFactor(fromUnit, toUnit);
  if (factor === null) return null;
  return Number((safeQty * factor).toPrecision(12));
}

export function getCompatibleUnits(baseUnit: UnitType): UnitType[] {
  if (baseUnit === 'kg' || baseUnit === 'g') return ['kg', 'g'];
  if (baseUnit === 'liter' || baseUnit === 'ml') return ['liter', 'ml'];
  return [baseUnit];
}

export interface IngredientLineCostResult {
  cost: number;
  effectiveQty: number;
  priceUnit: UnitType;
  converted: boolean;
  incompatible: boolean;
}

/**
 * Calculates the true RM cost of a recipe ingredient line.
 * When `priceUnit` is provided (from a linked inventory item), `qty` in `recipeUnit`
 * is converted into `priceUnit` before multiplying by `unitPrice`.
 */
export function calcIngredientLineCost(
  qty: number,
  recipeUnit: UnitType,
  unitPrice: number,
  priceUnit?: UnitType,
): IngredientLineCostResult {
  const safeQty = Math.max(0, Number(qty) || 0);
  const safePrice = Math.max(0, Number(unitPrice) || 0);
  const targetUnit = priceUnit || recipeUnit;

  const convertedQty = convertUnitQty(safeQty, recipeUnit, targetUnit);
  if (convertedQty === null) {
    return {
      cost: 0,
      effectiveQty: 0,
      priceUnit: targetUnit,
      converted: false,
      incompatible: true,
    };
  }

  return {
    cost: convertedQty * safePrice,
    effectiveQty: convertedQty,
    priceUnit: targetUnit,
    converted: recipeUnit !== targetUnit,
    incompatible: false,
  };
}

export function calcMenuBatchCost(
  ingredients: RecipeIngredient[],
  inventory: InventoryItem[],
): {
  totalBatchCost: number;
  incompatibleCount: number;
} {
  let totalBatchCost = 0;
  let incompatibleCount = 0;
  for (const ing of ingredients) {
    const linked = ing.inventoryItemId
      ? inventory.find((it) => it.id === ing.inventoryItemId)
      : undefined;
    const res = calcIngredientLineCost(ing.qty, ing.unit, ing.unitPrice, linked?.unit);
    if (res.incompatible) {
      incompatibleCount += 1;
    } else {
      totalBatchCost += res.cost;
    }
  }
  return { totalBatchCost, incompatibleCount };
}

export function buildWhatsappRestockMessage(
  shopName: string,
  items: InventoryItem[],
  lang: 'ms' | 'en' = 'en',
): string {
  const lowItems = items.filter((it) => it.stockQty <= it.reorderLevel);
  const targets = lowItems.length > 0 ? lowItems : items.slice(0, 5);
  const lines = targets.map((it) => {
    const orderQty = Math.max(Math.ceil(it.reorderLevel * 2 - it.stockQty), 1);
    return lang === 'en'
      ? `- ${it.name}: ${orderQty} ${it.unit} (current balance ${it.stockQty} ${it.unit})`
      : `- ${it.name}: ${orderQty} ${it.unit} (baki semasa ${it.stockQty} ${it.unit})`;
  });
  if (lang === 'en') {
    return [
      `Hello & good day,`,
      `I'm ordering on behalf of ${shopName}. Please prepare the following kitchen ingredients for this week:`,
      ``,
      ...lines,
      ``,
      `Could you share the latest wholesale price and delivery time? Thank you!`,
    ].join('\n');
  }
  return [
    `Assalamualaikum & salam sejahtera,`,
    `Saya daripada ${shopName}. Mohon tempahan bahan mentah berikut untuk stok dapur minggu ini:`,
    ``,
    ...lines,
    ``,
    `Boleh maklumkan harga borong terkini & masa penghantaran? Terima kasih!`,
  ].join('\n');
}

export function summarizeMenusForAi(menus: MenuItem[], lang: 'ms' | 'en' = 'en'): string {
  if (menus.length === 0) {
    return lang === 'en' ? 'No menus registered yet.' : 'Belum ada menu didaftarkan.';
  }
  return menus
    .map((m) => {
      const profit = m.sellingPrice - m.costPerServing;
      const margin = calcMarginPct(m.sellingPrice, m.costPerServing);
      return lang === 'en'
        ? `${m.name}: sell RM${m.sellingPrice.toFixed(2)}, cost RM${m.costPerServing.toFixed(2)}, profit RM${profit.toFixed(2)} (${margin.toFixed(0)}%), batch yield ${m.yieldServings} servings`
        : `${m.name}: jual RM${m.sellingPrice.toFixed(2)}, kos RM${m.costPerServing.toFixed(2)}, untung RM${profit.toFixed(2)} (${margin.toFixed(0)}%), hasil ${m.yieldServings} unit/periuk`;
    })
    .join('\n');
}

export function summarizeStockForAi(items: InventoryItem[], lang: 'ms' | 'en' = 'en'): string {
  if (items.length === 0) {
    return lang === 'en' ? 'No kitchen stock recorded yet.' : 'Belum ada stok direkodkan.';
  }
  return items
    .map((it) => {
      const exp = daysUntil(it.expiryDate);
      const lowTag =
        it.stockQty <= it.reorderLevel
          ? lang === 'en'
            ? ' [LOW STOCK]'
            : ' [STOK RENDAH]'
          : '';
      const expTag =
        exp !== null && exp <= 4
          ? lang === 'en'
            ? ` [EXPIRING ${exp <= 0 ? 'TODAY/PAST' : `IN ${exp} DAYS`}]`
            : ` [LUPUT ${exp <= 0 ? 'HARI INI/LEPAS' : `${exp} HARI`}]`
          : '';
      const supplierParts: string[] = [];
      if (it.supplierName?.trim()) supplierParts.push(it.supplierName.trim());
      if (it.supplierPhone?.trim()) supplierParts.push(it.supplierPhone.trim());
      const supplierInfo =
        supplierParts.length > 0
          ? lang === 'en'
            ? `, supplier: ${supplierParts.join(' ')}`
            : `, pembekal: ${supplierParts.join(' ')}`
          : '';
      return lang === 'en'
        ? `${it.name}: ${it.stockQty} ${it.unit} (reorder at ${it.reorderLevel} ${it.unit}, price RM${it.unitPrice.toFixed(2)}/${it.unit}${supplierInfo})${lowTag}${expTag}`
        : `${it.name}: ${it.stockQty} ${it.unit} (paras pesan semula ${it.reorderLevel} ${it.unit}, harga RM${it.unitPrice.toFixed(2)}/${it.unit}${supplierInfo})${lowTag}${expTag}`;
    })
    .join('\n');
}

export function sanitizeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below for restricted iframes / mobile webviews
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
