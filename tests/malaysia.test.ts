import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  areUnitsCompatible,
  buildWhatsappRestockMessage,
  calcIngredientLineCost,
  calcMarginPct,
  calcMenuBatchCost,
  convertUnitQty,
  daysUntil,
  formatRM,
  formatShortDate,
  getCompatibleUnits,
  getUnitConversionFactor,
  offsetDateISO,
  sanitizeId,
  summarizeMenusForAi,
  summarizeStockForAi,
  todayISO,
} from '../src/lib/malaysia';
import type { InventoryItem, MenuItem, RecipeIngredient } from '../src/types';

function makeInventoryItem(overrides: Partial<InventoryItem> = {}): InventoryItem {
  return {
    id: 'inv_1',
    ownerId: 'uid_test',
    name: 'Santan',
    category: 'basah',
    unit: 'kg',
    stockQty: 2,
    reorderLevel: 3,
    unitPrice: 4.5,
    expiryDate: '',
    supplierName: '',
    supplierPhone: '',
    ...overrides,
  };
}

function makeMenuItem(overrides: Partial<MenuItem> = {}): MenuItem {
  return {
    id: 'menu_1',
    ownerId: 'uid_test',
    name: 'Nasi Lemak',
    category: 'nasi',
    sellingPrice: 6.0,
    yieldServings: 20,
    costPerServing: 2.5,
    ingredients: [],
    ...overrides,
  };
}

describe('Unit conversion helpers (Fasa 1)', () => {
  it('converts mass and volume units accurately', () => {
    assert.equal(getUnitConversionFactor('g', 'kg'), 0.001);
    assert.equal(getUnitConversionFactor('kg', 'g'), 1000);
    assert.equal(getUnitConversionFactor('ml', 'liter'), 0.001);
    assert.equal(getUnitConversionFactor('liter', 'ml'), 1000);
    assert.equal(getUnitConversionFactor('pek', 'pek'), 1);

    assert.equal(convertUnitQty(500, 'g', 'kg'), 0.5);
    assert.equal(convertUnitQty(1.25, 'kg', 'g'), 1250);
    assert.equal(convertUnitQty(250, 'ml', 'liter'), 0.25);
    assert.equal(convertUnitQty(2, 'liter', 'ml'), 2000);
  });

  it('rejects incompatible unit pairs', () => {
    assert.equal(areUnitsCompatible('kg', 'liter'), false);
    assert.equal(areUnitsCompatible('g', 'biji'), false);
    assert.equal(areUnitsCompatible('ml', 'kg'), false);
    assert.equal(convertUnitQty(100, 'g', 'liter'), null);
    assert.equal(convertUnitQty(5, 'biji', 'kg'), null);
  });

  it('returns compatible unit groups', () => {
    assert.deepEqual(getCompatibleUnits('kg'), ['kg', 'g']);
    assert.deepEqual(getCompatibleUnits('g'), ['kg', 'g']);
    assert.deepEqual(getCompatibleUnits('liter'), ['liter', 'ml']);
    assert.deepEqual(getCompatibleUnits('ml'), ['liter', 'ml']);
    assert.deepEqual(getCompatibleUnits('biji'), ['biji']);
  });
});

describe('Recipe costing & margin calculation (Fasa 1)', () => {
  it('calculates santan RM4.50/kg for 500g as RM2.25 (not RM2,250)', () => {
    const res = calcIngredientLineCost(500, 'g', 4.5, 'kg');
    assert.equal(res.incompatible, false);
    assert.equal(res.converted, true);
    assert.equal(res.effectiveQty, 0.5);
    assert.equal(res.priceUnit, 'kg');
    assert.equal(Number(res.cost.toFixed(2)), 2.25);
  });

  it('calculates ml against liter price correctly', () => {
    const res = calcIngredientLineCost(250, 'ml', 8.0, 'liter');
    assert.equal(res.incompatible, false);
    assert.equal(res.converted, true);
    assert.equal(Number(res.cost.toFixed(2)), 2.0);
  });

  it('flags incompatible unit lines with zero cost', () => {
    const res = calcIngredientLineCost(2, 'biji', 12.0, 'kg');
    assert.equal(res.incompatible, true);
    assert.equal(res.cost, 0);
    assert.equal(res.effectiveQty, 0);
  });

  it('clamps negative quantity or unitPrice to zero', () => {
    const res = calcIngredientLineCost(-5, 'kg', -10, 'kg');
    assert.equal(res.cost, 0);
    assert.equal(res.effectiveQty, 0);
  });

  it('aggregates batch cost and counts incompatible ingredients', () => {
    const inventory: InventoryItem[] = [
      makeInventoryItem({ id: 'inv_santan', name: 'Santan', unit: 'kg', unitPrice: 4.5 }),
      makeInventoryItem({ id: 'inv_oil', name: 'Minyak', unit: 'liter', unitPrice: 8.0 }),
    ];
    const ingredients: RecipeIngredient[] = [
      { inventoryItemId: 'inv_santan', name: 'Santan', qty: 500, unit: 'g', unitPrice: 4.5 },
      { inventoryItemId: 'inv_oil', name: 'Minyak', qty: 250, unit: 'ml', unitPrice: 8.0 },
      { inventoryItemId: 'inv_santan', name: 'Santan', qty: 2, unit: 'pek', unitPrice: 4.5 },
      { name: 'Daun Pandan', qty: 1, unit: 'ikat', unitPrice: 1.5 },
    ];
    const result = calcMenuBatchCost(ingredients, inventory);
    assert.equal(result.incompatibleCount, 1);
    assert.equal(Number(result.totalBatchCost.toFixed(2)), 5.75);
  });

  it('calculates profit margin safely including zero selling price', () => {
    assert.equal(calcMarginPct(0, 2.5), 0);
    assert.equal(calcMarginPct(-5, 2.5), 0);
    assert.equal(Number(calcMarginPct(10, 4).toFixed(2)), 60);
    assert.equal(Number(calcMarginPct(5, 6).toFixed(2)), -20);
  });
});

