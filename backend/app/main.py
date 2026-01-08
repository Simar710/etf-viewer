import io
import os
from functools import lru_cache

import pandas as pd
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

HERE = os.path.dirname(os.path.abspath(__file__))
BACKEND_DIR = os.path.dirname(HERE)
DATA_DIR = os.path.join(BACKEND_DIR, "data")

PRICES_PATH = os.path.join(DATA_DIR, "prices.csv")

app = FastAPI(title="ETF Price Viewer API", version="1.0.0")

# dev CORS for local React; lock down in prod
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def tidy_ticker(s: str) -> str:
    return str(s).strip().upper()


@lru_cache(maxsize=1)
def load_prices():
    if not os.path.exists(PRICES_PATH):
        raise RuntimeError(f"Missing prices.csv at {PRICES_PATH}")

    df = pd.read_csv(PRICES_PATH)

    df = df.copy()

    # accept DATE / Date / date, etc.
    col_map = {c.upper(): c for c in df.columns}
    if "DATE" not in col_map:
        raise RuntimeError("prices.csv must have a DATE column")

    date_col = col_map["DATE"]
    df[date_col] = pd.to_datetime(df[date_col], errors="coerce")

    df = df.dropna(subset=[date_col]).sort_values(date_col)
    df = df.rename(columns={date_col: "DATE"}).set_index("DATE")

    # Convert all price columns to numeric (anything weird becomes NaN)
    for col in df.columns:
        df[col] = pd.to_numeric(df[col], errors="coerce")

    return df


def read_weights_csv(file_bytes: bytes) -> pd.DataFrame:
    try:
        df = pd.read_csv(io.BytesIO(file_bytes))
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Could not read CSV: {e}")

    if "name" not in df.columns or "weight" not in df.columns:
        raise HTTPException(status_code=400, detail="ETF CSV must have columns: name, weight")

    df = df[["name", "weight"]].copy()
    df["name"] = df["name"].apply(tidy_ticker)

    try:
        df["weight"] = df["weight"].astype(float)
    except Exception:
        raise HTTPException(status_code=400, detail="weight must be numeric")

    if df["name"].duplicated().any():
        raise HTTPException(status_code=400, detail="Duplicate ticker found in ETF file")

    if df["weight"].isna().any():
        raise HTTPException(status_code=400, detail="weight has missing values")

    if (df["weight"] < 0).any():
        raise HTTPException(status_code=400, detail="weight cannot be negative")

    return df


def build_etf_output(weights_df: pd.DataFrame) -> dict:
    prices_df = load_prices()
    weights = weights_df.set_index("name")["weight"]

    missing_cols = [t for t in weights.index if t not in prices_df.columns]
    if missing_cols:
        raise HTTPException(
            status_code=400,
            detail=f"Missing prices for: {', '.join(missing_cols)}"
        )

    # Only work with the tickers in this ETF
    part = prices_df[weights.index].copy()

    # Simple, documented approach for missing values:
    # forward-fill then back-fill so the series stays continuous.
    if part.isna().any().any():
        part = part.ffill().bfill()

    # ETF reconstructed price = sum(weight * price) for each date
    etf_series = part.mul(weights, axis=1).sum(axis=1)

    last_date = etf_series.index.max()
    last_prices = part.loc[last_date]

    rows = []
    for ticker in weights.index:
        rows.append({
            "name": ticker,
            "weight": float(weights.loc[ticker]),
            "latestClose": float(last_prices.loc[ticker]),
        })

    # Top 5 holdings by (weight * latest close)
    holding_values = (last_prices * weights).sort_values(ascending=False).head(5)
    top5 = []
    for ticker, value in holding_values.items():
        top5.append({
            "name": ticker,
            "value": float(value),
            "weight": float(weights.loc[ticker]),
            "latestClose": float(last_prices.loc[ticker]),
        })

    series = []
    for d, p in etf_series.items():
        series.append({"date": d.strftime("%Y-%m-%d"), "price": float(p)})

    return {
        "latestDate": last_date.strftime("%Y-%m-%d"),
        "latestEtfPrice": float(etf_series.loc[last_date]),
        "weightSum": float(weights.sum()),
        "rows": rows,
        "series": series,
        "top5": top5,
    }


@app.get("/api/health")
def health():
    return {"ok": True}


@app.get("/api/etf/preset/{preset}")
def preset(preset: str):
    preset = preset.strip().upper()
    if preset not in ("ETF1", "ETF2"):
        raise HTTPException(status_code=404, detail="Preset must be ETF1 or ETF2")

    path = os.path.join(DATA_DIR, f"{preset}.csv")
    if not os.path.exists(path):
        raise HTTPException(status_code=404, detail=f"{preset}.csv not found in backend/data")

    df = pd.read_csv(path)
    if "name" not in df.columns or "weight" not in df.columns:
        raise HTTPException(status_code=400, detail="Preset file must have name, weight")

    df = df[["name", "weight"]].copy()
    df["name"] = df["name"].apply(tidy_ticker)
    df["weight"] = pd.to_numeric(df["weight"], errors="coerce")

    if df["weight"].isna().any():
        raise HTTPException(status_code=400, detail="Preset has non-numeric weights")

    return build_etf_output(df)


@app.post("/api/etf/analyze")
async def analyze(file: UploadFile = File(...)):
    raw = await file.read()
    weights_df = read_weights_csv(raw)
    return build_etf_output(weights_df)