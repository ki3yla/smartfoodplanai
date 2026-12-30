import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Send, Copy, Check, Trash2 } from 'lucide-react';
import { ConfirmModal } from './ConfirmModal';
import { fetchWithFirebaseAuth } from '../lib/authFetch';
import { useLanguage } from '../lib/i18n';
import { copyTextToClipboard, formatRM, summarizeMenusForAi, summarizeStockForAi } from '../lib/malaysia';
import type {
  ChatMessage,
  DailyLog,
  InventoryItem,
  MenuItem,
  UserProfile,
  WeatherInfo,
} from '../types';

interface AiChatViewProps {
  profile: UserProfile;
  menus: MenuItem[];
  inventory: InventoryItem[];
  logs: DailyLog[];
  weather: WeatherInfo | null;
  messages: ChatMessage[];
  onSendMessage: (
    role: 'user' | 'assistant',
    content: string,
    whatsappDraft?: string,
  ) => Promise<void>;
  onClearHistory: () => Promise<void>;
}

export function AiChatView({
  profile,
  menus,
  inventory,
  logs,
  weather,
  messages,
  onSendMessage,
  onClearHistory,
}: AiChatViewProps) {
  const { lang, tr } = useLanguage();
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const quickPrompts =
    lang === 'en'
      ? [
          'Why is my profit lower this week?',
          'Which menu has the best profit margin?',
          'Draft a WhatsApp order message for low-stock ingredients.',
          'If it rains this afternoon, which menu should I reduce?',
        ]
      : [
          'Kenapa untung minggu ni sikit?',
          'Menu mana yang paling untung & patut dipromosikan?',
          'Buatkan mesej WhatsApp tempah barang stok hampir habis.',
          'Kalau petang ni hujan, menu mana patut dikurangkan masak?',
        ];

  async function askAi(text: string, skipSaveUser = false) {
    const clean = text.trim().slice(0, 1500);
    if (!clean || sending) return;

    if (!skipSaveUser) setDraft('');
    setErrorMsg(null);
    setLastFailedPrompt(null);
    setSending(true);
    try {
      if (!skipSaveUser) {
        await onSendMessage('user', clean);
      }

      const totalRev = logs.reduce((s, l) => s + l.revenue, 0);
      const totalCost = logs.reduce((s, l) => s + l.totalCost, 0);
      const totalProfit = logs.reduce((s, l) => s + l.profit, 0);
      const totalWaste = logs.reduce((s, l) => s + l.wasteQty, 0);

      const baseHistory = messages.slice(-9);
      const dedupedHistory =
        baseHistory.length > 0 &&
        baseHistory[baseHistory.length - 1].role === 'user' &&
        (baseHistory[baseHistory.length - 1].content || '').trim() === clean
          ? baseHistory.slice(0, -1)
          : baseHistory;

      const profitSummary =
        lang === 'en'
          ? `Total sales: ${formatRM(totalRev)}, Cost: ${formatRM(totalCost)}, Net profit: ${formatRM(totalProfit)}, Total waste: ${totalWaste} units across ${logs.length} logs.`
          : `Jumlah jualan: ${formatRM(totalRev)}, Kos: ${formatRM(totalCost)}, Untung bersih: ${formatRM(totalProfit)}, Jumlah lebihan/bazir: ${totalWaste} unit daripada ${logs.length} rekod.`;

      const resp = await fetchWithFirebaseAuth(
        '/api/ai/chat',
        {
          method: 'POST',
          body: JSON.stringify({
            lang,
            message: clean,
            history: dedupedHistory.slice(-8).map((m) => ({
              role: m.role,
              content: (m.content || '').slice(0, 4000),
            })),
            context: {
              shopName: (profile.shopName || 'Smart FoodPlan Shop').slice(0, 100),
              locationCity: (profile.locationCity || 'Malaysia').slice(0, 80),
              weatherSummary: weather?.summary ? weather.summary.slice(0, 200) : undefined,
              menusSummary: summarizeMenusForAi(menus, lang).slice(0, 2500),
              stockSummary: summarizeStockForAi(inventory, lang).slice(0, 2500),
              profitSummary: profitSummary.slice(0, 2000),
            },
          }),
        },
        lang,
      );
      let data: { reply?: string; whatsappDraft?: string; error?: string } = {};
      try {
        data = (await resp.json()) as {
          reply?: string;
          whatsappDraft?: string;
          error?: string;
        };
      } catch {
        throw new Error(
          tr(
            'Pelayan AI menghantar respons tidak sah. Sila cuba lagi.',
            'The AI server returned an unexpected response. Please try again.',
          ),
        );
      }
      if (!resp.ok) {
        throw new Error(data.error || tr('Gagal menghubungi pembantu AI.', 'Unable to reach AI assistant.'));
      }
      await onSendMessage(
        'assistant',
        data.reply || tr('Maaf, tiada jawapan diterima.', 'Sorry, no reply was received.'),
        data.whatsappDraft || '',
      );
    } catch (error) {
      setLastFailedPrompt(clean);
      setErrorMsg(error instanceof Error ? error.message : tr('Ralat sembang AI.', 'AI chat error.'));
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void askAi(draft);
  }

  async function copyDraft(id: string, text: string) {
    setErrorMsg(null);
    const copied = await copyTextToClipboard(text);
    if (copied) {
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 2200);
    } else {
      setErrorMsg(
        tr(
          'Tidak dapat menyalin draf secara automatik. Sila pilih dan salin teks secara manual.',
          'Could not copy automatically. Please select and copy the text manually.',
        ),
      );
    }
  }

  return (
    <div className="space-y-4 max-w-4xl">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#1C1917]">
            {tr('Pembantu Sembang AI', 'Smart AI Chat Assistant')}
          </h2>
          <p className="text-sm text-slate-600">
            {tr(
              'Berbual dalam Bahasa Melayu atau English berdasarkan data sebenar kedai anda & hasilkan mesej WhatsApp pembekal.',
              'Chat in Malay or English using your live shop data and draft ready WhatsApp supplier messages.',
            )}
          </p>
        </div>
        {messages.length > 0 && (
          <button
            onClick={() => setConfirmClearOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-600 border border-[#E2E8F0] bg-white rounded-full hover:bg-slate-50 cursor-pointer shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {tr('Padam Sembang', 'Clear Chat')}
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {quickPrompts.map((q) => (
          <button
            key={q}
            type="button"
            disabled={sending}
            onClick={() => void askAi(q)}
            className="px-4 py-1.5 text-xs font-medium text-slate-700 bg-white border border-[#E2E8F0] rounded-full hover:border-[#16A34A] hover:text-[#15803D] transition-colors cursor-pointer disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>

      <div className="bg-white border border-[#E2E8F0] rounded-2xl flex flex-col min-h-[420px] max-h-[580px]">
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-sm font-semibold text-[#1C1917]">
                {tr(
                  `Hai, saya pembantu pintar ${profile.shopName}.`,
                  `Hi, I’m the smart assistant for ${profile.shopName}.`,
                )}
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                {tr(
                  'Tanya apa sahaja tentang kos resipi, menu paling untung, ramalan cuaca hari ini, atau minta saya siapkan ayat tempahan barang ke WhatsApp pembekal.',
                  'Ask anything about recipe costs, top-margin menus, today’s weather, or request a ready-to-send WhatsApp supplier order message.',
                )}
              </p>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                    msg.role === 'user'
                      ? 'bg-[#1C1917] text-white'
                      : 'bg-[#F8FAFC] border border-[#E2E8F0] text-[#1C1917]'
                  }`}
                >
                  {msg.content}
                </div>

                {msg.whatsappDraft && (
                  <div className="mt-2 max-w-[85%] w-full bg-[#F0FDF4] border border-emerald-200 rounded-2xl p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#15803D]">
                        {tr('Draf Mesej WhatsApp Pembekal', 'WhatsApp Supplier Draft')}
                      </span>
                      <button
                        onClick={() => void copyDraft(msg.id, msg.whatsappDraft || '')}
                        className="inline-flex items-center gap-1 px-3 py-1 text-xs font-medium bg-white border border-emerald-200 rounded-full text-[#15803D] hover:bg-emerald-50 cursor-pointer"
                      >
                        {copiedId === msg.id ? (
                          <>
                            <Check className="w-3.5 h-3.5" /> {tr('Disalin', 'Copied')}
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" /> {tr('Salin', 'Copy')}
                          </>
                        )}
                      </button>
                    </div>
                    <p className="text-xs text-slate-800 whitespace-pre-line leading-relaxed">
                      {msg.whatsappDraft}
                    </p>
                  </div>
                )}
              </div>
            ))
          )}

          {sending && (
            <div className="flex items-start">
              <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl px-4 py-3 text-xs text-slate-500">
                {tr('Sedang menyemak data kedai & menaip jawapan…', 'Checking shop data & typing reply…')}
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {errorMsg && (
          <div className="mx-5 mb-2 flex items-center justify-between gap-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
            <span>{errorMsg}</span>
            {lastFailedPrompt && (
              <button
                type="button"
                disabled={sending}
                onClick={() => void askAi(lastFailedPrompt, true)}
                className="shrink-0 font-semibold underline hover:no-underline cursor-pointer disabled:opacity-50"
              >
                {tr('Cuba Lagi', 'Retry')}
              </button>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="p-4 border-t border-[#E2E8F0] flex items-center gap-2.5">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={1500}
            placeholder={tr('Taip soalan anda dalam Bahasa Melayu…', 'Ask your question in English or Malay…')}
            className="flex-1 px-4 py-2.5 text-[16px] sm:text-sm bg-[#F8FAFC] border border-[#E2E8F0] rounded-full focus:outline-none focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A]"
          />
          <button
            type="submit"
            disabled={sending || !draft.trim()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold bg-gradient-to-r from-[#16A34A] to-[#F97316] text-white rounded-full hover:opacity-95 disabled:opacity-50 cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" />
            {tr('Hantar', 'Send')}
          </button>
        </form>
      </div>

      <ConfirmModal
        open={confirmClearOpen}
        title={tr('Padam Sejarah Sembang?', 'Clear Chat History?')}
        description={tr(
          'Semua perbualan dan draf WhatsApp dalam halaman ini akan dipadam secara kekal.',
          'All messages and WhatsApp drafts on this screen will be permanently deleted.',
        )}
        confirmLabel={tr('Ya, Padam', 'Clear All')}
        loading={clearing}
        onCancel={() => {
          if (!clearing) setConfirmClearOpen(false);
        }}
        onConfirm={async () => {
          setClearing(true);
          try {
            await onClearHistory();
            setConfirmClearOpen(false);
          } finally {
            setClearing(false);
          }
        }}
      />
    </div>
  );
}
