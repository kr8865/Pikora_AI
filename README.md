# Pickora AI: Saved Preferences and Compatibility Score (MERN)

This repository contains the first two features of **Pickora AI – A Shopping Recommendation Extension**, built on the MERN stack (MongoDB, Express, React, Node.js):

1. **Saved preferences and history.** The extension learns category budgets, frequently purchased brands and observed specifications from orders the user chooses to import. Users can review imported orders separately from product score history.
2. **Compatibility score ("Should I Buy This?").** A product is scored from 0 to 100 against the user's preferences, with a plain-language list of what matches (✓) and the drawbacks (✗).

The score is fully rule-based and explainable: every point comes from a rule you can read in one file. No AI or outside service is needed for these two features.

---

## Contents

1. [How it works](#1-how-it-works)
2. [How the compatibility score is calculated](#2-how-the-compatibility-score-is-calculated)
3. [Project structure](#3-project-structure)
4. [Requirements](#4-requirements)
5. [Setup and running](#5-setup-and-running)
6. [Using the app](#6-using-the-app)
7. [API reference](#7-api-reference)
8. [Database design](#8-database-design)
9. [Tests](#9-tests)
10. [Changing the rules](#10-changing-the-rules)
11. [Troubleshooting](#11-troubleshooting)
12. [What comes next](#12-what-comes-next)
13. [Chrome extension](#13-chrome-extension)

---

## 1. How it works

```
 React app (Vite, port 5173)                    Express API (port 5001)                 MongoDB
 ┌───────────────────────────┐   fetch JSON   ┌──────────────────────────────┐        ┌──────────────┐
 │ Login                     │ ─────────────► │ POST /api/users              │ ─────► │ users        │
 │ My preferences            │ ◄───────────── │ GET/PUT .../preferences      │ ─────► │ preferences  │
 │ Should I buy this?        │                │ POST .../analyze ─► score.js │ ─────► │ interactions │
 │ History                   │                │ GET/DELETE .../history       │        └──────────────┘
 └───────────────────────────┘                └──────────────────────────────┘
```

1. The user signs in with an email. There are no passwords in this version; the email only tells users apart.
2. On **My preferences** they set a budget, preferred brands, and a level (Ignore / A little / A lot / Most = 0 / 1 / 2 / 3) for each feature, such as battery or camera.
3. The Chrome extension reads relevant product details from a Flipkart product page and scores it against the saved preferences.
4. The API loads the saved preferences, runs `computeScore()` and returns the score, the ✓ and ✗ lists, and the points per check. It also saves the result to the user's history.
5. **History** lists past checks, newest first.

---

## 2. How the compatibility score is calculated

The score adds up points from four checks. The maximum is 100.

| Check | Max points | Rule |
|---|---|---|
| Budget | 30 | Price at or under the budget earns all 30. Above-budget products earn `30 × budget ÷ price`; for example, ₹291 against ₹200 earns 20.6/30. |
| Brand | 15 | Exact preferred brands earn 15. Close normalized names earn 7.5; unrelated brands earn 0. |
| Rating | 15 | 3.0★ or lower earns 0, and 4.5★ or higher earns 15. In between, points scale in a straight line. |
| Priorities | 40 | Shared between the features the user cares about, in proportion to the level chosen. Phone/laptop specifications receive proportional quality scores instead of binary pass/fail. |

The rules for each feature, per category, live in `backend/src/scoring/rules.js`:

| Category | Feature | Spec read from the product | Counts as good when |
|---|---|---|---|
| phone | battery | `battery_mah` | ≥ 5000 mAh |
| phone | camera | `camera_mp` | ≥ 50 MP |
| phone | display | `display_type` | AMOLED, OLED or Super AMOLED |
| phone | performance | `ram_gb` | ≥ 8 GB |
| phone | storage | `storage_gb` | ≥ 128 GB |
| laptop | battery | `battery_hours` | ≥ 8 hours |
| laptop | performance | `ram_gb` | ≥ 16 GB |
| laptop | storage | `storage_gb` | ≥ 512 GB |
| laptop | display | `display_type` | IPS, OLED or AMOLED |
| laptop | weight | `weight_kg` | ≤ 1.6 kg |

### Worked example

**Preferences:** budget ₹25,000, preferred brands OnePlus and Samsung, priorities battery = 3 (Most), camera = 2 (A lot), display = 1 (A little).

**Product:** Redmi Note 13 Pro, phone, ₹23,999, 4.2★, 5,100 mAh battery, 200 MP camera, LCD display.

| Check | Working | Points |
|---|---|---|
| Budget | ₹23,999 ≤ ₹25,000 | 30 / 30 |
| Brand | Redmi is not preferred | 0 / 15 |
| Rating | 15 × (4.2 − 3.0) ÷ (4.5 − 3.0) = 15 × 0.8 | 12 / 15 |
| Battery | weights 3 + 2 + 1 = 6, so battery's share is 40 × 3/6 = 20. 5,100 ≥ 5,000 ✓ | 20 / 20 |
| Camera | share 40 × 2/6 = 13.3. 200 ≥ 50 ✓ | 13.3 / 13.3 |
| Display | share 40 × 1/6 = 6.7. LCD is not AMOLED ✗ | 0 / 6.7 |
| **Total** | 30 + 0 + 12 + 20 + 13.3 | **75 / 100** |

What the user sees:

```
75 / 100 · Good match
✓ Within your ₹25,000 budget
✓ Rated 4.2★
✓ 5100 mAh battery (matters most to you)
✓ 200 MP main camera
✗ Not one of your preferred brands
✗ LCD display, not AMOLED
```

### Special cases

- **No priorities set for this category:** the score is out of the other 60 points (budget, brand, rating), scaled to 100. In the example above with no priorities, the score is 42 of 60 = **70**.
- **Priorities that don't fit the category** (for example `weight` on a phone) are ignored.
- **Missing data** (no price, no rating, a spec not on the page) never crashes the score. It earns 0 for that check and appears as a drawback, such as "No battery information on the page".
- **Verdict:** 75 or more is "Good match", 50 to 74 is "Think it over", and below 50 is "Probably not for you".

---

## 3. Project structure

```
pickora-mern/
├── README.md
├── backend/                      Express + MongoDB API
│   ├── package.json
│   ├── .env.example              copy to .env
│   ├── src/
│   │   ├── server.js             entry point: loads .env, connects to MongoDB, starts the server
│   │   ├── app.js                Express app: routes, CORS, JSON, error handler
│   │   ├── db.js                 MongoDB connection
│   │   ├── models/
│   │   │   ├── User.js           email, name
│   │   │   ├── Preference.js     budgetMax, preferredBrands, priorities (one per user)
│   │   │   └── Interaction.js    one saved check (product, score, matched, drawbacks)
│   │   ├── routes/
│   │   │   ├── users.js          POST /api/users
│   │   │   ├── preferences.js    GET / PUT preferences
│   │   │   ├── analyze.js        POST analyze (Should I buy this?)
│   │   │   └── history.js        GET / DELETE history
│   │   └── scoring/
│   │       ├── rules.js          all weights and thresholds: the one file to tune
│   │       └── score.js          computeScore(): pure function, no database
│   └── tests/
│       └── score.test.js         10 tests for the score (Node's built-in test runner)
├── frontend/                     React (Vite)
    ├── package.json
    ├── .env.example              copy to .env
    ├── index.html
    └── src/
        ├── main.jsx, App.jsx     app shell and tabs
        ├── api.js                every call to the API
        ├── styles.css
        └── components/
            ├── Login.jsx
            ├── PreferencesForm.jsx   feature 1
            ├── AnalyzeForm.jsx       feature 2: product form and examples
            ├── ScoreCard.jsx         score ring, ✓ / ✗ list, points per check
            └── History.jsx
└── extension/                    Manifest V3 popup, background worker, Flipkart readers and fixtures
```

---

## 4. Requirements

- **Node.js 18 or later** (20 or 22 recommended). Check with `node -v`.
- **MongoDB**, either:
  - installed locally (MongoDB Community Server, running on `mongodb://127.0.0.1:27017`), or
  - a free **MongoDB Atlas** cluster (no install). Create a cluster, a database user, and allow your IP under Network Access, then copy the connection string.
- A browser and, optionally, **Postman** for trying the API.

---

## 5. Setup and running

Open two terminals, one for the backend and one for the frontend.

### Backend

```bash
cd backend
npm install
cp .env.example .env        # Windows: copy .env.example .env
```

Edit `backend/.env`:

```env
MONGODB_URI=mongodb://127.0.0.1:27017/pickora      # or your Atlas string
PORT=5001
CLIENT_ORIGIN=http://localhost:5173
```

Start it:

```bash
npm run dev       # restarts on file changes
# or
npm start
```

You should see `MongoDB connected` and `Pickora API on http://localhost:5001`. Check http://localhost:5001/api/health, which should show `{"ok":true}`.

### Frontend

```bash
cd frontend
npm install
cp .env.example .env        # VITE_API_URL=http://localhost:5001/api
npm run dev
```

Open http://localhost:5173.

---

## 6. Using the app

1. **Sign in:** enter any email. The same email always signs in to the same user.
2. **My preferences:** set a budget (for example 25000), brands (`OnePlus, Samsung`), and a level for each feature. Click **Save preferences**.
3. **Product:** open a Flipkart product page to see its score. A price of ₹30,000 against a ₹25,000 budget earns 25/30 budget points and shows a "₹5,000 over your ₹25,000 budget" drawback.
4. Open **Points per check** under the score to see exactly where each point came from.
5. **History:** every check is listed with its score and date. **Clear history** deletes them.

---

## 7. API reference

Base URL: `http://localhost:5001/api`. All bodies are JSON. Errors return `{ "error": "message" }` with status 400, 404 or 500.

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | `/health` | | `{ ok: true }` |
| GET | `/rules` | | categories, priority names and the rule table (used to build the forms) |
| POST | `/users` | `{ email, name? }` | the user, created if new (201) |
| GET | `/users/:userId/preferences` | | saved preferences, or 404 if none yet |
| PUT | `/users/:userId/preferences` | `{ budgetMax, preferredBrands, priorities }` | saved preferences |
| POST | `/users/:userId/analyze` | `{ product }` | `{ score, breakdown, matched, drawbacks, interactionId }` |
| GET | `/users/:userId/history?limit=20` | | past checks, newest first (max 100) |
| DELETE | `/users/:userId/history` | | `{ deleted: n }` |
| POST | `/users/:userId/orders/import` | `{ orders: [...] }` | `{ imported, suggestion }` |
| GET | `/users/:userId/orders/suggestion` | | recomputed suggestion from stored orders |
| GET | `/users/:userId/orders` | | imported product details, newest purchase first |
| DELETE | `/users/:userId/orders` | | `{ deleted: n }` |

### Example requests (Postman or curl)

**Create a user**
```bash
curl -X POST http://localhost:5001/api/users -H "Content-Type: application/json" \
  -d '{"email":"kratika@example.com","name":"Kratika"}'
```
Copy the `_id` from the reply and use it as `USER_ID` below.

**Save preferences**
```bash
curl -X PUT http://localhost:5001/api/users/USER_ID/preferences -H "Content-Type: application/json" \
  -d '{"budgetMax":25000,"preferredBrands":["OnePlus","Samsung"],"priorities":{"battery":3,"camera":2,"display":1}}'
```

**Score a product**
```bash
curl -X POST http://localhost:5001/api/users/USER_ID/analyze -H "Content-Type: application/json" \
  -d '{"product":{"title":"Redmi Note 13 Pro","brand":"Redmi","category":"phone","price":23999,"rating":4.2,
       "specs":{"battery_mah":5100,"camera_mp":200,"display_type":"LCD"}}}'
```

Reply:
```json
{
  "score": 75,
  "breakdown": [
    { "check": "budget", "points": 30, "max": 30 },
    { "check": "brand", "points": 0, "max": 15 },
    { "check": "rating", "points": 12, "max": 15 },
    { "check": "battery", "points": 20, "max": 20 },
    { "check": "camera", "points": 13.3, "max": 13.3 },
    { "check": "display", "points": 0, "max": 6.7 }
  ],
  "matched": ["Within your ₹25,000 budget", "Rated 4.2★", "5100 mAh battery (matters most to you)", "200 MP main camera"],
  "drawbacks": ["Not one of your preferred brands", "LCD display, not AMOLED"],
  "interactionId": "..."
}
```

### Product format

```json
{
  "title": "Dell Inspiron 14",
  "brand": "Dell",
  "category": "laptop",
  "price": 62990,
  "rating": 4.3,
  "url": "https://...",
  "specs": { "battery_hours": 9, "ram_gb": 16, "storage_gb": 512, "display_type": "IPS", "weight_kg": 1.54 }
}
```

`category` must be `phone` or `laptop` (see `GET /rules`). Spec keys are listed in the table in [section 2](#2-how-the-compatibility-score-is-calculated). Extra fields are kept in history but ignored by the score.

---

## 8. Database design

MongoDB collections, defined with Mongoose:

**users**
| Field | Type | Notes |
|---|---|---|
| `email` | String | required, unique, stored lowercase |
| `name` | String | optional |
| `createdAt`, `updatedAt` | Date | automatic |

**preferences** (one per user)
| Field | Type | Notes |
|---|---|---|
| `user` | ObjectId → users | required, unique |
| `budgetMax` | Number | rupees, ≥ 0 |
| `preferredBrands` | [String] | compared case-insensitively |
| `budgets` | Map of Number | category-specific budget; falls back to `budgetMax` |
| `brandsByCategory` | Map of [String] | category-specific brand preferences; falls back to `preferredBrands` |
| `priorities` | Map of Number (0–3) | keys must be known feature names, otherwise a 400 error |
| `prioritiesByCategory` | Map of feature maps | learned category priorities; falls back to `priorities` |
| `orderInsightsByCategory` | Map | derived per-category order summary: spending averages/ranges, brand counts, specification distributions and feature evidence |

**interactions** (history)
| Field | Type | Notes |
|---|---|---|
| `user` | ObjectId → users | indexed |
| `mode` | String | `should_i_buy` |
| `product` | Object | the product as checked |
| `score` | Number | 0–100 |
| `matched`, `drawbacks` | [String] | the ✓ and ✗ lines |
| `preferencesUsed` | Object | preference snapshot used for this score |
| `createdAt` | Date | used to sort history |

**orders** stores explicitly imported product-only order details (`user`, title, brand, category, price, date, product URL, specs, source and import time). A unique user + URL + date index prevents duplicate imports. The extension does not submit personal delivery, payment or order-id fields.

---

## 9. Tests

```bash
cd backend
npm test
```

This runs the 10 original score tests, category-scoring tests and order-suggestion tests with Node's built-in test runner:

- the worked example scores exactly 75, with the points per check;
- a perfect product scores 100;
- over budget receives gradual proportional credit and says by how much;
- brand matching ignores case and spaces;
- rating scales from 3★ (0 points) to 4.5★ (15 points);
- missing price, rating or specs never crash and show as drawbacks;
- no priorities means the score is out of 60, scaled to 100;
- priorities that don't fit the category are ignored;
- laptop weight uses a maximum, not a minimum;
- unreadable specs are reported, not fatal.

`computeScore()` is a pure function with no database, so these tests run in under a second.

The extension has a separate fixture-based suite; see [Chrome extension](#13-chrome-extension).

---

## 10. Changing the rules

All numbers are in `backend/src/scoring/rules.js`.

- **Change the weights:** edit `WEIGHTS` (keep the total at 100), for example `budget: 25, brand: 10, rating: 15, priorities: 50`.
- **Change a threshold:** for example, make phone battery `min: 6000`.
- **Add a feature to a category:**
  ```js
  phone: {
    // ...
    charging: { spec: "charging_w", min: 33, unit: "W", label: "fast charging" },
  }
  ```
  The preferences form and the product form read `GET /api/rules`, so the new feature appears in both automatically.
- **Add a category** (for example earbuds): add `earbuds: { battery: {...}, anc: { spec: "anc", oneOf: ["yes"], label: "noise cancelling" } }`.

After any change, run `npm test` and update the tests if the expected numbers change.

---

## 11. Troubleshooting

| Problem | Fix |
|---|---|
| `MONGODB_URI is missing` | Create `backend/.env` from `.env.example`. |
| `MongoServerSelectionError` / `ECONNREFUSED 27017` | Start MongoDB locally, or use an Atlas string and allow your IP in Atlas Network Access. |
| Frontend says "Cannot reach the API" | Start the backend, and check `VITE_API_URL` in `frontend/.env`. Restart `npm run dev` after editing `.env`. |
| CORS error in the browser console | `CLIENT_ORIGIN` in `backend/.env` must match the frontend address exactly (`http://localhost:5173`). |
| "Save your preferences first" | Save preferences before checking a product. |
| `priorities can only use: ...` | A priority name isn't in `rules.js`. Use one of the names returned by `GET /api/rules`. |
| `Invalid _id` | The user id in the URL is wrong. Sign out and sign in again. |

---

## 12. What comes next

The website's preference and scoring features remain available alongside the extension. Future project extensions could include:

- **More shopping sites and product categories:** add dedicated readers using each site's stable structured product data and extend `backend/src/scoring/rules.js`.
- **"Find Me a Product":** an LLM turns a sentence such as "good camera phone under 25k" into filters, products are fetched or loaded from a product collection, and each one is ranked with the same `computeScore()`.
- **Accounts:** add passwords or Google sign-in (for example JWT with bcrypt) before real users.

---

## 13. Chrome extension

The Manifest V3 extension in `extension/` adds preference learning from a user's own signed-in Flipkart session and automatic scoring on supported product pages. The original website and API remain available.

### How it works

```
Flipkart product page ── product.js + flipkart reader ──┐
                                                       ▼
Extension popup ◄──────► Background service worker ──► Pickora API ──► MongoDB
  sign in, preferences,    only component that calls                 users,
  score, history           the backend                               preferences,
                                                                     interactions,
Flipkart orders page ── orders.js (after explicit consent) ─────────► orders
```

### Install and run

1. Start MongoDB and the backend using [section 5](#5-setup-and-running). The extension calls `http://localhost:5001/api`.
2. Build the extension:
   ```bash
   cd extension
   npm install
   npm test
   npm run build
   ```
3. In Chrome, open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select `extension/dist/`.
4. Open the Pickora icon, enter your email, then save preferences or learn from your orders. Sign in to Flipkart yourself in the same Chrome profile.

After changing extension code, run `npm run build` again and press **Reload** on the Pickora card in `chrome://extensions`.

### Popup and user flow

```
┌──────────────────────────────┐
│ Pickora AI                   │
│ This product | Preferences   │
│ 82 / 100  Good match         │
│ ✓ Within your ₹25,000 budget │
│ ✓ 6000 mAh battery           │
│ ✗ LCD display, not AMOLED    │
└──────────────────────────────┘

Preferences → Learn from my Flipkart orders
┌──────────────────────────────┐
│ We read titles, brands,       │
│ prices, dates, links and      │
│ product specifications.      │
│ No addresses, payment data,   │
│ passwords or OTPs.           │
│ [Skip] [Allow and open orders]│
└──────────────────────────────┘

┌──────────────────────────────┐
│ Based on your orders          │
│ phone · budget ₹25,000        │
│ brands Samsung, OnePlus       │
│ [Looks right, save] [Edit]    │
└──────────────────────────────┘
```

The extension reads product data only on Flipkart product URLs. It displays a dismissible score badge on the page and the full ✓/✗ explanation in **Product**. **Orders** lists imported purchase details separately from score history. If there are no saved preferences, the popup offers starter preferences or order learning instead of scoring with missing values.

For order learning, **Allow and open orders** is the explicit consent action. It opens `/account/orders` in a tab in the user's own browser profile. The content script scrolls and may click visible “Load more” controls. It stops at 40 orders, 15 product-page fetches or 3 minutes, whichever comes first. Progress appears on the page and in the popup. Suggestions use the average order price rounded to practical increments, known brands from product data or recognizable title prefixes, and observed phone/laptop specifications. Suggestions use all stored orders and require **Looks right, save** or an explicit save after editing; merely reading or suggesting never updates preferences.

### Consent, data and deletion

- The extension never requests or automates Flipkart passwords or OTPs. It does not use a headless browser or scrape on a server.
- The orders page is parsed only after the user allows it in the popup. Without the one-time consent flag, the order reader exits without reading the page.
- Imported order fields are limited to category, brand, title, price, date, product URL and parsed specifications, along with the required user reference, import timestamp and source. No addresses, payment details, order identifiers or account information are sent to the backend.
- The backend also saves each product check as interaction history, including a snapshot of the preferences used. The existing **History** tab clears score history. **Delete my order data** deletes only imported orders; it does not delete preferences or score history.
- The popup stores the Pickora user id/email, cached preferences and order suggestion, recent product score and order-reading progress in `chrome.storage.local`. Signing out clears these local caches. No Flipkart password or OTP is stored.
- This project uses email as an identifier, not authentication. Run the backend privately for project testing; do not expose its unauthenticated API to the public internet.

### Updating Flipkart readers

Product JSON-LD parsing, rendered specification extraction and order link/text patterns are in `extension/public/readers/flipkart.js`. Product parsing prefers `application/ld+json` Product data, reads rendered table, definition-list and label/value specifications, and can fall back to page fields when Product JSON-LD is absent. It dynamically categorizes orders and products, including televisions, appliances, fashion, footwear, books, toys, furniture, sports, beauty, accessories and other items. Phone parsing covers RAM, ROM, mAh battery, camera MP and display; laptop parsing covers RAM, SSD, weight, battery hours and display. Dynamic categories use budget and brand preferences, with phone/laptop-specific feature priorities when available.

The order reader uses product links (`a[href*="/p/"]`), nearby rupee amounts, and “Delivered on …” / “Ordered on …” dates rather than Flipkart CSS class names. It logs the count and parsed purchase summaries in the page console to help diagnose layout changes. The fake HTML input is `extension/test/fixtures/orders-sample.html`; it exercises the same DOM parser as the live page. Product reader fixtures and tests are alongside it. Do not put real account data in fixtures.

### Limitations and troubleshooting

| Problem | Check |
|---|---|
| Extension says it cannot reach the API | Start the backend and MongoDB; verify `http://localhost:5001/api/health`. |
| `chrome://extensions` reports a manifest/resource error | Build again and load the `extension/dist/` folder, not the source folder. |
| No product badge or missing specifications | Confirm it is a Flipkart `/p/` product page; inspect its Product JSON-LD and rendered specification labels in `extension/public/readers/flipkart.js`. Missing display/spec data is intentionally left blank. |
| No orders found | Sign in to Flipkart in this Chrome profile, choose **Allow and open orders**, then inspect the page console for the parser's summary. Flipkart's logged-in orders layout still needs a real-account test; text/date patterns may need adjustment. |
| Order data is not suggested | Confirm order cards include a product link, ₹ amount and a parseable order/delivery date. Suggestions are based on all categories and all imported orders. |
| Popup shows stale results after editing source | Rebuild with `npm run build`, then reload the extension in `chrome://extensions` and refresh the Flipkart page. |

The unit tests use fake fixtures and do not access a Flipkart account or make live network requests. Validate the current signed-in orders page and real phone/laptop product pages manually before a project demonstration.

---

*Pickora AI, Final Year Project, B.Tech CSE 2026-27, GLA University (Group 138).*
