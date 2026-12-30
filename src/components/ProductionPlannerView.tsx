import { useState, type FormEvent } from 'react';
import { AlertTriangle, CloudRain, CalendarDays, RefreshCw, Sparkles, CheckCircle2, Trash2, Plus } from 'lucide-react';
import { fetchWithFirebaseAuth } from '../lib/authFetch';
import { useLanguage } from '../lib/i18n';
import { formatRM, formatShortDate, todayISO } from '../lib/malaysia';
import type {
  AiForecast,
  DailyLog,
  ForecastRecommendation,
  MenuItem,
  ProductionLogResult,
  UserProfile,
  WeatherInfo,
} from '../types';

interface ProductionPlannerViewProps {
  profile: UserProfile;
  menus: MenuItem[];
  logs: DailyLog[];
  forecasts: AiForecast[];
  weather: WeatherInfo | null;
  weatherLoading: boolean;
  weatherError: string | null;
  onRefreshWeather: () => Promise<void>;
  onSaveForecast: (data: Omit<AiForecast, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onRecordLog: (params: {
    menu: MenuItem;
    date: string;
    cookedQty: number;
    soldQty: number;
    wasteQty: number;
    weatherNote: string;
    calendarTag: string;
    deductStock: boolean;
  }) => Promise<ProductionLogResult>;
  onDeleteLog: (id: string) => Promise<void>;
}

export function ProductionPlannerView({
  profile,
  menus,
  logs,
  forecasts,
  weather,
  weatherLoading,
  weatherError,
  onRefreshWeather,
  onSaveForecast,
  onRecordLog,
  onDeleteLog,
}: ProductionPlannerViewProps) {
  const { lang, tr } = useLanguage();
  const [specialEvent, setSpecialEvent] = useState('');
  const [forecastLoading, setForecastLoading] = useState(false);
  const [forecastError, setForecastError] = useState<string | null>(null);

  const [logMenuId, setLogMenuId] = useState(menus[0]?.id || '');
  const [logDate, setLogDate] = useState(todayISO());
  const [cookedQty, setCookedQty] = useState('70');
  const [soldQty, setSoldQty] = useState('65');
  const [wasteQty, setWasteQty] = useState('5');
  const [deductStock, setDeductStock] = useState(true);
  const [logSaving, setLogSaving] = useState(false);
  const [logNotice, setLogNotice] = useState<string | null>(null);
  const [logWarning, setLogWarning] = useState<string[]>([]);
  const [logError, setLogError] = useState<string | null>(null);

  const activeForecast = forecasts[0] || null;
  const selectedMenu = menus.find((m) => m.id === logMenuId) || menus[0];

  const riskLabel = (risk: ForecastRecommendation['wasteRisk']) => {
    if (risk === 'tinggi') return tr('Tinggi', 'High');
    if (risk === 'sederhana') return tr('Sederhana', 'Medium');
    return tr('Rendah', 'Low');
  };

  async function handleGenerateForecast() {
    if (menus.length === 0) {
      setForecastError(
        tr(
          'Tambah sekurang-kurangnya satu menu sebelum menjana ramalan AI.',
          'Add at least one menu item before generating an AI forecast.',
        ),
      );
      return;
    }
    setForecastLoading(true);
    setForecastError(null);
    try {
      const dateStr = weather?.date || todayISO();
      const weatherSummary = weather
        ? weather.summary
        : tr(
            'Cuaca biasa tropika Malaysia (tiada data sensor langsung)',
            'Typical tropical Malaysian weather (live sensor unavailable)',
          );
      const calendarContext =
        weather?.calendarTags && weather.calendarTags.length > 0
          ? weather.calendarTags.join(', ')
          : tr('Hari biasa', 'Regular day');

      const menuHistory = menus.slice(0, 15).map((m) => {
        const mLogs = logs.filter((l) => l.menuId === m.id);
        const logCount = mLogs.length;
        const avgSold =
          logCount > 0 ? mLogs.reduce((s, l) => s + l.soldQty, 0) / logCount : null;
        const avgWaste =
          logCount > 0 ? mLogs.reduce((s, l) => s + l.wasteQty, 0) / logCount : null;
        return {
          id: m.id.slice(0, 128),
          name: m.name.trim().slice(0, 100),
          sellingPrice: Math.max(0, Number(m.sellingPrice) || 0),
          costPerServing: Math.max(0, Number(m.costPerServing) || 0),
          yieldServings: Math.max(1, Math.min(10000, Math.round(Number(m.yieldServings) || 1))),
          logCount,
          avgSold,
          avgWaste,
        };
      });

      const resp = await fetchWithFirebaseAuth(
        '/api/ai/forecast',
        {
          method: 'POST',
          body: JSON.stringify({
            lang,
            date: dateStr,
            shopName: profile.shopName.slice(0, 100),
            businessType: profile.businessType,
            locationCity: (weather?.location || profile.locationCity).slice(0, 80),
            weatherSummary: weatherSummary.slice(0, 200),
            isLiveWeather: Boolean(weather),
            calendarContext: calendarContext.slice(0, 200),
            specialEvent: specialEvent.trim().slice(0, 160) || undefined,
            menus: menuHistory,
          }),
        },
        lang,
      );
      let data: {
        summaryNote?: string;
        recommendations?: ForecastRecommendation[];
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
        throw new Error(data.error || tr('Gagal menjana ramalan.', 'Failed to generate forecast.'));
      }
      await onSaveForecast({
        date: dateStr,
        locationCity: weather?.location || profile.locationCity,
        weatherSummary,
        calendarContext: specialEvent.trim()
          ? `${calendarContext} · ${specialEvent.trim()}`
          : calendarContext,
        recommendations: data.recommendations || [],
        summaryNote: data.summaryNote || '',
      });
    } catch (error) {
      setForecastError(error instanceof Error ? error.message : tr('Ralat ramalan AI.', 'AI forecast error.'));
    } finally {
      setForecastLoading(false);
    }
  }

  async function handleLogSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selectedMenu) return;
    const c = Math.max(0, Number(cookedQty) || 0);
    const s = Math.max(0, Math.min(c, Number(soldQty) || 0));
    const w = Math.max(0, Math.min(c - s, Number(wasteQty) || 0));

