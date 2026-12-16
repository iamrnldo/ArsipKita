"""Deteksi anomali lonjakan secara out-of-sample (rolling 1-step-ahead).

Metode utama:
    Pada setiap bulan uji t (>= min_train), model terbaik dilatih hanya pada
    data masa lalu series[:t], lalu memprediksi 1 bulan ke depan (t) beserta
    batas atas interval prediksi ~80% (upper_80).
    Bulan t ditandai sebagai anomali lonjakan bila:
      - aturan 'interval': aktual[t] > upper_80[t]
      - aturan 'zscore'  : (aktual[t] - pred[t]) / sigma[t] > z_threshold
"""

from __future__ import annotations

from typing import Optional

import numpy as np
import pandas as pd

from .config import ANOMALY_MIN_TRAIN, COL_ARAH, COL_BULAN, Z_SCORE_80
from .models import get_model


def deteksi_anomali_rolling(
    series: pd.Series,
    model_name: str,
    min_train: int = ANOMALY_MIN_TRAIN,
    metode: str = "interval",
    z_threshold: float = 1.5,
) -> pd.DataFrame:
    """Jalankan deteksi anomali rolling 1-step-ahead (tanpa kebocoran data masa depan)."""
    n = len(series)
    effective_min = min(min_train, max(12, n // 2))
    if n <= effective_min:
        raise ValueError(
            f"Panjang seri ({n} bulan) terlalu pendek untuk evaluasi rolling anomali "
            f"(butuh > {effective_min} bulan)."
        )

    rows = []
    for t in range(effective_min, n):
        train_slice = series.iloc[:t]
        actual_val = float(series.iloc[t])
        bulan_str = series.index[t].strftime("%Y-%m")

        model = get_model(model_name)
        model.fit(train_slice)
        pred_arr, lower_arr, upper_arr = model.predict(1)
        pred_val = float(pred_arr[0])
        lower_val = float(lower_arr[0])
        upper_val = float(upper_arr[0])

        residual = actual_val - pred_val
        sigma = max((upper_val - pred_val) / Z_SCORE_80, 1.0)
        z_score = residual / sigma

        if metode == "zscore":
            flagged = z_score > z_threshold
        else:
            flagged = actual_val > upper_val

        rows.append(
            {
                "bulan": bulan_str,
                "aktual": actual_val,
                "prediksi": round(pred_val, 2),
                "lower_80": round(lower_val, 2),
                "upper_80": round(upper_val, 2),
                "residual": round(residual, 2),
                "z_score": round(z_score, 2),
                "is_anomali": bool(flagged),
            }
        )

    return pd.DataFrame(rows)


def evaluasi_deteksi(prediksi_anomali: pd.Series, label_anomali: pd.Series) -> dict:
    """Hitung TP, FP, FN, TN, Precision, Recall, dan F1-Score."""
    df = pd.DataFrame(
        {
            "pred": prediksi_anomali.astype(bool).values,
            "label": label_anomali.astype(bool).values,
        }
    )
    tp = int((df["pred"] & df["label"]).sum())
    fp = int((df["pred"] & ~df["label"]).sum())
    fn = int((~df["pred"] & df["label"]).sum())
    tn = int((~df["pred"] & ~df["label"]).sum())

    precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    f1 = 2 * precision * recall / (precision + recall) if (precision + recall) > 0 else 0.0

    return {
        "tp": tp,
        "fp": fp,
        "fn": fn,
        "tn": tn,
        "precision": round(precision, 4),
        "recall": round(recall, 4),
        "f1": round(f1, 4),
    }


def run_deteksi_dan_evaluasi(
    series: pd.Series,
    model_name: str,
    arah: str,
    label_df: Optional[pd.DataFrame] = None,
    min_train: int = ANOMALY_MIN_TRAIN,
    metode: str = "interval",
    z_threshold: float = 1.5,
) -> dict:
    """Deteksi anomali rolling + evaluasi terhadap ground-truth label bila tersedia."""
    df_det = deteksi_anomali_rolling(
        series=series,
        model_name=model_name,
        min_train=min_train,
        metode=metode,
        z_threshold=z_threshold,
    )

    metrik = None
    if label_df is not None and not label_df.empty:
        label_col = "is_anomaly" if "is_anomaly" in label_df.columns else "is_anomali"
        sub_lbl = label_df[label_df[COL_ARAH] == arah]
        lbl_map = dict(zip(sub_lbl[COL_BULAN].astype(str), sub_lbl[label_col].astype(bool)))
        df_det["ground_truth"] = df_det["bulan"].map(lambda b: lbl_map.get(b, False))
        metrik = evaluasi_deteksi(df_det["is_anomali"], df_det["ground_truth"])
    else:
        df_det["ground_truth"] = False

    bulan_terdeteksi = df_det.loc[df_det["is_anomali"], "bulan"].tolist()
    return {
        "arah": arah,
        "model": model_name,
        "metode": metode,
        "z_threshold": z_threshold,
        "detail": df_det,
        "bulan_anomali": bulan_terdeteksi,
        "n_terdeteksi": len(bulan_terdeteksi),
        "metrik": metrik,
    }
