import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '1mb' }));

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

function hasGeminiApiKey(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

// --- Firebase ID Token Verification & AI Rate Limiting ---

const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

function resolveFirebaseProjectId(): string {
  const fromEnv = process.env.FIREBASE_PROJECT_ID?.trim();
  if (fromEnv) return fromEnv;
  try {
    const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { projectId?: unknown };
      if (typeof parsed.projectId === 'string' && parsed.projectId.trim()) {
        return parsed.projectId.trim();
      }
    }
  } catch {
    // Fail closed below if projectId cannot be determined
  }
  return '';
}

const FIREBASE_PROJECT_ID = resolveFirebaseProjectId();

let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;
let lastCertFetchAt = 0;
const CERT_REFRESH_COOLDOWN_MS = 30_000;

async function getFirebasePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  const hasCerts = Object.keys(cachedCerts).length > 0;
  if (hasCerts && !forceRefresh && now < certsExpiresAt) {
    return cachedCerts;
  }
  if (hasCerts && forceRefresh && now - lastCertFetchAt < CERT_REFRESH_COOLDOWN_MS) {
    return cachedCerts;
  }

  lastCertFetchAt = now;
  const resp = await fetch(FIREBASE_CERTS_URL, { signal: AbortSignal.timeout(6000) });
  if (!resp.ok) {
    if (hasCerts) return cachedCerts;
    throw new Error(`Unable to fetch Firebase public certificates (HTTP ${resp.status}).`);
  }
  const json = (await resp.json()) as Record<string, unknown>;
  const validCerts: Record<string, string> = {};
  for (const [kid, pem] of Object.entries(json)) {
    if (typeof pem === 'string' && pem.includes('BEGIN CERTIFICATE')) {
      validCerts[kid] = pem;
    }
  }
  if (Object.keys(validCerts).length === 0) {
    throw new Error('Firebase public certificate response was empty.');
  }

  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Math.min(86_400, Math.max(300, Number(maxAgeMatch[1]))) : 3600;
  cachedCerts = validCerts;
  certsExpiresAt = now + maxAgeSec * 1000;
  return cachedCerts;
}

