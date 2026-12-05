#!/usr/bin/env python3
"""
S_Market — UC-26 Model Training Script (pandas + scikit-learn)
Đọc file CSV lịch sử bán hàng xuất từ MySQL, tạo 9 đặc trưng đầu vào (X),
chia tập Train/Test theo thứ tự thời gian (80/20), huấn luyện RandomForestRegressor,
tính các chỉ số MAE, RMSE, R², MAPE và lưu model artifact (.joblib).
"""

import argparse
import json
import math
import os
import sys
import warnings

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

warnings.filterwarnings("ignore")

FEATURE_COLS = [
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


def build_features(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    df["sale_date"] = pd.to_datetime(df["sale_date"], errors="coerce")
    df = df.dropna(subset=["sale_date", "branch_id", "product_id", "quantity"])

    # Đảm bảo kiểu số chuẩn
    df["branch_id"] = df["branch_id"].astype(int)
    df["product_id"] = df["product_id"].astype(int)
    df["category_id"] = df["category_id"].fillna(0).astype(int)
    df["unit_price"] = df["unit_price"].astype(float)
    df["quantity"] = df["quantity"].astype(float)

    # Gộp theo (branch_id, product_id, sale_date) để mỗi ngày có đúng 1 bản ghi tổng bán
    agg = (
        df.groupby(["branch_id", "product_id", "category_id", "sale_date"], as_index=False)
        .agg({"quantity": "sum", "unit_price": "mean"})
    )

    # Tạo lưới ngày liên tục (Zero-filling) cho từng cặp (branch_id, product_id)
    # Ngày nào không có dòng bán trong sales_records nghĩa là ngày đó bán được 0
    min_date = agg["sale_date"].min()
    max_date = agg["sale_date"].max()
    all_dates = pd.date_range(start=min_date, end=max_date, freq="D")

    pair_meta = (
        agg.groupby(["branch_id", "product_id"], as_index=False)
        .agg({"category_id": "first", "unit_price": "mean"})
    )

    grid_frames = []
    for _, pm in pair_meta.iterrows():
        grid_frames.append(
            pd.DataFrame(
                {
                    "branch_id": int(pm["branch_id"]),
                    "product_id": int(pm["product_id"]),
                    "category_id": int(pm["category_id"]),
                    "unit_price": float(pm["unit_price"]),
                    "sale_date": all_dates,
                }
            )
        )
    full_grid = pd.concat(grid_frames, ignore_index=True)

    merged = full_grid.merge(
        agg[["branch_id", "product_id", "sale_date", "quantity"]],
        on=["branch_id", "product_id", "sale_date"],
        how="left",
    )
    merged["quantity"] = merged["quantity"].fillna(0.0)
    merged = merged.sort_values(["branch_id", "product_id", "sale_date"]).reset_index(drop=True)

    # Tách đặc trưng thời gian từ sale_date (Feature Engineering)
    merged["day_of_week"] = merged["sale_date"].dt.dayofweek
    merged["is_weekend"] = (merged["day_of_week"] >= 5).astype(int)
    merged["day_of_month"] = merged["sale_date"].dt.day
    merged["month"] = merged["sale_date"].dt.month

    # Sức bán trung bình 7 ngày lịch gần nhất (dùng shift(1) để chỉ nhìn quá khứ)
    merged["lag_mean_7"] = (
        merged.groupby(["branch_id", "product_id"])["quantity"]
        .transform(lambda s: s.shift(1).rolling(window=7, min_periods=1).mean())
    )

    global_mean = float(merged["quantity"].mean()) if len(merged) > 0 else 0.0
    pair_means = merged.groupby(["branch_id", "product_id"])["quantity"].transform("mean")
    merged["lag_mean_7"] = merged["lag_mean_7"].fillna(pair_means).fillna(global_mean)

    # Sắp xếp toàn bộ theo thời gian tăng dần để chia Train/Test theo thời gian
    merged = merged.sort_values(["sale_date", "branch_id", "product_id"]).reset_index(drop=True)
    return merged


def train_and_evaluate(input_csv: str, output_model: str) -> dict:
    if not os.path.exists(input_csv):
        return {"success": False, "message": f"Không tìm thấy file dữ liệu đầu vào: {input_csv}"}

    raw_df = pd.read_csv(input_csv)
    if len(raw_df) < 10:
        return {
            "success": False,
            "message": f"Cần tối thiểu 10 dòng dữ liệu bán hàng để huấn luyện (hiện có {len(raw_df)} dòng).",
        }

    data = build_features(raw_df)
    n_samples = len(data)
    if n_samples < 10:
        return {
            "success": False,
            "message": f"Sau khi gộp theo ngày chỉ còn {n_samples} mẫu, cần tối thiểu 10 mẫu để huấn luyện.",
        }

    # Chia Train (80% thời gian trước) / Test (20% thời gian sau)
    split_idx = max(5, min(n_samples - 2, int(round(n_samples * 0.8))))
    train_df = data.iloc[:split_idx]
    test_df = data.iloc[split_idx:]

    X_train = train_df[FEATURE_COLS]
    y_train = train_df["quantity"].values
    X_test = test_df[FEATURE_COLS]
    y_test = test_df["quantity"].values

    # 1. Đánh giá trên tập Train/Test (80/20)
    eval_model = RandomForestRegressor(
        n_estimators=120,
        max_depth=10,
        min_samples_leaf=1,
        random_state=42,
        n_jobs=-1,
    )
    eval_model.fit(X_train, y_train)
    y_pred = np.clip(eval_model.predict(X_test), 0, None)

    mae = float(mean_absolute_error(y_test, y_pred))
    rmse = float(math.sqrt(mean_squared_error(y_test, y_pred)))

    if len(y_test) >= 2 and float(np.var(y_test)) > 1e-9:
        r2 = float(r2_score(y_test, y_pred))
    else:
        r2 = 0.0
    # Giới hạn r2 hợp lý để hiển thị không bị lệch cực đoan khi tập test quá nhỏ
    r2 = max(-1.0, min(1.0, r2))

    # Tính MAPE (%) trên các điểm có y_test > 0
    nonzero_mask = y_test > 0
    if np.any(nonzero_mask):
        mape = float(np.mean(np.abs((y_test[nonzero_mask] - y_pred[nonzero_mask]) / y_test[nonzero_mask])) * 100.0)
    else:
        mape = 0.0

    # 2. Huấn luyện mô hình cuối cùng trên 100% dữ liệu để dùng dự báo tương lai (UC-22)
    final_model = RandomForestRegressor(
        n_estimators=120,
        max_depth=10,
        min_samples_leaf=1,
        random_state=42,
        n_jobs=-1,
    )
    final_model.fit(data[FEATURE_COLS], data["quantity"].values)

    os.makedirs(os.path.dirname(os.path.abspath(output_model)), exist_ok=True)
    artifact = {
        "model": final_model,
        "feature_cols": FEATURE_COLS,
        "algorithm": "RandomForestRegressor",
        "train_samples": int(len(train_df)),
        "test_samples": int(len(test_df)),
        "total_samples": int(n_samples),
        "global_mean": float(data["quantity"].mean()),
    }
    joblib.dump(artifact, output_model)

    return {
        "success": True,
        "algorithm": "RandomForestRegressor",
        "model_path": output_model,
        "metrics": {
            "mae": round(mae, 2),
            "rmse": round(rmse, 2),
            "r2": round(r2, 3),
            "mape": round(mape, 1),
            "samples": int(n_samples),
            "train_samples": int(len(train_df)),
            "test_samples": int(len(test_df)),
        },
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="S_Market ML Training Script (UC-26)")
    parser.add_argument("--input", required=True, help="Đường dẫn file CSV lịch sử bán hàng")
    parser.add_argument("--output-model", required=True, help="Đường dẫn lưu file .joblib")
    args = parser.parse_args()

    try:
        result = train_and_evaluate(args.input, args.output_model)
        print(json.dumps(result, ensure_ascii=False))
        sys.exit(0 if result.get("success") else 1)
    except Exception as exc:
        print(json.dumps({"success": False, "message": str(exc)}, ensure_ascii=False))
        sys.exit(1)


if __name__ == "__main__":
    main()
