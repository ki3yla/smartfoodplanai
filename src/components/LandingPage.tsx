import { useEffect, useState, type FormEvent } from 'react';
import {
  ChevronDown,
  Eye,
  EyeOff,
  LogIn,
  UserPlus,
  CheckCircle2,
  ArrowDown,
  Search,
} from 'lucide-react';
import { useLanguage, type Lang } from '../lib/i18n';
import { MENU_IMAGES } from '../lib/malaysia';

interface LandingPageProps {
  onGoogleSignIn: () => Promise<void>;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailSignUp: (name: string, email: string, password: string) => Promise<void>;
  onResetPassword: (email: string) => Promise<void>;
  signingIn: boolean;
  authError: string | null;
  authNotice: string | null;
  onClearFeedback: () => void;
}

const CHART_BARS = [
  { dayMs: 'Isn', dayEn: 'Mon', total: 82, cost: 48 },
  { dayMs: 'Sel', dayEn: 'Tue', total: 68, cost: 42 },
  { dayMs: 'Rab', dayEn: 'Wed', total: 94, cost: 52 },
  { dayMs: 'Kha', dayEn: 'Thu', total: 76, cost: 46 },
  { dayMs: 'Jum', dayEn: 'Fri', total: 100, cost: 55 },
  { dayMs: 'Sab', dayEn: 'Sat', total: 88, cost: 44 },
  { dayMs: 'Aha', dayEn: 'Sun', total: 92, cost: 49 },
];

