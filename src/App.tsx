import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  LayoutDashboard,
  Sparkles,
  BookOpen,
  Package,
  MessageSquare,
  Store,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { auth, googleProvider } from './lib/firebase';
import { useLanguage, LanguageSwitch } from './lib/i18n';
import {
  addChatMessage,
  clearChatMessages,
  deleteDailyLog,
  deleteInventoryItem,
  deleteMenuItem,
  getUserProfile,
  listChatMessages,
  listDailyLogs,
  listForecasts,
  listInventory,
  listMenus,
  recordDailyProductionLog,
  saveForecast,
  saveInventoryItem,
  saveMenuItem,
  saveUserProfile,
  seedMalaysianSampleData,
} from './lib/db';
import { LandingPage } from './components/LandingPage';
import type {
  AiForecast,
  AppTab,
  ChatMessage,
  DailyLog,
  InventoryItem,
  MenuItem,
  UserProfile,
  WeatherInfo,
} from './types';

const ProfileSetup = lazy(() =>
  import('./components/ProfileSetup').then((m) => ({ default: m.ProfileSetup })),
);
const DashboardView = lazy(() =>
  import('./components/DashboardView').then((m) => ({ default: m.DashboardView })),
);
const MenuCostingView = lazy(() =>
  import('./components/MenuCostingView').then((m) => ({ default: m.MenuCostingView })),
);
const InventoryView = lazy(() =>
  import('./components/InventoryView').then((m) => ({ default: m.InventoryView })),
);
const ProductionPlannerView = lazy(() =>
  import('./components/ProductionPlannerView').then((m) => ({ default: m.ProductionPlannerView })),
);
const AiChatView = lazy(() =>
  import('./components/AiChatView').then((m) => ({ default: m.AiChatView })),
);