function decodeBase64UrlJson<T>(segment: string): T | null {
  try {
    const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const raw = Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function decodeBase64UrlBuffer(segment: string): Buffer | null {
  try {
    if (!/^[A-Za-z0-9_-]+$/.test(segment)) return null;
    const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    return Buffer.from(padded + '='.repeat(padLen), 'base64');
  } catch {
    return null;
  }
}

interface VerifiedFirebaseToken {
  uid: string;
  emailVerified: boolean;
}

async function verifyFirebaseIdToken(token: string): Promise<VerifiedFirebaseToken> {
  if (!FIREBASE_PROJECT_ID) {
    throw new Error('AUTH_CONFIG_MISSING');
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('AUTH_TOKEN_INVALID');
  }
  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: unknown; kid?: unknown }>(headerB64);
  const payload = decodeBase64UrlJson<Record<string, unknown>>(payloadB64);
  const signature = decodeBase64UrlBuffer(signatureB64);

  if (
    !header ||
    !payload ||
    !signature ||
    header.alg !== 'RS256' ||
    typeof header.kid !== 'string' ||
    !header.kid
  ) {
    throw new Error('AUTH_TOKEN_INVALID');
  }

  let certs = await getFirebasePublicCerts(false);
  let certPem = certs[header.kid];
  if (!certPem) {
    certs = await getFirebasePublicCerts(true);
    certPem = certs[header.kid];
  }
  if (!certPem) {
    throw new Error('AUTH_TOKEN_INVALID');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const isSigValid = verifier.verify(certPem, signature);
  if (!isSigValid) {
    throw new Error('AUTH_TOKEN_INVALID');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`;
  const aud = payload.aud;
  const iss = payload.iss;
  const sub = payload.sub;
  const exp = Number(payload.exp);
  const iat = Number(payload.iat);
  const authTime = payload.auth_time !== undefined ? Number(payload.auth_time) : 0;

  if (
    aud !== FIREBASE_PROJECT_ID ||
    iss !== expectedIssuer ||
    typeof sub !== 'string' ||
    sub.length < 1 ||
    sub.length > 128 ||
    !Number.isFinite(exp) ||
    exp <= nowSec ||
    !Number.isFinite(iat) ||
    iat > nowSec + 60 ||
    (authTime !== 0 && (!Number.isFinite(authTime) || authTime > nowSec + 60))
  ) {
    throw new Error('AUTH_TOKEN_INVALID');
  }

  return {
    uid: sub,
    emailVerified: payload.email_verified === true,
  };
}

interface RateLimitBucket {
  timestamps: number[];
}

const ipRateBuckets = new Map<string, RateLimitBucket>();
const userMinuteBuckets = new Map<string, RateLimitBucket>();
const userHourBuckets = new Map<string, RateLimitBucket>();

const IP_LIMIT_PER_MIN = 30;
const USER_LIMIT_PER_MIN = 10;
const USER_LIMIT_PER_HOUR = 60;

function pruneRateBuckets(store: Map<string, RateLimitBucket>, windowMs: number, now: number) {
  if (store.size < 1000) return;
  for (const [key, bucket] of store.entries()) {
    const active = bucket.timestamps.filter((t) => now - t < windowMs);
    if (active.length === 0) {
      store.delete(key);
    } else {
      bucket.timestamps = active;
    }
  }
}

function consumeRateLimit(
  store: Map<string, RateLimitBucket>,
  key: string,
  limit: number,
  windowMs: number,
  now: number,
): { allowed: boolean; retryAfterSec: number } {
  pruneRateBuckets(store, windowMs, now);
  const existing = store.get(key);
  const active = existing ? existing.timestamps.filter((t) => now - t < windowMs) : [];
  if (active.length >= limit) {
    const oldest = active[0];
    const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
    store.set(key, { timestamps: active });
    return { allowed: false, retryAfterSec };
  }
  active.push(now);
  store.set(key, { timestamps: active });
  return { allowed: true, retryAfterSec: 0 };
}

function getClientIp(req: express.Request): string {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim().length > 0) {
    return xff.split(',')[0].trim().slice(0, 64);
  }
  return (req.socket?.remoteAddress || 'unknown').slice(0, 64);
}

async function requireFirebaseUserForAi(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
): Promise<void> {
  const isEn = (req.body as { lang?: unknown } | undefined)?.lang !== 'ms';
  const now = Date.now();

  // Pre-auth IP throttle to limit unauthenticated floods before cert/crypto work.
  const ipKey = getClientIp(req);
  const ipCheck = consumeRateLimit(ipRateBuckets, ipKey, IP_LIMIT_PER_MIN, 60_000, now);
  if (!ipCheck.allowed) {
    res.setHeader('Retry-After', String(ipCheck.retryAfterSec));
    res.status(429).json({
      error: isEn
        ? `Too many AI requests from this network. Please wait ${ipCheck.retryAfterSec}s and try again.`
        : `Terlalu banyak permintaan AI daripada rangkaian ini. Sila tunggu ${ipCheck.retryAfterSec} saat dan cuba lagi.`,
    });
    return;
  }

  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      error: isEn
        ? 'Please sign in to use AI features.'
        : 'Sila log masuk untuk menggunakan ciri AI.',
    });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || token.length > 8192) {
    res.status(401).json({
      error: isEn
        ? 'Invalid session token. Please sign in again.'
        : 'Token sesi tidak sah. Sila log masuk semula.',
    });
    return;
  }

  let verified: VerifiedFirebaseToken;
  try {
    verified = await verifyFirebaseIdToken(token);
  } catch (error) {
    const code = error instanceof Error ? error.message : '';
    if (code === 'AUTH_CONFIG_MISSING' || !code.startsWith('AUTH_TOKEN_')) {
      console.error('Firebase ID token verification unavailable:', code || error);
      res.status(503).json({
        error: isEn
          ? 'Authentication service is temporarily unavailable. Please try again.'
          : 'Servis pengesahan tidak tersedia buat sementara. Sila cuba lagi.',
      });
      return;
    }
    res.status(401).json({
      error: isEn
        ? 'Your session has expired or is invalid. Please sign in again.'
        : 'Sesi anda telah tamat tempoh atau tidak sah. Sila log masuk semula.',
    });
    return;
  }

  if (!verified.emailVerified) {
    res.status(403).json({
      error: isEn
        ? 'Please verify your email address before using AI features.'
        : 'Sila sahkan alamat e-mel anda terlebih dahulu sebelum menggunakan ciri AI.',
    });
    return;
  }

  const minCheck = consumeRateLimit(
    userMinuteBuckets,
    verified.uid,
    USER_LIMIT_PER_MIN,
    60_000,
    now,
  );
  if (!minCheck.allowed) {
    res.setHeader('Retry-After', String(minCheck.retryAfterSec));
    res.status(429).json({
      error: isEn
        ? `Too many AI requests. Please wait ${minCheck.retryAfterSec}s before trying again.`
        : `Terlalu banyak permintaan AI. Sila tunggu ${minCheck.retryAfterSec} saat sebelum mencuba lagi.`,
    });
    return;
  }

  const hourCheck = consumeRateLimit(
    userHourBuckets,
    verified.uid,
    USER_LIMIT_PER_HOUR,
    3_600_000,
    now,
  );
  if (!hourCheck.allowed) {
    res.setHeader('Retry-After', String(hourCheck.retryAfterSec));
    res.status(429).json({
      error: isEn
        ? 'Hourly AI usage limit reached. Please try again later.'
        : 'Had penggunaan AI sejam telah dicapai. Sila cuba semula kemudian.',
    });
    return;
  }

  res.locals.firebaseUid = verified.uid;
  next();
}

function parseAiJson<T>(raw: string): T {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as T;
    }
    throw new Error('Invalid JSON returned by AI model.');
  }
}

function isTransientAiError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  const status =
    typeof error === 'object' && error !== null && 'status' in error
      ? Number((error as { status?: unknown }).status)
      : 0;
  if ([408, 429, 500, 502, 503, 504].includes(status)) return true;
  return (
    msg.includes('timeout') ||
    msg.includes('timed out') ||
    msg.includes('network') ||
    msg.includes('fetch failed') ||
    msg.includes('unavailable') ||
    msg.includes('internal') ||
    msg.includes('overloaded') ||
    msg.includes('503') ||
    msg.includes('500')
  );
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs = 25000): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('AI request timed out.')), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function callGeminiWithRetry<T>(task: () => Promise<T>, maxRetries = 1): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await withTimeout(task(), 25000);
    } catch (error) {
      lastError = error;
      if (attempt < maxRetries && isTransientAiError(error)) {
        await new Promise((resolve) => setTimeout(resolve, 650 * (attempt + 1)));
        continue;
      }
      throw error;
    }
  }
  throw lastError;
}

function mapAiErrorResponse(error: unknown, isEn: boolean): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  const lower = raw.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403') || lower.includes('unauthorized')) {
    return {
      status: 503,
      message: isEn
        ? 'AI service key is invalid or unauthorized. Please check Settings > Secrets.'
        : 'Kunci servis AI tidak sah atau tiada kebenaran. Sila semak Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message: isEn
        ? 'AI usage limit reached temporarily. Please wait a moment and try again.'
        : 'Had penggunaan AI dicapai buat sementara. Sila tunggu sebentar dan cuba lagi.',
    };
  }
  if (lower.includes('timeout') || lower.includes('timed out') || lower.includes('aborted')) {
    return {
      status: 504,
      message: isEn
        ? 'AI took too long to respond. Please try again.'
        : 'Respons AI mengambil masa terlalu lama. Sila cuba lagi.',
    };
  }
  return {
    status: 502,
    message: isEn
      ? `AI Assistant is temporarily unavailable. Please try again shortly.`
      : `Pembantu AI tidak tersedia buat sementara. Sila cuba semula sebentar lagi.`,
  };
}

const MALAYSIA_CITY_COORDS: Record<string, { lat: number; lon: number; label: string }> = {
  'kuala lumpur': { lat: 3.139, lon: 101.6869, label: 'Kuala Lumpur' },
  'shah alam': { lat: 3.0733, lon: 101.5185, label: 'Shah Alam, Selangor' },
  'petaling jaya': { lat: 3.1073, lon: 101.6067, label: 'Petaling Jaya, Selangor' },
  'bangi': { lat: 2.9158, lon: 101.7852, label: 'Bangi, Selangor' },
  'kajang': { lat: 2.9935, lon: 101.7874, label: 'Kajang, Selangor' },
  'putrajaya': { lat: 2.9264, lon: 101.6964, label: 'Putrajaya' },
  'johor bahru': { lat: 1.4927, lon: 103.7414, label: 'Johor Bahru, Johor' },
  'george town': { lat: 5.4141, lon: 100.3288, label: 'George Town, Pulau Pinang' },
  'penang': { lat: 5.4141, lon: 100.3288, label: 'Pulau Pinang' },
  'ipoh': { lat: 4.5975, lon: 101.0901, label: 'Ipoh, Perak' },
  'melaka': { lat: 2.1896, lon: 102.2501, label: 'Melaka' },
  'seremban': { lat: 2.7297, lon: 101.9381, label: 'Seremban, Negeri Sembilan' },
  'kuantan': { lat: 3.8077, lon: 103.326, label: 'Kuantan, Pahang' },
  'kota bharu': { lat: 6.1254, lon: 102.2381, label: 'Kota Bharu, Kelantan' },
  'kuala terengganu': { lat: 5.3302, lon: 103.1408, label: 'Kuala Terengganu' },
  'alor setar': { lat: 6.1248, lon: 100.3678, label: 'Alor Setar, Kedah' },
  'kuching': { lat: 1.5533, lon: 110.3592, label: 'Kuching, Sarawak' },
  'kota kinabalu': { lat: 5.9804, lon: 116.0735, label: 'Kota Kinabalu, Sabah' },
};

function describeWmoCode(code: number, lang: 'ms' | 'en' = 'en'): string {
  if (lang === 'en') {
    if (code === 0) return 'Clear';
    if (code === 1 || code === 2) return 'Partly cloudy';
    if (code === 3) return 'Overcast';
    if (code === 45 || code === 48) return 'Foggy';
    if (code >= 51 && code <= 57) return 'Light drizzle';
    if (code >= 61 && code <= 65) return 'Rain';
    if (code >= 66 && code <= 67) return 'Heavy rain';
    if (code >= 80 && code <= 82) return 'Passing showers';
    if (code >= 95) return 'Thunderstorm';
    return 'Cloudy';
  }
  if (code === 0) return 'Cerah';
  if (code === 1 || code === 2) return 'Cerah berawan';
  if (code === 3) return 'Mendung';
  if (code === 45 || code === 48) return 'Berkabus';
  if (code >= 51 && code <= 57) return 'Hujan renyai';
  if (code >= 61 && code <= 65) return 'Hujan';
  if (code >= 66 && code <= 67) return 'Hujan lebat sejuk';
  if (code >= 80 && code <= 82) return 'Hujan sekejap-sekejap';
  if (code >= 95) return 'Ribut petir';
  return 'Berawan';
}

function getMalaysiaCalendarTags(dateStr: string, lang: 'ms' | 'en' = 'en'): string[] {
  const date = new Date(`${dateStr}T12:00:00+08:00`);
  const day = date.getDate();
  const weekday = date.getDay();
  const month = date.getMonth() + 1;
  const tags: string[] = [];

  if (weekday === 0 || weekday === 6) {
    tags.push(lang === 'en' ? 'Weekend' : 'Hujung Minggu');
  } else if (weekday === 5) {
    tags.push(lang === 'en' ? 'Friday' : 'Hari Jumaat');
  } else {
    tags.push(lang === 'en' ? 'Weekday' : 'Hari Bekerja');
  }

  if (day >= 25 || day <= 3) {
    tags.push(lang === 'en' ? 'Payday Week' : 'Minggu Gaji');
  } else if (day >= 15 && day <= 22) {
    tags.push(lang === 'en' ? 'Mid-Month' : 'Pertengahan Bulan');
  }

  if (month === 3 || month === 5 || month === 8 || month === 12) {
    tags.push(lang === 'en' ? 'School Holiday Season (Est.)' : 'Musim Cuti Sekolah (Anggaran)');
  }

  if (month === 2 && day >= 17) {
    tags.push(
      lang === 'en'
        ? 'Early Ramadan / Fasting Season (Check Calendar)'
        : 'Awal Ramadan / Musim Puasa (Semak Takwim)',
    );
  }

  return tags;
}

app.get('/api/weather', async (req, res) => {
  const lang: 'ms' | 'en' = req.query.lang === 'ms' ? 'ms' : 'en';
  try {
    const rawCity = typeof req.query.city === 'string' ? req.query.city.trim() : 'Shah Alam';
    const cityKey = rawCity.toLowerCase();
    let coords = MALAYSIA_CITY_COORDS[cityKey];

    if (!coords) {
      for (const [key, val] of Object.entries(MALAYSIA_CITY_COORDS)) {
        if (cityKey.includes(key) || key.includes(cityKey)) {
          coords = val;
          break;
        }
      }
    }

    if (!coords) {
      const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
        rawCity,
      )}&count=1&countryCode=MY&language=en&format=json`;
      const geoResp = await fetch(geoUrl, { signal: AbortSignal.timeout(6000) });
      if (geoResp.ok) {
        const geoData = (await geoResp.json()) as {
          results?: Array<{ latitude: number; longitude: number; name: string; admin1?: string }>;
        };
        const hit = geoData.results?.[0];
        if (hit) {
          coords = {
            lat: hit.latitude,
            lon: hit.longitude,
            label: hit.admin1 ? `${hit.name}, ${hit.admin1}` : hit.name,
          };
        }
      }
    }

    if (!coords) {
      coords = MALAYSIA_CITY_COORDS['kuala lumpur'];
    }

    const forecastUrl = `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lon}&current=temperature_2m,precipitation,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FKuala_Lumpur&forecast_days=1`;
    const wxResp = await fetch(forecastUrl, { signal: AbortSignal.timeout(6000) });

    if (!wxResp.ok) {
      throw new Error(`Open-Meteo HTTP ${wxResp.status}`);
    }

    const wx = (await wxResp.json()) as {
      current?: { temperature_2m?: number; precipitation?: number; weather_code?: number };
      daily?: {
        weather_code?: number[];
        temperature_2m_max?: number[];
        temperature_2m_min?: number[];
        precipitation_probability_max?: number[];
        time?: string[];
      };
    };

    const tempNow = Math.round(wx.current?.temperature_2m ?? 30);
    const maxTemp = Math.round(wx.daily?.temperature_2m_max?.[0] ?? tempNow + 2);
    const minTemp = Math.round(wx.daily?.temperature_2m_min?.[0] ?? tempNow - 3);
    const rainProb = Math.round(wx.daily?.precipitation_probability_max?.[0] ?? 0);
    const dailyCode = wx.daily?.weather_code?.[0] ?? wx.current?.weather_code ?? 2;
    const condition = describeWmoCode(dailyCode, lang);
    const dateStr =
      wx.daily?.time?.[0] ??
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }).format(new Date());

    res.json({
      location: coords.label,
      date: dateStr,
      tempNow,
      maxTemp,
      minTemp,
      rainProbability: rainProb,
      condition,
      isRainy: rainProb >= 55 || dailyCode >= 51,
      summary:
        lang === 'en'
          ? `${condition}, ${minTemp}–${maxTemp}°C, ${rainProb}% chance of rain`
          : `${condition}, ${minTemp}–${maxTemp}°C, peluang hujan ${rainProb}%`,
      calendarTags: getMalaysiaCalendarTags(dateStr, lang),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Weather lookup failed';
    res.status(502).json({
      error:
        lang === 'en'
          ? `Could not reach the local weather service (${message}). You can still run AI forecasts manually.`
          : `Tidak dapat capai servis cuaca tempatan (${message}). Anda masih boleh jalankan ramalan AI dengan maklumat manual.`,
    });
  }
});