    setLogSaving(true);
    setLogNotice(null);
    setLogWarning([]);
    setLogError(null);
    try {
      const result = await onRecordLog({
        menu: selectedMenu,
        date: logDate,
        cookedQty: c,
        soldQty: s,
        wasteQty: w,
        weatherNote: weather?.condition || '',
        calendarTag: weather?.calendarTags?.[0] || '',
        deductStock,
      });
      setLogNotice(
        deductStock && result.deductedCount > 0
          ? tr(
              `Rekod disimpan & ${result.deductedCount} bahan stok dapur ditolak secara automatik.`,
              `Log saved & ${result.deductedCount} kitchen stock items deducted automatically.`,
            )
          : tr('Rekod jualan & lebihan harian berjaya disimpan.', 'Daily sales & leftover log saved.'),
      );

      const warnings: string[] = [];
      for (const sh of result.shortages) {
        warnings.push(
          tr(
            `Stok tidak cukup — ${sh.itemName}: perlu ${sh.required} ${sh.unit}, baki ${sh.available} ${sh.unit} (kurang ${sh.shortfall} ${sh.unit}; ditetapkan ke 0).`,
            `Stock shortage — ${sh.itemName}: needed ${sh.required} ${sh.unit}, available ${sh.available} ${sh.unit} (short ${sh.shortfall} ${sh.unit}; set to 0).`,
          ),
        );
      }
      for (const mm of result.unitMismatches) {
        warnings.push(
          tr(
            `Tolakan dilangkau — ${mm.ingredientName}: unit resipi (${mm.recipeUnit}) tidak serasi dengan unit stok (${mm.stockUnit}).`,
            `Deduction skipped — ${mm.ingredientName}: recipe unit (${mm.recipeUnit}) is incompatible with stock unit (${mm.stockUnit}).`,
          ),
        );
      }
      setLogWarning(warnings);
    } catch (error) {
      setLogError(error instanceof Error ? error.message : tr('Gagal menyimpan rekod.', 'Failed to save log.'));
    } finally {
      setLogSaving(false);
    }
  }

  async function handleDeleteLog(id: string) {
    setLogError(null);
    setLogNotice(null);
    setLogWarning([]);
    try {
      await onDeleteLog(id);
    } catch (error) {
      setLogError(
        error instanceof Error
          ? error.message
          : tr('Gagal memadam rekod.', 'Failed to delete log.'),
      );
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-[#1C1917]">
          {tr('Perancang Pengeluaran Harian AI', 'AI Daily Production Planner')}
        </h2>
        <p className="text-sm text-slate-600">
          {tr(
            `Dapatkan cadangan jumlah masakan pagi berdasarkan cuaca sebenar ${profile.locationCity}, kalendar Malaysia, dan rekod jualan lepas.`,
            `Get morning cooking batch suggestions using live ${profile.locationCity} weather, Malaysia’s calendar, and your sales history.`,
          )}
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 flex items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-slate-500 inline-flex items-center gap-1.5">
              <CloudRain className="w-4 h-4 text-[#16A34A]" />
              {tr('Cuaca Tempatan Hari Ini', 'Local Weather Today')}
            </p>
            {weatherLoading ? (
              <p className="text-sm text-slate-500">{tr('Menyemak ramalan cuaca…', 'Checking forecast…')}</p>
            ) : weather ? (
              <>
                <p className="text-base font-semibold text-[#1C1917]">
                  {weather.location} · {weather.condition} ({weather.tempNow}°C)
                </p>
                <p className="text-xs text-slate-600 font-mono tabular-nums">
                  {weather.minTemp}–{weather.maxTemp}°C · {tr('Peluang hujan', 'Rain chance')} {weather.rainProbability}%
                </p>
              </>
            ) : (
              <p className="text-xs text-amber-800">{weatherError || tr('Data cuaca belum tersedia.', 'Weather unavailable.')}</p>
            )}
          </div>
          <button
            onClick={() => void onRefreshWeather()}
            disabled={weatherLoading}
            className="p-2 text-slate-500 hover:text-[#1C1917] rounded-full hover:bg-slate-100 cursor-pointer shrink-0"
            aria-label={tr('Muat semula cuaca', 'Refresh weather')}
          >
            <RefreshCw className={`w-4 h-4 ${weatherLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500 inline-flex items-center gap-1.5">
            <CalendarDays className="w-4 h-4 text-[#16A34A]" />
            {tr('Konteks Kalendar Malaysia', 'Malaysia Calendar Context')}
          </p>
          <p className="text-base font-semibold text-[#1C1917]">
            {weather?.calendarTags?.join(' · ') || tr('Hari Biasa', 'Regular Day')}
          </p>
          <p className="text-xs text-slate-600">
            {tr('Tarikh rujukan:', 'Reference date:')}{' '}
            <span className="font-mono">{formatShortDate(weather?.date || todayISO(), lang)}</span>
          </p>
        </div>
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <label className="block flex-1 space-y-1.5">
            <span className="text-xs font-medium text-slate-700">
              {tr(
                'Catatan Tambahan (Pilihan — cth. Bulan puasa, tempahan pejabat, hujan lebat pagi)',
                'Extra Note (Optional — e.g. Ramadan, office catering order, heavy morning rain)',
              )}
            </span>
            <input
              type="text"
              maxLength={160}
              value={specialEvent}
              onChange={(e) => setSpecialEvent(e.target.value)}
              placeholder={tr('Contoh: Ada pasar malam berdekatan petang ini', 'e.g. Night market nearby this evening')}
              className="w-full px-4 py-2.5 text-[16px] sm:text-sm border border-[#E2E8F0] rounded-full focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A]"
            />
          </label>
          <button
            onClick={() => void handleGenerateForecast()}
            disabled={forecastLoading || menus.length === 0}
            className="inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-semibold bg-gradient-to-r from-[#16A34A] to-[#F97316] text-white rounded-full hover:opacity-95 disabled:opacity-60 transition-opacity cursor-pointer whitespace-nowrap shrink-0 min-h-[42px]"
          >
            <Sparkles className="w-4 h-4" />
            {forecastLoading
              ? tr('Mengira Ramalan AI…', 'Generating AI Plan…')
              : tr('Jana Cadangan Masakan Hari Ini', 'Generate Today’s Cook Plan')}
          </button>
        </div>

        {forecastError && (
          <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
            {forecastError}
          </div>
        )}

        {activeForecast ? (
          <div className="space-y-4 pt-3 border-t border-slate-100">
            <div className="space-y-1">
              <p className="text-xs text-slate-500">
                {tr('Cadangan terkini', 'Latest plan')} · {formatShortDate(activeForecast.date, lang)} · {activeForecast.weatherSummary}
              </p>
              <p className="text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5 inline-block">
                {tr(
                  'Anggaran AI sahaja — bukan jaminan jualan. Sila laras mengikut keadaan semasa gerai anda.',
                  'AI estimate only — not guaranteed sales. Adjust based on live stall conditions.',
                )}
              </p>
              <p className="text-sm font-medium text-[#0F172A] leading-relaxed pt-1">
                {activeForecast.summaryNote}
              </p>
            </div>

            {/* Mobile Forecast Cards */}
            <div className="md:hidden space-y-3">
              {activeForecast.recommendations.map((rec) => {
                const hasLogsForMenu = logs.some((l) => l.menuId === rec.menuId);
                return (
                  <div
                    key={rec.menuId}
                    className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-semibold text-sm text-[#1C1917] leading-snug">
                        {rec.menuName}
                      </p>
                      <span
                        className={`text-xs font-semibold shrink-0 ${
                          rec.wasteRisk === 'tinggi'
                            ? 'text-red-700'
                            : rec.wasteRisk === 'sederhana'
                            ? 'text-[#EA580C]'
                            : 'text-[#15803D]'
                        }`}
                      >
                        {tr('Risiko:', 'Risk:')} {riskLabel(rec.wasteRisk)}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-1 border-t border-slate-200/70">
                      <div>
                        <p className="text-[11px] text-slate-500">{tr('Biasa Masak', 'Baseline')}</p>
                        <p className="font-mono text-sm font-semibold tabular-nums text-slate-700">
                          {rec.baselineQty === 0 && !hasLogsForMenu ? (
                            <span className="font-sans text-xs font-normal italic text-slate-400">
                              {tr('Tiada sejarah', 'No history')}
                            </span>
                          ) : (
                            rec.baselineQty
                          )}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[11px] text-slate-500">{tr('Cadangan AI', 'AI Target')}</p>
                        <p className="font-mono text-lg font-bold tabular-nums text-[#15803D]">
                          {rec.recommendedQty}
                        </p>
                      </div>
                    </div>

                    {rec.reason && (
                      <p className="text-xs text-slate-600 leading-relaxed pt-1 border-t border-slate-200/70">
                        {rec.reason}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Desktop Forecast Table */}
            <div className="hidden md:block overflow-x-auto border border-[#E2E8F0] rounded-xl">
              <table className="w-full text-sm">
                <thead className="bg-[#F8FAFC] text-xs text-slate-600 border-b border-[#E2E8F0]">
                  <tr>
                    <th className="text-left px-4 py-2.5 font-medium">{tr('Menu', 'Menu')}</th>
                    <th className="text-right px-4 py-2.5 font-medium">{tr('Biasa Masak', 'Baseline')}</th>
                    <th className="text-right px-4 py-2.5 font-medium">{tr('Cadangan AI', 'AI Target')}</th>
                    <th className="text-left px-4 py-2.5 font-medium">{tr('Risiko Bazir', 'Waste Risk')}</th>
                    <th className="text-left px-4 py-2.5 font-medium">{tr('Sebab Ringkas', 'Reason')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeForecast.recommendations.map((rec) => {
                    const hasLogsForMenu = logs.some((l) => l.menuId === rec.menuId);
                    return (
                    <tr key={rec.menuId}>
                      <td className="px-4 py-3 font-medium text-[#1C1917]">{rec.menuName}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-500">
                        {rec.baselineQty === 0 && !hasLogsForMenu ? (
                          <span className="font-sans text-xs italic text-slate-400">
                            {tr('Tiada sejarah', 'No history')}
                          </span>
                        ) : (
                          rec.baselineQty
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-[#15803D]">
                        {rec.recommendedQty}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium">
                        <span
                          className={
                            rec.wasteRisk === 'tinggi'
                              ? 'text-red-700'
                              : rec.wasteRisk === 'sederhana'
                              ? 'text-[#EA580C]'
                              : 'text-[#15803D]'
                          }
                        >
                          {riskLabel(rec.wasteRisk)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">{rec.reason}</td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <p className="text-sm text-slate-500 pt-2 border-t border-slate-100">
            {tr(
              'Tekan butang di atas pada awal pagi untuk mendapatkan cadangan jumlah masakan mengikut cuaca semasa.',
              'Click the button above in the morning to get tailored cooking quantities based on today’s weather.',
            )}
          </p>
        )}
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <form
          id="log-jualan-form"
          onSubmit={(e) => void handleLogSubmit(e)}
          className="lg:col-span-5 bg-white border border-[#E2E8F0] rounded-2xl p-6 space-y-4 scroll-mt-24"
        >
          <div className="space-y-1">
            <h3 className="text-base font-semibold text-[#1C1917]">
              {tr('Rekod Jualan & Lebihan Harian', 'Log Daily Sales & Leftovers')}
            </h3>
            <p className="text-xs text-slate-600">
              {tr(
                'AI belajar daripada data sebenar jualan dan lebihan anda setiap hari.',
                'AI learns from your actual daily sales and leftovers.',
              )}
            </p>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">{tr('Pilih Menu', 'Select Menu')}</span>
            <select
              value={logMenuId || menus[0]?.id || ''}
              onChange={(e) => setLogMenuId(e.target.value)}
              disabled={menus.length === 0}
              className="w-full px-4 py-2.5 text-[16px] sm:text-sm border border-[#E2E8F0] rounded-full bg-white focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A]"
            >
              {menus.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({formatRM(m.sellingPrice)})
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">{tr('Tarikh', 'Date')}</span>
            <input
              type="date"
              value={logDate}
              onChange={(e) => setLogDate(e.target.value)}
              required
              className="w-full px-4 py-2.5 text-[16px] sm:text-sm font-mono border border-[#E2E8F0] rounded-full focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A]"
            />
          </label>

          <div className="grid grid-cols-3 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">{tr('Dimasak', 'Cooked')}</span>
              <input
                type="number"
                min="0"
                required
                value={cookedQty}
                onChange={(e) => {
                  setCookedQty(e.target.value);
                  const c = Number(e.target.value) || 0;
                  const s = Number(soldQty) || 0;
                  if (s > c) {
                    setSoldQty(String(c));
                    setWasteQty('0');
                  } else {
                    setWasteQty(String(Math.max(0, c - s)));
                  }
                }}
                className="w-full px-3 py-2 text-[16px] sm:text-sm font-mono tabular-nums border border-[#E2E8F0] rounded-full focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">{tr('Terjual', 'Sold')}</span>
              <input
                type="number"
                min="0"
                required
                value={soldQty}
                onChange={(e) => {
                  const c = Number(cookedQty) || 0;
                  const s = Math.max(0, Math.min(c, Number(e.target.value) || 0));
                  setSoldQty(String(s));
                  setWasteQty(String(Math.max(0, c - s)));
                }}
                className="w-full px-3 py-2 text-[16px] sm:text-sm font-mono tabular-nums border border-[#E2E8F0] rounded-full focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">{tr('Lebihan', 'Leftover')}</span>
              <input
                type="number"
                min="0"
                required
                value={wasteQty}
                onChange={(e) => {
                  const c = Math.max(0, Number(cookedQty) || 0);
                  const s = Math.max(0, Number(soldQty) || 0);
                  const maxWaste = Math.max(0, c - s);
                  const w = Math.max(0, Math.min(maxWaste, Number(e.target.value) || 0));
                  setWasteQty(String(w));
                }}
                className="w-full px-3 py-2 text-[16px] sm:text-sm font-mono tabular-nums border border-[#E2E8F0] rounded-full focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A]"
              />
            </label>
          </div>

          <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={deductStock}
              onChange={(e) => setDeductStock(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-[#16A34A] focus:ring-[#16A34A]"
            />
            <span>
              {tr(
                'Tolak stok bahan mentah di dapur secara automatik mengikut resipi menu ini.',
                'Automatically deduct kitchen ingredients based on this menu’s recipe.',
              )}
            </span>
          </label>

          <button
            type="submit"
            disabled={logSaving || !selectedMenu}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold bg-gradient-to-r from-[#16A34A] to-[#F97316] text-white rounded-full hover:opacity-95 disabled:opacity-60 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            {logSaving ? tr('Menyimpan…', 'Saving…') : tr('Simpan Rekod Harian', 'Save Daily Log')}
          </button>

          {logError && (
            <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
              {logError}
            </p>
          )}
          {logNotice && (
            <p role="status" className="text-xs text-[#15803D] bg-[#F0FDF4] border border-emerald-200 rounded-xl px-3 py-2">
              {logNotice}
            </p>
          )}
          {logWarning.length > 0 && (
            <div
              role="alert"
              className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2.5 space-y-1.5"
            >
              <p className="font-semibold inline-flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-700" />
                {tr(
                  'Perhatian: Semak baki stok / unit bahan',
                  'Attention: Check stock balance / ingredient units',
                )}
              </p>
              <ul className="list-disc list-inside space-y-0.5 text-amber-800">
                {logWarning.map((msg, i) => (
                  <li key={i}>{msg}</li>
                ))}
              </ul>
            </div>
          )}
        </form>

        <div className="lg:col-span-7 bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h3 className="text-base font-semibold text-[#1C1917]">
              {tr('Sejarah Jualan & Lebihan Terkini', 'Recent Sales & Leftovers')}
            </h3>
          </div>
          {/* Mobile List Cards */}
          <div className="md:hidden divide-y divide-slate-100">
            {logs.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-slate-500">
                {tr('Belum ada rekod jualan harian.', 'No daily sales logs yet.')}
              </p>
            ) : (
              logs.slice(0, 12).map((log) => (
                <div key={log.id} className="px-5 py-3.5 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-semibold text-sm text-[#1C1917] truncate">{log.menuName}</p>
                    <p className="text-xs text-slate-500 font-mono tabular-nums">
                      {formatShortDate(log.date, lang)} · {log.cookedQty}/{log.soldQty}/
                      <span className={log.wasteQty >= 10 ? 'text-red-700 font-semibold' : ''}>
                        {log.wasteQty}
                      </span>
                    </p>
                    {log.weatherNote && (
                      <p className="text-[11px] text-slate-500">{log.weatherNote}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`font-mono text-xs font-semibold tabular-nums ${
                        log.profit < 0 ? 'text-red-700' : 'text-[#15803D]'
                      }`}
                    >
                      {formatRM(log.profit)}
                    </span>
                    <button
                      onClick={() => void handleDeleteLog(log.id)}
                      className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                      aria-label={tr('Padam rekod', 'Delete log')}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs text-slate-600">
                <tr>
                  <th className="text-left px-4 py-2.5 font-medium">{tr('Tarikh', 'Date')}</th>
                  <th className="text-left px-4 py-2.5 font-medium">{tr('Menu', 'Menu')}</th>
                  <th className="text-right px-4 py-2.5 font-medium">
                    {tr('Masak / Jual / Bazir', 'Cooked / Sold / Waste')}
                  </th>
                  <th className="text-right px-4 py-2.5 font-medium">{tr('Untung', 'Profit')}</th>
                  <th className="w-10 px-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500">
                      {tr('Belum ada rekod jualan harian.', 'No daily sales logs yet.')}
                    </td>
                  </tr>
                ) : (
                  logs.slice(0, 12).map((log) => (
                    <tr key={log.id}>
                      <td className="px-4 py-2.5 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {formatShortDate(log.date, lang)}
                      </td>
                      <td className="px-4 py-2.5">
                        <p className="font-medium text-[#0F172A]">{log.menuName}</p>
                        {log.weatherNote && (
                          <p className="text-[11px] text-slate-500">{log.weatherNote}</p>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        {log.cookedQty} / {log.soldQty} /{' '}
                        <span className={log.wasteQty >= 10 ? 'text-red-700 font-semibold' : 'text-slate-600'}>
                          {log.wasteQty}
                        </span>
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap ${
                          log.profit < 0 ? 'text-red-700' : 'text-[#15803D]'
                        }`}
                      >
                        {formatRM(log.profit)}
                      </td>
                      <td className="px-2 py-2.5 text-center">
                        <button
                          onClick={() => void handleDeleteLog(log.id)}
                          className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                          aria-label={tr('Padam rekod', 'Delete log')}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Mobile Floating Action Button (+ Rekod Masakan) */}
      <button
        type="button"
        onClick={() => {
          document.getElementById('log-jualan-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }}
        aria-label={tr('Rekod Masakan', 'Log Production')}
        className="lg:hidden fixed right-4 bottom-safe-fab z-20 w-14 h-14 rounded-full bg-gradient-to-r from-[#16A34A] to-[#F97316] text-white shadow-[0_14px_30px_-8px_rgba(22,163,74,0.55)] flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
      >
        <Plus className="w-6 h-6" />
      </button>
    </div>
  );
}
