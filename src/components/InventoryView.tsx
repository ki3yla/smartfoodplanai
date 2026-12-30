import { useRef, useState, type FormEvent } from 'react';
import { Plus, Trash2, Edit3, Copy, Check, AlertTriangle, X, RefreshCw } from 'lucide-react';
import { useLanguage } from '../lib/i18n';
import {
  buildWhatsappRestockMessage,
  copyTextToClipboard,
  daysUntil,
  formatRM,
  formatShortDate,
} from '../lib/malaysia';
import type { InventoryCategory, InventoryItem, UnitType } from '../types';
import { ConfirmModal } from './ConfirmModal';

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
  const [swipedId, setSwipedId] = useState<string | null>(null);
  const touchStartX = useRef<number | null>(null);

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
  const [restockingId, setRestockingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{ id: string; name: string; closeForm?: boolean } | null>(null);
  const [deleting, setDeleting] = useState(false);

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
    setActionError(null);
    const msg = buildWhatsappRestockMessage(shopName, items, lang);
    const copied = await copyTextToClipboard(msg);
    if (copied) {
      setCopiedWa(true);
      window.setTimeout(() => setCopiedWa(false), 2400);
    } else {
      setActionError(
        tr(
          'Tidak dapat menyalin mesej secara automatik. Sila cuba lagi atau salin secara manual.',
          'Could not copy the message automatically. Please try again.',
        ),
      );
    }
  }

  async function handleQuickRestock(it: InventoryItem) {
    setActionError(null);
    setRestockingId(it.id);
    try {
      const bump = Math.max(1, Math.ceil(it.reorderLevel));
      await onSaveItem(
        {
          name: it.name,
          category: it.category,
          unit: it.unit,
          stockQty: Number((it.stockQty + bump).toFixed(2)),
          reorderLevel: it.reorderLevel,
          unitPrice: it.unitPrice,
          expiryDate: it.expiryDate || '',
          supplierName: it.supplierName || '',
          supplierPhone: it.supplierPhone || '',
        },
        it.id,
      );
      setSwipedId(null);
    } catch (error) {
      setActionError(
        error instanceof Error
          ? error.message
          : tr('Gagal menambah stok. Sila cuba lagi.', 'Failed to restock item. Please try again.'),
      );
    } finally {
      setRestockingId(null);
    }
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

      {actionError && (
        <div role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-2.5">
          {actionError}
        </div>
      )}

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
                className="w-full px-4 py-2 text-[16px] sm:text-sm border border-[#E2E8F0] rounded-full focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">{tr('Kategori', 'Category')}</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as InventoryCategory)}
                className="w-full px-4 py-2 text-[16px] sm:text-sm border border-[#E2E8F0] rounded-full bg-white focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A]"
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
                className="w-full px-4 py-2 text-[16px] sm:text-sm border border-[#E2E8F0] rounded-full bg-white focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A]"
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
                className="w-full px-4 py-2 text-[16px] sm:text-sm font-mono tabular-nums border border-[#E2E8F0] rounded-full focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A]"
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
                className="w-full px-4 py-2 text-[16px] sm:text-sm font-mono tabular-nums border border-[#E2E8F0] rounded-full focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A]"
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
                className="w-full px-4 py-2 text-[16px] sm:text-sm font-mono tabular-nums border border-[#E2E8F0] rounded-full focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">{tr('Tarikh Luput (Pilihan)', 'Expiry Date (Opt.)')}</span>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full px-4 py-2 text-[16px] sm:text-sm font-mono border border-[#E2E8F0] rounded-full focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A]"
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
                className="w-full px-4 py-2 text-[16px] sm:text-sm border border-[#E2E8F0] rounded-full focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A]"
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
                className="w-full px-4 py-2 text-[16px] sm:text-sm font-mono border border-[#E2E8F0] rounded-full focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A]"
              />
            </label>
          </div>

          {errorMsg && <p className="text-sm text-red-700">{errorMsg}</p>}

          <div className="flex items-center justify-between gap-3 pt-2">
            <div>
              {editingId && (
                <button
                  type="button"
                  onClick={() => setPendingDelete({ id: editingId, name, closeForm: true })}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50 rounded-full cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  {tr('Padam', 'Delete')}
                </button>
              )}
            </div>
            <div className="flex justify-end gap-3">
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
          className="px-4 py-2 text-[16px] sm:text-sm bg-white border border-[#E2E8F0] rounded-full w-full sm:w-64 focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A]"
        />
      </div>

      {/* Mobile Swipeable List Cards (swipe left to reveal Edit / +Restock) */}
      <div className="md:hidden space-y-3">
        {filtered.length === 0 ? (
          <div className="bg-white border border-[#E2E8F0] rounded-2xl px-5 py-10 text-center text-sm text-slate-500">
            {tr(
              'Tiada rekod bahan mentah ditemui. Tekan butang + untuk tambah stok dapur.',
              'No ingredients found. Tap the + button to add kitchen stock.',
            )}
          </div>
        ) : (
          filtered.map((it) => {
            const isLow = it.stockQty <= it.reorderLevel;
            const expDays = daysUntil(it.expiryDate);
            const isExpiring = expDays !== null && expDays <= 4;
            const isOpen = swipedId === it.id;

            return (
              <div
                key={it.id}
                className="relative overflow-hidden rounded-2xl bg-[#1C1917] border border-[#E2E8F0]"
              >
                {/* Revealed Quick Action Buttons on Swipe Left */}
                <div className="absolute inset-y-0 right-0 flex items-stretch w-[156px]">
                  <button
                    type="button"
                    disabled={restockingId === it.id}
                    onClick={() => void handleQuickRestock(it)}
                    className="flex-1 bg-[#16A34A] text-white flex flex-col items-center justify-center gap-1 text-[11px] font-semibold cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-4 h-4 ${restockingId === it.id ? 'animate-spin' : ''}`} />
                    <span>{restockingId === it.id ? '…' : '+Restock'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSwipedId(null);
                      openEdit(it);
                    }}
                    className="flex-1 bg-[#F97316] text-white flex flex-col items-center justify-center gap-1 text-[11px] font-semibold cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" />
                    <span>{tr('Edit', 'Edit')}</span>
                  </button>
                </div>

                {/* Foreground Card */}
                <div
                  onTouchStart={(e) => {
                    touchStartX.current = e.touches[0].clientX;
                  }}
                  onTouchEnd={(e) => {
                    if (touchStartX.current === null) return;
                    const deltaX = e.changedTouches[0].clientX - touchStartX.current;
                    touchStartX.current = null;
                    if (deltaX < -45) {
                      setSwipedId(it.id);
                    } else if (deltaX > 35) {
                      setSwipedId(null);
                    }
                  }}
                  onClick={() => {
                    if (isOpen) setSwipedId(null);
                  }}
                  className={`relative bg-white p-4 transition-transform duration-200 ease-out space-y-3 ${
                    isOpen ? '-translate-x-[156px]' : 'translate-x-0'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <p className="font-semibold text-[#1C1917] text-sm truncate">{it.name}</p>
                      <p className="text-xs text-slate-500">
                        {categoryLabel(it.category)}
                        {it.supplierName ? ` · ${it.supplierName}` : ''}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs pt-0.5">
                        <span className={isLow ? 'font-medium text-[#EA580C]' : 'font-medium text-[#15803D]'}>
                          {isLow ? tr('Stok rendah', 'Low stock') : tr('Mencukupi', 'Healthy')}
                        </span>
                        {it.expiryDate && (
                          <span className={isExpiring ? 'text-red-700 font-medium' : 'text-slate-500'}>
                            · {formatShortDate(it.expiryDate, lang)}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0 space-y-0.5">
                      <p className="font-mono font-semibold text-sm text-[#1C1917] tabular-nums">
                        {it.stockQty} {it.unit}
                      </p>
                      <p className="font-mono text-xs text-slate-500 tabular-nums">
                        {formatRM(it.unitPrice)}/{it.unit}
                      </p>
                    </div>
                  </div>

                  {/* Always-visible mobile quick actions (no hidden swipe required) */}
                  <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={restockingId === it.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleQuickRestock(it);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#15803D] bg-[#F0FDF4] border border-emerald-200 rounded-full cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3 h-3 ${restockingId === it.id ? 'animate-spin' : ''}`} />
                      {tr('+ Tambah Stok', '+ Restock')}
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSwipedId(null);
                          openEdit(it);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-full cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        {tr('Edit', 'Edit')}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPendingDelete({ id: it.id, name: it.name });
                        }}
                        aria-label={tr('Padam bahan', 'Delete item')}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded-full hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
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
                          onClick={() => setPendingDelete({ id: it.id, name: it.name })}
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

      {/* Mobile Floating Action Button (+ Tambah Stok) */}
      <button
        type="button"
        onClick={openNew}
        aria-label={tr('Tambah Stok', 'Add Stock')}
        className="md:hidden fixed right-4 bottom-safe-fab z-20 w-14 h-14 rounded-full bg-gradient-to-r from-[#16A34A] to-[#F97316] text-white shadow-[0_14px_30px_-8px_rgba(22,163,74,0.55)] flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
      >
        <Plus className="w-6 h-6" />
      </button>

      <ConfirmModal
        open={pendingDelete !== null}
        title={tr('Padam Bahan?', 'Delete Item?')}
        description={
          pendingDelete
            ? tr(
                `Adakah anda pasti mahu memadam "${pendingDelete.name}" daripada stok dapur?`,
                `Are you sure you want to delete "${pendingDelete.name}" from kitchen stock?`,
              )
            : ''
        }
        confirmLabel={tr('Ya, Padam', 'Delete')}
        loading={deleting}
        onCancel={() => {
          if (!deleting) setPendingDelete(null);
        }}
        onConfirm={async () => {
          if (!pendingDelete) return;
          setDeleting(true);
          try {
            await onDeleteItem(pendingDelete.id);
            if (pendingDelete.closeForm) setShowForm(false);
            setPendingDelete(null);
          } catch (error) {
            const msg =
              error instanceof Error
                ? error.message
                : tr('Gagal memadam bahan.', 'Failed to delete item.');
            if (pendingDelete.closeForm) {
              setErrorMsg(msg);
            } else {
              setActionError(msg);
            }
            setPendingDelete(null);
          } finally {
            setDeleting(false);
          }
        }}
      />
    </div>
  );
}
