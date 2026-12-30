import { useState, type FormEvent } from 'react';
import { Save } from 'lucide-react';
import { useLanguage, LanguageSwitch } from '../lib/i18n';
import { MALAYSIA_CITIES } from '../lib/malaysia';
import type { BusinessType, UserProfile } from '../types';

interface ProfileSetupProps {
  initialProfile: Partial<UserProfile>;
  email: string;
  defaultDisplayName: string;
  isOnboarding?: boolean;
  onSave: (data: Omit<UserProfile, 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
}

export function ProfileSetup({
  initialProfile,
  email,
  defaultDisplayName,
  isOnboarding = false,
  onSave,
}: ProfileSetupProps) {
  const { tr } = useLanguage();
  const [displayName, setDisplayName] = useState(
    initialProfile.displayName || defaultDisplayName || tr('Peniaga', 'Owner'),
  );
  const [shopName, setShopName] = useState(initialProfile.shopName || '');
  const [businessType, setBusinessType] = useState<BusinessType>(initialProfile.businessType || 'gerai');
  const [locationCity, setLocationCity] = useState(initialProfile.locationCity || 'Shah Alam');
  const [phone, setPhone] = useState(initialProfile.phone || '');
  const [targetMarginPct, setTargetMarginPct] = useState(String(initialProfile.targetMarginPct ?? 40));
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const businessOptions: Array<{ value: BusinessType; label: string; desc: string }> = [
    {
      value: 'gerai',
      label: tr('Gerai / Kiosk', 'Food Stall / Kiosk'),
      desc: tr('Nasi lemak, kuih-muih, lauk harian', 'Nasi lemak, kuih, daily rice dishes'),
    },
    {
      value: 'home-based',
      label: 'Home-Based',
      desc: tr('Tempahan kek, pastry, pek makanan dari rumah', 'Made-to-order cakes, pastries & packed meals'),
    },
    {
      value: 'katering',
      label: tr('Katering Kecil', 'Small Catering'),
      desc: tr('Majlis pejabat, kenduri & pek bermusim', 'Office events, gatherings & seasonal packs'),
    },
  ];

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!shopName.trim()) {
      setStatusMsg({
        type: 'err',
        text: tr('Sila masukkan nama kedai atau perniagaan anda.', 'Please enter your shop or business name.'),
      });
      return;
    }
    setSaving(true);
    setStatusMsg(null);
    try {
      await onSave({
        email,
        displayName: displayName.trim() || tr('Peniaga', 'Owner'),
        shopName: shopName.trim(),
        businessType,
        locationCity: locationCity.trim() || 'Shah Alam',
        phone: phone.trim(),
        targetMarginPct: Math.min(95, Math.max(5, Number(targetMarginPct) || 40)),
      });
      if (!isOnboarding) {
        setStatusMsg({
          type: 'ok',
          text: tr('Profil kedai berjaya dikemas kini.', 'Shop profile updated successfully.'),
        });
      }
    } catch (error) {
      setStatusMsg({
        type: 'err',
        text: error instanceof Error ? error.message : tr('Gagal menyimpan profil.', 'Failed to save profile.'),
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={isOnboarding ? 'min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6' : 'max-w-2xl'}>
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-2xl bg-white border border-[#E2E8F0] rounded-2xl p-6 sm:p-8 space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1.5">
            <h2 className="text-xl font-bold text-[#1C1917]">
              {isOnboarding
                ? tr('Lengkapkan Profil Kedai Anda', 'Complete Your Shop Profile')
                : tr('Profil Kedai & Tetapan', 'Shop Profile & Settings')}
            </h2>
            <p className="text-sm text-slate-600">
              {tr(
                'Lokasi digunakan untuk menyemak cuaca tempatan Malaysia dan sasaran margin digunakan untuk amaran awal untung.',
                'Location powers live Malaysian weather forecasts, and target margin controls low-profit warnings.',
              )}
            </p>
          </div>
          <LanguageSwitch />
        </div>

        {/* Dedicated Language Setting Row */}
        <div className="p-4 bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-[#1C1917]">
              {tr('Bahasa Aplikasi & Pembantu AI', 'App & AI Assistant Language')}
            </p>
            <p className="text-xs text-slate-600">
              {tr(
                'Pilih Bahasa Melayu (BM) atau English (EN). Ramalan cuaca, cadangan kos, dan sembang AI akan ikut pilihan ini.',
                'Choose Bahasa Melayu (BM) or English (EN). Weather labels, cost tips, and AI chat will follow this setting.',
              )}
            </p>
          </div>
          <LanguageSwitch />
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-700">{tr('Nama Pemilik', 'Owner Name')}</span>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={100}
              required
              className="w-full px-4 py-2.5 text-[16px] sm:text-sm bg-white border border-[#E2E8F0] rounded-full focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A]"
              placeholder={tr('Contoh: Puan Aisyah', 'e.g. Puan Aisyah')}
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-700">{tr('Nama Kedai / Gerai', 'Shop / Stall Name')}</span>
            <input
              type="text"
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              maxLength={100}
              required
              className="w-full px-4 py-2.5 text-[16px] sm:text-sm bg-white border border-[#E2E8F0] rounded-full focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A]"
              placeholder={tr('Contoh: Dapur Kak Leha', 'e.g. Dapur Kak Leha')}
            />
          </label>
        </div>

        <div className="space-y-2">
          <span className="block text-xs font-medium text-slate-700">{tr('Jenis Perniagaan', 'Business Type')}</span>
          <div className="grid sm:grid-cols-3 gap-3">
            {businessOptions.map((opt) => {
              const active = businessType === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setBusinessType(opt.value)}
                  className={`p-3.5 text-left rounded-2xl border transition-colors cursor-pointer ${
                    active
                      ? 'border-[#16A34A] bg-[#F0FDF4]'
                      : 'border-[#E2E8F0] bg-white hover:border-slate-300'
                  }`}
                >
                  <p className={`text-sm font-semibold ${active ? 'text-[#15803D]' : 'text-[#1C1917]'}`}>
                    {opt.label}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">{opt.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <label className="block space-y-1.5 sm:col-span-1">
            <span className="text-xs font-medium text-slate-700">{tr('Lokasi (Cuaca)', 'Location (Weather)')}</span>
            <select
              value={locationCity}
              onChange={(e) => setLocationCity(e.target.value)}
              className="w-full px-4 py-2.5 text-[16px] sm:text-sm bg-white border border-[#E2E8F0] rounded-full focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A]"
            >
              {MALAYSIA_CITIES.map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-700">
              {tr('No. Telefon (Pilihan)', 'Phone Number (Optional)')}
            </span>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              maxLength={30}
              className="w-full px-4 py-2.5 text-[16px] sm:text-sm bg-white border border-[#E2E8F0] rounded-full focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A]"
              placeholder="012-3456789"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-700">
              {tr('Sasaran Margin Untung (%)', 'Target Profit Margin (%)')}
            </span>
            <input
              type="number"
              min={5}
              max={95}
              value={targetMarginPct}
              onChange={(e) => setTargetMarginPct(e.target.value)}
              className="w-full px-4 py-2.5 text-[16px] sm:text-sm font-mono tabular-nums bg-white border border-[#E2E8F0] rounded-full focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A]"
            />
          </label>
        </div>

        <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-4">
          <div className="text-xs text-slate-500 truncate">
            {tr('Akaun:', 'Account:')} <span className="font-mono">{email}</span>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold bg-gradient-to-r from-[#16A34A] to-[#F97316] text-white rounded-full hover:opacity-95 disabled:opacity-60 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
          >
            <Save className="w-4 h-4" />
            {saving
              ? tr('Menyimpan…', 'Saving…')
              : isOnboarding
              ? tr('Simpan & Mula Guna', 'Save & Continue')
              : tr('Simpan Perubahan', 'Save Changes')}
          </button>
        </div>

        {statusMsg && (
          <p
            className={`text-sm rounded-2xl px-4 py-2.5 border ${
              statusMsg.type === 'ok'
                ? 'bg-[#F0FDF4] border-emerald-200 text-[#15803D]'
                : 'bg-red-50 border-red-200 text-red-700'
            }`}
          >
            {statusMsg.text}
          </p>
        )}
      </form>
    </div>
  );
}
