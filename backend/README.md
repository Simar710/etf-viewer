## Backend (FastAPI)

### Run
```bash
cd backend
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate

pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

---

## Data

**Place these files in backend/data/:**
-	prices.csv
-	ETF1.csv
-	ETF2.csv

**Assumptions**
-	prices.csv contains a DATE column and one column per ticker.
-	Weights are static over time.
-	Latest close uses the latest DATE in prices.csv.
-	If a constituent price is missing on some dates, the backend forward-fills then back-fills.
-	ETF price = sum(weight * constituent price).
-	Top 5 holdings ranked by (weight * latest close).

---

## Frontend (React JS + Vite + Plotly zoom)

We’re using **React 19.2.3**, **Vite 7.3.1**, **@vitejs/plugin-react 5.1.2**, and **plotly.js-dist-min 3.3.1** 

### `frontend/package.json`
```json
{
  "name": "etf-viewer-frontend",
  "private": true,
  "version": "1.0.0",
  "type": "module",
  "engines": {
    "node": "^20.19.0 || >=22.12.0"
  },
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "plotly.js-dist-min": "3.3.1",
    "react": "19.2.3",
    "react-dom": "19.2.3"
  },
  "devDependencies": {
    "@vitejs/plugin-react": "5.1.2",
    "vite": "7.3.1"
  }
}
```