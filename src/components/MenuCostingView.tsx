import { useState, type FormEvent } from 'react';
import { AlertTriangle, Plus, Trash2, Edit3, Lightbulb, X } from 'lucide-react';
import { ConfirmModal } from './ConfirmModal';
import { fetchWithFirebaseAuth } from '../lib/authFetch';
import { useLanguage } from '../lib/i18n';
import {
  calcIngredientLineCost,
  calcMarginPct,
  calcMenuBatchCost,
  convertUnitQty,
  formatRM,
  MENU_IMAGES,
} from '../lib/malaysia';
import type {
  InventoryItem,
  MenuCategory,
  MenuItem,
  RecipeIngredient,
  UnitType,
} from '../types';

interface MenuCostingViewProps {
  menus: MenuItem[];
  inventory: InventoryItem[];
  targetMarginPct: number;
  onSaveMenu: (
    menu: Omit<MenuItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => Promise<void>;
  onDeleteMenu: (id: string) => Promise<void>;
  onLoadSampleData: () => Promise<void>;
  seeding: boolean;
}

const UNITS: UnitType[] = ['kg', 'g', 'liter', 'ml', 'biji', 'pek', 'ikat', 'botol', 'ekor'];

export function MenuCostingView({
  menus,
  inventory,
  targetMarginPct,
  onSaveMenu,
  onDeleteMenu,
  onLoadSampleData,
  seeding,
}: MenuCostingViewProps) {
  const { lang, tr } = useLanguage();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<MenuCategory>('nasi');
  const [sellingPrice, setSellingPrice] = useState('4.50');
  const [yieldServings, setYieldServings] = useState('40');
  const [imageUrl, setImageUrl] = useState('');
  const [aiTip, setAiTip] = useState('');
  const [ingredients, setIngredients] = useState<RecipeIngredient[]>([
    { name: 'Beras Wangi', qty: 2, unit: 'kg', unitPrice: 4.5 },
  ]);

  const [saving, setSaving] = useState(false);
  const [tipLoadingId, setTipLoadingId] = useState<string | null>(null);
  const [tipSavingId, setTipSavingId] = useState<string | null>(null);
  const [pendingTips, setPendingTips] = useState<
    Record<string, { tip: string; biggestCostIngredient: string; suggestedPrice?: number }>
  >({});
  const [pendingDeleteMenu, setPendingDeleteMenu] = useState<MenuItem | null>(null);
  const [deletingMenu, setDeletingMenu] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const categories: Array<{ value: MenuCategory; label: string }> = [
    { value: 'nasi', label: tr('Nasi', 'Rice') },
    { value: 'lauk', label: tr('Lauk', 'Dishes') },
    { value: 'kuih', label: tr('Kuih', 'Snacks / Kuih') },
    { value: 'minuman', label: tr('Minuman', 'Drinks') },
    { value: 'katering', label: tr('Katering', 'Catering') },
    { value: 'lain', label: tr('Lain-lain', 'Other') },
  ];

  const { totalBatchCost, incompatibleCount } = calcMenuBatchCost(ingredients, inventory);
  const parsedYield = Math.max(1, Number(yieldServings) || 1);
  const costPerServing = totalBatchCost / parsedYield;
  const parsedPrice = Math.max(0, Number(sellingPrice) || 0);
  const profitPerServing = parsedPrice - costPerServing;
  const marginPct = calcMarginPct(parsedPrice, costPerServing);

  function openNewForm() {
    setEditingId(null);
    setName('');
    setCategory('nasi');
    setSellingPrice('5.00');
    setYieldServings('30');
    setImageUrl('');
    setAiTip('');
    setIngredients(
      inventory.length > 0
        ? [
            {
              inventoryItemId: inventory[0].id,
              name: inventory[0].name,
              qty: 1,
              unit: inventory[0].unit,
              unitPrice: inventory[0].unitPrice,
            },
          ]
        : [{ name: '', qty: 1, unit: 'kg', unitPrice: 5 }],
    );
    setErrorMsg(null);
    setShowForm(true);
  }

  function openEditForm(menu: MenuItem) {
    setEditingId(menu.id);
    setName(menu.name);
    setCategory(menu.category);
    setSellingPrice(String(menu.sellingPrice));
    setYieldServings(String(menu.yieldServings));
    setImageUrl(menu.imageUrl || '');
    setAiTip(menu.aiTip || '');
    setIngredients(
      menu.ingredients.length > 0 ? [...menu.ingredients] : [{ name: '', qty: 1, unit: 'kg', unitPrice: 0 }],
    );
    setErrorMsg(null);
    setShowForm(true);
  }

  function addIngredientRow() {
    if (ingredients.length >= 25) return;
    setIngredients((prev) => [...prev, { name: '', qty: 1, unit: 'kg', unitPrice: 0 }]);
  }

  function updateIngredient(index: number, patch: Partial<RecipeIngredient>) {
    setIngredients((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row)),
    );
  }