const ForecastRequestSchema = z.object({
  lang: z.enum(['ms', 'en']).optional(),
  date: z.string().regex(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/),
  shopName: z.string().min(1).max(100),
  businessType: z.enum(['gerai', 'home-based', 'katering']),
  locationCity: z.string().min(1).max(80),
  weatherSummary: z.string().min(1).max(200),
  isLiveWeather: z.boolean().optional(),
  calendarContext: z.string().min(1).max(200),
  specialEvent: z.string().max(160).optional(),
  menus: z
    .array(
      z.object({
        id: z.string().min(1).max(128),
        name: z.string().min(1).max(100),
        sellingPrice: z.number().min(0).max(100_000),
        costPerServing: z.number().min(0).max(100_000),
        yieldServings: z.number().int().min(1).max(10_000).optional(),
        logCount: z.number().int().min(0).max(10_000).optional(),
        avgSold: z.number().min(0).max(100_000).nullable(),
        avgWaste: z.number().min(0).max(100_000).nullable(),
      }),
    )
    .min(1)
    .max(15),
});

app.post('/api/ai/forecast', requireFirebaseUserForAi, async (req, res) => {
  const parsed = ForecastRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid forecast input / Input ramalan tidak sah.' });
    return;
  }

  const isEn = parsed.data.lang !== 'ms';
  if (!hasGeminiApiKey()) {
    res.status(503).json({
      error: isEn
        ? 'AI service is not configured yet. Please check Settings > Secrets.'
        : 'Servis AI belum dikonfigurasi. Sila semak Settings > Secrets.',
    });
    return;
  }

  try {
    const {
      lang = 'en',
      shopName,
      businessType,
      locationCity,
      date,
      weatherSummary,
      isLiveWeather,
      calendarContext,
      specialEvent,
      menus,
    } = parsed.data;
    const isEn = lang === 'en';
    const weatherLine =
      isLiveWeather === false
        ? isEn
          ? `Weather: LIVE WEATHER DATA UNAVAILABLE (${weatherSummary}). Do NOT invent temperature or rain probability numbers.`
          : `Cuaca: DATA CUACA LANGSUNG TIDAK TERSEDIA (${weatherSummary}). JANGAN reka angka suhu atau peratus peluang hujan.`
        : isEn
        ? `Weather (live): ${weatherSummary}`
        : `Cuaca (semasa): ${weatherSummary}`;

    const menuHistoryLines = menus.map((m) => {
      const hasHistory =
        m.avgSold !== null && (m.logCount === undefined || m.logCount > 0);
      const yieldInfo = m.yieldServings
        ? isEn
          ? `batch capacity ${m.yieldServings} servings (NOT historical demand)`
          : `kapasiti periuk ${m.yieldServings} hidangan (BUKAN sejarah jualan)`
        : '';

      if (hasHistory) {
        const countLabel =
          m.logCount !== undefined
            ? isEn
              ? `${m.logCount} log(s)`
              : `${m.logCount} rekod`
            : isEn
            ? 'historical logs'
            : 'rekod sejarah';
        return isEn
          ? `- ${m.name} (id: ${m.id}): Selling price RM${m.sellingPrice.toFixed(2)}, Cost RM${m.costPerServing.toFixed(2)}, Avg sold ${m.avgSold!.toFixed(0)} units across ${countLabel}, Avg waste ${(m.avgWaste ?? 0).toFixed(0)} units${yieldInfo ? `, ${yieldInfo}` : ''}.`
          : `- ${m.name} (id: ${m.id}): Harga jual RM${m.sellingPrice.toFixed(2)}, Kos RM${m.costPerServing.toFixed(2)}, Purata terjual ${m.avgSold!.toFixed(0)} unit daripada ${countLabel}, Purata lebihan/bazir ${(m.avgWaste ?? 0).toFixed(0)} unit${yieldInfo ? `, ${yieldInfo}` : ''}.`;
      }

      return isEn
        ? `- ${m.name} (id: ${m.id}): Selling price RM${m.sellingPrice.toFixed(2)}, Cost RM${m.costPerServing.toFixed(2)}, NO sales history recorded yet (0 logs)${yieldInfo ? `, ${yieldInfo}` : ''}. Do NOT assume batch capacity equals demand; suggest a cautious starter estimate and note uncertainty.`
        : `- ${m.name} (id: ${m.id}): Harga jual RM${m.sellingPrice.toFixed(2)}, Kos RM${m.costPerServing.toFixed(2)}, TIADA sejarah jualan direkodkan lagi (0 rekod)${yieldInfo ? `, ${yieldInfo}` : ''}. JANGAN anggap kapasiti periuk sebagai permintaan sebenar; cadangkan kuantiti permulaan berhati-hati dan nyatakan ketidakpastian.`;
    });

    const prompt = isEn
      ? [
          `You are an AI food production planner for a small-scale Malaysian producer named "${shopName}" (${businessType}) in ${locationCity}.`,
          `Date: ${date}`,
          weatherLine,
          `Malaysia Calendar Context: ${calendarContext}${specialEvent ? ` | Vendor note: ${specialEvent}` : ''}`,
          `Menu List & Actual Sales History:`,
          ...menuHistoryLines,
          `Rules: Only return recommendations using the exact menu ids provided above. Never invent historical sales data or weather figures. Do NOT treat batch capacity (yieldServings) as actual sales demand. Clearly frame quantities as estimates, not guaranteed sales.`,
          `Provide practical, accurate recommended cooking quantities in plain English so the vendor avoids wasting ingredients without missing sales.`,
        ].join('\n')
      : [
          `Anda ialah perancang pengeluaran makanan AI untuk peniaga kecil Malaysia bernama "${shopName}" (${businessType}) di ${locationCity}.`,
          `Tarikh: ${date}`,
          weatherLine,
          `Konteks Kalendar Malaysia: ${calendarContext}${specialEvent ? ` | Catatan peniaga: ${specialEvent}` : ''}`,
          `Senarai Menu & Sejarah Jualan Sebenar:`,
          ...menuHistoryLines,
          `Peraturan: Hanya pulangkan cadangan menggunakan id menu tepat di atas. Jangan reka sejarah jualan palsu atau angka cuaca. JANGAN anggap kapasiti periuk (yieldServings) sebagai permintaan jualan sebenar. Nyatakan cadangan sebagai anggaran, bukan jaminan jualan.`,
          `Berikan cadangan jumlah masakan yang tepat dan praktikal dalam Bahasa Melayu mudah supaya peniaga tidak membazir bahan mentah tetapi juga tidak terlepas jualan.`,
        ].join('\n');

    const interaction = await callGeminiWithRetry(() =>
      ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: prompt,
        system_instruction: isEn
          ? 'Reply in clear, friendly, practical English suitable for small Malaysian food stall/home-based/catering owners. Avoid technical jargon.'
          : 'Jawab dalam Bahasa Melayu Malaysia yang santai, jelas, dan praktikal untuk peniaga gerai/home-based/katering kecil. Elakkan jargon teknikal.',
        generation_config: { thinking_level: 'minimal' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summaryNote: {
                type: 'string',
                description: isEn
                  ? 'Today strategy summary in 2-3 clear English sentences.'
                  : 'Ringkasan strategi hari ini dalam 2-3 ayat Bahasa Melayu mudah.',
              },
              recommendations: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    menuId: { type: 'string' },
                    menuName: { type: 'string' },
                    recommendedQty: { type: 'integer' },
                    baselineQty: { type: 'integer' },
                    wasteRisk: { type: 'string', enum: ['rendah', 'sederhana', 'tinggi'] },
                    reason: {
                      type: 'string',
                      description: isEn
                        ? 'Short 1-sentence reason in English.'
                        : 'Sebab ringkas 1 ayat dalam Bahasa Melayu.',
                    },
                  },
                  required: ['menuId', 'menuName', 'recommendedQty', 'baselineQty', 'wasteRisk', 'reason'],
                },
              },
            },
            required: ['summaryNote', 'recommendations'],
          },
        },
      }),
    );

    const raw = interaction.output_text?.trim();
    if (!raw) {
      throw new Error(isEn ? 'No response from AI model.' : 'Tiada respons daripada model AI.');
    }

    const parsedOutput = parseAiJson<{
      summaryNote?: unknown;
      recommendations?: Array<Record<string, unknown>>;
    }>(raw);

    const menuMap = new Map(menus.map((m) => [m.id, m]));
    const seenIds = new Set<string>();
    const allowedRisk = new Set(['rendah', 'sederhana', 'tinggi']);
    const recommendations: Array<{
      menuId: string;
      menuName: string;
      recommendedQty: number;
      baselineQty: number;
      wasteRisk: string;
      reason: string;
    }> = [];

    if (Array.isArray(parsedOutput.recommendations)) {
      for (const r of parsedOutput.recommendations.slice(0, 15)) {
        const candidateId = typeof r.menuId === 'string' ? r.menuId.trim() : '';
        const matchedMenu = menuMap.get(candidateId);
        // Reject unknown/invented menu IDs and duplicates.
        if (!matchedMenu || seenIds.has(matchedMenu.id)) continue;
        seenIds.add(matchedMenu.id);

        const hasHistory =
          matchedMenu.avgSold !== null &&
          (matchedMenu.logCount === undefined || matchedMenu.logCount > 0);
        const authoritativeBaseline = hasHistory
          ? Math.max(0, Math.round(matchedMenu.avgSold!))
          : 0;
        const maxReasonableQty = hasHistory && matchedMenu.avgSold! > 0
          ? Math.min(10_000, Math.max(50, Math.ceil(matchedMenu.avgSold! * 3), Math.ceil((matchedMenu.yieldServings || 0) * 5)))
          : Math.min(5_000, Math.max(30, Math.ceil((matchedMenu.yieldServings || 20) * 2)));
        const rawRec = Number(r.recommendedQty);
        const boundedRec = Number.isFinite(rawRec)
          ? Math.min(maxReasonableQty, Math.max(0, Math.round(rawRec)))
          : 0;

        const riskRaw = typeof r.wasteRisk === 'string' ? r.wasteRisk : 'sederhana';
        recommendations.push({
          menuId: matchedMenu.id,
          menuName: matchedMenu.name,
          recommendedQty: boundedRec,
          baselineQty: authoritativeBaseline,
          wasteRisk: allowedRisk.has(riskRaw) ? riskRaw : 'sederhana',
          reason: typeof r.reason === 'string' ? r.reason.trim().slice(0, 400) : '',
        });
      }
    }

    res.json({
      summaryNote:
        typeof parsedOutput.summaryNote === 'string'
          ? parsedOutput.summaryNote.trim().slice(0, 1200)
          : '',
      recommendations,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'AI server error';
    console.error('Forecast AI error:', message);
    const mapped = mapAiErrorResponse(error, isEn);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

const RecipeTipSchema = z.object({
  lang: z.enum(['ms', 'en']).optional(),
  menuName: z.string().min(1).max(100),
  sellingPrice: z.number().min(0).max(100_000),
  yieldServings: z.number().min(1).max(10_000),
  targetMarginPct: z.number().min(0).max(95),
  ingredients: z
    .array(
      z.object({
        name: z.string().min(1).max(100),
        qty: z.number().min(0).max(100_000),
        unit: z.string().min(1).max(30),
        unitPrice: z.number().min(0).max(100_000),
      }),
    )
    .min(1)
    .max(25),
});

app.post('/api/ai/recipe-tip', requireFirebaseUserForAi, async (req, res) => {
  const parsed = RecipeTipSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid recipe input / Input resipi tidak sah.' });
    return;
  }

  const isEn = parsed.data.lang !== 'ms';
  if (!hasGeminiApiKey()) {
    res.status(503).json({
      error: isEn
        ? 'AI service is not configured yet. Please check Settings > Secrets.'
        : 'Servis AI belum dikonfigurasi. Sila semak Settings > Secrets.',
    });
    return;
  }

  try {
    const { lang = 'en', menuName, sellingPrice, yieldServings, targetMarginPct, ingredients } =
      parsed.data;
    const totalBatchCost = ingredients.reduce((sum, ing) => sum + ing.qty * ing.unitPrice, 0);
    const costPerServing = totalBatchCost / yieldServings;
    const profitPerServing = sellingPrice - costPerServing;
    const marginPct = sellingPrice > 0 ? (profitPerServing / sellingPrice) * 100 : 0;
    const targetSuggestedPrice =
      targetMarginPct < 95 && costPerServing > 0
        ? costPerServing / (1 - targetMarginPct / 100)
        : sellingPrice;

    const biggestCostItem = ingredients.reduce(
      (best, ing) => {
        const lineCost = ing.qty * ing.unitPrice;
        return lineCost > best.cost ? { name: ing.name, cost: lineCost } : best;
      },
      { name: ingredients[0].name, cost: ingredients[0].qty * ingredients[0].unitPrice },
    );

    const prompt = isEn
      ? [
          `Analyze the cost of this Malaysian menu recipe using ONLY the verified figures below:`,
          `Menu: ${menuName} (${yieldServings} servings per batch)`,
          `Total batch cost: RM${totalBatchCost.toFixed(2)} | Cost per serving: RM${costPerServing.toFixed(2)} | Selling price: RM${sellingPrice.toFixed(2)} | Profit per serving: RM${profitPerServing.toFixed(2)} (${marginPct.toFixed(1)}%) | Target margin: ${targetMarginPct}%`,
          `Target price to reach ${targetMarginPct}% margin (math-verified): RM${targetSuggestedPrice.toFixed(2)}`,
          `Highest-cost ingredient (math-verified): ${biggestCostItem.name} (RM${biggestCostItem.cost.toFixed(2)} per batch)`,
          `Ingredients:`,
          ...ingredients.map(
            (i) => `- ${i.name}: ${i.qty} ${i.unit} @ RM${i.unitPrice.toFixed(2)} = RM${(i.qty * i.unitPrice).toFixed(2)}`,
          ),
          `Rules: Do NOT invent market prices, suppliers, or phone numbers. Use only the verified RM figures above. Frame everything as optional advice (never claim recipes or prices were changed).`,
          `Suggest 2-3 practical halal cost-saving tips without hurting taste (wholesale buying, fresh alternatives, or price adjustment if margin is thin).`,
        ].join('\n')
      : [
          `Analisis kos resipi Malaysia berikut menggunakan HANYA angka sah di bawah:`,
          `Menu: ${menuName} (${yieldServings} bungkus/hidangan per periuk)`,
          `Jumlah kos 1 periuk: RM${totalBatchCost.toFixed(2)} | Kos sebenar sebungkus: RM${costPerServing.toFixed(2)} | Harga jual: RM${sellingPrice.toFixed(2)} | Untung sebungkus: RM${profitPerServing.toFixed(2)} (${marginPct.toFixed(1)}%) | Sasaran margin: ${targetMarginPct}%`,
          `Harga sasaran untuk capai margin ${targetMarginPct}% (disahkan): RM${targetSuggestedPrice.toFixed(2)}`,
          `Bahan kos tertinggi (disahkan): ${biggestCostItem.name} (RM${biggestCostItem.cost.toFixed(2)} se-periuk)`,
          `Bahan-bahan:`,
          ...ingredients.map(
            (i) => `- ${i.name}: ${i.qty} ${i.unit} @ RM${i.unitPrice.toFixed(2)} = RM${(i.qty * i.unitPrice).toFixed(2)}`,
          ),
          `Peraturan: JANGAN reka harga pasaran, nama pembekal, atau nombor telefon. Gunakan hanya angka RM sah di atas. Nyatakan semua tip sebagai cadangan pilihan sahaja (tidak mengubah resipi atau harga).`,
          `Cadangkan 2-3 cara praktikal untuk jimat kos secara halal tanpa rosakkan rasa (contoh: beli borong, guna bahan alternatif segar, pelarasan harga jualan jika margin tipis).`,
        ].join('\n');

    const interaction = await callGeminiWithRetry(() =>
      ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: prompt,
        system_instruction: isEn
          ? 'You are a Malaysian culinary cost advisor for small food vendors. Reply concisely in clear English. All tips must be halal and realistic for Malaysia.'
          : 'Anda penasihat kos kulinari Malaysia untuk peniaga kecil. Jawab padat dalam Bahasa Melayu mudah. Semua cadangan mesti halal dan realistik dengan pasaran Malaysia.',
        generation_config: { thinking_level: 'minimal' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              tip: {
                type: 'string',
                description: isEn
                  ? 'Concise practical cost-saving and pricing advice in English (max 450 chars).'
                  : 'Ringkasan cadangan penjimatan kos dan harga paling praktikal (maksimum 450 aksara).',
              },
              biggestCostIngredient: { type: 'string' },
              suggestedPrice: { type: 'number' },
            },
            required: ['tip', 'biggestCostIngredient', 'suggestedPrice'],
          },
        },
      }),
    );

    const raw = interaction.output_text?.trim();
    if (!raw) throw new Error(isEn ? 'No response from AI model.' : 'Tiada respons daripada model AI.');
    const parsedOutput = parseAiJson<{
      tip?: unknown;
      biggestCostIngredient?: unknown;
      suggestedPrice?: unknown;
    }>(raw);

    const candidateBiggest =
      typeof parsedOutput.biggestCostIngredient === 'string'
        ? parsedOutput.biggestCostIngredient.trim()
        : '';
    const matchesKnownIngredient = candidateBiggest
      ? ingredients.find(
          (i) =>
            i.name.trim().toLowerCase() === candidateBiggest.toLowerCase() ||
            candidateBiggest.toLowerCase().includes(i.name.trim().toLowerCase()),
        )
      : undefined;
    const verifiedBiggest = matchesKnownIngredient ? matchesKnownIngredient.name : biggestCostItem.name;

    const minReasonablePrice = costPerServing > 0 ? Math.max(0.1, costPerServing) : 0;
    const maxReasonablePrice = Math.min(
      100_000,
      Math.max(sellingPrice * 2.5, targetSuggestedPrice * 1.5, costPerServing * 5, 10),
    );
    const suggestedPriceNum = Number(parsedOutput.suggestedPrice);
    const safeSuggestedPrice =
      Number.isFinite(suggestedPriceNum) &&
      suggestedPriceNum >= minReasonablePrice &&
      suggestedPriceNum <= maxReasonablePrice
        ? Number(suggestedPriceNum.toFixed(2))
        : Number(Math.max(minReasonablePrice, targetSuggestedPrice || sellingPrice).toFixed(2));

    res.json({
      tip: typeof parsedOutput.tip === 'string' ? parsedOutput.tip.trim().slice(0, 750) : '',
      biggestCostIngredient: verifiedBiggest.slice(0, 100),
      suggestedPrice: safeSuggestedPrice,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'AI server error';
    console.error('Recipe tip AI error:', message);
    const mapped = mapAiErrorResponse(error, isEn);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

const ChatRequestSchema = z.object({
  lang: z.enum(['ms', 'en']).optional(),
  message: z.string().min(1).max(1500),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(4000),
      }),
    )
    .max(12)
    .optional(),
  context: z.object({
    shopName: z.string().max(100),
    locationCity: z.string().max(80),
    weatherSummary: z.string().max(200).optional(),
    menusSummary: z.string().max(2500),
    stockSummary: z.string().max(2500),
    profitSummary: z.string().max(2000),
  }),
});

