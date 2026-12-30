import type { InventoryItem, MenuItem } from '../types';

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

export function buildWhatsappRestockMessage(
  shopName: string,
  items: InventoryItem[],
  lang: 'ms' | 'en' = 'en',
): string {
  const lowItems = items.filter((it) => it.stockQty <= it.reorderLevel * 1.15);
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

export function summarizeMenusForAi(menus: MenuItem[]): string {
  if (menus.length === 0) return 'Belum ada menu didaftarkan.';
  return menus
    .map((m) => {
      const profit = m.sellingPrice - m.costPerServing;
      const margin = calcMarginPct(m.sellingPrice, m.costPerServing);
      return `${m.name}: jual RM${m.sellingPrice.toFixed(2)}, kos RM${m.costPerServing.toFixed(2)}, untung RM${profit.toFixed(2)} (${margin.toFixed(0)}%), hasil ${m.yieldServings} unit/periuk`;
    })
    .join('\n');
}

export function summarizeStockForAi(items: InventoryItem[]): string {
  if (items.length === 0) return 'Belum ada stok direkodkan.';
  return items
    .map((it) => {
      const exp = daysUntil(it.expiryDate);
      const lowTag = it.stockQty <= it.reorderLevel ? ' [STOK RENDAH]' : '';
      const expTag = exp !== null && exp <= 3 ? ` [LUPUT ${exp <= 0 ? 'HARI INI/LEPAS' : `${exp} HARI`}]` : '';
      return `${it.name}: ${it.stockQty} ${it.unit} (paras pesan semula ${it.reorderLevel} ${it.unit}, harga RM${it.unitPrice.toFixed(2)}/${it.unit})${lowTag}${expTag}`;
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
