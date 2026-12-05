#!/usr/bin/env python3
"""
S_Market — UC-22 AI Demand Forecasting Script (pandas + scikit-learn + joblib)
Nạp file mô hình .joblib đã huấn luyện ở UC-26, tạo 9 đặc trưng đầu vào (X)
cho từng ngày trong kỳ [forecast_from, forecast_to], dự báo cuốn chiếu theo ngày,
sau đó gộp theo granularity (DAILY / WEEKLY / MONTHLY) và trả kết quả JSON.
"""

import argparse
import json
import os
import sys
import warnings
from datetime import datetime, timedelta

import joblib
import numpy as np
import pandas as pd

warnings.filterwarnings("ignore")

DEFAULT_FEATURE_COLS = [
    "branch_id",
    "product_id",
    "category_id",
    "unit_price",
    "day_of_week",
    "is_weekend",
    "day_of_month",
    "month",
    "lag_mean_7",
]


def period_bucket(dt: datetime, granularity: str) -> str:
    if granularity == "WEEKLY":
        monday = dt - timedelta(days=dt.weekday())
        return monday.strftime("%Y-%m-%d")
    if granularity == "MONTHLY":
        return dt.strftime("%Y-%m-01")
    return dt.strftime("%Y-%m-%d")


def run_forecast(input_json: str) -> dict:
    if not os.path.exists(input_json):
        return {"success": False, "message": f"Không tìm thấy file cấu hình dự báo: {input_json}"}

    with open(input_json, "r", encoding="utf-8") as f:
        payload = json.load(f)

    model_path = payload.get("model_path", "")
    if not model_path or not os.path.exists(model_path):
        return {"success": False, "message": "Không tìm thấy file mô hình (.joblib) của phiên bản đang kích hoạt. Vui lòng huấn luyện lại mô hình ở UC-26."}

    artifact = joblib.load(model_path)
    model = artifact["model"]
    feature_cols = artifact.get("feature_cols", DEFAULT_FEATURE_COLS)
    global_mean = float(artifact.get("global_mean", 10.0))

    forecast_from = datetime.strptime(payload["forecast_from"], "%Y-%m-%d")
    forecast_to = datetime.strptime(payload["forecast_to"], "%Y-%m-%d")
    granularity = str(payload.get("granularity", "DAILY")).upper()
    targets = payload.get("targets", [])
    history = payload.get("history", [])

    if forecast_from > forecast_to:
        return {"success": False, "message": "Khoảng thời gian dự báo không hợp lệ."}
    if not targets:
        return {"success": False, "message": "Không có cặp chi nhánh/sản phẩm nào trong phạm vi dự báo."}

    # Gom lịch sử theo (branch_id, product_id, sale_date) để tạo đúng cửa sổ 7 ngày lịch liên tiếp (có điền 0)
    pair_daily = {}
    all_hist_dates = []
    for row in history:
        b_id = int(row["branch_id"])
        p_id = int(row["product_id"])
        d_str = str(row["sale_date"])[:10]
        qty = float(row["quantity"])
        pair_daily.setdefault((b_id, p_id), {})[d_str] = pair_daily.get((b_id, p_id), {}).get(d_str, 0.0) + qty
        all_hist_dates.append(d_str)

    last_hist_dt = datetime.strptime(max(all_hist_dates), "%Y-%m-%d") if all_hist_dates else (forecast_from - timedelta(days=1))
    last_7_calendar_dates = [(last_hist_dt - timedelta(days=offset)).strftime("%Y-%m-%d") for offset in range(6, -1, -1)]

    # Danh sách các ngày cần dự báo
    days = []
    cur = forecast_from
    while cur <= forecast_to:
        days.append(cur)
        cur += timedelta(days=1)

    if len(days) > 366:
        return {"success": False, "message": "Khoảng thời gian dự báo tối đa 366 ngày."}

    # Dự báo cuốn chiếu từng ngày cho mỗi (branch_id, product_id)
    # Sau đó gộp theo (product_id, period_date) để khớp ràng buộc uq_forecast_product_period
    agg_details = {}
    agg_periods = {}

    for t in targets:
        b_id = int(t["branch_id"])
        p_id = int(t["product_id"])
        c_id = int(t.get("category_id") or 0)
        unit_price = float(t.get("unit_price") or 0.0)

        daily_map = pair_daily.get((b_id, p_id))
        if daily_map:
            # 7 ngày lịch gần nhất (ngày không bán = 0.0), khớp 100% logic Zero-filling của train.py
            recent = [float(daily_map.get(d_str, 0.0)) for d_str in last_7_calendar_dates]
        else:
            # Cặp chưa từng có lịch sử bán -> khởi tạo bằng 0.0 (hoặc global_mean rất nhỏ)
            recent = [0.0] * 7

        for dt in days:
            lag_mean_7 = float(np.mean(recent[-7:])) if recent else global_mean
            dow = dt.weekday()
            row_features = {
                "branch_id": b_id,
                "product_id": p_id,
                "category_id": c_id,
                "unit_price": unit_price,
                "day_of_week": dow,
                "is_weekend": 1 if dow >= 5 else 0,
                "day_of_month": dt.day,
                "month": dt.month,
                "lag_mean_7": lag_mean_7,
            }
            X_df = pd.DataFrame([[row_features[col] for col in feature_cols]], columns=feature_cols)
            pred = float(max(0.0, model.predict(X_df)[0]))
            recent.append(pred)

            bucket = period_bucket(dt, granularity)
            key = (p_id, bucket)
            agg_details[key] = agg_details.get(key, 0.0) + pred
            agg_periods[bucket] = agg_periods.get(bucket, 0.0) + pred

    details = [
        {
            "product_id": p_id,
            "period_date": bucket,
            "predicted_qty": round(qty, 2),
        }
        for (p_id, bucket), qty in sorted(agg_details.items(), key=lambda item: (item[0][1], item[0][0]))
    ]

    period_totals = [
        {
            "period_date": bucket,
            "predicted_qty": round(qty, 2),
        }
        for bucket, qty in sorted(agg_periods.items(), key=lambda item: item[0])
    ]

    return {
        "success": True,
        "granularity": granularity,
        "total_predicted": round(sum(p["predicted_qty"] for p in period_totals), 2),
        "details": details,
        "period_totals": period_totals,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="S_Market ML Forecasting Script (UC-22)")
    parser.add_argument("--input-json", required=True, help="Đường dẫn file JSON đầu vào cho dự báo")
    args = parser.parse_args()

    try:
        result = run_forecast(args.input_json)
        print(json.dumps(result, ensure_ascii=False))
        sys.exit(0 if result.get("success") else 1)
    except Exception as exc:
        print(json.dumps({"success": False, "message": str(exc)}, ensure_ascii=False))
        sys.exit(1)


if __name__ == "__main__":
    main()