export default function App() {
  const { lang, tr } = useLanguage();

  const navItems: Array<{ id: AppTab; label: string; shortLabel: string; icon: typeof LayoutDashboard }> = [
    { id: 'ringkasan', label: tr('Ringkasan', 'Overview'), shortLabel: 'Home', icon: LayoutDashboard },
    { id: 'perancang', label: tr('Perancang AI', 'AI Planner'), shortLabel: tr('Ramalan AI', 'AI Plan'), icon: Sparkles },
    { id: 'stok', label: tr('Stok Dapur', 'Kitchen Stock'), shortLabel: tr('Stok', 'Stock'), icon: Package },
    { id: 'menu', label: tr('Menu & Resipi', 'Menus & Recipes'), shortLabel: 'Menu', icon: BookOpen },
    { id: 'pembantu', label: tr('Pembantu AI', 'AI Assistant'), shortLabel: 'Copilot', icon: MessageSquare },
    { id: 'profil', label: tr('Profil Kedai', 'Shop Profile'), shortLabel: tr('Profil', 'Shop'), icon: Store },
  ];
  const mobileBottomItems = navItems.slice(0, 5);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [checkingVerification, setCheckingVerification] = useState(false);
  const [resendingVerification, setResendingVerification] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);

  const [menus, setMenus] = useState<MenuItem[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [logs, setLogs] = useState<DailyLog[]>([]);
  const [forecasts, setForecasts] = useState<AiForecast[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [workspaceError, setWorkspaceError] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const [weather, setWeather] = useState<WeatherInfo | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AppTab>('ringkasan');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setEmailVerified(Boolean(nextUser?.emailVerified));
      setAuthReady(true);
      if (!nextUser) {
        setProfile(null);
        setProfileLoaded(false);
        setMenus([]);
        setInventory([]);
        setLogs([]);
        setForecasts([]);
        setChatMessages([]);
        setActiveTab('ringkasan');
      }
    });
    return unsub;
  }, []);

  const loadWorkspaceData = useCallback(async (uid: string) => {
    setDataLoading(true);
    setWorkspaceError(false);
    try {
      const [userProf, mList, iList, lList, fList, cList] = await Promise.all([
        getUserProfile(uid),
        listMenus(uid),
        listInventory(uid),
        listDailyLogs(uid),
        listForecasts(uid),
        listChatMessages(uid),
      ]);
      setProfile(userProf);
      setMenus(mList);
      setInventory(iList);
      setLogs(lList);
      setForecasts(fList);
      setChatMessages(cList);
    } catch (error) {
      // Retry once with a freshly issued ID token in case email_verified claim was stale
      if (auth.currentUser && auth.currentUser.uid === uid) {
        try {
          await auth.currentUser.getIdToken(true);
          const [userProf, mList, iList, lList, fList, cList] = await Promise.all([
            getUserProfile(uid),
            listMenus(uid),
            listInventory(uid),
            listDailyLogs(uid),
            listForecasts(uid),
            listChatMessages(uid),
          ]);
          setProfile(userProf);
          setMenus(mList);
          setInventory(iList);
          setLogs(lList);
          setForecasts(fList);
          setChatMessages(cList);
          return;
        } catch (retryErr) {
          console.error('Failed to load workspace after token refresh:', retryErr);
          setWorkspaceError(true);
        }
      } else {
        console.error('Failed to load workspace:', error);
        setWorkspaceError(true);
      }
    } finally {
      setProfileLoaded(true);
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authReady && user && emailVerified) {
      void loadWorkspaceData(user.uid);
    }
  }, [authReady, user, emailVerified, loadWorkspaceData]);

  const fetchWeather = useCallback(
    async (city: string, activeLang: 'ms' | 'en') => {
      setWeatherLoading(true);
      setWeatherError(null);
      try {
        const resp = await fetch(
          `/api/weather?city=${encodeURIComponent(city)}&lang=${activeLang}`,
        );
        const data = (await resp.json()) as WeatherInfo & { error?: string };
        if (!resp.ok) {
          throw new Error(
            data.error ||
              (activeLang === 'en'
                ? 'Unable to fetch weather data.'
                : 'Gagal mendapatkan data cuaca.'),
          );
        }
        setWeather(data);
      } catch (error) {
        setWeatherError(
          error instanceof Error
            ? error.message
            : activeLang === 'en'
            ? 'Weather unavailable.'
            : 'Cuaca tidak tersedia.',
        );
      } finally {
        setWeatherLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (profile?.locationCity) {
      void fetchWeather(profile.locationCity, lang);
    }
  }, [profile?.locationCity, lang, fetchWeather]);

  function mapAuthError(error: unknown): string {
    const code =
      typeof error === 'object' && error !== null && 'code' in error && typeof (error as { code?: unknown }).code === 'string'
        ? (error as { code: string }).code
        : '';
    const raw = error instanceof Error ? error.message : '';
    const combined = `${code} ${raw}`;

    if (combined.includes('popup-closed-by-user') || combined.includes('popup-closed')) {
      return tr('Tingkap log masuk ditutup. Sila cuba lagi.', 'Sign-in window was closed. Please try again.');
    }
    if (combined.includes('popup-blocked')) {
      return tr(
        'Pop-up log masuk disekat oleh pelayar. Sila benarkan pop-up dan cuba lagi.',
        'Sign-in pop-up was blocked by your browser. Please allow pop-ups and try again.',
      );
    }
    if (combined.includes('operation-not-allowed') || combined.includes('PASSWORD_LOGIN_DISABLED')) {
      return tr(
        'Log masuk Emel/Kata Laluan belum diaktifkan di Firebase Console (Authentication → Sign-in method → Email/Password). Aktifkan dahulu untuk membenarkan pendaftaran & log masuk emel, atau gunakan "Continue with Google".',
        'Email/Password sign-in is not enabled yet in Firebase Console (Authentication → Sign-in method → Email/Password). Please enable it there to allow email sign-up and sign-in, or use "Continue with Google".',
      );
    }
    if (combined.includes('account-exists-with-different-credential')) {
      return tr(
        'Akaun dengan emel ini sudah wujud menggunakan kaedah log masuk lain (contohnya Google). Sila log masuk dengan Google.',
        'An account with this email already exists using another sign-in method (such as Google). Please sign in with Google.',
      );
    }
    if (combined.includes('email-already-in-use')) {
      return tr(
        'Emel ini sudah berdaftar. Sila tukar ke Log Masuk (Sign In) atau tekan "Lupa kata laluan?".',
        'This email is already registered. Please switch to Sign In or use "Forgot password?".',
      );
    }
    if (combined.includes('invalid-credential') || combined.includes('wrong-password') || combined.includes('user-not-found')) {
      return tr('Emel atau kata laluan tidak tepat.', 'Incorrect email or password.');
    }
    if (combined.includes('missing-password')) {
      return tr('Sila masukkan kata laluan anda.', 'Please enter your password.');
    }
    if (combined.includes('weak-password')) {
      return tr('Kata laluan mestilah sekurang-kurangnya 6 aksara.', 'Password must be at least 6 characters.');
    }
    if (combined.includes('invalid-email')) {
      return tr('Format emel tidak sah. Contoh: nama@domain.com', 'Invalid email address format. Example: name@domain.com');
    }
    if (combined.includes('too-many-requests')) {
      return tr(
        'Terlalu banyak percubaan dalam masa singkat. Sila tunggu sebentar dan cuba lagi.',
        'Too many attempts in a short time. Please wait a moment and try again.',
      );
    }
    if (combined.includes('user-disabled')) {
      return tr(
        'Akaun ini telah dinyahaktifkan. Sila hubungi pentadbir.',
        'This account has been disabled. Please contact support.',
      );
    }
    if (combined.includes('network-request-failed')) {
      return tr(
        'Ralat rangkaian. Sila semak sambungan internet anda dan cuba lagi.',
        'Network error. Please check your internet connection and try again.',
      );
    }
    return raw || tr('Gagal log masuk. Sila cuba lagi.', 'Sign-in failed. Please try again.');
  }

  async function handleGoogleSignIn() {
    setSigningIn(true);
    setAuthError(null);
    setAuthNotice(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      setActiveTab('ringkasan');
      setEmailVerified(Boolean(cred.user.emailVerified));
    } catch (error) {
      setAuthError(mapAuthError(error));
    } finally {
      setSigningIn(false);
    }
  }

  function normalizeEmail(raw: string): string {
    return raw.replace(/[\u200B-\u200D\uFEFF]/g, '').trim().toLowerCase();
  }

  async function handleEmailSignIn(email: string, password: string) {
    const cleanEmail = normalizeEmail(email);
    setSigningIn(true);
    setAuthError(null);
    setAuthNotice(null);
    try {
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
      setActiveTab('ringkasan');
      if (cred.user.emailVerified) {
        await cred.user.getIdToken(true);
        setEmailVerified(true);
      } else {
        setEmailVerified(false);
        setAuthNotice(
          tr(
            'Akaun ditemui, tetapi emel anda belum disahkan. Sila klik pautan pengesahan di peti masuk atau spam.',
            'Account found, but your email is not verified yet. Please click the verification link in your inbox or spam folder.',
          ),
        );
      }
    } catch (error) {
      setAuthError(mapAuthError(error));
    } finally {
      setSigningIn(false);
    }
  }

  async function handleEmailSignUp(name: string, email: string, password: string) {
    const cleanName = name.trim();
    const cleanEmail = normalizeEmail(email);
    setSigningIn(true);
    setAuthError(null);
    setAuthNotice(null);
    try {
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      if (cleanName) {
        try {
          await updateProfile(cred.user, { displayName: cleanName });
        } catch (profileErr) {
          console.error('updateProfile error after sign-up:', profileErr);
        }
      }
      setActiveTab('ringkasan');
      setEmailVerified(Boolean(cred.user.emailVerified));
      try {
        await sendEmailVerification(cred.user);
        setAuthNotice(
          tr(
            `Akaun berjaya didaftarkan! Pautan pengesahan telah dihantar ke ${cleanEmail}. Sila sahkan emel sebelum masuk ke Dashboard.`,
            `Account created successfully! A verification link was sent to ${cleanEmail}. Please verify your email before entering the Dashboard.`,
          ),
        );
      } catch (verifyErr) {
        setAuthError(
          tr(
            'Akaun berjaya dicipta, tetapi emel pengesahan gagal dihantar buat sementara. Sila tekan "Hantar Semula Emel" di bawah.',
            'Account created, but the verification email could not be sent right now. Please click "Resend Email" below.',
          ),
        );
        console.error('sendEmailVerification error:', verifyErr);
      }
    } catch (error) {
      setAuthError(mapAuthError(error));
    } finally {
      setSigningIn(false);
    }
  }

  async function handleResetPassword(email: string) {
    const cleanEmail = normalizeEmail(email);
    if (!cleanEmail) {
      setAuthError(
        tr('Sila masukkan emel anda dahulu untuk menetapkan semula kata laluan.', 'Please enter your email first to reset your password.'),
      );
      return;
    }
    setSigningIn(true);
    setAuthError(null);
    setAuthNotice(null);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setAuthNotice(
        tr(
          `Pautan tetapan semula kata laluan telah dihantar ke ${cleanEmail}. Sila semak peti masuk atau spam.`,
          `A password reset link has been sent to ${cleanEmail}. Please check your inbox or spam folder.`,
        ),
      );
    } catch (error) {
      setAuthError(mapAuthError(error));
    } finally {
      setSigningIn(false);
    }
  }

  async function handleSaveProfile(
    data: Omit<UserProfile, 'ownerId' | 'createdAt' | 'updatedAt'>,
  ) {
    if (!user) return;
    const isNew = !profile;
    await saveUserProfile(user.uid, data, isNew);
    const updated = await getUserProfile(user.uid);
    setProfile(updated);
  }

  async function handleLoadSampleData() {
    if (!user) return;
    setSeeding(true);
    try {
      await seedMalaysianSampleData(user.uid);
      const [mList, iList, lList] = await Promise.all([
        listMenus(user.uid),
        listInventory(user.uid),
        listDailyLogs(user.uid),
      ]);
      setMenus(mList);
      setInventory(iList);
      setLogs(lList);
    } finally {
      setSeeding(false);
    }
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#ECE8E4] flex items-center justify-center">
        <p className="text-sm text-slate-600">{tr('Memuatkan Smart FoodPlan…', 'Loading Smart FoodPlan…')}</p>
      </div>
    );
  }

  if (!user) {
    return (
      <LandingPage
        onGoogleSignIn={handleGoogleSignIn}
        onEmailSignIn={handleEmailSignIn}
        onEmailSignUp={handleEmailSignUp}
        onResetPassword={handleResetPassword}
        signingIn={signingIn}
        authError={authError}
        authNotice={authNotice}
        onClearFeedback={() => {
          setAuthError(null);
          setAuthNotice(null);
        }}
      />
    );
  }

  if (!emailVerified) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#E2E8F0] rounded-2xl shadow-[0_24px_60px_-20px_rgba(28,25,23,0.18)] p-8 text-center space-y-5">
          <div className="inline-flex items-center gap-2.5 justify-center">
            <span
              aria-hidden="true"
              className="w-6 h-6 rounded-full bg-gradient-to-tr from-[#16A34A] to-[#F97316] p-[3px]"
            >
              <span className="block w-full h-full rounded-full bg-white" />
            </span>
            <span className="text-lg font-bold text-[#1C1917]">Smart FoodPlan</span>
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-bold text-[#1C1917]">
              {tr('Sahkan Emel Anda', 'Verify Your Email')}
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              {tr(
                `Kami telah menghantar pautan pengesahan ke ${user.email}. Sila klik pautan tersebut sebelum membuka ruang kerja kedai.`,
                `We sent a verification link to ${user.email}. Please click it before opening your shop workspace.`,
              )}
            </p>
          </div>
          <div className="space-y-2.5 pt-2">
            <button
              type="button"
              disabled={checkingVerification}
              onClick={async () => {
                setCheckingVerification(true);
                setAuthError(null);
                setAuthNotice(null);
                try {
                  await user.reload();
                  const refreshed = auth.currentUser;
                  if (refreshed?.emailVerified) {
                    await refreshed.getIdToken(true);
                    setUser(refreshed);
                    setEmailVerified(true);
                    setActiveTab('ringkasan');
                  } else {
                    setAuthNotice(
                      tr(
                        'Emel masih belum disahkan. Sila semak peti masuk atau folder spam, kemudian cuba lagi.',
                        'Email is not verified yet. Please check your inbox or spam folder, then try again.',
                      ),
                    );
                  }
                } catch (error) {
                  setAuthError(mapAuthError(error));
                } finally {
                  setCheckingVerification(false);
                }
              }}
              className="w-full py-3 text-sm font-semibold text-white rounded-full bg-gradient-to-r from-[#16A34A] to-[#F97316] hover:opacity-95 transition-opacity cursor-pointer disabled:opacity-60"
            >
              {checkingVerification
                ? tr('Menyemak Pengesahan…', 'Checking Verification…')
                : tr('Saya Sudah Sahkan — Teruskan', 'I’ve Verified — Continue')}
            </button>
            <button
              type="button"
              disabled={resendingVerification}
              onClick={async () => {
                setResendingVerification(true);
                setAuthError(null);
                setAuthNotice(null);
                try {
                  await sendEmailVerification(user);
                  setAuthNotice(
                    tr(
                      `Emel pengesahan baharu telah dihantar ke ${user.email}.`,
                      `A new verification email has been sent to ${user.email}.`,
                    ),
                  );
                } catch (error) {
                  setAuthError(mapAuthError(error));
                } finally {
                  setResendingVerification(false);
                }
              }}
              className="w-full py-2.5 text-sm font-medium text-slate-700 border border-[#E2E8F0] rounded-full hover:bg-slate-50 cursor-pointer disabled:opacity-60"
            >
              {resendingVerification
                ? tr('Menghantar…', 'Sending…')
                : tr('Hantar Semula Emel', 'Resend Email')}
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthError(null);
                setAuthNotice(null);
                void signOut(auth);
              }}
              className="w-full py-2 text-xs text-slate-500 hover:text-[#1C1917] cursor-pointer"
            >
              {tr('Log Keluar', 'Sign Out')}
            </button>
          </div>
          {authError && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2 leading-relaxed">
              {authError}
            </p>
          )}
          {authNotice && (
            <p className="text-xs text-[#15803D] bg-[#F0FDF4] border border-emerald-200 rounded-xl px-3 py-2 leading-relaxed">
              {authNotice}
            </p>
          )}
        </div>
      </div>
    );
  }

  if (!profileLoaded || dataLoading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <p className="text-sm text-slate-600">
          {tr('Menyediakan ruang kerja kedai anda…', 'Preparing your shop workspace…')}
        </p>
      </div>
    );
  }

  if (workspaceError) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#E2E8F0] rounded-2xl p-8 text-center space-y-4">
          <h2 className="text-lg font-bold text-[#1C1917]">
            {tr('Sambungan Ruang Kerja Tergendala', 'Workspace Connection Issue')}
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            {tr(
              'Tidak dapat memuatkan data kedai anda buat masa ini. Sila cuba muat semula.',
              'Unable to load your shop workspace right now. Please try again.',
            )}
          </p>
          <div className="flex flex-col gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => void loadWorkspaceData(user.uid)}
              className="w-full py-2.5 text-sm font-semibold text-white rounded-full bg-gradient-to-r from-[#16A34A] to-[#F97316] hover:opacity-95 cursor-pointer"
            >
              {tr('Cuba Semula', 'Try Again')}
            </button>
            <button
              type="button"
              onClick={() => {
                setWorkspaceError(false);
                void signOut(auth);
              }}
              className="w-full py-2 text-xs text-slate-500 hover:text-[#1C1917] cursor-pointer"
            >
              {tr('Log Keluar', 'Sign Out')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
            <p className="text-sm text-slate-600">
              {tr('Memuatkan borang profil…', 'Loading profile setup…')}
            </p>
          </div>
        }
      >
        <ProfileSetup
          isOnboarding
          initialProfile={{}}
          email={user.email || ''}
          defaultDisplayName={user.displayName || tr('Peniaga', 'Owner')}
          onSave={handleSaveProfile}
        />
      </Suspense>
    );
  }

  const activeNav = navItems.find((n) => n.id === activeTab) || navItems[0];

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex">
      {/* Desktop Dark Sidebar (#1C1917) */}
      <aside className="hidden lg:flex w-[248px] shrink-0 bg-[#1C1917] text-stone-200 flex-col justify-between sticky top-0 h-screen">
        <div>
          <div className="px-6 h-16 flex items-center gap-2.5 border-b border-white/10">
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
          <div className="px-6 py-4 border-b border-white/10">
            <p className="text-sm font-semibold text-white truncate">{profile.shopName}</p>
            <p className="text-xs text-stone-400 capitalize truncate mt-0.5">
              {profile.businessType} · {profile.locationCity}
            </p>
          </div>
          <nav className="p-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm font-medium rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-white/12 text-white'
                      : 'text-stone-400 hover:bg-white/6 hover:text-white'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#4ADE80]' : 'text-stone-400'}`} />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-3 border-t border-white/10 space-y-2">
          <div className="px-3 py-1 flex items-center justify-between gap-2">
            <span className="text-xs text-stone-400">{tr('Bahasa', 'Language')}</span>
            <LanguageSwitch compact dark />
          </div>
          <button
            onClick={() => void signOut(auth)}
            className="w-full flex items-center gap-3 px-4 py-2.5 text-sm font-medium text-stone-300 hover:text-white hover:bg-white/8 rounded-full transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0 text-stone-400" />
            {tr('Log Keluar', 'Sign Out')}
          </button>
        </div>
      </aside>

      {/* Mobile Dark Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] bg-[#1C1917] text-stone-200 h-full flex flex-col justify-between border-r border-white/10">
            <div>
              <div className="px-5 h-16 flex items-center justify-between border-b border-white/10">
                <div className="flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className="w-5 h-5 rounded-full bg-gradient-to-tr from-[#16A34A] to-[#F97316] p-[2.5px] shrink-0"
                  >
                    <span className="block w-full h-full rounded-full bg-[#1C1917]" />
                  </span>
                  <span className="text-base font-bold text-white">Smart FoodPlan</span>
                </div>
                <button
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 text-stone-400 hover:text-white cursor-pointer"
                  aria-label={tr('Tutup menu', 'Close menu')}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="px-5 py-3 border-b border-white/10">
                <p className="text-sm font-semibold text-white truncate">{profile.shopName}</p>
                <p className="text-xs text-stone-400 capitalize truncate">
                  {profile.businessType} · {profile.locationCity}
                </p>
              </div>
              <nav className="p-3 space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-4 py-3 text-sm font-medium rounded-full cursor-pointer ${
                        active ? 'bg-white/12 text-white' : 'text-stone-400 hover:bg-white/6 hover:text-white'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#4ADE80]' : 'text-stone-400'}`} />
                      {item.label}
                    </button>
                  );
                })}
              </nav>
            </div>
            <div className="p-3 border-t border-white/10 space-y-2">
              <div className="px-3 py-1 flex items-center justify-between gap-2">
                <span className="text-xs text-stone-400">{tr('Bahasa', 'Language')}</span>
                <LanguageSwitch compact dark />
              </div>
              <button
                onClick={() => void signOut(auth)}
                className="w-full flex items-center gap-3 px-4 py-3 text-sm font-medium text-stone-300 hover:text-white hover:bg-white/8 rounded-full cursor-pointer"
              >
                <LogOut className="w-4 h-4 shrink-0 text-stone-400" />
                {tr('Log Keluar', 'Sign Out')}
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 pt-safe bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0]">
          <div className="h-16 px-4 sm:px-8 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-[#1C1917] cursor-pointer"
                aria-label={tr('Buka menu', 'Open menu')}
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="text-sm text-slate-500 truncate">
                <span className="hidden sm:inline">{profile.shopName} / </span>
                <span className="font-semibold text-[#1C1917]">{activeNav.label}</span>
              </div>
            </div>

            <button
              onClick={() => setActiveTab('perancang')}
              className="px-4 py-2 text-xs font-semibold bg-gradient-to-r from-[#16A34A] to-[#F97316] text-white rounded-full hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
            >
              {tr('Rancang Hari Ini', 'Plan Today')}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 pb-safe-main lg:pb-8 max-w-[1200px] w-full mx-auto">
          <Suspense
            fallback={
              <div className="py-20 flex items-center justify-center">
                <p className="text-sm text-slate-500">
                  {tr('Memuatkan paparan…', 'Loading view…')}
                </p>
              </div>
            }
          >
            {activeTab === 'ringkasan' && (
              <DashboardView
                profile={profile}
                menus={menus}
                inventory={inventory}
                logs={logs}
                forecasts={forecasts}
                weather={weather}
                onNavigate={setActiveTab}
                onLoadSampleData={handleLoadSampleData}
                seeding={seeding}
              />
            )}

            {activeTab === 'perancang' && (
              <ProductionPlannerView
                profile={profile}
                menus={menus}
                logs={logs}
                forecasts={forecasts}
                weather={weather}
                weatherLoading={weatherLoading}
                weatherError={weatherError}
                onRefreshWeather={() => fetchWeather(profile.locationCity, lang)}
                onSaveForecast={async (data) => {
                  await saveForecast(user.uid, data);
                  setForecasts(await listForecasts(user.uid));
                }}
                onRecordLog={async ({
                  menu,
                  date,
                  cookedQty,
                  soldQty,
                  wasteQty,
                  weatherNote,
                  calendarTag,
                  deductStock,
                }) => {
                  const res = await recordDailyProductionLog(user.uid, menu, inventory, {
                    date,
                    cookedQty,
                    soldQty,
                    wasteQty,
                    weatherNote,
                    calendarTag,
                    deductStock,
                  });
                  const [lList, iList] = await Promise.all([
                    listDailyLogs(user.uid),
                    listInventory(user.uid),
                  ]);
                  setLogs(lList);
                  setInventory(iList);
                  return res;
                }}
                onDeleteLog={async (id) => {
                  await deleteDailyLog(id);
                  setLogs(await listDailyLogs(user.uid));
                }}
              />
            )}

            {activeTab === 'menu' && (
              <MenuCostingView
                menus={menus}
                inventory={inventory}
                targetMarginPct={profile.targetMarginPct}
                onSaveMenu={async (data, existingId) => {
                  await saveMenuItem(user.uid, data, existingId);
                  setMenus(await listMenus(user.uid));
                }}
                onDeleteMenu={async (id) => {
                  await deleteMenuItem(id);
                  setMenus(await listMenus(user.uid));
                }}
                onLoadSampleData={handleLoadSampleData}
                seeding={seeding}
              />
            )}

            {activeTab === 'stok' && (
              <InventoryView
                items={inventory}
                shopName={profile.shopName}
                onSaveItem={async (data, existingId) => {
                  await saveInventoryItem(user.uid, data, existingId);
                  setInventory(await listInventory(user.uid));
                }}
                onDeleteItem={async (id) => {
                  await deleteInventoryItem(id);
                  setInventory(await listInventory(user.uid));
                }}
              />
            )}

            {activeTab === 'pembantu' && (
              <AiChatView
                profile={profile}
                menus={menus}
                inventory={inventory}
                logs={logs}
                weather={weather}
                messages={chatMessages}
                onSendMessage={async (role, content, whatsappDraft) => {
                  await addChatMessage(user.uid, role, content, whatsappDraft);
                  setChatMessages(await listChatMessages(user.uid));
                }}
                onClearHistory={async () => {
                  await clearChatMessages(chatMessages);
                  setChatMessages([]);
                }}
              />
            )}

            {activeTab === 'profil' && (
              <ProfileSetup
                initialProfile={profile}
                email={user.email || profile.email}
                defaultDisplayName={user.displayName || profile.displayName}
                onSave={handleSaveProfile}
              />
            )}
          </Suspense>
        </main>
      </div>

      {/* Mobile Dark Bottom Bar (#1C1917) with safe-area home indicator spacing */}
      <nav
        aria-label={tr('Navigasi utama', 'Primary navigation')}
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#1C1917]/98 backdrop-blur-md border-t border-white/10 px-1.5 pt-2 pb-safe-nav flex items-center justify-around"
      >
        {mobileBottomItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`flex-1 flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-2xl text-[10px] font-medium transition-colors cursor-pointer whitespace-nowrap min-w-0 ${
                active ? 'text-[#4ADE80]' : 'text-stone-400 hover:text-white'
              }`}
            >
              <Icon className="w-[18px] h-[18px] shrink-0" />
              <span className="truncate">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