app.post('/api/ai/chat', requireFirebaseUserForAi, async (req, res) => {
  const parsed = ChatRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid chat message / Mesej sembang tidak sah.' });
    return;
  }

  const isEn = parsed.data.lang !== 'ms';
  if (!hasGeminiApiKey()) {
    res.status(503).json({
      error: isEn
        ? 'AI service is not configured yet. Please check Settings > Secrets.'
        : 'Servis AI belum dikonfigurasi. Sila semak Settings > Secrets.',
    });
    return;
  }

  try {
    const { lang = 'en', message, history = [], context } = parsed.data;
    const systemInstruction = isEn
      ? [
          `You are Smart FoodPlan Copilot, a smart personal business assistant for a small Malaysian food producer ("${context.shopName}" in ${context.locationCity}).`,
          `Use friendly, concise, everyday English — like chatting with a trusted business partner on WhatsApp. Avoid technical jargon.`,
          `Always reference the shop's live data below when answering:`,
          context.weatherSummary ? `Today's weather: ${context.weatherSummary}` : `Today's weather: Not available.`,
          `Menus & Unit Margins:\n${context.menusSummary}`,
          `Kitchen Inventory:\n${context.stockSummary}`,
          `Recent Profit & Loss:\n${context.profitSummary}`,
          `Strict accuracy rules: NEVER invent supplier names, supplier phone numbers, ingredient prices, weather values, or sales records that are not listed above. If a detail is missing, clearly say it is not recorded yet. Never claim you saved changes to the database or sent WhatsApp messages automatically.`,
          `If the vendor asks for a WhatsApp supplier order message or shopping list, put the ready-to-copy WhatsApp message inside "whatsappDraft" (no excessive markdown asterisks, and do not invent prices or phone numbers). Otherwise leave "whatsappDraft" as "".`,
        ]
          .filter(Boolean)
          .join('\n\n')
      : [
          `Anda ialah Smart FoodPlan Copilot, pembantu peribadi pintar untuk peniaga kecil Malaysia ("${context.shopName}" di ${context.locationCity}).`,
          `Gunakan Bahasa Melayu Malaysia yang mesra, ringkas, dan terus kepada isi — macam berbual dengan rakan niaga di WhatsApp. Elakkan jargon teknikal.`,
          `Sentiasa rujuk data sebenar kedai peniaga di bawah apabila menjawab:`,
          context.weatherSummary ? `Cuaca hari ini: ${context.weatherSummary}` : `Cuaca hari ini: Belum tersedia.`,
          `Ringkasan Menu & Untung Sebungkus:\n${context.menusSummary}`,
          `Ringkasan Stok Dapur:\n${context.stockSummary}`,
          `Ringkasan Untung Rugi Terkini:\n${context.profitSummary}`,
          `Peraturan ketepatan ketat: JANGAN sekali-kali reka nama pembekal, nombor telefon pembekal, harga bahan, angka cuaca, atau rekod jualan yang tiada dalam data di atas. Jika maklumat tiada, beritahu dengan jelas bahawa ia belum direkodkan. Jangan dakwa anda telah menyimpan perubahan atau menghantar mesej WhatsApp secara automatik.`,
          `Jika peniaga minta buatkan mesej tempahan barang ke pembekal atau senarai beli barang, letakkan teks mesej WhatsApp yang siap untuk copy & paste di dalam medan "whatsappDraft" (tanpa markdown bintang berlebihan, dan jangan reka harga atau nombor telefon). Jika tidak berkaitan tempahan WhatsApp, biarkan "whatsappDraft" sebagai rentetan kosong "".`,
        ]
          .filter(Boolean)
          .join('\n\n');

    const transcript = history
      .slice(-8)
      .map((h) => `${h.role === 'user' ? (isEn ? 'Vendor' : 'Peniaga') : 'Smart FoodPlan'}: ${h.content}`)
      .join('\n');

    const input = transcript
      ? isEn
        ? `Recent conversation:\n${transcript}\n\nLatest vendor question:\n${message}`
        : `Sejarah ringkas perbualan:\n${transcript}\n\nSoalan terkini peniaga:\n${message}`
      : message;

    const interaction = await callGeminiWithRetry(() =>
      ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'minimal' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              reply: {
                type: 'string',
                description: isEn
                  ? 'Warm, concise reply in plain English.'
                  : 'Jawapan mesra dan padat dalam Bahasa Melayu.',
              },
              whatsappDraft: {
                type: 'string',
                description: isEn
                  ? 'Ready-to-copy WhatsApp supplier message if requested; otherwise empty string.'
                  : 'Ayat mesej WhatsApp siap copy & paste jika peniaga minta tempah barang; jika tidak, kosongkan.',
              },
            },
            required: ['reply', 'whatsappDraft'],
          },
        },
      }),
    );

    const raw = interaction.output_text?.trim();
    if (!raw) throw new Error(isEn ? 'No response from AI model.' : 'Tiada respons daripada model AI.');
    const parsedOutput = parseAiJson<{ reply?: unknown; whatsappDraft?: unknown }>(raw);
    const reply =
      typeof parsedOutput.reply === 'string' ? parsedOutput.reply.trim().slice(0, 4000) : '';
    if (!reply) {
      throw new Error(isEn ? 'Empty reply from AI model.' : 'Jawapan AI kosong.');
    }

    res.json({
      reply,
      whatsappDraft:
        typeof parsedOutput.whatsappDraft === 'string'
          ? parsedOutput.whatsappDraft.trim().slice(0, 2000)
          : '',
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'AI server error';
    console.error('Chat AI error:', message);
    const mapped = mapAiErrorResponse(error, isEn);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output missing. Run npm run build.');
      }
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Smart FoodPlan server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
