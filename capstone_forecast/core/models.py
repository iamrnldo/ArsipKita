"""Implementasi 6 model forecasting dengan antarmuka seragam fit/predict(horizon).

Setiap model mengembalikan (values, lower, upper) dengan interval prediksi ~80%
(z = 1.2816) yang konsisten dengan AnalyticsPage.jsx dan analytics.service.js.

Model:
    1. Naive
    2. Moving Average 3
    3. Musiman Naive (Seasonal Naive lag 12)
    4. Rumus Aplikasi (port langsung dari simpleForecast() di analytics.service.js)
    5. Holt-Winters (statsmodels ExponentialSmoothing)
    6. SARIMAX (statsmodels)
"""

from __future__ import annotations

from typing import Tuple

import numpy as np
import pandas as pd
from statsmodels.tsa.holtwinters import ExponentialSmoothing
from statsmodels.tsa.statespace.sarimax import SARIMAX

from .config import (
    MODEL_APLIKASI,
    MODEL_HOLTWINTERS,
    MODEL_MA3,
    MODEL_NAIVE,
    MODEL_SARIMAX,
    MODEL_SEASONAL_NAIVE,
    Z_SCORE_80,
)


class BaseModel:
    """Antarmuka dasar seragam untuk semua model forecasting."""

    name: str = "BaseModel"

    def __init__(self) -> None:
        self.fitted = False
        self._residual_sd: float = 0.0
        self._n_train: int = 0

    def fit(self, series: pd.Series) -> "BaseModel":
        raise NotImplementedError

    def _point_forecast(self, horizon: int) -> np.ndarray:
        raise NotImplementedError

    def predict(self, horizon: int) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
        """Kembalikan (values, lower, upper) pada tingkat kepercayaan ~80%."""
        if not self.fitted:
            raise RuntimeError(f"Model {self.name} belum difit. Panggil fit() terlebih dahulu.")

        values = np.maximum(np.asarray(self._point_forecast(horizon), dtype=float), 0.0)
        band = Z_SCORE_80 * self._residual_sd if self._residual_sd > 0 else 0.0
        lower = np.maximum(values - band, 0.0)
        upper = values + band
        return values, lower, upper


class NaiveModel(BaseModel):
    name = MODEL_NAIVE

    def fit(self, series: pd.Series) -> "NaiveModel":
        s = series.astype(float)
        self._last_value = float(s.iloc[-1])
        diffs = s.diff().dropna()
        self._residual_sd = float(diffs.std(ddof=1)) if len(diffs) > 1 else float(s.std(ddof=0))
        self._n_train = len(s)
        self.fitted = True
        return self

    def _point_forecast(self, horizon: int) -> np.ndarray:
        return np.repeat(self._last_value, horizon)


class MovingAverage3Model(BaseModel):
    name = MODEL_MA3

    def fit(self, series: pd.Series) -> "MovingAverage3Model":
        s = series.astype(float)
        self._ma3 = float(s.iloc[-3:].mean())
        fitted_1step = s.shift(1).rolling(3).mean()
        res = (s - fitted_1step).dropna()
        self._residual_sd = float(res.std(ddof=1)) if len(res) > 1 else float(s.std(ddof=0))
        self._n_train = len(s)
        self.fitted = True
        return self

    def _point_forecast(self, horizon: int) -> np.ndarray:
        return np.repeat(self._ma3, horizon)


class SeasonalNaiveModel(BaseModel):
    name = MODEL_SEASONAL_NAIVE

    def fit(self, series: pd.Series) -> "SeasonalNaiveModel":
        s = series.astype(float)
        self._series = s.values.astype(float)
        diffs12 = s.diff(12).dropna()
        if len(diffs12) > 2:
            self._residual_sd = float(diffs12.std(ddof=1))
        else:
            diffs1 = s.diff().dropna()
            self._residual_sd = float(diffs1.std(ddof=1)) if len(diffs1) > 1 else float(s.std(ddof=0))
        self._n_train = len(s)
        self.fitted = True
        return self

    def _point_forecast(self, horizon: int) -> np.ndarray:
        n = len(self._series)
        out = []
        for i in range(horizon):
            idx = n - 12 + (i % 12)
            out.append(self._series[idx] if idx >= 0 else self._series[-1])
        return np.array(out, dtype=float)