export function LandingPage({
  onGoogleSignIn,
  onEmailSignIn,
  onEmailSignUp,
  onResetPassword,
  signingIn,
  authError,
  authNotice,
  onClearFeedback,
}: LandingPageProps) {
  const { lang, setLang, tr } = useLanguage();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [activeCard, setActiveCard] = useState(0);

  const previewMenus = [
    { qty: '85 pkt', name: 'Nasi Lemak', headlineMs: 'Masak 85 Bungkus Hari Ini', headlineEn: 'Cook 85 Packs Today', delta: '+18%' },
    { qty: '45 pkt', name: 'Nasi Ayam', headlineMs: 'Masak 45 Bungkus Hari Ini', headlineEn: 'Cook 45 Packs Today', delta: '+12%' },
    { qty: '120 pcs', name: 'Karipap', headlineMs: 'Goreng 120 Biji Hari Ini', headlineEn: 'Fry 120 Pcs Today', delta: '+24%' },
  ];

  useEffect(() => {
    const id = window.setInterval(() => {
      setActiveCard((prev) => (prev + 1) % 3);
    }, 3000);
    return () => window.clearInterval(id);
  }, []);

  const currentPreview = previewMenus[activeCard];

  function switchMode(next: 'login' | 'register') {
    setMode(next);
    onClearFeedback();
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (mode === 'register') {
      await onEmailSignUp(fullName.trim(), email.trim(), password);
    } else {
      await onEmailSignIn(email.trim(), password);
    }
  }

  async function handleForgot() {
    await onResetPassword(email.trim());
  }

  const benefits = [
    {
      num: '01',
      title: tr('Tak Membazir Makanan & Bahan Basah', 'Cut Food & Fresh Ingredient Waste'),
      desc: tr(
        'Tidak lagi masak terlalu banyak pada hari kurang pelanggan seperti waktu hujan. Ayam, santan, dan sayur tidak terbuang.',
        'Stop over-cooking on slow or rainy days. Chicken, coconut milk, and fresh greens stay saved instead of going in the bin.',
      ),
    },
    {
      num: '02',
      title: tr('Jaga Untung Bila Harga Barang Naik', 'Protect Profit When Market Prices Rise'),
      desc: tr(
        'Apabila harga telur atau cili di pasar naik, aplikasi terus kira semula kos sebungkus supaya anda tahu margin sebenar.',
        'Whenever egg or chili prices spike, the app recalculates your cost per pack immediately so you always know your real margin.',
      ),
    },
    {
      num: '03',
      title: tr('Tak Kelam-Kabut Barang Habis', 'No Last-Minute Stockout Panic'),
      desc: tr(
        'Peringatan awal sebelum stok dapur susut, supaya anda sempat beli borong dan elak belanja mahal saat akhir.',
        'Get early restock reminders before supplies run dry so you can buy wholesale instead of paying retail prices last minute.',
      ),
    },
    {
      num: '04',
      title: tr('Jimat Masa Mengira Setiap Malam', 'Save Hours of Nightly Bookkeeping'),
      desc: tr(
        'Stok dapur ditolak automatik setiap kali anda rekod jumlah masakan harian bersama kiraan untung rugi segera.',
        'Kitchen stock deducts automatically when you log daily batches, paired with instant daily profit-and-loss calculations.',
      ),
    },
    {
      num: '05',
      title: tr('Murah, Ringkas & Mesra Telefon', 'Affordable, Simple & Phone-Friendly'),
      desc: tr(
        'Dibina khas untuk peniaga gerai, home-based, dan katering kecil Malaysia tanpa bahasa perakaunan yang rumit.',
        'Built for Malaysian food stalls, home bakers, and small caterers—zero complex accounting jargon needed.',
      ),
    },
  ];

  const aiFeatures = [
    {
      title: tr('Ramalan Jualan Harian', 'Daily Sales Forecast'),
      desc: tr(
        'AI meneliti sejarah jualan lepas, cuaca tempatan sebenar, serta kalendar Malaysia (minggu gaji, hujung minggu, cuti sekolah) untuk mencadangkan kuantiti masakan pagi.',
        'AI reviews past sales, live local weather, and Malaysia’s calendar (payday week, weekends, school holidays) to recommend morning batch sizes.',
      ),
      example: tr(
        '“Hari ini diramal hujan petang, cukup masak 70 bungkus nasi lemak sahaja (biasanya 100 bungkus).”',
        '“Afternoon rain is expected today—cook 70 packs of nasi lemak instead of your usual 100 packs.”',
      ),
    },
    {
      title: tr('Kira Kos & Cadang Resipi Jimat', 'Recipe Costing & Saving Tips'),
      desc: tr(
        'Kira kos bahan mentah per periuk dan sebungkus secara tepat, diikuti cadangan penjimatan halal dan pembelian borong.',
        'Calculate exact ingredient cost per pot and per pack, paired with practical halal wholesale buying tips.',
      ),
      example: tr(
        '“Beli ikan bilis & cili kering pek borong 2kg untuk jimat sekitar RM0.18 sebungkus.”',
        '“Buy anchovies and dried chilies in 2kg wholesale packs to save around RM0.18 per pack.”',
      ),
    },
    {
      title: tr('Peringatan Stok & Senarai Beli Automatik', 'Auto Stock Deduction & Restock Alerts'),
      desc: tr(
        'Setiap rekod pengeluaran menolak baki bahan di dapur secara automatik dan mengesan tarikh luput yang semakin dekat.',
        'Every production log automatically deducts kitchen stock and flags ingredients nearing expiry.',
      ),
      example: tr(
        '“Stok tepung gandum dan santan tinggal sedikit. Sedia untuk pesan semula hari ini.”',
        '“Flour and coconut milk are running low. Ready to restock today.”',
      ),
    },
    {
      title: tr('Amaran Awal Untung Menipis', 'Early Low-Margin Warnings'),
      desc: tr(
        'Memantau harga bahan mentah berbanding harga jualan menu supaya anda sempat laraskan harga atau saiz hidangan.',
        'Watches ingredient prices against menu selling prices so you can adjust pricing before profits shrink.',
      ),
      example: tr(
        '“Harga ayam tinggi minggu ini. Margin Nasi Ayam turun bawah sasaran 40%.”',
        '“Chicken prices rose this week. Chicken Rice margin fell below your 40% target.”',
      ),
    },
    {
      title: tr('Pembantu Sembang AI (BM / EN)', 'Smart AI Chat Assistant (BM / EN)'),
      desc: tr(
        'Berbual seperti di WhatsApp untuk tanya prestasi jualan, semak menu paling untung, dan hasilkan ayat tempahan barang ke pembekal.',
        'Chat naturally to ask about weekly profits, check top-margin menus, and draft supplier restock orders.',
      ),
      example: tr(
        'Siap copy & paste mesej WhatsApp terus kepada pembekal pasar borong.',
        'Copy-and-paste WhatsApp supplier messages ready in one tap.',
      ),
    },
  ];

  return (
    <div className="min-h-screen bg-[#ECE8E4] text-[#0F172A]">
      {/* Split Login / Register Showcase */}
      <section className="relative min-h-screen w-full flex items-center justify-center p-4 sm:p-6 lg:p-10 overflow-hidden bg-[#ECEAE6]">
        {/* Soft ambient backdrop glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 left-1/4 w-[520px] h-[520px] rounded-full bg-[#16A34A]/12 blur-[120px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 right-1/4 w-[480px] h-[480px] rounded-full bg-[#F97316]/12 blur-[110px]"
        />

        {/* Floating Split Card */}
        <div className="relative z-10 w-full max-w-[1140px] min-h-[670px] bg-[#1C1917] rounded-[32px] shadow-[0_28px_80px_-24px_rgba(28,25,23,0.38)] grid lg:grid-cols-12 overflow-hidden">
          {/* LEFT: Warm Espresso Charcoal Panel (#1C1917) */}
          <div className="lg:col-span-6 relative flex flex-col justify-between items-center text-center px-6 sm:px-10 pt-9 pb-0 overflow-hidden min-h-[450px] lg:min-h-full">
            {/* Soft ambient drifting glows inside dark panel */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-16 -left-16 w-64 h-64 rounded-full bg-[#16A34A]/14 blur-[90px] animate-hero-glow"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-10 -right-14 w-56 h-56 rounded-full bg-[#F97316]/12 blur-[85px] animate-hero-glow"
              style={{ animationDelay: '-4s' }}
            />

            {/* Animated concentric radar rings */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-[18%] left-1/2 w-[310px] h-[310px] rounded-full border border-white/[0.08] animate-hero-ring"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-[12%] left-1/2 w-[420px] h-[420px] rounded-full border border-white/[0.05] animate-hero-ring"
              style={{ animationDelay: '-1.8s' }}
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-[6%] left-1/2 w-[520px] h-[520px] rounded-full border border-[#16A34A]/[0.08] animate-hero-ring"
              style={{ animationDelay: '-3.4s' }}
            />

            <p className="relative z-10 text-xs text-stone-300/80 tracking-wide max-w-sm animate-hero-fade-up">
              {tr(
                'Perancangan pengeluaran makanan pintar & jimat kos untuk peniaga Malaysia.',
                'Smart, low-cost food production planning for Malaysian kitchens.',
              )}
            </p>

            <div
              className="relative z-10 mt-7 mb-5 animate-hero-fade-up"
              style={{ animationDelay: '120ms' }}
            >
              <h1 className="[font-family:monospace] text-[70px] leading-[59.6px] font-bold tracking-tight text-white [text-wrap:balance]">
                {tr('Kawal Kos,', 'Control Cost,')}
                <br />
                <span className="bg-gradient-to-r from-[#4ADE80] via-white to-[#FDBA74] bg-clip-text text-transparent animate-hero-gradient">
                  {tr('Elak Membazir.', 'Cut Waste.')}
                </span>
              </h1>
            </div>

            {/* Floating & Interactive Tilted Smartphone Preview */}
            <div className="relative z-10 w-[256px] sm:w-[278px] mx-auto animate-hero-phone will-change-transform group">
              <div className="rounded-t-[36px] bg-[#110F0E] border-[6px] border-b-0 border-[#383330] shadow-[0_24px_60px_rgba(0,0,0,0.65)] overflow-hidden transition-transform duration-500 ease-out group-hover:-translate-y-2 group-hover:scale-[1.02]">
                <div className="bg-white pt-2.5 px-4 pb-3">
                  <div className="w-16 h-4 bg-[#110F0E] rounded-full mx-auto mb-3" />
                  <div className="flex items-start justify-between text-left gap-2">
                    <div key={activeCard} className="animate-hero-fade-up">
                      <p className="text-[9px] font-medium text-[#16A34A]">
                        {tr('Ramalan AI Pagi Ini', 'Today’s AI Forecast')}
                      </p>
                      <p className="text-sm font-bold text-[#1C1917] leading-snug mt-0.5 tabular-nums">
                        {lang === 'en' ? currentPreview.headlineEn : currentPreview.headlineMs}
                      </p>
                    </div>
                    <span
                      key={`delta-${activeCard}`}
                      className="text-[10px] font-mono font-semibold text-[#16A34A] shrink-0 animate-hero-fade-up tabular-nums"
                    >
                      {currentPreview.delta}
                    </span>
                  </div>

                  {/* Animated Mini Bar Chart */}
                  <div className="mt-3 relative flex items-end justify-between gap-1.5 h-[72px] px-1">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute left-0 right-0 bottom-[42%] border-t border-dashed border-slate-300"
                    />
                    {CHART_BARS.map((bar, idx) => (
                      <div key={bar.dayEn} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                        <div className="w-full h-full bg-slate-100 rounded-sm overflow-hidden flex items-end">
                          <div
                            className="w-full bg-gradient-to-t from-[#16A34A] to-[#F97316] rounded-sm animate-hero-bar will-change-transform"
                            style={{
                              height: `${Math.round((bar.total - bar.cost) * 1.45)}%`,
                              animationDelay: `${360 + idx * 75}ms, ${1150 + idx * 240}ms`,
                            }}
                          />
                        </div>
                        <span className="text-[8px] text-slate-500 font-medium">
                          {lang === 'en' ? bar.dayEn : bar.dayMs}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Dark bottom section inside phone */}
                <div className="bg-[#1C1917] px-3.5 pt-3 pb-4 text-left space-y-2.5">
                  <div className="flex items-center justify-between text-white/80">
                    <span className="text-[10px] font-medium tabular-nums">
                      {tr('Untung Minggu Ini: RM 1,420', 'Weekly Profit: RM 1,420')}
                    </span>
                    <Search className="w-3 h-3 text-white/45" />
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {previewMenus.map((item, idx) => {
                      const isActive = idx === activeCard;
                      return (
                        <button
                          key={item.name}
                          type="button"
                          onClick={() => setActiveCard(idx)}
                          className={`rounded-lg p-2 text-left transition-all duration-500 cursor-pointer border ${
                            isActive
                              ? 'bg-white/[0.12] border-[#16A34A]/60 -translate-y-0.5 shadow-[0_6px_16px_-6px_rgba(22,163,74,0.45)]'
                              : 'bg-white/[0.05] border-white/[0.06] hover:bg-white/[0.08]'
                          }`}
                        >
                          <p className="text-[9px] font-mono text-white/95 tabular-nums">{item.qty}</p>
                          <p
                            className={`text-[8px] mt-1.5 truncate transition-colors ${
                              isActive ? 'text-[#4ADE80]' : 'text-stone-400'
                            }`}
                          >
                            {item.name}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                  <div className="pt-1 flex justify-center">
                    <span className="w-6 h-6 rounded-full bg-gradient-to-tr from-[#16A34A] to-[#F97316] p-[2px] animate-hero-spin-slow">
                      <span className="block w-full h-full rounded-full bg-[#1C1917]" />
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <a
              href="#kelebihan"
              aria-label={tr('Lihat ciri-ciri Smart FoodPlan', 'Explore Smart FoodPlan features')}
              className="hidden lg:inline-flex items-center justify-center w-8 h-8 rounded-full border border-[#16A34A]/60 text-[#4ADE80] hover:bg-[#16A34A]/15 transition-colors absolute bottom-6 right-6 animate-hero-arrow"
            >
              <ArrowDown className="w-3.5 h-3.5" />
            </a>
          </div>

          {/* RIGHT: Crisp White Sign In / Register Panel */}
          <div className="lg:col-span-6 bg-white lg:rounded-l-[36px] px-7 sm:px-12 py-8 flex flex-col justify-between">
            {/* Top row: Brand + Mode Toggle */}
            <div className="flex items-center justify-between gap-4">
              <div className="inline-flex items-center gap-2.5 shrink-0">
                <span
                  aria-hidden="true"
                  className="w-6 h-6 rounded-full bg-gradient-to-tr from-[#16A34A] to-[#F97316] p-[3px] shrink-0"
                >
                  <span className="block w-full h-full rounded-full bg-white" />
                </span>
                <span className="text-lg font-bold tracking-tight text-[#1C1917] whitespace-nowrap">
                  Smart FoodPlan
                </span>
              </div>

              <button
                type="button"
                onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#0F172A] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {mode === 'login' ? (
                  <>
                    <UserPlus className="w-4 h-4" />
                    {tr('Daftar', 'Sign Up')}
                  </>
                ) : (
                  <>
                    <LogIn className="w-4 h-4" />
                    {tr('Log Masuk', 'Sign In')}
                  </>
                )}
              </button>
            </div>

            {/* Center Form */}
            <div className="my-10 w-full max-w-[360px] mx-auto space-y-6">
              <h2 className="text-3xl font-semibold tracking-tight text-[#111827]">
                {mode === 'login'
                  ? tr('Log Masuk', 'Sign In')
                  : tr('Daftar Akaun', 'Sign Up')}
              </h2>

              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
                {mode === 'register' && (
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={tr('Nama Penuh / Nama Kedai', 'Full Name or Shop Name')}
                    className="w-full px-5 py-3.5 text-sm text-[#0F172A] placeholder:text-slate-400 bg-white border border-slate-200 rounded-full focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A] transition-colors"
                  />
                )}

                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={tr('Emel Anda', 'Email Address')}
                  className="w-full px-5 py-3.5 text-sm text-[#0F172A] placeholder:text-slate-400 bg-white border border-slate-200 rounded-full focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A] transition-colors"
                />

                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={tr('Kata Laluan', 'Password')}
                    className="w-full pl-5 pr-12 py-3.5 text-sm text-[#0F172A] placeholder:text-slate-400 bg-white border border-slate-200 rounded-full focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A] transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label={
                      showPassword
                        ? tr('Sembunyikan kata laluan', 'Hide password')
                        : tr('Tunjukkan kata laluan', 'Show password')
                    }
                  >
                    {showPassword ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  </button>
                </div>

                {mode === 'login' && (
                  <div className="px-2">
                    <button
                      type="button"
                      onClick={() => void handleForgot()}
                      disabled={signingIn}
                      className="text-xs font-medium text-[#15803D] hover:underline cursor-pointer disabled:opacity-60"
                    >
                      {tr('Lupa kata laluan?', 'Forgot password?')}
                    </button>
                  </div>
                )}

                {authError && (
                  <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-2xl px-4 py-2.5 leading-relaxed">
                    {authError}
                  </div>
                )}

                {authNotice && (
                  <div className="text-xs text-[#14532D] bg-[#ECFDF5] border border-emerald-200 rounded-2xl px-4 py-2.5 leading-relaxed">
                    {authNotice}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={signingIn}
                  className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-6 text-sm font-semibold text-white rounded-full bg-gradient-to-r from-[#16A34A] to-[#F97316] hover:opacity-95 active:scale-[0.99] transition-all shadow-[0_12px_28px_-10px_rgba(22,163,74,0.45)] disabled:opacity-60 cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  {signingIn
                    ? tr('Sedang Memproses…', 'Processing…')
                    : mode === 'login'
                    ? tr('Log Masuk', 'Sign In')
                    : tr('Daftar Akaun', 'Create Account')}
                </button>
              </form>

              <div className="flex items-center gap-3 text-xs text-slate-400">
                <span className="h-px flex-1 bg-slate-200" />
                <span>{tr('atau teruskan dengan', 'or continue with')}</span>
                <span className="h-px flex-1 bg-slate-200" />
              </div>

              <button
                type="button"
                onClick={() => void onGoogleSignIn()}
                disabled={signingIn}
                className="w-full inline-flex items-center justify-center gap-2.5 py-3 px-5 text-sm font-medium text-[#0F172A] bg-white border border-slate-200 rounded-full hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-60"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
                  />
                </svg>
                {tr('Masuk dengan Google', 'Continue with Google')}
              </button>
            </div>

            {/* Bottom row: Copyright + Features + Language Select */}
            <div className="flex items-center justify-between gap-4 text-xs text-slate-500 pt-2">
              <span className="truncate">© 2026 Smart FoodPlan</span>

              <div className="flex items-center gap-4 shrink-0">
                <a href="#kelebihan" className="hover:text-[#0F172A] transition-colors whitespace-nowrap">
                  {tr('Ciri-Ciri', 'Features')}
                </a>
                <label className="relative inline-flex items-center cursor-pointer">
                  <span className="sr-only">{tr('Pilih Bahasa', 'Select Language')}</span>
                  <select
                    value={lang}
                    onChange={(e) => setLang(e.target.value as Lang)}
                    className="appearance-none bg-transparent pr-5 py-1 text-xs font-medium text-[#0F172A] focus:outline-none cursor-pointer"
                  >
                    <option value="ms">Bahasa Melayu</option>
                    <option value="en">English</option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-500 pointer-events-none absolute right-0" />
                </label>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Benefits Section */}
      <section id="kelebihan" className="border-t border-slate-200 bg-white">
        <div className="max-w-[1140px] mx-auto px-6 py-16 lg:py-20">
          <div className="max-w-2xl space-y-3">
            <h2 className="text-2xl lg:text-3xl font-bold tracking-tight text-[#0F172A]">
              {tr('Kelebihan kepada peniaga kecil Malaysia', 'Built for Malaysian small-scale producers')}
            </h2>
            <p className="text-sm lg:text-base text-slate-600 leading-relaxed">
              {tr(
                'Direka supaya satu orang peniaga boleh urus stok, kos resipi, dan perancangan harian dengan tenang.',
                'Designed so a solo owner can manage inventory, recipe costs, and daily planning calmly from one screen.',
              )}
            </p>
          </div>

          <div className="mt-10 grid md:grid-cols-2 lg:grid-cols-3 gap-x-10 gap-y-8">
            {benefits.map((b) => (
              <div key={b.num} className="pt-5 border-t border-slate-200 space-y-2">
                <span className="font-mono text-xs text-slate-500 tabular-nums">{b.num}</span>
                <h3 className="text-base font-semibold text-[#0F172A]">{b.title}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">{b.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* AI Features Section */}
      <section id="ciri-ai" className="border-t border-slate-200 bg-[#F8FAFC]">
        <div className="max-w-[1140px] mx-auto px-6 py-16 lg:py-20">
          <div className="grid lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-5 space-y-5 lg:sticky lg:top-12">
              <h2 className="text-2xl lg:text-3xl font-bold tracking-tight text-[#0F172A]">
                {tr('Lima ciri AI sepanjang hari berniaga', 'Five AI features throughout your trading day')}
              </h2>
              <p className="text-sm lg:text-base text-slate-600 leading-relaxed">
                {tr(
                  'Dari semakan cuaca awal pagi sehingga tutup kiraan untung rugi malam, setiap cadangan berdasarkan data sebenar kedai anda.',
                  'From morning weather checks to closing profit-and-loss counts at night, every tip uses your shop’s real data.',
                )}
              </p>
              <div className="grid grid-cols-3 gap-3 pt-2">
                <div className="aspect-[4/3] rounded-lg overflow-hidden bg-slate-200">
                  <img src={MENU_IMAGES.nasiLemak} alt="Nasi Lemak" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                </div>
                <div className="aspect-[4/3] rounded-lg overflow-hidden bg-slate-200">
                  <img src={MENU_IMAGES.nasiAyam} alt="Nasi Ayam" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                </div>
                <div className="aspect-[4/3] rounded-lg overflow-hidden bg-slate-200">
                  <img src={MENU_IMAGES.karipap} alt="Karipap" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                </div>
              </div>
              <div className="pt-2 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#166534] shrink-0" />
                  {tr('Data kedai peribadi', 'Private cloud storage')}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#166534] shrink-0" />
                  {tr('Cuaca langsung Malaysia', 'Live Malaysia weather')}
                </span>
              </div>
            </div>

            <div className="lg:col-span-7 divide-y divide-slate-200 border-t border-b border-slate-200">
              {aiFeatures.map((feat, idx) => (
                <div key={feat.title} className="py-6 space-y-2">
                  <div className="flex items-baseline gap-3">
                    <span className="font-mono text-xs text-[#16A34A] tabular-nums">0{idx + 1}.</span>
                    <h3 className="text-base font-semibold text-[#0F172A]">{feat.title}</h3>
                  </div>
                  <p className="pl-7 text-sm text-slate-600 leading-relaxed">{feat.desc}</p>
                  <p className="pl-7 text-sm text-[#14532D] font-medium">{feat.example}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
