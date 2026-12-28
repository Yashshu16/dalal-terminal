from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class IndexMeta:
    symbol: str
    yf_symbol: str
    name: str
    short_name: str
    base_price: float
    base_chg_pct: float
    unit: str = "pts"


@dataclass(frozen=True)
class StockMeta:
    symbol: str
    yf_symbol: str
    name: str
    sector: str
    weight_pct: float
    base_price: float
    base_chg_pct: float
    market_cap_cr: float
    pe_ratio: float
    pb_ratio: float
    roe_pct: float
    div_yield_pct: float
    week52_high: float
    week52_low: float
    beta: float
    avg_vol_lakh: float
    exchange: str = "NSE"


BENCHMARK_INDICES: list[IndexMeta] = [
    IndexMeta("NIFTY50", "^NSEI", "NIFTY 50", "NIFTY 50", 24385.50, 0.62),
    IndexMeta("SENSEX", "^BSESN", "BSE SENSEX", "SENSEX", 80142.30, 0.58),
    IndexMeta("BANKNIFTY", "^NSEBANK", "NIFTY BANK", "BANKNIFTY", 52184.75, 0.91),
    IndexMeta("NIFTYIT", "^CNXIT", "NIFTY IT", "NIFTY IT", 42610.20, -0.34),
    IndexMeta("MIDCAP100", "^NSEMDCP50", "NIFTY MIDCAP", "MIDCAP", 15928.40, 0.44),
    IndexMeta("INDIAVIX", "^INDIAVIX", "INDIA VIX", "VIX", 13.84, -3.12, "idx"),
    IndexMeta("USDINR", "INR=X", "USD / INR", "USDINR", 84.42, 0.08, "₹"),
    IndexMeta("GOLDBEES", "GC=F", "GOLD COMEX", "GOLD", 2684.50, 0.37, "$"),
]