describe('Formatting & date helpers', () => {
  it('formats Ringgit Malaysia values accurately', () => {
    assert.equal(formatRM(0), 'RM 0.00');
    assert.equal(formatRM(12.5), 'RM 12.50');
    assert.equal(formatRM(-4.2), '-RM 4.20');
  });

  it('formats short dates in EN and BM', () => {
    assert.equal(formatShortDate('2026-03-14', 'en'), '14 Mar');
    assert.equal(formatShortDate('2026-03-14', 'ms'), '14 Mac');
    assert.equal(formatShortDate('2026-08-05', 'ms'), '5 Ogo');
    assert.equal(formatShortDate('', 'en'), '—');
  });

  it('computes daysUntil relative to Malaysia timezone today', () => {
    assert.equal(daysUntil(''), null);
    assert.equal(daysUntil(todayISO()), 0);
    assert.equal(daysUntil(offsetDateISO(3)), -3);
  });

  it('generates clean sanitized IDs with prefix', () => {
    const id = sanitizeId('menu');
    assert.match(id, /^menu_\d+_[a-z0-9]+$/);
  });
});

describe('AI summaries, thresholds & WhatsApp restock (Fasa 3)', () => {
  it('summarizes menus in both EN and BM', () => {
    const menus = [makeMenuItem()];
    const en = summarizeMenusForAi(menus, 'en');
    const ms = summarizeMenusForAi(menus, 'ms');

    assert.match(en, /sell RM6\.00, cost RM2\.50, profit RM3\.50 \(58%\)/);
    assert.match(ms, /jual RM6\.00, kos RM2\.50, untung RM3\.50 \(58%\)/);
    assert.equal(summarizeMenusForAi([], 'en'), 'No menus registered yet.');
    assert.equal(summarizeMenusForAi([], 'ms'), 'Belum ada menu didaftarkan.');
  });

  it('flags low stock at <= reorderLevel and expiry at <= 4 days with supplier info', () => {
    const items: InventoryItem[] = [
      makeInventoryItem({
        name: 'Santan Segar',
        stockQty: 3,
        reorderLevel: 3,
        unitPrice: 4.5,
        expiryDate: todayISO(),
        supplierName: 'Pak Ali',
        supplierPhone: '012-3456789',
      }),
      makeInventoryItem({
        name: 'Beras',
        stockQty: 10,
        reorderLevel: 3,
        unitPrice: 3.8,
        expiryDate: '',
        supplierName: '',
        supplierPhone: '',
      }),
    ];

    const en = summarizeStockForAi(items, 'en');
    assert.match(en, /Santan Segar: 3 kg .*supplier: Pak Ali 012-3456789\)\s*\[LOW STOCK\]\s*\[EXPIRING TODAY\/PAST\]/);
    assert.doesNotMatch(en, /Beras:.*\[LOW STOCK\]/);
    assert.doesNotMatch(en, /Beras:.*supplier:/);

    const ms = summarizeStockForAi(items, 'ms');
    assert.match(ms, /Santan Segar: 3 kg .*pembekal: Pak Ali 012-3456789\)\s*\[STOK RENDAH\]\s*\[LUPUT HARI INI\/LEPAS\]/);
    assert.equal(summarizeStockForAi([], 'en'), 'No kitchen stock recorded yet.');
    assert.equal(summarizeStockForAi([], 'ms'), 'Belum ada stok direkodkan.');
  });

  it('builds bilingual WhatsApp restock messages targeting low-stock items', () => {
    const items: InventoryItem[] = [
      makeInventoryItem({ name: 'Telur', unit: 'biji', stockQty: 5, reorderLevel: 10 }),
      makeInventoryItem({ name: 'Gula', unit: 'kg', stockQty: 20, reorderLevel: 5 }),
    ];

    const en = buildWhatsappRestockMessage('Dapur Mak Leha', items, 'en');
    assert.match(en, /Dapur Mak Leha/);
    assert.match(en, /- Telur: 15 biji \(current balance 5 biji\)/);
    assert.doesNotMatch(en, /- Gula:/);

    const ms = buildWhatsappRestockMessage('Dapur Mak Leha', items, 'ms');
    assert.match(ms, /Assalamualaikum/);
    assert.match(ms, /- Telur: 15 biji \(baki semasa 5 biji\)/);
  });
});
