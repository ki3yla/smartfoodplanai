import { useState, type FormEvent } from 'react';
import { Plus, Trash2, Edit3, Copy, Check, AlertTriangle, X } from 'lucide-react';
import { useLanguage } from '../lib/i18n';
import {
  buildWhatsappRestockMessage,
  daysUntil,
  formatRM,
  formatShortDate,
} from '../lib/malaysia';
import type { InventoryCategory, InventoryItem, UnitType } from '../types';

interface InventoryViewProps {
  items: InventoryItem[];
  shopName: string;
  onSaveItem: (
    item: Omit<InventoryItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => Promise<void>;
  onDeleteItem: (id: string) => Promise<void>;
}

const UNITS: UnitType[] = ['kg', 'g', 'liter', 'ml', 'biji', 'pek', 'ikat', 'botol', 'ekor'];

export function InventoryView({
  items,
  shopName,
  onSaveItem,
  onDeleteItem,
}: InventoryViewProps) {
  const { lang, tr } = useLanguage();
  const [filter, setFilter] = useState<InventoryCategory | 'semua'>('semua');
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [copiedWa, setCopiedWa] = useState(false);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<InventoryCategory>('basah');
  const [unit, setUnit] = useState<UnitType>('kg');
  const [stockQty, setStockQty] = useState('5');
  const [reorderLevel, setReorderLevel] = useState('3');
  const [unitPrice, setUnitPrice] = useState('10');
  const [expiryDate, setExpiryDate] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [supplierPhone, setSupplierPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const categories: Array<{ value: InventoryCategory | 'semua'; label: string }> = [
    { value: 'semua', label: tr('Semua', 'All') },
    { value: 'basah', label: tr('Basah', 'Fresh / Wet') },
    { value: 'kering', label: tr('Kering', 'Dry Goods') },
    { value: 'rempah', label: tr('Rempah', 'Spices') },
    { value: 'bungkusan', label: tr('Bungkusan', 'Packaging') },
  ];

  const categoryLabel = (cat: InventoryCategory) => {
    if (cat === 'basah') return tr('Basah', 'Fresh');
    if (cat === 'kering') return tr('Kering', 'Dry');
    if (cat === 'rempah') return tr('Rempah', 'Spices');
    return tr('Bungkusan', 'Packaging');
  };

  const lowStockItems = items.filter((it) => it.stockQty <= it.reorderLevel);
  const expiringItems = items.filter((it) => {
    const d = daysUntil(it.expiryDate);
    return d !== null && d <= 4;
  });

  const filtered = items.filter((it) => {
    const matchCat = filter === 'semua' || it.category === filter;
    const matchQuery =
      !search.trim() ||
      it.name.toLowerCase().includes(search.toLowerCase()) ||
      (it.supplierName || '').toLowerCase().includes(search.toLowerCase());
    return matchCat && matchQuery;
  });

  function openNew() {
    setEditingId(null);
    setName('');
    setCategory('basah');
    setUnit('kg');
    setStockQty('5');
    setReorderLevel('3');
    setUnitPrice('10');
    setExpiryDate('');
    setSupplierName('');
    setSupplierPhone('');
    setErrorMsg(null);
    setShowForm(true);
  }

  function openEdit(it: InventoryItem) {
    setEditingId(it.id);
    setName(it.name);
    setCategory(it.category);
    setUnit(it.unit);
    setStockQty(String(it.stockQty));
    setReorderLevel(String(it.reorderLevel));
    setUnitPrice(String(it.unitPrice));
    setExpiryDate(it.expiryDate || '');
    setSupplierName(it.supplierName || '');
    setSupplierPhone(it.supplierPhone || '');
    setErrorMsg(null);
    setShowForm(true);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMsg(tr('Sila masukkan nama bahan.', 'Please enter an ingredient name.'));
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      await onSaveItem(
        {
          name: name.trim(),
          category,
          unit,
          stockQty: Math.max(0, Number(stockQty) || 0),
          reorderLevel: Math.max(0, Number(reorderLevel) || 0),
          unitPrice: Math.max(0, Number(unitPrice) || 0),
          expiryDate,
          supplierName: supplierName.trim(),
          supplierPhone: supplierPhone.trim(),
        },
        editingId || undefined,
      );
      setShowForm(false);
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : tr('Gagal menyimpan stok.', 'Failed to save stock item.'));
    } finally {
      setSaving(false);
    }
  }

