import { useMemo } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { AlertTriangle, ArrowRight, CloudRain, Sparkles } from 'lucide-react';
import { useLanguage } from '../lib/i18n';
import { calcMarginPct, daysUntil, formatRM, formatShortDate } from '../lib/malaysia';
import type {
  AiForecast,
  AppTab,
  DailyLog,
  InventoryItem,
  MenuItem,
  UserProfile,
  WeatherInfo,
} from '../types';

interface DashboardViewProps {
  profile: UserProfile;
  menus: MenuItem[];
  inventory: InventoryItem[];
  logs: DailyLog[];
  forecasts: AiForecast[];
  weather: WeatherInfo | null;
  onNavigate: (tab: AppTab) => void;
  onLoadSampleData: () => Promise<void>;
  seeding: boolean;
}

export function DashboardView({
  profile,
  menus,
  inventory,
  logs,
  forecasts,
  weather,
  onNavigate,
  onLoadSampleData,
  seeding,
}: DashboardViewProps) {
  const { lang, tr } = useLanguage();

  const totals = useMemo(() => {
    const revenue = logs.reduce((s, l) => s + l.revenue, 0);
    const totalCost = logs.reduce((s, l) => s + l.totalCost, 0);
    const profit = logs.reduce((s, l) => s + l.profit, 0);
    const cooked = logs.reduce((s, l) => s + l.cookedQty, 0);
    const waste = logs.reduce((s, l) => s + l.wasteQty, 0);
    const wastePct = cooked > 0 ? (waste / cooked) * 100 : 0;
    return { revenue, totalCost, profit, cooked, waste, wastePct };
  }, [logs]);

  const highlightPlan = useMemo(() => {
    const latest = forecasts[0];
    if (latest && latest.recommendations.length > 0) {
      const totalRecommended = latest.recommendations.reduce(
        (sum, r) => sum + (Number(r.recommendedQty) || 0),
        0,
      );
      return {
        hasAiForecast: true,
        date: latest.date,
        totalUnits: totalRecommended,
        note: latest.summaryNote,
        topItems: latest.recommendations.slice(0, 3).map((r) => ({
          name: r.menuName,
          qty: r.recommendedQty,
        })),
      };
    }

    const topItems = menus.slice(0, 3).map((m) => {
      const mLogs = logs.filter((l) => l.menuId === m.id);
      const qty =
        mLogs.length > 0
          ? Math.round(mLogs.reduce((s, l) => s + l.soldQty, 0) / mLogs.length)
          : m.yieldServings;
      return { name: m.name, qty };
    });
    const totalUnits = topItems.reduce((sum, item) => sum + item.qty, 0);
    return {
      hasAiForecast: false,
      date: '',
      totalUnits,
      note: tr(
        'Anggaran awal berdasarkan purata jualan rekod anda. Jana ramalan AI untuk melaras jumlah masakan ikut cuaca hari ini.',
        'Baseline estimate from your recorded sales. Generate an AI forecast to adjust batches for today’s weather.',
      ),
      topItems,
    };
  }, [forecasts, menus, logs, tr]);

  const logsDateScope = useMemo(() => {
    if (logs.length === 0) return tr('Tiada rekod lagi', 'No records yet');
    const sorted = logs.map((l) => l.date).filter(Boolean).sort();
    if (sorted.length === 0) return `${logs.length} ${tr('rekod', 'logs')}`;
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    const range =
      first === last
        ? formatShortDate(first, lang)
        : `${formatShortDate(first, lang)} – ${formatShortDate(last, lang)}`;
    return `${range} · ${logs.length} ${tr('rekod', 'logs')}`;
  }, [logs, lang, tr]);

  const dailyChartData = useMemo(() => {
    const map = new Map<string, { date: string; revenue: number; cost: number; profit: number }>();
    for (const log of logs) {
      const prev = map.get(log.date) || { date: log.date, revenue: 0, cost: 0, profit: 0 };
      prev.revenue = Number((prev.revenue + log.revenue).toFixed(2));
      prev.cost = Number((prev.cost + log.totalCost).toFixed(2));
      prev.profit = Number((prev.profit + log.profit).toFixed(2));
      map.set(log.date, prev);
    }
    return Array.from(map.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-7)
      .map((row) => ({ ...row, label: formatShortDate(row.date, lang) }));
  }, [logs, lang]);

  const lowMarginMenus = useMemo(
    () =>
      menus.filter((m) => calcMarginPct(m.sellingPrice, m.costPerServing) < profile.targetMarginPct),
    [menus, profile.targetMarginPct],
  );

  const lowStockItems = useMemo(
    () => inventory.filter((it) => it.stockQty <= it.reorderLevel),
    [inventory],
  );

  const expiringItems = useMemo(
    () =>
      inventory.filter((it) => {
        const d = daysUntil(it.expiryDate);
        return d !== null && d <= 4;
      }),
    [inventory],
  );

  const isEmpty = menus.length === 0 && inventory.length === 0 && logs.length === 0;

  if (isEmpty) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-8 lg:p-12 text-center max-w-2xl mx-auto mt-6 space-y-5">
        <div className="space-y-2">
          <h2 className="text-2xl font-bold text-[#1C1917]">
            {tr(`Selamat Datang ke ${profile.shopName}`, `Welcome to ${profile.shopName}`)}
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed max-w-lg mx-auto">
            {tr(
              'Ruang kerja anda sudah sedia. Anda boleh mula memasukkan menu dan stok dapur sendiri, ataupun muatkan contoh data peniaga Malaysia (Nasi Lemak, Nasi Ayam & Karipap) untuk terus mencuba semua ciri AI.',
              'Your workspace is ready. Add your own menus and kitchen inventory, or load sample Malaysian stall data (Nasi Lemak, Nasi Ayam & Karipap) to try all AI features right away.',
            )}
          </p>
        </div>

        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <button
            onClick={() => void onLoadSampleData()}
            disabled={seeding}
            className="px-6 py-2.5 text-sm font-semibold bg-gradient-to-r from-[#16A34A] to-[#F97316] text-white rounded-full hover:opacity-95 disabled:opacity-60 cursor-pointer"
          >
            {seeding
              ? tr('Menyediakan Contoh Data…', 'Loading Sample Data…')
              : tr('Muat Contoh Data Malaysia', 'Load Sample Malaysian Data')}
          </button>
          <button
            onClick={() => onNavigate('menu')}
            className="px-6 py-2.5 text-sm font-medium border border-[#E2E8F0] text-slate-700 bg-white rounded-full hover:bg-slate-50 cursor-pointer"
          >
            {tr('Tambah Menu Sendiri', 'Add Your Own Menu')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-xl font-bold text-[#1C1917]">
            {tr('Ringkasan Untung Rugi', 'Profit & Loss Overview')}
          </h2>
          <p className="text-sm text-slate-600">
            {tr(`Prestasi dapur ${profile.shopName}`, `${profile.shopName} kitchen performance`)} · {profile.locationCity}
          </p>
        </div>
        {weather && (
          <button
            onClick={() => onNavigate('perancang')}
            className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 bg-white border border-[#E2E8F0] rounded-full px-4 py-2 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <CloudRain className="w-4 h-4 text-[#16A34A] shrink-0" />
            <span>
              {weather.condition} · {weather.tempNow}°C · {tr('Hujan', 'Rain')} {weather.rainProbability}%
            </span>
          </button>
        )}
      </div>

      {/* Dark AI Highlight Card (#1C1917) matching Login Hero */}
      <section className="relative overflow-hidden bg-[#1C1917] text-white rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 w-72 h-72 rounded-full border border-white/10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 w-48 h-48 rounded-full border border-white/10"
        />

        <div className="relative space-y-3 max-w-2xl">
          <p className="text-xs font-medium text-stone-400 inline-flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-[#4ADE80]" />
            {tr('Anggaran Masak Hari Ini', 'Today’s Cook Estimate')}
            {highlightPlan.hasAiForecast && highlightPlan.date
              ? ` · ${formatShortDate(highlightPlan.date, lang)}`
              : ` · ${tr('Anggaran Asas', 'Baseline')}`}
          </p>

          <div className="flex items-baseline gap-3">
            <span className="text-4xl sm:text-5xl font-bold tracking-tight tabular-nums text-white">
              {highlightPlan.totalUnits}
            </span>
            <span className="text-base sm:text-lg text-stone-300 font-medium">
              {tr('Bungkus / Hidangan', 'Packs / Servings')}
            </span>
          </div>

          <p className="text-xs sm:text-sm text-stone-300 leading-relaxed max-w-xl">
            {highlightPlan.note}
          </p>

          {highlightPlan.topItems.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-xs text-stone-300">
              {highlightPlan.topItems.map((item) => (
                <span key={item.name} className="whitespace-nowrap">
                  <span className="font-semibold text-white tabular-nums">{item.qty}</span>{' '}
                  {item.name}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="relative flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-3 shrink-0">
          <button
            onClick={() => onNavigate('perancang')}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white rounded-full bg-gradient-to-r from-[#16A34A] to-[#F97316] hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4" />
            {highlightPlan.hasAiForecast
              ? tr('Semak Perancang AI', 'Open AI Planner')
              : tr('Jana Ramalan AI', 'Generate AI Forecast')}
          </button>
          <span className="text-xs text-stone-400 text-center lg:text-right">
            {weather
              ? `${weather.location} · ${weather.rainProbability}% ${tr('hujan', 'rain')}`
              : profile.locationCity}
          </span>
        </div>
      </section>

      {/* KPI cards: 1-column vertical stack on mobile, 2 on tablet, 4 on desktop */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">{tr('Jumlah Duit Masuk', 'Total Revenue')}</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#1C1917]">
            {formatRM(totals.revenue)}
          </p>
          <p className="text-xs text-slate-500">
            {logsDateScope}
          </p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">{tr('Kos Bahan Mentah', 'Ingredient Cost')}</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-800">
            {formatRM(totals.totalCost)}
          </p>
          <p className="text-xs text-slate-500">
            {totals.cooked} {tr('unit dimasak', 'units cooked')}
          </p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">{tr('Untung Bersih', 'Net Profit')}</p>
          <p
            className={`text-2xl font-bold font-mono tabular-nums ${
              totals.profit < 0 ? 'text-red-700' : 'text-[#15803D]'
            }`}
          >
            {formatRM(totals.profit)}
          </p>
          <p className="text-xs text-slate-500">
            {tr('Margin', 'Margin')}:{' '}
            <span className="font-mono tabular-nums">
              {totals.revenue > 0 ? ((totals.profit / totals.revenue) * 100).toFixed(1) : '0.0'}%
            </span>
          </p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">{tr('Kadar Lebihan / Bazir', 'Waste / Leftover Rate')}</p>
          <p
            className={`text-2xl font-bold font-mono tabular-nums ${
              totals.wastePct > 10 ? 'text-red-700' : totals.wastePct > 5 ? 'text-[#EA580C]' : 'text-[#15803D]'
            }`}
          >
            {totals.wastePct.toFixed(1)}%
          </p>
          <p className="text-xs text-slate-500">
            {totals.waste} {tr('unit tidak terjual', 'unsold units')}
          </p>
        </div>
      </div>

      {/* Chart + Alerts Split */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-[#1C1917]">
                {tr('Graf Duit Masuk & Untung Harian', 'Daily Revenue & Profit Chart')}
              </h3>
              <p className="text-xs text-slate-500">
                {tr('7 hari terakhir yang direkodkan (RM)', 'Last 7 recorded days (RM)')}
              </p>
            </div>
            <div className="hidden sm:flex items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#1C1917]" /> {tr('Duit Masuk', 'Revenue')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#F97316]" /> {tr('Kos', 'Cost')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#16A34A]" /> {tr('Untung', 'Profit')}
              </span>
            </div>
          </div>

          <div className="h-[280px] w-full">
            {dailyChartData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-slate-500">
                {tr('Rekod jualan harian untuk melihat graf untung rugi.', 'Log daily sales to see your profit & loss chart.')}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyChartData} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(val: unknown, name: unknown) => [
                      formatRM(Number(val) || 0),
                      name === 'revenue'
                        ? tr('Duit Masuk', 'Revenue')
                        : name === 'cost'
                        ? tr('Kos', 'Cost')
                        : tr('Untung', 'Profit'),
                    ]}
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="revenue" fill="#1C1917" radius={[6, 6, 0, 0]} maxBarSize={26} />
                  <Bar dataKey="cost" fill="#F97316" radius={[6, 6, 0, 0]} maxBarSize={26} />
                  <Bar dataKey="profit" fill="#16A34A" radius={[6, 6, 0, 0]} maxBarSize={26} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Actionable Alerts */}
        <div className="lg:col-span-4 bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-5">
          <h3 className="text-base font-semibold text-[#1C1917]">
            {tr('Amaran Awal Kedai', 'Early Shop Alerts')}
          </h3>

          <div className="divide-y divide-slate-100">
            <div className="pb-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800 inline-flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-[#F97316]" />
                  {tr('Stok Hampir Habis', 'Low Stock')} ({lowStockItems.length})
                </span>
                <button
                  onClick={() => onNavigate('stok')}
                  className="text-[#15803D] font-medium hover:underline cursor-pointer"
                >
                  {tr('Semak', 'Check')}
                </button>
              </div>
              <p className="text-xs text-slate-600">
                {lowStockItems.length > 0
                  ? lowStockItems.map((i) => `${i.name} (${i.stockQty} ${i.unit})`).join(', ')
                  : tr('Semua stok dapur masih mencukupi.', 'All kitchen ingredients are sufficiently stocked.')}
              </p>
            </div>

            <div className="py-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800 inline-flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
                  {tr('Hampir Luput', 'Expiring Soon')} ({expiringItems.length})
                </span>
                <button
                  onClick={() => onNavigate('stok')}
                  className="text-[#15803D] font-medium hover:underline cursor-pointer"
                >
                  {tr('Lihat', 'View')}
                </button>
              </div>
              <p className="text-xs text-slate-600">
                {expiringItems.length > 0
                  ? expiringItems
                      .map((i) => `${i.name} (${formatShortDate(i.expiryDate || '', lang)})`)
                      .join(', ')
                  : tr('Tiada bahan menghampiri tarikh luput dalam 4 hari.', 'No items expiring within the next 4 days.')}
              </p>
            </div>

            <div className="pt-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800 inline-flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-[#F97316]" />
                  {tr('Margin Bawah Sasaran', 'Below Target Margin')} ({lowMarginMenus.length})
                </span>
                <button
                  onClick={() => onNavigate('menu')}
                  className="text-[#15803D] font-medium hover:underline cursor-pointer"
                >
                  {tr('Kira Kos', 'Cost Menu')}
                </button>
              </div>
              <p className="text-xs text-slate-600">
                {lowMarginMenus.length > 0
                  ? lowMarginMenus
                      .map(
                        (m) =>
                          `${m.name} (${calcMarginPct(m.sellingPrice, m.costPerServing).toFixed(0)}%)`,
                      )
                      .join(', ')
                  : tr(
                      `Semua menu melepasi sasaran margin ${profile.targetMarginPct}%.`,
                      `All menus meet your ${profile.targetMarginPct}% margin target.`,
                    )}
              </p>
            </div>
          </div>

          <button
            onClick={() => onNavigate('pembantu')}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold bg-[#F0FDF4] text-[#15803D] border border-emerald-200 rounded-full hover:bg-emerald-100/70 transition-colors cursor-pointer"
          >
            {tr('Tanya Pembantu AI & Buat Mesej WhatsApp', 'Ask AI Assistant & Draft WhatsApp Order')}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