# Representative 40+ liquid Nifty 50 constituents with realistic baseline reference figures
# Used for screener metadata and offline/rate-limited snapshot fallback (clearly labeled in UI).
NIFTY_STOCKS: list[StockMeta] = [
    StockMeta("RELIANCE", "RELIANCE.NS", "Reliance Industries Ltd", "Energy", 9.12, 1284.40, 1.18, 1738000, 25.4, 2.1, 9.6, 0.42, 1608.80, 1217.00, 1.08, 142.5),
    StockMeta("HDFCBANK", "HDFCBANK.NS", "HDFC Bank Ltd", "Banking", 11.48, 1742.60, 0.94, 1329000, 19.2, 2.8, 16.4, 1.12, 1880.00, 1363.55, 1.14, 165.2),
    StockMeta("ICICIBANK", "ICICIBANK.NS", "ICICI Bank Ltd", "Banking", 8.24, 1308.15, 1.32, 922000, 19.8, 3.4, 18.6, 0.78, 1362.35, 985.20, 1.09, 118.6),
    StockMeta("INFY", "INFY.NS", "Infosys Ltd", "IT", 5.82, 1894.50, -0.58, 786000, 28.9, 8.6, 31.8, 2.15, 2006.45, 1358.35, 0.87, 74.3),
    StockMeta("TCS", "TCS.NS", "Tata Consultancy Services", "IT", 3.94, 4128.75, -0.24, 1494000, 30.6, 15.8, 51.2, 1.48, 4592.25, 3591.50, 0.79, 28.4),
    StockMeta("BHARTIARTL", "BHARTIARTL.NS", "Bharti Airtel Ltd", "Telecom", 4.18, 1624.90, 1.74, 968000, 56.2, 9.8, 18.4, 0.50, 1779.00, 1029.60, 0.76, 56.1),
    StockMeta("ITC", "ITC.NS", "ITC Ltd", "FMCG", 4.06, 476.35, 0.36, 595000, 28.8, 7.9, 28.4, 2.91, 528.50, 399.35, 0.62, 112.8),
    StockMeta("LT", "LT.NS", "Larsen & Toubro Ltd", "Infra", 4.12, 3648.20, 1.46, 501000, 36.4, 5.7, 16.1, 0.77, 3963.50, 3175.05, 1.15, 24.9),
    StockMeta("SBIN", "SBIN.NS", "State Bank of India", "Banking", 3.22, 838.70, 0.88, 748000, 10.4, 1.8, 19.2, 1.64, 912.00, 621.00, 1.28, 158.4),
    StockMeta("AXISBANK", "AXISBANK.NS", "Axis Bank Ltd", "Banking", 3.16, 1152.40, 0.42, 356000, 13.6, 2.2, 17.5, 0.09, 1339.65, 995.70, 1.22, 88.3),
    StockMeta("KOTAKBANK", "KOTAKBANK.NS", "Kotak Mahindra Bank", "Banking", 2.68, 1784.30, -0.31, 354000, 18.9, 2.6, 14.8, 0.11, 1942.00, 1543.85, 0.94, 49.7),
    StockMeta("HINDUNILVR", "HINDUNILVR.NS", "Hindustan Unilever Ltd", "FMCG", 2.24, 2462.80, -0.76, 578000, 56.4, 11.2, 20.1, 1.72, 3035.00, 2172.05, 0.54, 19.8),
    StockMeta("BAJFINANCE", "BAJFINANCE.NS", "Bajaj Finance Ltd", "Finance", 1.98, 7124.50, 1.92, 441000, 28.4, 5.4, 20.8, 0.51, 7829.00, 6187.80, 1.31, 14.2),
    StockMeta("M&M", "M&M.NS", "Mahindra & Mahindra Ltd", "Auto", 2.38, 2984.10, 2.15, 371000, 31.2, 5.8, 19.6, 0.71, 3222.00, 1575.00, 1.04, 31.6),
    StockMeta("MARUTI", "MARUTI.NS", "Maruti Suzuki India Ltd", "Auto", 1.54, 11428.00, 0.64, 359000, 24.8, 4.1, 17.2, 1.09, 13680.00, 9832.55, 0.86, 5.4),
    StockMeta("SUNPHARMA", "SUNPHARMA.NS", "Sun Pharmaceutical Ind", "Pharma", 1.86, 1842.65, 1.08, 442000, 41.8, 6.9, 17.6, 0.74, 1960.35, 1208.55, 0.58, 22.7),
    StockMeta("NTPC", "NTPC.NS", "NTPC Ltd", "Power", 1.62, 368.40, 0.72, 357000, 16.4, 2.1, 13.4, 2.18, 448.45, 293.15, 1.12, 148.5),
    StockMeta("TATAMOTORS", "TATAMOTORS.NS", "Tata Motors Ltd", "Auto", 1.58, 796.85, -1.42, 293000, 9.2, 3.1, 34.8, 0.38, 1179.00, 717.70, 1.38, 132.4),
    StockMeta("POWERGRID", "POWERGRID.NS", "Power Grid Corp of India", "Power", 1.44, 322.15, 0.45, 299000, 18.8, 3.3, 18.2, 3.49, 366.25, 247.30, 0.92, 124.2),
    StockMeta("HCLTECH", "HCLTECH.NS", "HCL Technologies Ltd", "IT", 1.72, 1864.20, -0.42, 505000, 30.2, 7.3, 24.4, 2.79, 1960.00, 1235.00, 0.82, 29.3),
    StockMeta("TITAN", "TITAN.NS", "Titan Company Ltd", "Consumer", 1.38, 3384.60, 0.53, 300000, 88.6, 28.4, 34.2, 0.32, 3867.00, 3055.65, 0.84, 12.1),
    StockMeta("ULTRACEMCO", "ULTRACEMCO.NS", "UltraTech Cement Ltd", "Materials", 1.24, 11482.00, 0.81, 331000, 48.2, 5.4, 11.8, 0.61, 12145.35, 9250.00, 0.96, 3.8),
    StockMeta("TATASTEEL", "TATASTEEL.NS", "Tata Steel Ltd", "Metals", 1.18, 149.85, -1.08, 187000, 42.5, 2.0, 4.8, 2.41, 184.60, 128.20, 1.44, 384.0),
    StockMeta("ASIANPAINT", "ASIANPAINT.NS", "Asian Paints Ltd", "Consumer", 1.02, 2448.90, -1.64, 234000, 48.9, 12.4, 26.2, 1.36, 3422.95, 2260.00, 0.68, 17.5),
    StockMeta("ONGC", "ONGC.NS", "Oil & Natural Gas Corp", "Energy", 1.08, 258.40, 0.94, 325000, 6.8, 0.9, 14.2, 4.74, 345.00, 200.65, 1.36, 176.2),
    StockMeta("WIPRO", "WIPRO.NS", "Wipro Ltd", "IT", 0.78, 294.60, -0.82, 308000, 25.6, 3.9, 15.8, 0.34, 319.95, 208.50, 0.95, 142.0),
    StockMeta("JSWSTEEL", "JSWSTEEL.NS", "JSW Steel Ltd", "Metals", 0.88, 962.40, 0.34, 235000, 34.1, 2.9, 8.9, 0.76, 1063.00, 762.00, 1.32, 23.4),
    StockMeta("ADANIENT", "ADANIENT.NS", "Adani Enterprises Ltd", "Infra", 0.74, 2486.50, -0.92, 286000, 78.2, 7.2, 9.8, 0.05, 3743.90, 2025.00, 1.82, 19.6),
    StockMeta("ADANIPORTS", "ADANIPORTS.NS", "Adani Ports & SEZ Ltd", "Infra", 0.96, 1264.80, 1.24, 273000, 29.4, 5.1, 18.2, 0.47, 1621.40, 995.65, 1.56, 34.8),
    StockMeta("COALINDIA", "COALINDIA.NS", "Coal India Ltd", "Metals", 0.94, 418.25, 0.62, 257000, 7.2, 2.9, 44.6, 6.10, 543.55, 353.00, 1.06, 98.4),
    StockMeta("BAJAJFINSV", "BAJAJFINSV.NS", "Bajaj Finserv Ltd", "Finance", 0.92, 1648.75, 1.15, 263000, 31.4, 4.1, 13.8, 0.06, 2029.90, 1419.05, 1.18, 16.9),
    StockMeta("NESTLEIND", "NESTLEIND.NS", "Nestle India Ltd", "FMCG", 0.86, 2248.40, -0.18, 216000, 68.4, 62.0, 94.0, 1.21, 2778.00, 2170.00, 0.48, 8.2),
    StockMeta("TECHM", "TECHM.NS", "Tech Mahindra Ltd", "IT", 0.94, 1718.60, -0.64, 168000, 44.2, 6.1, 13.9, 2.33, 1807.70, 1163.25, 0.91, 24.5),
    StockMeta("DRREDDY", "DRREDDY.NS", "Dr. Reddy's Labs Ltd", "Pharma", 0.72, 1284.30, 0.88, 107000, 19.6, 3.6, 19.8, 0.62, 1421.49, 1084.00, 0.56, 18.4),
    StockMeta("CIPLA", "CIPLA.NS", "Cipla Ltd", "Pharma", 0.78, 1492.50, 0.46, 120000, 26.8, 4.3, 16.9, 0.87, 1702.05, 1228.00, 0.52, 15.8),
    StockMeta("APOLLOHOSP", "APOLLOHOSP.NS", "Apollo Hospitals Ent", "Pharma", 0.64, 7184.20, 1.38, 103000, 82.5, 13.8, 17.6, 0.22, 7545.35, 5285.00, 0.64, 4.1),
    StockMeta("HINDALCO", "HINDALCO.NS", "Hindalco Industries Ltd", "Metals", 0.84, 642.80, -0.54, 144000, 11.8, 1.3, 12.1, 0.54, 772.65, 496.35, 1.48, 62.3),
    StockMeta("GRASIM", "GRASIM.NS", "Grasim Industries Ltd", "Materials", 0.88, 2624.50, 0.76, 178000, 32.4, 2.0, 6.4, 0.38, 2877.75, 2015.00, 0.92, 6.7),
    StockMeta("TRENT", "TRENT.NS", "Trent Ltd", "Consumer", 1.16, 6842.00, 2.48, 243000, 164.0, 52.0, 34.8, 0.05, 8345.00, 2945.00, 1.24, 11.9),
    StockMeta("BEL", "BEL.NS", "Bharat Electronics Ltd", "Infra", 0.98, 298.60, 1.62, 218000, 48.2, 12.6, 28.1, 0.74, 340.50, 171.60, 1.42, 226.4),
]

