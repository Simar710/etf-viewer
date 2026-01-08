# ETF Price Viewer

A single-page web app that lets traders view the historical reconstructed price of an ETF and its top holdings.

The idea is simple:
- You upload a CSV containing ETF constituents + weights
- The backend reconstructs the ETF price as a weighted sum of constituent prices over time
- The UI shows a table + a zoomable price chart + a top-5 holdings chart

---

## Features

### Required
- Upload an ETF weights CSV (or load ETF1/ETF2 preset)
- Interactive table with:
  - Constituent name
  - Weight
  - Latest close price (latest date in prices.csv)
- Zoomable time-series chart of reconstructed ETF price
- Bar chart of top 5 holdings by (weight × latest close)

### Interactive table
The constituents table isn’t just a static dump of the CSV. It’s meant to be usable when you’re scanning a list quickly, so I made it interactive in a lightweight way:
- You can sort by **Name**, **Weight**, or **Latest Close** by clicking the column headers.
- There’s a simple **ticker search** input to quickly filter the table (useful when the ETF has a lot of constituents).
- The table updates immediately on the client side (no extra API calls), so it stays fast and responsive.

### Small “go beyond” additions
- Shows a warning if uploaded weights do not sum close to 1.0 (still computes using provided weights)
- Download the constituents table as CSV from the UI

---

## Tech Stack

Frontend:
- React (JavaScript) + Vite
- Plotly for charts (zoom/pan out of the box)

Backend:
- Python + FastAPI
- Pandas for parsing and time-series math

---

## Project Structure
```
etf-viewer/
├─ backend/
│  ├─ app/
│  │  └─ main.py
│  ├─ data/
│  │  ├─ prices.csv
│  │  ├─ ETF1.csv
│  │  └─ ETF2.csv
│  ├─ requirements.txt
│  └─ README.md
│
├─ frontend/
│  ├─ src/
│  │  ├─ App.jsx
│  │  ├─ api.js
│  │  ├─ main.jsx
│  │  └─ styles.css
│  ├─ package.json
│  ├─ vite.config.js
│  └─ index.html
└─ README.md

```

---

## How to Run

### 1) Backend
Make sure these files exist in `backend/data/`:
- `prices.csv`
- `ETF1.csv`
- `ETF2.csv`

Run:
```bash
cd backend
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt

uvicorn app.main:app --reload --port 8000
```

Quick check:
- http://localhost:8000/api/health

### 2) Frontend
- Open another terminal.

Run:
```bash
cd frontend
npm install  #Make sure node version "^20.19.0 || >=22.12.0"
npm run dev
```

Open:
- http://localhost:5173

---

## API Endpoints
- GET /api/health
    - Basic health check
- GET /api/etf/preset/ETF1
- GET /api/etf/preset/ETF2
	- Loads preset weights from backend/data/ETF1.csv or ETF2.csv
- POST /api/etf/analyze
    -	Upload a CSV containing:
		-   name (ticker)
	    - weight (number)

- Returns JSON with:
	-	latestDate
	-	latestEtfPrice
	-	weightSum
	-	rows[]: { name, weight, latestClose }
	-	series[]: { date, price }
	-	top5[]: { name, value, weight, latestClose }

---

## Assumptions (documented)
-	ETF weights are static over time (weights don’t change per date)
-	Latest close is based on the latest DATE present in prices.csv
-	ETF price is reconstructed as:
-	ETF_price(date) = Σ (weight_i × price_i(date))
-	If a constituent has missing prices on some dates:
-	the backend forward-fills then back-fills to keep the time series continuous
-	If weights do not sum to 1.0:
-	the app still calculates using the provided weights (the UI shows the weight sum)

---

## Edge Cases Handled

**Backend validation**:
-	Missing required columns in weights CSV (name/weight)
-	Non-numeric weights
-	Negative weights
-	Duplicate tickers in the uploaded weights file
-	Uploaded ticker not found in prices.csv

**Frontend**:
-	Clear error messages if the backend rejects input
-	Loading indicator when data is being processed
-	Table search + sortable columns for quick review

## Notes
- I kept the backend simple: read CSVs, validate, reconstruct ETF series as a weighted sum.
- prices.csv date column is treated case-insensitively (DATE/Date/date).
- For missing prices, I forward-fill then back-fill so the chart stays continuous.

## If I had more time
- Cache parsed prices in memory (or Redis) and add pagination/virtualization for large ETFs.
- Tighten CORS + add basic rate limiting on upload.
- Add unit tests around CSV validation + ETF reconstruction.