# Smart FoodPlan

Smart FoodPlan is a bilingual (English / Bahasa Melayu) food production planning web application built for small-scale Malaysian food producers, stalls, home-based kitchens, and small caterers. It helps owners plan daily batch quantities, track kitchen stock, calculate exact recipe costs, cut food waste, and protect profit margins—with a responsive interface designed for both desktop and mobile devices.

## Features

- **Daily Production & Demand Forecasting**: Combines past sales logs, live local weather data (Open-Meteo), and the Malaysian calendar (payday weeks, weekends, public/school holidays) to suggest optimal morning batch quantities.
- **Menu & Recipe Costing**: Computes exact ingredient cost per pot and per pack, displays live profit margins against target thresholds, and generates cost-saving and wholesale purchasing tips.
- **Kitchen Stock Management**: Automatically deducts ingredients when daily production batches are logged, flags low stock and upcoming expiry dates, and supports swipeable mobile list cards for quick restocking and editing.
- **Daily Sales & Waste Logging**: Tracks cooked, sold, and wasted quantities alongside weather and calendar tags for clear daily profit-and-loss reporting.
- **Bilingual AI Assistant**: Conversational helper (EN / BM) for querying sales performance, identifying top-margin dishes, and drafting ready-to-send WhatsApp supplier restock messages.
- **Authentication & Cloud Storage**: Supports Google Sign-In and Email/Password authentication (with email verification and password reset) for any valid email provider, backed by per-user isolated Cloud Firestore data.
- **Mobile-First Experience**: Includes an animated Get Started screen on mobile, compact bottom-sheet login/register layout, safe-area inset support, bottom tab navigation, single-column KPI stacks, and quick-action floating buttons.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Recharts, Lucide React
- **Backend**: Node.js, Express (`server.ts`)
- **Authentication & Database**: Firebase Authentication & Cloud Firestore
- **AI & Weather Services**: `@google/genai` (Gemini API via server-side proxy routes) and Open-Meteo API

## Project Structure

```text
├── public/                 # Static assets and menu images
├── src/
│   ├── components/         # Views (LandingPage, Dashboard, Planner, Menu, Inventory, AI Chat, Profile)
│   ├── lib/                # Firebase client, Firestore helpers, i18n (EN/BM), Malaysian calendar/helpers
│   ├── App.tsx             # Auth gate, workspace loader, navigation shell
│   ├── main.tsx            # App entry point
│   ├── index.css           # Tailwind CSS theme and safe-area utilities
│   └── types.ts            # Shared TypeScript types
├── server.ts               # Express server with API routes and Vite middleware
├── firestore.rules         # Cloud Firestore security rules
├── firebase-blueprint.json # Firestore data model schema
├── .env.example            # Environment variable template
└── package.json            # Scripts and dependencies
```

## Getting Started

### Prerequisites

- Node.js 20 or later
- A Firebase project with **Authentication** (Google and Email/Password providers enabled) and **Cloud Firestore**
- A Gemini API key for server-side forecast, recipe tip, and chat endpoints

### Installation

1. Clone this repository and install dependencies:

   ```bash
   git clone <your-repo-url>
   cd <your-repo-folder>
   npm install
   ```

2. Create a `.env` file based on `.env.example` and fill in your credentials:

   ```env
   GEMINI_API_KEY="your_gemini_api_key"
   APP_URL="http://localhost:3000"
   ```

3. Make sure your Firebase configuration matches your project in `firebase-applet-config.json` and deploy `firestore.rules` to your Firestore database.

### Running Locally

Start the development server on port `3000`:

```bash
npm run dev
```

### Build & Type Check

```bash
npm run lint     # Run TypeScript type checking
npm run build    # Build production frontend bundle into dist/
npm run start    # Run the server
```

## API Endpoints

All external AI and weather requests are proxied through `server.ts`:

| Method | Endpoint             | Description                                                |
| ------ | -------------------- | ---------------------------------------------------------- |
| `GET`  | `/api/weather`       | Fetches live weather forecast for a Malaysian city         |
| `POST` | `/api/ai/forecast`   | Generates daily production batch recommendations           |
| `POST` | `/api/ai/recipe-tip` | Provides halal wholesale and recipe cost-saving tips       |
| `POST` | `/api/ai/chat`       | Handles bilingual chat and WhatsApp supplier order drafts  |

## License

Private / All rights reserved.