STOCK_MAP: dict[str, StockMeta] = {s.symbol: s for s in NIFTY_STOCKS}
INDEX_MAP: dict[str, IndexMeta] = {i.symbol: i for i in BENCHMARK_INDICES}

DEFAULT_PORTFOLIO = [
    {"symbol": "RELIANCE", "qty": 40, "avg_price": 1210.00},
    {"symbol": "HDFCBANK", "qty": 35, "avg_price": 1615.00},
    {"symbol": "TCS", "qty": 12, "avg_price": 3890.00},
    {"symbol": "ICICIBANK", "qty": 50, "avg_price": 1145.00},
    {"symbol": "INFY", "qty": 28, "avg_price": 1720.00},
    {"symbol": "SUNPHARMA", "qty": 22, "avg_price": 1590.00},
    {"symbol": "LT", "qty": 14, "avg_price": 3420.00},
    {"symbol": "ITC", "qty": 80, "avg_price": 438.00},
]

POPULAR_MUTUAL_FUNDS = [
    {"scheme_code": 122639, "scheme_name": "Parag Parikh Flexi Cap Fund - Direct Plan - Growth", "category": "Flexi Cap"},
    {"scheme_code": 120503, "scheme_name": "Axis Bluechip Fund - Direct Plan - Growth", "category": "Large Cap"},
    {"scheme_code": 118989, "scheme_name": "HDFC Mid-Cap Opportunities Fund - Direct Plan - Growth", "category": "Mid Cap"},
    {"scheme_code": 125497, "scheme_name": "SBI Small Cap Fund - Direct Plan - Growth", "category": "Small Cap"},
    {"scheme_code": 120716, "scheme_name": "UTI Nifty 50 Index Fund - Direct Plan - Growth", "category": "Index"},
    {"scheme_code": 120847, "scheme_name": "Quant ELSS Tax Saver Fund - Direct Plan - Growth", "category": "ELSS"},
    {"scheme_code": 119551, "scheme_name": "Aditya Birla Sun Life Digital India Fund - Direct - Growth", "category": "Sectoral - IT"},
    {"scheme_code": 118834, "scheme_name": "Mirae Asset Large Cap Fund - Direct Plan - Growth", "category": "Large Cap"},
]

SYMBOL_ALIASES: dict[str, str] = {
    "NIFTY": "NIFTY50",
    "NIFTY 50": "NIFTY50",
    "NSEI": "NIFTY50",
    "BSESN": "SENSEX",
    "BSE": "SENSEX",
    "BANK": "BANKNIFTY",
    "NIFTY BANK": "BANKNIFTY",
    "VIX": "INDIAVIX",
    "INR": "USDINR",
    "USD/INR": "USDINR",
    "GOLD": "GOLDBEES",
    "RIL": "RELIANCE",
    "HDFC": "HDFCBANK",
    "ICICI": "ICICIBANK",
    "SBI": "SBIN",
    "AIRTEL": "BHARTIARTL",
    "HUL": "HINDUNILVR",
    "M&M": "M&M",
    "MM": "M&M",
    "L&T": "LT",
    "INFOSYS": "INFY",
    "BAJFIN": "BAJFINANCE",
}


def resolve_symbol(raw: str) -> str:
    clean = raw.strip().upper().replace(".NS", "").replace(".BO", "")
    return SYMBOL_ALIASES.get(clean, clean)