  async function handleCopyWhatsapp() {
    const msg = buildWhatsappRestockMessage(shopName, items, lang);
    await navigator.clipboard.writeText(msg);
    setCopiedWa(true);
    window.setTimeout(() => setCopiedWa(false), 2400);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#1C1917]">
            {tr('Stok Dapur & Peringatan Beli Barang', 'Kitchen Stock & Restock Alerts')}
          </h2>
          <p className="text-sm text-slate-600">
            {tr(
              'Pantau baki bahan basah & kering, tarikh luput, dan salin senarai tempahan WhatsApp terus kepada pembekal.',
              'Track wet & dry supplies, expiry dates, and copy ready WhatsApp supplier restock messages.',
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {items.length > 0 && (
            <button
              onClick={() => void handleCopyWhatsapp()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border border-[#E2E8F0] bg-white text-slate-700 rounded-full hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              {copiedWa ? <Check className="w-4 h-4 text-[#16A34A]" /> : <Copy className="w-4 h-4" />}
              {copiedWa
                ? tr('Disalin ke WhatsApp', 'Copied for WhatsApp')
                : tr('Salin Mesej Tempahan', 'Copy Order Message')}
            </button>
          )}
          <button
            onClick={openNew}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-gradient-to-r from-[#16A34A] to-[#F97316] text-white rounded-full hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {tr('Tambah Bahan', 'Add Item')}
          </button>
        </div>
      </div>

      {(lowStockItems.length > 0 || expiringItems.length > 0) && (
        <div className="grid sm:grid-cols-2 gap-4">
          {lowStockItems.length > 0 && (
            <div className="bg-orange-50 border border-orange-200 rounded-2xl p-4 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-[#EA580C] shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-semibold text-orange-950">
                  {lowStockItems.length} {tr('bahan hampir habis', 'items running low')}
                </p>
                <p className="text-orange-900/80 mt-0.5">
                  {lowStockItems.map((i) => i.name).join(', ')}
                </p>
              </div>
            </div>
          )}
          {expiringItems.length > 0 && (
            <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-semibold text-red-900">
                  {expiringItems.length} {tr('bahan hampir tarikh luput', 'items expiring soon')}
                </p>
                <p className="text-red-800 mt-0.5">
                  {expiringItems
                    .map((i) => `${i.name} (${formatShortDate(i.expiryDate || '', lang)})`)
                    .join(', ')}
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-base font-semibold text-[#1C1917]">
              {editingId ? tr('Kemas Kini Bahan Mentah', 'Edit Ingredient') : tr('Tambah Bahan Mentah Baharu', 'Add New Ingredient')}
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
              <span className="text-xs font-medium text-slate-700">{tr('Nama Bahan', 'Ingredient Name')}</span>
              <input
                type="text"
                required
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={tr('Contoh: Ayam Segar Halal', 'e.g. Fresh Halal Chicken')}
                className="w-full px-4 py-2 text-sm border border-[#E2E8F0] rounded-full focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">{tr('Kategori', 'Category')}</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as InventoryCategory)}
                className="w-full px-4 py-2 text-sm border border-[#E2E8F0] rounded-full bg-white focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A]"
              >
                <option value="basah">{tr('Basah', 'Fresh / Wet')}</option>
                <option value="kering">{tr('Kering', 'Dry Goods')}</option>
                <option value="rempah">{tr('Rempah', 'Spices')}</option>
                <option value="bungkusan">{tr('Bungkusan', 'Packaging')}</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">{tr('Unit', 'Unit')}</span>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value as UnitType)}
                className="w-full px-4 py-2 text-sm border border-[#E2E8F0] rounded-full bg-white focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A]"
              >
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">{tr('Baki Stok Semasa', 'Current Stock')}</span>
              <input
                type="number"
                step="0.1"
                min="0"
                required
                value={stockQty}
                onChange={(e) => setStockQty(e.target.value)}
                className="w-full px-4 py-2 text-sm font-mono tabular-nums border border-[#E2E8F0] rounded-full focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">{tr('Paras Pesan Semula', 'Reorder Level')}</span>
              <input
                type="number"
                step="0.1"
                min="0"
                required
                value={reorderLevel}
                onChange={(e) => setReorderLevel(e.target.value)}
                className="w-full px-4 py-2 text-sm font-mono tabular-nums border border-[#E2E8F0] rounded-full focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">{tr('Harga Beli / Unit (RM)', 'Unit Cost (RM)')}</span>
              <input
                type="number"
                step="0.05"
                min="0"
                required
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
                className="w-full px-4 py-2 text-sm font-mono tabular-nums border border-[#E2E8F0] rounded-full focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">{tr('Tarikh Luput (Pilihan)', 'Expiry Date (Opt.)')}</span>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full px-4 py-2 text-sm font-mono border border-[#E2E8F0] rounded-full focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A]"
              />
            </label>

            <label className="block space-y-1 sm:col-span-2">
              <span className="text-xs font-medium text-slate-700">{tr('Nama Pembekal (Pilihan)', 'Supplier Name (Opt.)')}</span>
              <input
                type="text"
                maxLength={100}
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder={tr('Contoh: Pasar Borong Selangor', 'e.g. Selangor Wholesale Market')}
                className="w-full px-4 py-2 text-sm border border-[#E2E8F0] rounded-full focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A]"
              />
            </label>
            <label className="block space-y-1 sm:col-span-2">
              <span className="text-xs font-medium text-slate-700">{tr('No. WhatsApp Pembekal', 'Supplier WhatsApp No.')}</span>
              <input
                type="tel"
                maxLength={30}
                value={supplierPhone}
                onChange={(e) => setSupplierPhone(e.target.value)}
                placeholder="012-3456789"
                className="w-full px-4 py-2 text-sm font-mono border border-[#E2E8F0] rounded-full focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A]"
              />
            </label>
          </div>

          {errorMsg && <p className="text-sm text-red-700">{errorMsg}</p>}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-5 py-2 text-sm text-slate-700 hover:bg-slate-100 rounded-full cursor-pointer"
            >
              {tr('Batal', 'Cancel')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2 text-sm font-semibold bg-gradient-to-r from-[#16A34A] to-[#F97316] text-white rounded-full hover:opacity-95 disabled:opacity-60 cursor-pointer"
            >
              {saving ? tr('Menyimpan…', 'Saving…') : tr('Simpan Bahan', 'Save Item')}
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-full overflow-x-auto">
          {categories.map((cat) => (
            <button
              key={cat.value}
              onClick={() => setFilter(cat.value)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-full transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                filter === cat.value
                  ? 'bg-[#1C1917] text-white shadow-sm'
                  : 'text-slate-600 hover:text-[#1C1917]'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={tr('Cari bahan atau pembekal…', 'Search item or supplier…')}
          className="px-4 py-2 text-sm bg-white border border-[#E2E8F0] rounded-full w-full sm:w-64 focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A]"
        />
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs text-slate-600">
              <tr>
                <th className="text-left px-4 py-3 font-medium">{tr('Bahan Mentah', 'Ingredient')}</th>
                <th className="text-left px-4 py-3 font-medium">{tr('Kategori', 'Category')}</th>
                <th className="text-right px-4 py-3 font-medium">{tr('Baki Stok', 'Balance')}</th>
                <th className="text-right px-4 py-3 font-medium">{tr('Harga / Unit', 'Price / Unit')}</th>
                <th className="text-left px-4 py-3 font-medium">{tr('Tarikh Luput', 'Expiry')}</th>
                <th className="text-left px-4 py-3 font-medium">{tr('Status', 'Status')}</th>
                <th className="text-right px-4 py-3 font-medium">{tr('Tindakan', 'Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">
                    {tr(
                      'Tiada rekod bahan mentah ditemui. Klik “Tambah Bahan” untuk mula menyimpan stok dapur.',
                      'No ingredients found. Click “Add Item” to start tracking kitchen stock.',
                    )}
                  </td>
                </tr>
              ) : (
                filtered.map((it) => {
                  const isLow = it.stockQty <= it.reorderLevel;
                  const expDays = daysUntil(it.expiryDate);
                  const isExpiring = expDays !== null && expDays <= 4;

                  return (
                    <tr key={it.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#0F172A]">{it.name}</p>
                        {it.supplierName && (
                          <p className="text-xs text-slate-500">{it.supplierName}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">{categoryLabel(it.category)}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-medium text-[#0F172A] whitespace-nowrap">
                        {it.stockQty} {it.unit}
                        <span className="block text-[11px] font-normal text-slate-400">
                          min {it.reorderLevel}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {formatRM(it.unitPrice)}
                      </td>
                      <td className="px-4 py-3 text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {it.expiryDate ? formatShortDate(it.expiryDate, lang) : '—'}
                        {isExpiring && (
                          <span className="block text-red-700 font-sans font-medium">
                            {expDays !== null && expDays <= 0
                              ? tr('Sudah luput', 'Expired')
                              : tr(`${expDays} hari lagi`, `${expDays} days left`)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs whitespace-nowrap">
                        {isLow ? (
                          <span className="font-medium text-[#EA580C]">
                            {tr('Stok rendah — pesan semula', 'Low stock — restock')}
                          </span>
                        ) : (
                          <span className="font-medium text-[#15803D]">{tr('Mencukupi', 'Healthy')}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          onClick={() => openEdit(it)}
                          className="p-1.5 text-slate-500 hover:text-[#0F172A] rounded hover:bg-slate-100 cursor-pointer"
                          aria-label={tr('Edit bahan', 'Edit item')}
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => {
                            if (
                              window.confirm(
                                tr(`Padam bahan "${it.name}"?`, `Delete item "${it.name}"?`),
                              )
                            ) {
                              void onDeleteItem(it.id);
                            }
                          }}
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded hover:bg-red-50 cursor-pointer"
                          aria-label={tr('Padam bahan', 'Delete item')}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