  function linkInventoryItem(index: number, invId: string) {
    const found = inventory.find((it) => it.id === invId);
    if (!found) {
      updateIngredient(index, { inventoryItemId: undefined });
      return;
    }
    updateIngredient(index, {
      inventoryItemId: found.id,
      name: found.name,
      unit: found.unit,
      unitPrice: found.unitPrice,
    });
  }

  function removeIngredient(index: number) {
    setIngredients((prev) => prev.filter((_, idx) => idx !== index));
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    const validIngredients = ingredients.filter((i) => i.name.trim().length > 0);
    if (!name.trim()) {
      setErrorMsg(tr('Sila masukkan nama menu.', 'Please enter a menu name.'));
      return;
    }
    if (validIngredients.length === 0) {
      setErrorMsg(tr('Masukkan sekurang-kurangnya satu bahan mentah.', 'Add at least one ingredient.'));
      return;
    }

    const saveCostCalc = calcMenuBatchCost(validIngredients, inventory);
    if (saveCostCalc.incompatibleCount > 0) {
      setErrorMsg(
        tr(
          'Terdapat bahan yang mempunyai unit tidak serasi dengan stok dipautkan. Penukaran automatik hanya menyokong kg↔g dan liter↔ml.',
          'Some ingredients have units incompatible with their linked stock item. Automatic conversion only supports kg↔g and liter↔ml.',
        ),
      );
      return;
    }
    const saveCostPerServing = saveCostCalc.totalBatchCost / parsedYield;

    setSaving(true);
    setErrorMsg(null);
    try {
      const autoImg =
        imageUrl ||
        (name.toLowerCase().includes('ayam')
          ? MENU_IMAGES.nasiAyam
          : name.toLowerCase().includes('karipap')
          ? MENU_IMAGES.karipap
          : name.toLowerCase().includes('nasi')
          ? MENU_IMAGES.nasiLemak
          : '');

      await onSaveMenu(
        {
          name: name.trim(),
          category,
          sellingPrice: parsedPrice,
          yieldServings: parsedYield,
          costPerServing: Number(saveCostPerServing.toFixed(2)),
          ingredients: validIngredients,
          imageUrl: autoImg,
          aiTip,
        },
        editingId || undefined,
      );
      setShowForm(false);
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : tr('Gagal menyimpan menu.', 'Failed to save menu.'));
    } finally {
      setSaving(false);
    }
  }

  async function handleGenerateAiTip(menu: MenuItem) {
    const validIngredients = (menu.ingredients || [])
      .filter((i) => i.name && i.name.trim().length > 0)
      .slice(0, 25);
    if (validIngredients.length === 0) {
      setErrorMsg(
        tr(
          'Sila tambah sekurang-kurangnya satu bahan mentah dalam resipi menu ini sebelum meminta tip AI.',
          'Please add at least one ingredient to this menu recipe before asking for an AI tip.',
        ),
      );
      return;
    }

    const aiIngredients: Array<{ name: string; qty: number; unit: string; unitPrice: number }> = [];
    for (const i of validIngredients) {
      const linkedInv = i.inventoryItemId
        ? inventory.find((it) => it.id === i.inventoryItemId)
        : undefined;
      const targetUnit = linkedInv?.unit || i.unit;
      const convertedQty = convertUnitQty(Math.max(0, Number(i.qty) || 0), i.unit, targetUnit);
      if (convertedQty === null) {
        setErrorMsg(
          tr(
            `Unit bahan "${i.name}" (${i.unit}) tidak serasi dengan unit stok (${targetUnit}). Sila betulkan sebelum meminta tip AI.`,
            `Ingredient "${i.name}" (${i.unit}) is incompatible with stock unit (${targetUnit}). Please fix it before asking for an AI tip.`,
          ),
        );
        return;
      }
      aiIngredients.push({
        name: i.name.trim().slice(0, 100),
        qty: convertedQty,
        unit: (targetUnit || 'unit').slice(0, 30),
        unitPrice: Math.max(0, Number(i.unitPrice) || 0),
      });
    }

    setTipLoadingId(menu.id);
    setErrorMsg(null);
    try {
      const resp = await fetchWithFirebaseAuth(
        '/api/ai/recipe-tip',
        {
          method: 'POST',
          body: JSON.stringify({
            lang,
            menuName: menu.name.trim().slice(0, 100),
            sellingPrice: Math.max(0, Number(menu.sellingPrice) || 0),
            yieldServings: Math.max(1, Number(menu.yieldServings) || 1),
            targetMarginPct: Math.min(95, Math.max(0, Number(targetMarginPct) || 40)),
            ingredients: aiIngredients,
          }),
        },
        lang,
      );
      let data: {
        tip?: string;
        biggestCostIngredient?: string;
        suggestedPrice?: number;
        error?: string;
      } = {};
      try {
        data = (await resp.json()) as typeof data;
      } catch {
        throw new Error(
          tr(
            'Pelayan AI menghantar respons tidak sah. Sila cuba lagi.',
            'The AI server returned an unexpected response. Please try again.',
          ),
        );
      }
      if (!resp.ok) {
        throw new Error(data.error || tr('Gagal mendapatkan cadangan AI.', 'Failed to get AI cost tip.'));
      }
      setPendingTips((prev) => ({
        ...prev,
        [menu.id]: {
          tip: (data.tip || '').trim(),
          biggestCostIngredient: (data.biggestCostIngredient || '').trim(),
          suggestedPrice:
            typeof data.suggestedPrice === 'number' && Number.isFinite(data.suggestedPrice)
              ? data.suggestedPrice
              : undefined,
        },
      }));
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : tr('Ralat AI.', 'AI error.'));
    } finally {
      setTipLoadingId(null);
    }
  }

  async function handleSavePendingTip(menu: MenuItem) {
    const pending = pendingTips[menu.id];
    if (!pending) return;

    const priceLabel = lang === 'en' ? 'Suggested price' : 'Harga cadangan';
    const biggestLabel = lang === 'en' ? 'Top cost item' : 'Bahan kos utama';
    const composedTip = [
      pending.tip,
      pending.biggestCostIngredient ? `${biggestLabel}: ${pending.biggestCostIngredient}.` : '',
      pending.suggestedPrice ? `${priceLabel}: ${formatRM(pending.suggestedPrice)}.` : '',
    ]
      .filter(Boolean)
      .join(' ')
      .trim();

    setTipSavingId(menu.id);
    setErrorMsg(null);
    try {
      await onSaveMenu(
        {
          name: menu.name,
          category: menu.category,
          sellingPrice: menu.sellingPrice,
          yieldServings: menu.yieldServings,
          costPerServing: menu.costPerServing,
          ingredients: menu.ingredients,
          imageUrl: menu.imageUrl || '',
          aiTip: composedTip.slice(0, 800),
        },
        menu.id,
      );
      setPendingTips((prev) => {
        const next = { ...prev };
        delete next[menu.id];
        return next;
      });
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : tr('Gagal menyimpan tip AI.', 'Failed to save AI tip.'),
      );
    } finally {
      setTipSavingId(null);
    }
  }

  function dismissPendingTip(menuId: string) {
    setPendingTips((prev) => {
      const next = { ...prev };
      delete next[menuId];
      return next;
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#1C1917]">
            {tr('Menu & Kalkulator Kos Resipi', 'Menus & Recipe Cost Calculator')}
          </h2>
          <p className="text-sm text-slate-600">
            {tr(
              'Kira kos modal sebenar untuk sebungkus makanan dan pantau amaran untung jika harga barang naik.',
              'Calculate true unit cost per serving and catch shrinking margins when market prices rise.',
            )}
          </p>
        </div>
        <button
          onClick={openNewForm}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold bg-gradient-to-r from-[#16A34A] to-[#F97316] text-white rounded-full hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          {tr('Tambah Menu', 'Add Menu')}
        </button>
      </div>

      {errorMsg && (
        <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
          {errorMsg}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={(e) => void handleSave(e)}
          className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-5"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <h3 className="text-base font-semibold text-[#1C1917]">
              {editingId ? tr('Kemas Kini Menu & Resipi', 'Edit Menu & Recipe') : tr('Tambah Menu Baharu', 'Add New Menu')}
            </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="p-1.5 text-slate-500 hover:text-[#1C1917] rounded-full hover:bg-slate-100 cursor-pointer"
              aria-label={tr('Tutup borang', 'Close form')}
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="block space-y-1 sm:col-span-2">
              <span className="text-xs font-medium text-slate-700">{tr('Nama Menu', 'Menu Name')}</span>
              <input
                type="text"
                required
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={tr('Contoh: Nasi Lemak Bungkus Telur', 'e.g. Nasi Lemak Bungkus')}
                className="w-full px-4 py-2 text-[16px] sm:text-sm border border-[#E2E8F0] rounded-full focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">{tr('Kategori', 'Category')}</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as MenuCategory)}
                className="w-full px-4 py-2 text-[16px] sm:text-sm border border-[#E2E8F0] rounded-full bg-white focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A]"
              >
                {categories.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">{tr('Harga Jual (RM)', 'Sell Price (RM)')}</span>
                <input
                  type="number"
                  step="0.10"
                  min="0"
                  required
                  value={sellingPrice}
                  onChange={(e) => setSellingPrice(e.target.value)}
                  className="w-full px-3 py-2 text-[16px] sm:text-sm font-mono tabular-nums border border-[#E2E8F0] rounded-full focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">{tr('Hasil / Periuk', 'Yield / Batch')}</span>
                <input
                  type="number"
                  min="1"
                  required
                  value={yieldServings}
                  onChange={(e) => setYieldServings(e.target.value)}
                  className="w-full px-3 py-2 text-[16px] sm:text-sm font-mono tabular-nums border border-[#E2E8F0] rounded-full focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A]"
                />
              </label>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">
                {tr('Sukatan Bahan Mentah (1 Periuk / Batch)', 'Ingredient Measurements (1 Pot / Batch)')}
              </span>
              <button
                type="button"
                onClick={addIngredientRow}
                disabled={ingredients.length >= 25}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#166534] hover:underline cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                {tr('Tambah Bahan', 'Add Ingredient')}
              </button>
            </div>

            {/* Mobile Ingredient Editor Cards */}
            <div className="md:hidden space-y-3">
              {ingredients.map((row, idx) => {
                const linkedInv = row.inventoryItemId
                  ? inventory.find((it) => it.id === row.inventoryItemId)
                  : undefined;
                const lineCalc = calcIngredientLineCost(
                  row.qty,
                  row.unit,
                  row.unitPrice,
                  linkedInv?.unit,
                );
                return (
                  <div
                    key={idx}
                    className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-3.5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-500">
                        {tr(`Bahan #${idx + 1}`, `Ingredient #${idx + 1}`)}
                      </span>
                      <div className="flex items-center gap-2">
                        {lineCalc.incompatible ? (
                          <span className="text-[11px] font-medium text-red-700">
                            {tr(
                              `Unit tak serasi (${row.unit} ≠ ${lineCalc.priceUnit})`,
                              `Mismatch (${row.unit} ≠ ${lineCalc.priceUnit})`,
                            )}
                          </span>
                        ) : (
                          <span className="font-mono text-xs font-semibold tabular-nums text-[#1C1917]">
                            {formatRM(lineCalc.cost)}
                            {lineCalc.converted && (
                              <span className="ml-1 text-[10px] font-normal text-slate-500">
                                (= {lineCalc.effectiveQty} {lineCalc.priceUnit})
                              </span>
                            )}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => removeIngredient(idx)}
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 cursor-pointer"
                          aria-label={tr('Buang bahan', 'Remove ingredient')}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-slate-600">
                        {tr('Paut Stok Dapur (Pilihan)', 'Link Kitchen Stock (Opt.)')}
                      </span>
                      <select
                        value={row.inventoryItemId || ''}
                        onChange={(e) => linkInventoryItem(idx, e.target.value)}
                        className="w-full px-3 py-2 text-[16px] sm:text-sm border border-[#E2E8F0] rounded-xl bg-white"
                      >
                        <option value="">{tr('Manual', 'Manual')}</option>
                        {inventory.map((inv) => (
                          <option key={inv.id} value={inv.id}>
                            {inv.name} ({formatRM(inv.unitPrice)}/{inv.unit})
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-slate-600">
                        {tr('Nama Bahan', 'Ingredient Name')}
                      </span>
                      <input
                        type="text"
                        value={row.name}
                        onChange={(e) => updateIngredient(idx, { name: e.target.value })}
                        placeholder={tr('Nama bahan', 'Ingredient name')}
                        className="w-full px-3 py-2 text-[16px] sm:text-sm border border-[#E2E8F0] rounded-xl bg-white"
                      />
                    </label>

                    <div className="grid grid-cols-3 gap-2">
                      <label className="block space-y-1">
                        <span className="text-[11px] font-medium text-slate-600">
                          {tr('Sukatan', 'Qty')}
                        </span>
                        <input
                          type="number"
                          step="0.05"
                          min="0"
                          value={row.qty}
                          onChange={(e) => updateIngredient(idx, { qty: Number(e.target.value) })}
                          className="w-full px-2.5 py-2 text-[16px] sm:text-sm font-mono text-right tabular-nums border border-[#E2E8F0] rounded-xl bg-white"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] font-medium text-slate-600">
                          {tr('Unit', 'Unit')}
                        </span>
                        <select
                          value={row.unit}
                          onChange={(e) => updateIngredient(idx, { unit: e.target.value as UnitType })}
                          className={`w-full px-2 py-2 text-[16px] sm:text-sm border rounded-xl bg-white ${
                            lineCalc.incompatible ? 'border-red-400 text-red-700' : 'border-[#E2E8F0]'
                          }`}
                        >
                          {UNITS.map((u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] font-medium text-slate-600 truncate block">
                          {linkedInv ? `RM/${linkedInv.unit}` : tr('RM/Unit', 'RM/Unit')}
                        </span>
                        <input
                          type="number"
                          step="0.05"
                          min="0"
                          value={row.unitPrice}
                          onChange={(e) => updateIngredient(idx, { unitPrice: Number(e.target.value) })}
                          className="w-full px-2.5 py-2 text-[16px] sm:text-sm font-mono text-right tabular-nums border border-[#E2E8F0] rounded-xl bg-white"
                        />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Ingredient Table */}
            <div className="hidden md:block overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="text-left px-3 py-2 font-medium">{tr('Paut Stok (Pilihan)', 'Link Stock (Opt.)')}</th>
                    <th className="text-left px-3 py-2 font-medium">{tr('Nama Bahan', 'Ingredient')}</th>
                    <th className="text-right px-3 py-2 font-medium">{tr('Sukatan', 'Qty')}</th>
                    <th className="text-left px-3 py-2 font-medium">{tr('Unit', 'Unit')}</th>
                    <th className="text-right px-3 py-2 font-medium">{tr('Harga/Unit (RM)', 'Price/Unit (RM)')}</th>
                    <th className="text-right px-3 py-2 font-medium">{tr('Jumlah', 'Subtotal')}</th>
                    <th className="w-10 px-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ingredients.map((row, idx) => {
                    const linkedInv = row.inventoryItemId
                      ? inventory.find((it) => it.id === row.inventoryItemId)
                      : undefined;
                    const lineCalc = calcIngredientLineCost(
                      row.qty,
                      row.unit,
                      row.unitPrice,
                      linkedInv?.unit,
                    );
                    return (
                      <tr key={idx}>
                        <td className="px-2 py-2 min-w-[140px]">
                          <select
                            value={row.inventoryItemId || ''}
                            onChange={(e) => linkInventoryItem(idx, e.target.value)}
                            className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded bg-white"
                          >
                            <option value="">{tr('Manual', 'Manual')}</option>
                            {inventory.map((inv) => (
                              <option key={inv.id} value={inv.id}>
                                {inv.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-2 py-2 min-w-[150px]">
                          <input
                            type="text"
                            value={row.name}
                            onChange={(e) => updateIngredient(idx, { name: e.target.value })}
                            placeholder={tr('Nama bahan', 'Ingredient name')}
                            className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded"
                          />
                        </td>
                        <td className="px-2 py-2 w-24">
                          <input
                            type="number"
                            step="0.05"
                            min="0"
                            value={row.qty}
                            onChange={(e) => updateIngredient(idx, { qty: Number(e.target.value) })}
                            className="w-full px-2 py-1.5 text-xs font-mono text-right tabular-nums border border-slate-200 rounded"
                          />
                        </td>
                        <td className="px-2 py-2 w-24">
                          <select
                            value={row.unit}
                            onChange={(e) => updateIngredient(idx, { unit: e.target.value as UnitType })}
                            className={`w-full px-2 py-1.5 text-xs border rounded bg-white ${
                              lineCalc.incompatible ? 'border-red-400 text-red-700' : 'border-slate-200'
                            }`}
                          >
                            {UNITS.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-2 py-2 w-28">
                          <input
                            type="number"
                            step="0.05"
                            min="0"
                            value={row.unitPrice}
                            onChange={(e) => updateIngredient(idx, { unitPrice: Number(e.target.value) })}
                            className="w-full px-2 py-1.5 text-xs font-mono text-right tabular-nums border border-slate-200 rounded"
                          />
                          {linkedInv && (
                            <p className="mt-0.5 text-[10px] text-slate-500 text-right font-mono">
                              RM / {linkedInv.unit}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                          {lineCalc.incompatible ? (
                            <span className="text-[11px] font-sans font-medium text-red-700">
                              {tr(
                                `Unit tak serasi (${row.unit} ≠ ${lineCalc.priceUnit})`,
                                `Mismatch (${row.unit} ≠ ${lineCalc.priceUnit})`,
                              )}
                            </span>
                          ) : (
                            <>
                              <div className="text-slate-700">{formatRM(lineCalc.cost)}</div>
                              {lineCalc.converted && (
                                <div className="text-[10px] text-slate-500">
                                  = {lineCalc.effectiveQty} {lineCalc.priceUnit}
                                </div>
                              )}
                            </>
                          )}
                        </td>
                        <td className="px-2 py-2 text-center">
                          <button
                            type="button"
                            onClick={() => removeIngredient(idx)}
                            className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                            aria-label={tr('Buang bahan', 'Remove ingredient')}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {incompatibleCount > 0 && (
              <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {tr(
                  `${incompatibleCount} bahan mempunyai unit yang tidak boleh ditukar ke unit stok. Penukaran automatik hanya menyokong kg↔g dan liter↔ml.`,
                  `${incompatibleCount} ingredient(s) have units that cannot convert to the stock unit. Automatic conversion only supports kg↔g and liter↔ml.`,
                )}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 py-4 px-5 bg-[#F8FAFC] border border-slate-200 rounded-lg">
            <div>
              <p className="text-xs text-slate-500">{tr('Jumlah Kos 1 Periuk', 'Total Batch Cost')}</p>
              <p className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-[#0F172A]">
                {formatRM(totalBatchCost)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">{tr('Kos Sebungkus', 'Cost per Serving')}</p>
              <p className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-[#0F172A]">
                {formatRM(costPerServing)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">{tr('Untung Sebungkus', 'Profit per Serving')}</p>
              <p
                className={`mt-0.5 text-lg font-semibold font-mono tabular-nums ${
                  profitPerServing < 0 ? 'text-red-700' : 'text-[#14532D]'
                }`}
              >
                {formatRM(profitPerServing)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">{tr('Margin Untung', 'Profit Margin')}</p>
              <p
                className={`mt-0.5 text-lg font-semibold font-mono tabular-nums ${
                  marginPct < 0
                    ? 'text-red-700'
                    : marginPct < targetMarginPct
                    ? 'text-amber-700'
                    : 'text-[#14532D]'
                }`}
              >
                {marginPct.toFixed(1)}%
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-full cursor-pointer"
            >
              {tr('Batal', 'Cancel')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2 text-sm font-semibold bg-gradient-to-r from-[#16A34A] to-[#F97316] text-white rounded-full hover:opacity-95 disabled:opacity-60 cursor-pointer"
            >
              {saving ? tr('Menyimpan…', 'Saving…') : tr('Simpan Menu', 'Save Menu')}
            </button>
          </div>
        </form>
      )}

      {menus.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-10 text-center space-y-4">
          <h3 className="text-base font-semibold text-[#1C1917]">
            {tr('Belum Ada Menu Didaftarkan', 'No Menus Added Yet')}
          </h3>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            {tr(
              'Masukkan menu jualan pertama anda untuk mula mengira kos bahan, ataupun muatkan contoh menu Malaysia untuk mencuba.',
              'Add your first menu item to calculate recipe costs, or load sample Malaysian menus to explore.',
            )}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              onClick={openNewForm}
              className="px-5 py-2.5 text-sm font-semibold bg-gradient-to-r from-[#16A34A] to-[#F97316] text-white rounded-full hover:opacity-95 cursor-pointer"
            >
              {tr('Tambah Menu Pertama', 'Add First Menu')}
            </button>
            <button
              onClick={() => void onLoadSampleData()}
              disabled={seeding}
              className="px-5 py-2.5 text-sm font-medium border border-[#E2E8F0] text-slate-700 bg-white rounded-full hover:bg-slate-50 cursor-pointer disabled:opacity-60"
            >
              {seeding ? tr('Memuatkan…', 'Loading…') : tr('Muat Contoh Data Malaysia', 'Load Sample Malaysian Data')}
            </button>
          </div>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-6">
          {menus.map((menu) => {
            const profit = menu.sellingPrice - menu.costPerServing;
            const margin = calcMarginPct(menu.sellingPrice, menu.costPerServing);
            const isLowMargin = margin < targetMarginPct;
            const isLoss = profit < 0;

            return (
              <article
                key={menu.id}
                className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden flex flex-col"
              >
                {menu.imageUrl ? (
                  <div className="aspect-[16/10] bg-slate-100 overflow-hidden">
                    <img
                      src={menu.imageUrl}
                      alt={menu.name}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="h-24 bg-[#F1F5F9] flex items-end p-4 border-b border-slate-200">
                    <span className="text-xs font-medium text-slate-500 capitalize">
                      {menu.category} · {menu.yieldServings} {tr('unit/periuk', 'units/batch')}
                    </span>
                  </div>
                )}

                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-3">
                    <div>
                      <p className="text-xs text-slate-500 capitalize">
                        {menu.category} · {menu.yieldServings} {tr('hidangan/periuk', 'servings/batch')} · {menu.ingredients.length} {tr('bahan', 'ingredients')}
                      </p>
                      <h3 className="mt-1 text-base font-semibold text-[#0F172A]">{menu.name}</h3>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100">
                      <div>
                        <p className="text-xs text-slate-500">{tr('Jual', 'Sell')}</p>
                        <p className="font-mono text-sm font-semibold tabular-nums text-[#0F172A]">
                          {formatRM(menu.sellingPrice)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">{tr('Kos', 'Cost')}</p>
                        <p className="font-mono text-sm font-semibold tabular-nums text-slate-700">
                          {formatRM(menu.costPerServing)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">{tr('Untung', 'Profit')}</p>
                        <p
                          className={`font-mono text-sm font-semibold tabular-nums ${
                            isLoss ? 'text-red-700' : isLowMargin ? 'text-amber-700' : 'text-[#14532D]'
                          }`}
                        >
                          {formatRM(profit)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-xs">
                      {isLoss ? (
                        <span className="inline-flex items-center gap-1 font-medium text-red-700">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          {tr(`Rugi (${margin.toFixed(0)}%) — semak harga jualan`, `Loss (${margin.toFixed(0)}%) — review selling price`)}
                        </span>
                      ) : isLowMargin ? (
                        <span className="inline-flex items-center gap-1 font-medium text-amber-700">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          {tr(
                            `Margin tipis ${margin.toFixed(0)}% (sasaran ${targetMarginPct}%)`,
                            `Thin margin ${margin.toFixed(0)}% (target ${targetMarginPct}%)`,
                          )}
                        </span>
                      ) : (
                        <span className="font-medium text-[#15803D]">
                          {tr('Margin sihat', 'Healthy margin')} · {margin.toFixed(0)}%
                        </span>
                      )}
                    </div>

                    {pendingTips[menu.id] && (
                      <div className="text-xs bg-[#F0FDF4] border border-emerald-200 rounded-xl p-3 space-y-2 leading-relaxed">
                        <p className="font-semibold text-[#15803D]">
                          {tr('Pratonton Cadangan AI (Pilihan)', 'AI Suggestion Preview (Optional)')}
                        </p>
                        {pendingTips[menu.id].tip && (
                          <p className="text-slate-700">{pendingTips[menu.id].tip}</p>
                        )}
                        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600">
                          {pendingTips[menu.id].biggestCostIngredient && (
                            <span>
                              {tr('Kos tertinggi:', 'Top cost:')}{' '}
                              <strong className="text-[#1C1917]">
                                {pendingTips[menu.id].biggestCostIngredient}
                              </strong>
                            </span>
                          )}
                          {pendingTips[menu.id].suggestedPrice !== undefined && (
                            <span>
                              {tr('Harga cadangan:', 'Suggested price:')}{' '}
                              <strong className="font-mono text-[#1C1917]">
                                {formatRM(pendingTips[menu.id].suggestedPrice!)}
                              </strong>
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500">
                          {tr(
                            'Menyimpan tip ini tidak mengubah sukatan resipi, harga bahan, atau harga jualan anda.',
                            'Saving this tip will not change your recipe quantities, ingredient prices, or selling price.',
                          )}
                        </p>
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            disabled={tipSavingId === menu.id}
                            onClick={() => void handleSavePendingTip(menu)}
                            className="px-3 py-1 text-[11px] font-semibold bg-[#16A34A] text-white rounded-full hover:bg-[#15803D] cursor-pointer disabled:opacity-60"
                          >
                            {tipSavingId === menu.id
                              ? tr('Menyimpan…', 'Saving…')
                              : tr('Simpan Tip', 'Save Tip')}
                          </button>
                          <button
                            type="button"
                            disabled={tipSavingId === menu.id}
                            onClick={() => dismissPendingTip(menu.id)}
                            className="px-3 py-1 text-[11px] font-medium text-slate-600 bg-white border border-slate-200 rounded-full hover:bg-slate-50 cursor-pointer disabled:opacity-60"
                          >
                            {tr('Abaikan', 'Dismiss')}
                          </button>
                        </div>
                      </div>
                    )}

                    {menu.aiTip && (
                      <p className="text-xs text-slate-600 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3 leading-relaxed">
                        {menu.aiTip}
                      </p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <button
                      onClick={() => void handleGenerateAiTip(menu)}
                      disabled={tipLoadingId === menu.id}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15803D] hover:underline cursor-pointer disabled:opacity-50"
                    >
                      <Lightbulb className="w-3.5 h-3.5" />
                      {tipLoadingId === menu.id
                        ? tr('Menganalisis…', 'Analyzing…')
                        : tr('Cadangan Jimat AI', 'AI Cost-Saving Tip')}
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => openEditForm(menu)}
                        className="p-2 text-slate-500 hover:text-[#1C1917] rounded-full hover:bg-slate-100 cursor-pointer"
                        aria-label={tr('Edit menu', 'Edit menu')}
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setPendingDeleteMenu(menu)}
                        className="p-2 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 cursor-pointer"
                        aria-label={tr('Padam menu', 'Delete menu')}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmModal
        open={pendingDeleteMenu !== null}
        title={tr('Padam Menu?', 'Delete Menu?')}
        description={
          pendingDeleteMenu
            ? tr(
                `Adakah anda pasti mahu memadam menu "${pendingDeleteMenu.name}"? Rekod jualan sedia ada tidak akan dipadam.`,
                `Are you sure you want to delete "${pendingDeleteMenu.name}"? Existing sales logs will remain saved.`,
              )
            : ''
        }
        confirmLabel={tr('Ya, Padam', 'Delete')}
        loading={deletingMenu}
        onCancel={() => {
          if (!deletingMenu) setPendingDeleteMenu(null);
        }}
        onConfirm={async () => {
          if (!pendingDeleteMenu) return;
          setDeletingMenu(true);
          try {
            await onDeleteMenu(pendingDeleteMenu.id);
            setPendingDeleteMenu(null);
          } catch (error) {
            setErrorMsg(
              error instanceof Error
                ? error.message
                : tr('Gagal memadam menu.', 'Failed to delete menu.'),
            );
            setPendingDeleteMenu(null);
          } finally {
            setDeletingMenu(false);
          }
        }}
      />
    </div>
  );
}
