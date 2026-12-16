"""Rolling-origin cross-validation dan metrik evaluasi seragam (MAE, RMSE, MAPE, sMAPE)."""

from __future__ import annotations

from typing import Tuple

import numpy as np
import pandas as pd

from .config import HORIZON_DEFAULT, N_FOLD_DEFAULT
from .models import daftar_model, get_model


def mae(aktual: np.ndarray, prediksi: np.ndarray) -> float:
    return float(np.abs(aktual - prediksi).mean())


def rmse(aktual: np.ndarray, prediksi: np.ndarray) -> float:
    return float(np.sqrt(((aktual - prediksi) ** 2).mean()))


def mape(aktual: np.ndarray, prediksi: np.ndarray) -> float:
    """MAPE (%). Mengabaikan titik aktual == 0 agar tidak terjadi pembagian nol."""
    nz = aktual > 0
    if nz.sum() == 0:
        return float("nan")
    return float((np.abs(aktual[nz] - prediksi[nz]) / aktual[nz]).mean() * 100.0)


def smape(aktual: np.ndarray, prediksi: np.ndarray) -> float:
    """sMAPE (%). Tetap terdefinisi bila terdapat nilai aktual nol."""
    denom = (np.abs(aktual) + np.abs(prediksi)) / 2.0
    nz = denom > 0
    if nz.sum() == 0:
        return 0.0
    return float((np.abs(aktual[nz] - prediksi[nz]) / denom[nz]).mean() * 100.0)


def hitung_metrik(aktual: np.ndarray, prediksi: np.ndarray) -> dict:
    return {
        "MAE": mae(aktual, prediksi),
        "RMSE": rmse(aktual, prediksi),
        "MAPE (%)": mape(aktual, prediksi),
        "sMAPE (%)": smape(aktual, prediksi),
    }


def rolling_origin_cv(
    model_name: str,
    series: pd.Series,
    horizon: int = HORIZON_DEFAULT,
    n_fold: int = N_FOLD_DEFAULT,
    min_train: int = 12,
) -> pd.DataFrame:
    """Rolling-origin cross-validation dengan origin bergeser 1 bulan per fold."""
    n = len(series)
    max_possible_folds = max(1, n - horizon - min_train + 1)
    effective_folds = min(n_fold, max_possible_folds)

    hasil = []
    for k in range(effective_folds):
        cut = n - horizon - (effective_folds - 1 - k)
        if cut < min_train:
            continue
        tr = series.iloc[:cut]
        te = series.iloc[cut:cut + horizon]

        try:
            model = get_model(model_name)
            model.fit(tr)
            pred, _, _ = model.predict(horizon)
        except Exception:
            continue

        for i in range(horizon):
            hasil.append(
                {
                    "fold": k + 1,
                    "h": i + 1,
                    "bulan": te.index[i].strftime("%Y-%m"),
                    "aktual": float(te.iloc[i]),
                    "prediksi": float(pred[i]),
                }
            )
    return pd.DataFrame(hasil)


def evaluasi_model_semua(
    series: pd.Series,
    horizon: int = HORIZON_DEFAULT,
    n_fold: int = N_FOLD_DEFAULT,
) -> Tuple[pd.DataFrame, dict]:
    """Evaluasi semua 6 model pada satu seri dan urutkan dari RMSE terkecil."""
    baris = []
    cv_hasil = {}

    for nama in daftar_model():
        try:
            cv = rolling_origin_cv(nama, series, horizon=horizon, n_fold=n_fold)
            if len(cv) == 0:
                continue
            cv_hasil[nama] = cv
            metrik = hitung_metrik(cv["aktual"].values, cv["prediksi"].values)
            baris.append({"Model": nama, **metrik})
        except Exception as err:
            print(f"[lewati] {nama}: {type(err).__name__}: {err}")

    tabel = pd.DataFrame(baris)
    if len(tabel) > 0:
        tabel = tabel.sort_values("RMSE").reset_index(drop=True)
    return tabel, cv_hasil