class RumusAplikasiModel(BaseModel):
    """Port dari simpleForecast() di server/src/services/analytics.service.js.

    - < 24 bulan : rata-rata 12 bulan terakhir (atau semua data bila < 12 bulan)
    - >= 24 bulan: 0.5 * MA3 + 0.5 * level12 * indeks_musiman[i % 12]
    - Interval   : +- 1.28 * std(6 bulan terakhir)
    """

    name = MODEL_APLIKASI

    def fit(self, series: pd.Series) -> "RumusAplikasiModel":
        t = series.values.astype(float)
        self._n_train = len(t)
        last6 = t[-6:] if len(t) >= 6 else t
        self._band_sd = float(last6.std(ddof=0)) if len(last6) > 1 else 0.0
        self._residual_sd = self._band_sd

        self._lvl12 = float(t[-12:].mean()) if len(t) >= 12 else float(t.mean())
        self._ma3 = float(t[-3:].mean()) if len(t) >= 3 else float(t.mean())

        if self._n_train >= 24:
            k = (self._n_train // 12) * 12
            start = self._n_train - k
            years = k // 12
            blocks = t[start:start + k].reshape(years, 12)
            means = blocks.mean(axis=1, keepdims=True)
            means_safe = np.where(means > 0, means, 1.0)
            self._seasonal_idx = (blocks / means_safe).mean(axis=0)
        else:
            self._seasonal_idx = np.ones(12)

        self.fitted = True
        return self

    def _point_forecast(self, horizon: int) -> np.ndarray:
        if self._n_train < 24:
            return np.repeat(self._lvl12, horizon)
        return np.array(
            [max(0.0, 0.5 * self._ma3 + 0.5 * self._lvl12 * self._seasonal_idx[i % 12]) for i in range(horizon)],
            dtype=float,
        )


class HoltWintersModel(BaseModel):
    name = MODEL_HOLTWINTERS

    def fit(self, series: pd.Series) -> "HoltWintersModel":
        s = series.astype(float)
        n = len(s)
        seasonal = "add" if n >= 24 else None
        sp = 12 if seasonal else None

        self._fallback = False
        try:
            self._fit = ExponentialSmoothing(
                s,
                trend="add",
                damped_trend=True,
                seasonal=seasonal,
                seasonal_periods=sp,
                initialization_method="estimated",
            ).fit()
            res = (s - self._fit.fittedvalues).dropna()
            self._residual_sd = float(res.std(ddof=1)) if len(res) > 1 else float(s.std(ddof=0))
        except Exception:
            self._fallback = True
            self._ma3 = float(s.iloc[-3:].mean())
            self._residual_sd = float(s.std(ddof=0))

        self._n_train = n
        self.fitted = True
        return self

    def _point_forecast(self, horizon: int) -> np.ndarray:
        if self._fallback:
            return np.repeat(self._ma3, horizon)
        return np.maximum(np.asarray(self._fit.forecast(horizon), dtype=float), 0.0)


class SARIMAXModel(BaseModel):
    name = MODEL_SARIMAX

    def fit(self, series: pd.Series) -> "SARIMAXModel":
        s = series.astype(float)
        n = len(s)
        self._n_train = n

        if n < 24:
            self._fallback = True
            self._ma3 = float(s.iloc[-3:].mean())
            self._residual_sd = float(s.diff().dropna().std(ddof=1)) if n > 2 else float(s.std(ddof=0))
            self.fitted = True
            return self

        self._fallback = False
        try:
            self._fit = SARIMAX(
                s,
                order=(1, 1, 1),
                seasonal_order=(1, 0, 0, 12),
                enforce_stationarity=False,
                enforce_invertibility=False,
            ).fit(disp=False)
            res = pd.Series(self._fit.resid).iloc[1:]
            self._residual_sd = float(res.std(ddof=1)) if len(res) > 1 else float(s.std(ddof=0))
        except Exception:
            self._fallback = True
            self._ma3 = float(s.iloc[-3:].mean())
            self._residual_sd = float(s.diff().dropna().std(ddof=1))

        self.fitted = True
        return self

    def _point_forecast(self, horizon: int) -> np.ndarray:
        if self._fallback:
            return np.repeat(self._ma3, horizon)
        return np.maximum(np.asarray(self._fit.forecast(horizon), dtype=float), 0.0)

    def predict(self, horizon: int) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
        if not self.fitted:
            raise RuntimeError(f"Model {self.name} belum difit.")
        if self._fallback:
            return super().predict(horizon)

        fc = self._fit.get_forecast(steps=horizon)
        values = np.maximum(np.asarray(fc.predicted_mean, dtype=float), 0.0)
        ci = fc.conf_int(alpha=0.20)
        lower = np.maximum(np.asarray(ci.iloc[:, 0], dtype=float), 0.0)
        upper = np.maximum(np.asarray(ci.iloc[:, 1], dtype=float), values)
        return values, lower, upper


def get_model(nama: str) -> BaseModel:
    """Kembalikan instance model baru berdasarkan nama."""
    registry = {
        MODEL_NAIVE: NaiveModel,
        MODEL_MA3: MovingAverage3Model,
        MODEL_SEASONAL_NAIVE: SeasonalNaiveModel,
        MODEL_APLIKASI: RumusAplikasiModel,
        MODEL_HOLTWINTERS: HoltWintersModel,
        MODEL_SARIMAX: SARIMAXModel,
    }
    if nama not in registry:
        raise ValueError(f"Model '{nama}' tidak tersedia. Pilihan: {list(registry.keys())}")
    return registry[nama]()


def daftar_model() -> list[str]:
    return [
        MODEL_NAIVE,
        MODEL_MA3,
        MODEL_SEASONAL_NAIVE,
        MODEL_APLIKASI,
        MODEL_HOLTWINTERS,
        MODEL_SARIMAX,
    ]
