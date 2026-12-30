import { useEffect, useState, type FormEvent } from 'react';
import {
  ChevronDown,
  Eye,
  EyeOff,
  LogIn,
  UserPlus,
  CheckCircle2,
  ArrowDown,
  ArrowRight,
  ChevronLeft,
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

const PREVIEW_MENUS = [
  { qty: 85, unit: 'pkt', name: 'Nasi Lemak', verbMs: 'Masak', verbEn: 'Cook', nounMs: 'Bungkus Hari Ini', nounEn: 'Packs Today', delta: 18 },
  { qty: 45, unit: 'pkt', name: 'Nasi Ayam', verbMs: 'Masak', verbEn: 'Cook', nounMs: 'Bungkus Hari Ini', nounEn: 'Packs Today', delta: 12 },
  { qty: 120, unit: 'pcs', name: 'Karipap', verbMs: 'Goreng', verbEn: 'Fry', nounMs: 'Biji Hari Ini', nounEn: 'Pcs Today', delta: 24 },
];

function useCountUp(target: number, durationMs = 900): number {
  const [value, setValue] = useState(0);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setValue(target);
      return;
    }

    let rafId = 0;
    const start = performance.now();

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(target * eased));
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [target, durationMs]);

  return value;
}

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
  const [formError, setFormError] = useState<string | null>(null);
  const [activeCard, setActiveCard] = useState(0);
  const [mobileStep, setMobileStep] = useState<'welcome' | 'auth'>('welcome');

  useEffect(() => {
    if (authError || authNotice) {
      setMobileStep('auth');
    }
  }, [authError, authNotice]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setActiveCard((prev) => (prev + 1) % PREVIEW_MENUS.length);
    }, 3200);
    return () => window.clearInterval(id);
  }, []);

  const currentPreview = PREVIEW_MENUS[activeCard];
  const animatedPackCount = useCountUp(currentPreview.qty, 780);
  const animatedDelta = useCountUp(currentPreview.delta, 780);
  const animatedProfit = useCountUp(1420, 1250);

  function normalizeEmail(raw: string): string {
    return raw.replace(/[\u200B-\u200D\uFEFF]/g, '').trim().toLowerCase();
  }

  function isValidEmail(raw: string): boolean {
    // Accepts any valid email provider (Gmail, Outlook, Yahoo, iCloud, custom domains)
    const cleaned = normalizeEmail(raw);
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleaned);
  }

  function switchMode(next: 'login' | 'register') {
    setMode(next);
    setFormError(null);
    onClearFeedback();
  }

  function handleInputFocus(e: React.FocusEvent<HTMLInputElement>) {
    window.setTimeout(() => {
      e.target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 260);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    onClearFeedback();

    const cleanName = fullName.trim();
    const cleanEmail = normalizeEmail(email);

    if (mode === 'register' && cleanName.length < 2) {
      setFormError(
        tr(
          'Sila masukkan nama penuh atau nama kedai (sekurang-kurangnya 2 aksara).',
          'Please enter your full name or shop name (at least 2 characters).',
        ),
      );
      return;
    }

    if (!isValidEmail(cleanEmail)) {
      setFormError(
        tr(
          'Sila masukkan alamat emel yang sah (contoh: nama@gmail.com, nama@outlook.com, nama@yahoo.com).',
          'Please enter a valid email address (e.g., name@gmail.com, name@outlook.com, or name@yahoo.com).',
        ),
      );
      return;
    }

    if (mode === 'register' && password.length < 6) {
      setFormError(
        tr(
          'Kata laluan mestilah sekurang-kurangnya 6 aksara.',
          'Password must be at least 6 characters long.',
        ),
      );
      return;
    }

    if (mode === 'login' && !password) {
      setFormError(
        tr('Sila masukkan kata laluan anda.', 'Please enter your password.'),
      );
      return;
    }

    if (mode === 'register') {
      await onEmailSignUp(cleanName, cleanEmail, password);
    } else {
      await onEmailSignIn(cleanEmail, password);
    }
  }

  async function handleForgot() {
    setFormError(null);
    const cleanEmail = normalizeEmail(email);
    if (!isValidEmail(cleanEmail)) {
      setFormError(
        tr(
          'Sila masukkan alamat emel yang sah dahulu untuk menetapkan semula kata laluan.',
          'Please enter a valid email address first to reset your password.',
        ),
      );
      return;
    }
    await onResetPassword(cleanEmail);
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
      {/* Split Login / Register Showcase (Vertical Native Sheet on Mobile, Split Card on Desktop) */}
      <section className="relative min-h-[100dvh] w-full flex flex-col lg:flex-row lg:items-center lg:justify-center p-0 sm:p-0 lg:p-10 overflow-x-clip bg-[#1C1917] lg:bg-[#ECEAE6]">
        {/* Soft ambient backdrop glow (desktop only) */}
        <div
          aria-hidden="true"
          className="hidden lg:block pointer-events-none absolute -top-28 left-1/4 w-[520px] h-[520px] rounded-full bg-[#16A34A]/12 blur-[120px]"
        />
        <div
          aria-hidden="true"
          className="hidden lg:block pointer-events-none absolute bottom-0 right-1/4 w-[480px] h-[480px] rounded-full bg-[#F97316]/12 blur-[110px]"
        />

        {/* Floating Split Card */}
        <div className="relative z-10 w-full flex-1 lg:flex-none lg:max-w-[1140px] min-h-[100dvh] lg:min-h-[670px] bg-[#1C1917] rounded-none lg:rounded-[32px] lg:shadow-[0_28px_80px_-24px_rgba(28,25,23,0.38)] flex flex-col lg:grid lg:grid-cols-12 overflow-hidden animate-hero-card-in">
          {/* LEFT / TOP: Warm Espresso Charcoal Hero (#1C1917) — full-screen Get Started on mobile, compact header on mobile auth, split left on desktop */}
          <div
            className={`lg:col-span-6 relative flex flex-col justify-between items-center text-center px-6 sm:px-10 overflow-hidden shrink-0 lg:pt-9 lg:pb-0 lg:min-h-full ${
              mobileStep === 'welcome'
                ? 'pt-[calc(1.75rem+env(safe-area-inset-top,0px))] pb-0 min-h-[100dvh]'
                : 'pt-[calc(1.5rem+env(safe-area-inset-top,0px))] pb-10 min-h-[27vh]'
            }`}
          >
            {/* Soft ambient drifting green & orange glows inside dark panel */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-16 -left-16 w-72 h-72 rounded-full bg-[#16A34A]/20 blur-[95px] animate-hero-glow"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-8 -right-14 w-64 h-64 rounded-full bg-[#F97316]/18 blur-[90px] animate-hero-glow-alt"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-[22%] left-1/2 -translate-x-1/2 w-56 h-56 rounded-full bg-gradient-to-tr from-[#16A34A]/14 to-[#F97316]/10 blur-[80px] animate-hero-glow"
              style={{ animationDelay: '-3.5s' }}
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

            {/* Mobile top brand bar (only shown on auth sheet step; hidden on desktop and mobile Get Started screen) */}
            {mobileStep === 'auth' && (
              <div className="lg:hidden relative z-10 w-full flex items-center justify-between mb-4">
                <div className="inline-flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setMobileStep('welcome')}
                    aria-label={tr('Kembali ke skrin mula', 'Back to welcome screen')}
                    className="inline-flex items-center justify-center w-8 h-8 -ml-1.5 rounded-full text-stone-300 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer shrink-0"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span
                    aria-hidden="true"
                    className="w-5 h-5 rounded-full bg-gradient-to-tr from-[#16A34A] to-[#F97316] p-[2.5px] shrink-0"
                  >
                    <span className="block w-full h-full rounded-full bg-[#1C1917]" />
                  </span>
                  <span className="text-base font-bold tracking-tight text-white whitespace-nowrap">
                    Smart FoodPlan
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-200 hover:text-white cursor-pointer whitespace-nowrap px-3 py-1.5 rounded-full bg-white/[0.08] border border-white/[0.12]"
                >
                  {mode === 'login' ? (
                    <>
                      <UserPlus className="w-3.5 h-3.5" />
                      {tr('Daftar', 'Sign Up')}
                    </>
                  ) : (
                    <>
                      <LogIn className="w-3.5 h-3.5" />
                      {tr('Log Masuk', 'Sign In')}
                    </>
                  )}
                </button>
              </div>
            )}

            <p
              className={`${
                mobileStep === 'welcome' ? 'block' : 'hidden lg:block'
              } relative z-10 text-xs text-stone-300/80 tracking-wide max-w-sm animate-hero-fade-up`}
            >
              {tr(
                'Perancangan pengeluaran makanan pintar & jimat kos untuk peniaga Malaysia.',
                'Smart, low-cost food production planning for Malaysian kitchens.',
              )}
            </p>

            <div
              className={`relative z-10 lg:mt-7 lg:mb-5 animate-hero-fade-up ${
                mobileStep === 'welcome' ? 'mt-5 mb-4' : 'mt-1 mb-1'
              }`}
              style={{ animationDelay: '120ms' }}
            >
              <h1
                className={`[font-family:monospace] italic font-bold tracking-tight text-white [text-wrap:balance] w-[275.906px] h-[59px] lg:w-auto lg:text-[70px] lg:leading-[59.6px] lg:h-[101.18752px] ${
                  mobileStep === 'welcome'
                    ? 'text-[40px] leading-[36px] sm:text-[56px] sm:leading-[50px]'
                    : 'text-[30px] leading-[32px] sm:text-[38px] sm:leading-[38px]'
                }`}
              >
                {tr('Kawal Kos,', 'Control Cost,')}
                <br />
                <span className="italic bg-gradient-to-r from-[#4ADE80] via-white to-[#FDBA74] bg-clip-text text-transparent animate-hero-gradient">
                  {tr('Elak Membazir.', 'Cut Waste.')}
                </span>
              </h1>
              {mobileStep === 'auth' && (
                <p className="lg:hidden mt-2 text-xs text-stone-300/80 max-w-xs mx-auto">
                  {tr(
                    'Perancangan makanan pintar & jimat kos.',
                    'Smart food production planning for Malaysian kitchens.',
                  )}
                </p>
              )}
            </div>

            {/* Floating & Interactive Tilted Smartphone Preview (shown on mobile Get Started screen & desktop hero) */}
            <div
              className={`${
                mobileStep === 'welcome' ? 'block' : 'hidden lg:block'
              } relative z-10 w-[258px] sm:w-[278px] mx-auto animate-hero-phone will-change-transform group`}
            >
              <div className="w-[266px] h-[423.25px] lg:w-full lg:h-[400.25px] rounded-t-[36px] bg-[#110F0E] border-[6px] border-b-0 border-[#383330] shadow-[0_24px_60px_rgba(0,0,0,0.65)] overflow-hidden transition-transform duration-500 ease-out group-hover:-translate-y-2 group-hover:scale-[1.02]">
                <div className="h-[182.75px] bg-white pt-2.5 px-4 pb-3">
                  <div className="w-16 h-4 bg-[#110F0E] rounded-full mx-auto mb-3" />
                  <div className="flex items-start justify-between text-left gap-2">
                    <div key={activeCard} className="animate-hero-fade-up">
                      <p className="text-[9px] font-medium text-[#16A34A]">
                        {tr('Ramalan AI Pagi Ini', 'Today’s AI Forecast')}
                      </p>
                      <p className="text-sm font-bold text-[#1C1917] leading-snug mt-0.5 tabular-nums">
                        {lang === 'en'
                          ? `${currentPreview.verbEn} ${animatedPackCount} ${currentPreview.nounEn}`
                          : `${currentPreview.verbMs} ${animatedPackCount} ${currentPreview.nounMs}`}
                      </p>
                    </div>
                    <span
                      key={`delta-${activeCard}`}
                      className="text-[10px] font-mono font-semibold text-[#16A34A] shrink-0 animate-hero-fade-up tabular-nums"
                    >
                      +{animatedDelta}%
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
                              animationDelay: `${360 + idx * 80}ms, ${1350 + idx * 240}ms`,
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
                      {tr('Untung Minggu Ini: RM', 'Weekly Profit: RM')}{' '}
                      {animatedProfit.toLocaleString('en-MY')}
                    </span>
                    <Search className="w-3 h-3 text-white/45" />
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {PREVIEW_MENUS.map((item, idx) => {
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
                          <p className="text-[9px] font-mono text-white/95 tabular-nums">
                            {item.qty} {item.unit}
                          </p>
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

            {/* Subtle floating food ingredient orbs around the smartphone (mobile Get Started & desktop hero) */}
            <div
              aria-hidden="true"
              className={`pointer-events-none ${
                mobileStep === 'welcome' ? 'block' : 'hidden lg:block'
              } absolute inset-0 z-10 overflow-hidden`}
            >
              {/* Fresh pandan / herb leaf — upper left of phone */}
              <div className="absolute left-[3%] sm:left-[8%] bottom-[42%] sm:bottom-[34%] w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-white/[0.035] border border-[#4ADE80]/20 backdrop-blur-sm flex items-center justify-center shadow-[0_10px_28px_-10px_rgba(22,163,74,0.45)] animate-ingredient-leaf">
                <svg className="w-4 h-4 sm:w-5 sm:h-5 text-[#4ADE80]/85" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
                  <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
                </svg>
              </div>

              {/* Minimal chili pepper — upper right of phone */}
              <div className="absolute right-[3%] sm:right-[9%] bottom-[46%] sm:bottom-[38%] w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white/[0.035] border border-[#FB923C]/25 backdrop-blur-sm flex items-center justify-center shadow-[0_10px_28px_-10px_rgba(249,115,22,0.4)] animate-ingredient-chili">
                <svg className="w-4 h-4 sm:w-4.5 sm:h-4.5 text-[#FDBA74]/90" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M15.5 4.5c.4 1.3.1 2.7-.8 3.6" />
                  <path d="M12.5 8c2.4.7 4 3 3.4 5.7-.9 4-5.2 6.8-9.5 6.3-1.2-.1-2-.8-1.8-1.6.2-.7 1.1-1.2 2.2-1.7 2.2-1.1 3.5-3.2 3.7-5.5.1-1.5 1-3.5 2-3.2Z" />
                </svg>
              </div>

              {/* Rice grain sprig — lower left of phone */}
              <div className="absolute left-[4%] sm:left-[11%] bottom-[16%] sm:bottom-[13%] w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white/[0.03] border border-white/[0.12] backdrop-blur-sm flex items-center justify-center animate-ingredient-grain">
                <svg className="w-4 h-4 sm:w-4.5 sm:h-4.5 text-stone-200/80" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6 19C10 15 14 10 18 5" />
                  <path d="M11 11c-2.2-.2-3.5-1.5-3.5-3.5 2 .1 3.3 1.3 3.5 3.5Z" />
                  <path d="M14.5 8.5c-2.1-.2-3.2-1.3-3.3-3.1 1.8.1 3 1.1 3.3 3.1Z" />
                  <path d="M12.5 13c.2 2.2 1.5 3.5 3.5 3.5-.1-2-1.3-3.3-3.5-3.5Z" />
                  <path d="M9.5 16c.2 1.8 1.2 2.9 2.9 3-.1-1.7-1.1-2.8-2.9-3Z" />
                </svg>
              </div>

              {/* Citrus / calamansi slice — lower right of phone */}
              <div className="absolute right-[4%] sm:right-[10%] bottom-[18%] sm:bottom-[16%] w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-white/[0.035] border border-[#4ADE80]/20 backdrop-blur-sm flex items-center justify-center shadow-[0_10px_28px_-10px_rgba(22,163,74,0.35)] animate-ingredient-lime">
                <svg className="w-4 h-4 sm:w-5 sm:h-5 text-[#86EFAC]/85" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="8" />
                  <path d="M12 4v16" />
                  <path d="M4 12h16" />
                  <path d="M6.34 6.34l11.32 11.32" />
                  <path d="M17.66 6.34L6.34 17.66" />
                </svg>
              </div>
            </div>

            {/* Mobile-only Get Started CTA bar (shown before Login/Register; desktop unchanged) */}
            {mobileStep === 'welcome' && (
              <div className="lg:hidden pointer-events-none absolute bottom-0 left-0 right-0 z-30 flex items-center justify-center pl-6 pr-16 pt-12 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] bg-gradient-to-t from-[#1C1917] via-[#1C1917]/80 to-transparent">
                <button
                  type="button"
                  onClick={() => {
                    setMobileStep('auth');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="pointer-events-auto w-full max-w-[240px] h-12 inline-flex items-center justify-center gap-2 px-7 text-sm font-semibold text-white rounded-full bg-gradient-to-r from-[#16A34A] to-[#F97316] hover:opacity-95 active:scale-[0.99] transition-all shadow-[0_12px_28px_-8px_rgba(22,163,74,0.5)] cursor-pointer"
                >
                  <span>{tr('Mula Sekarang', 'Get Started')}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}

            <a
              href="#kelebihan"
              aria-label={tr('Lihat ciri-ciri Smart FoodPlan', 'Explore Smart FoodPlan features')}
              className={`${
                mobileStep === 'welcome' ? 'inline-flex' : 'hidden lg:inline-flex'
              } items-center justify-center w-8 h-8 rounded-full border border-[#16A34A]/60 text-[#4ADE80] hover:bg-[#16A34A]/15 transition-colors absolute bottom-[calc(2rem+env(safe-area-inset-bottom,0px))] right-5 lg:bottom-6 lg:right-6 z-30 animate-hero-arrow`}
            >
              <ArrowDown className="w-3.5 h-3.5" />
            </a>
          </div>

          {/* RIGHT / BOTTOM: Crisp White Sign In / Register Sheet (hidden on mobile Get Started step; always visible on desktop) */}
          <div
            className={`lg:col-span-6 flex-1 lg:flex-none lg:h-[685px] -mt-5 lg:mt-0 relative z-20 bg-white rounded-t-[24px] lg:rounded-t-none lg:rounded-l-[36px] px-6 sm:px-12 pt-7 pb-[calc(1.75rem+env(safe-area-inset-bottom,0px))] lg:py-8 ${
              mobileStep === 'welcome' ? 'hidden lg:flex' : 'flex'
            } flex-col justify-between`}
          >
            {/* Top row: Brand + Mode Toggle (desktop only; mobile shows compact bar in dark header) */}
            <div className="hidden lg:flex items-center justify-between gap-4">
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

            {/* Center Form (static, keyboard-friendly 48px pill inputs) */}
            <div className="my-2 lg:my-10 w-full max-w-[360px] mx-auto space-y-5 lg:space-y-6">
              <h2 className="text-2xl lg:text-3xl font-semibold tracking-tight text-[#111827]">
                {mode === 'login'
                  ? tr('Log Masuk', 'Sign In')
                  : tr('Daftar Akaun', 'Sign Up')}
              </h2>

              <form noValidate onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5 lg:space-y-4">
                {mode === 'register' && (
                  <input
                    type="text"
                    name="name"
                    autoComplete="name"
                    autoCapitalize="words"
                    enterKeyHint="next"
                    required
                    maxLength={100}
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    onFocus={handleInputFocus}
                    placeholder={tr('Nama Penuh / Nama Kedai', 'Full Name or Shop Name')}
                    className="w-full h-12 px-5 text-[16px] sm:text-sm text-[#0F172A] placeholder:text-slate-400 bg-white border border-slate-200 rounded-full focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A] transition-colors"
                  />
                )}

                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  inputMode="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="next"
                  required
                  maxLength={160}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  onBlur={(e) => {
                    const cleaned = normalizeEmail(e.target.value);
                    if (cleaned !== e.target.value) setEmail(cleaned);
                  }}
                  onFocus={handleInputFocus}
                  placeholder={tr('Emel Anda (Gmail, Outlook, Yahoo…)', 'Email Address (any provider)')}
                  className="w-full h-12 px-5 text-[16px] sm:text-sm text-[#0F172A] placeholder:text-slate-400 bg-white border border-slate-200 rounded-full focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A] transition-colors"
                />

                <div className="space-y-1.5">
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      name="password"
                      autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      enterKeyHint="go"
                      required
                      minLength={mode === 'register' ? 6 : 1}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      onFocus={handleInputFocus}
                      placeholder={tr('Kata Laluan', 'Password')}
                      className="w-full h-12 pl-5 pr-12 text-[16px] sm:text-sm text-[#0F172A] placeholder:text-slate-400 bg-white border border-slate-200 rounded-full focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A] transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-full text-slate-400 hover:text-slate-700 cursor-pointer"
                      aria-label={
                        showPassword
                          ? tr('Sembunyikan kata laluan', 'Hide password')
                          : tr('Tunjukkan kata laluan', 'Show password')
                      }
                    >
                      {showPassword ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                    </button>
                  </div>
                  {mode === 'register' && (
                    <p className="px-2 text-[11px] text-slate-500">
                      {tr(
                        'Minimum 6 aksara. Mana-mana alamat emel yang sah diterima.',
                        'Minimum 6 characters. Any valid email address is accepted.',
                      )}
                    </p>
                  )}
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

                {(formError || authError) && (
                  <div
                    role="alert"
                    className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-2xl px-4 py-2.5 leading-relaxed"
                  >
                    {formError || authError}
                  </div>
                )}

                {authNotice && (
                  <div
                    role="status"
                    className="text-xs text-[#14532D] bg-[#ECFDF5] border border-emerald-200 rounded-2xl px-4 py-2.5 leading-relaxed"
                  >
                    {authNotice}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={signingIn}
                  className="w-full h-12 inline-flex items-center justify-center gap-2 px-6 text-sm font-semibold text-white rounded-full bg-gradient-to-r from-[#16A34A] to-[#F97316] hover:opacity-95 active:scale-[0.99] transition-all shadow-[0_12px_28px_-10px_rgba(22,163,74,0.45)] disabled:opacity-60 cursor-pointer"
                >
                  {mode === 'register' ? (
                    <UserPlus className="w-4 h-4" />
                  ) : (
                    <LogIn className="w-4 h-4" />
                  )}
                  {signingIn
                    ? tr('Sedang Memproses…', 'Processing…')
                    : mode === 'login'
                    ? tr('Teruskan dengan Emel', 'Continue with Email')
                    : tr('Daftar Akaun', 'Create Account')}
                </button>

                <p className="text-center text-xs text-slate-600 pt-1">
                  {mode === 'login' ? (
                    <>
                      {tr('Belum ada akaun?', "Don't have an account?")}{' '}
                      <button
                        type="button"
                        onClick={() => switchMode('register')}
                        className="font-semibold text-[#15803D] hover:underline cursor-pointer"
                      >
                        {tr('Daftar Sekarang', 'Sign Up')}
                      </button>
                    </>
                  ) : (
                    <>
                      {tr('Sudah ada akaun?', 'Already have an account?')}{' '}
                      <button
                        type="button"
                        onClick={() => switchMode('login')}
                        className="font-semibold text-[#15803D] hover:underline cursor-pointer"
                      >
                        {tr('Log Masuk', 'Sign In')}
                      </button>
                    </>
                  )}
                </p>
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
                className="w-full h-12 inline-flex items-center justify-center gap-2.5 px-5 text-sm font-medium text-[#0F172A] bg-white border border-slate-200 rounded-full hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-60"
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
            <div className="flex items-center justify-between gap-4 text-xs text-slate-500 pt-4 lg:pt-2">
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
