import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { HourlyAirPoint, VentilationWindow } from '../types/airQuality';
import { formatDayHour, formatHourShort } from '../utils/airQualityHelpers';

type ChartChannel = 'usAqi' | 'pm25' | 'pm10' | 'no2' | 'o3';

interface HourlyTrendChartProps {
  hourly: HourlyAirPoint[];
  bestWindow: VentilationWindow | null;
}

const CHANNEL_META: Record<
  ChartChannel,
  { label: string; unit: string; stroke: string; guideline?: number; guidelineLabel?: string }
> = {
  usAqi: {
    label: 'US AQI',
    unit: 'index',
    stroke: '#244936',
    guideline: 100,
    guidelineLabel: 'US AQI 100 (Moderate ceiling)',
  },
  pm25: {
    label: 'PM2.5',
    unit: 'µg/m³',
    stroke: '#244936',
    guideline: 15,
    guidelineLabel: 'WHO 24h benchmark (15 µg/m³)',
  },
  pm10: {
    label: 'PM10',
    unit: 'µg/m³',
    stroke: '#36614A',
    guideline: 45,
    guidelineLabel: 'WHO 24h benchmark (45 µg/m³)',
  },
  no2: {
    label: 'NO2',
    unit: 'µg/m³',
    stroke: '#7A5C2E',
    guideline: 25,
    guidelineLabel: 'WHO 24h benchmark (25 µg/m³)',
  },
  o3: {
    label: 'O3',
    unit: 'µg/m³',
    stroke: '#2D6A73',
    guideline: 100,
    guidelineLabel: 'WHO 8h benchmark (100 µg/m³)',
  },
};

export const HourlyTrendChart: React.FC<HourlyTrendChartProps> = ({ hourly, bestWindow }) => {
  const [channel, setChannel] = useState<ChartChannel>('pm25');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const series = useMemo(() => {
    return hourly.slice(0, 48);
  }, [hourly]);

  const meta = CHANNEL_META[channel];

  const { minVal, maxVal, validPoints } = useMemo(() => {
    const vals = series
      .map((p) => p[channel])
      .filter((v): v is number => v !== null && Number.isFinite(v));
    if (vals.length === 0) {
      return { minVal: 0, maxVal: 100, validPoints: 0 };
    }
    const rawMax = Math.max(...vals, meta.guideline ?? 0);
    const ceiling = Math.max(10, Math.ceil(rawMax * 1.15));
    return { minVal: 0, maxVal: ceiling, validPoints: vals.length };
  }, [series, channel, meta.guideline]);

  const svgWidth = 860;
  const svgHeight = 256;
  const padLeft = 52;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 38;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  const getX = (idx: number) => {
    if (series.length <= 1) return padLeft;
    return padLeft + (idx / (series.length - 1)) * plotW;
  };

  const getY = (val: number) => {
    const clamped = Math.max(minVal, Math.min(maxVal, val));
    const ratio = (clamped - minVal) / (maxVal - minVal || 1);
    return padTop + plotH - ratio * plotH;
  };

  const pathData = useMemo(() => {
    let d = '';
    let drawing = false;
    series.forEach((pt, idx) => {
      const val = pt[channel];
      if (val === null || !Number.isFinite(val)) {
        drawing = false;
        return;
      }
      const x = getX(idx);
      const y = getY(val);
      d += drawing ? ` L ${x.toFixed(1)} ${y.toFixed(1)}` : `M ${x.toFixed(1)} ${y.toFixed(1)}`;
      drawing = true;
    });
    return d;
  }, [series, channel, maxVal]);

  const bestWindowCoords = useMemo(() => {
    if (!bestWindow || series.length < 2) return null;
    const startIdx = series.findIndex((p) => p.time === bestWindow.startTime);
    const endIdx = series.findIndex((p) => p.time === bestWindow.endTime);
    if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) return null;
    const x1 = getX(startIdx);
    const x2 = getX(endIdx);
    return { x: x1, width: Math.max(8, x2 - x1) };
  }, [bestWindow, series]);

  const activePoint = hoveredIdx !== null ? series[hoveredIdx] : null;
  const activeVal = activePoint ? activePoint[channel] : null;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(minVal + (maxVal - minVal) * t));
  const xTickIndices = series
    .map((_, idx) => idx)
    .filter((idx) => idx === 0 || idx % 8 === 0 || idx === series.length - 1);

  return (
    <section className="min-w-0 rounded-xl border border-[#244936]/15 bg-[#FCF9F2] p-4 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h3 className="font-display text-lg font-semibold text-[#172D21]">
            48-Hour Modelled Dispersion &amp; Forecast Curve
          </h3>
          <p className="mt-1 text-sm text-[#3F5949]">
            Hourly Open-Meteo trajectory · Hover, tap, or step along the curve to inspect values and wind speed.
          </p>
        </div>

        {/* Interactive channel switcher */}
        <div
          role="tablist"
          aria-label="Pollutant chart channel"
          className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-lg bg-[#E8EDE1] p-1"
        >
          {(Object.keys(CHANNEL_META) as ChartChannel[]).map((key) => {
            const selected = channel === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setChannel(key)}
                className={`min-h-[44px] rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer sm:min-h-[36px] ${
                  selected
                    ? 'bg-[#244936] text-[#F5F0E3]'
                    : 'text-[#244936]/85 hover:text-[#244936]'
                }`}
              >
                {CHANNEL_META[key].label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Live readout bar for hovered/tapped point + touch-friendly hour steppers */}
      <div
        aria-live="polite"
        className="mt-4 flex flex-wrap items-center justify-between gap-3 border-y border-[#244936]/10 py-2.5 text-xs text-[#3F5949]"
      >
        {activePoint ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums">
            <span className="font-semibold text-[#172D21]">
              {formatDayHour(activePoint.time)}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {meta.label}:{' '}
              <strong className="text-[#244936]">
                {activeVal !== null ? `${activeVal} ${meta.unit}` : 'Unavailable'}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Wind:{' '}
              {activePoint.windSpeedKmh !== null ? `${activePoint.windSpeedKmh} km/h` : 'Unavailable'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Temp:{' '}
              {activePoint.temperatureC !== null ? `${activePoint.temperatureC} °C` : 'Unavailable'}
            </span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              Showing <strong className="font-medium text-[#172D21]">{meta.label}</strong> ({meta.unit})
            </span>
            {meta.guidelineLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span>Dashed line: {meta.guidelineLabel}</span>
              </>
            )}
            {bestWindow && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  Shaded band: Lowest 3h PM2.5 window ({formatHourShort(bestWindow.startTime)}–
                  {formatHourShort(bestWindow.endTime)})
                </span>
              </>
            )}
          </div>
        )}

        {series.length > 0 && validPoints > 0 && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                setHoveredIdx((prev) => (prev === null ? 0 : Math.max(0, prev - 1)))
              }
              aria-label="Inspect previous hour"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-[#244936]/20 bg-[#F5F0E3]/80 text-[#244936] hover:bg-[#DCE5D3] cursor-pointer sm:min-h-[32px] sm:min-w-[32px]"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() =>
                setHoveredIdx((prev) =>
                  prev === null ? 0 : Math.min(series.length - 1, prev + 1)
                )
              }
              aria-label="Inspect next hour"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md border border-[#244936]/20 bg-[#F5F0E3]/80 text-[#244936] hover:bg-[#DCE5D3] cursor-pointer sm:min-h-[32px] sm:min-w-[32px]"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {validPoints === 0 ? (
        <div className="flex h-52 items-center justify-center text-sm text-[#4A5D52]">
          Hourly {meta.label} forecast data is unavailable for this location.
        </div>
      ) : (
        <>
          <p className="mt-3 text-[11px] text-[#4A5D52] sm:hidden">
            Swipe chart horizontally to scan 48 hours · Tap any column or use arrows to inspect values.
          </p>
          <div
            className="mt-2 w-full overflow-x-auto rounded-lg focus-visible:outline-2 focus-visible:outline-[#244936] sm:mt-4"
            tabIndex={0}
            role="region"
            aria-label={`Interactive ${meta.label} hourly chart. Use left and right arrow keys to inspect hourly readings.`}
            onKeyDown={(e) => {
              if (series.length === 0) return;
              if (e.key === 'ArrowRight') {
                e.preventDefault();
                setHoveredIdx((prev) => (prev === null ? 0 : Math.min(series.length - 1, prev + 1)));
              } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                setHoveredIdx((prev) => (prev === null ? series.length - 1 : Math.max(0, prev - 1)));
              } else if (e.key === 'Escape') {
                setHoveredIdx(null);
              }
            }}
          >
            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              className="h-auto w-full min-w-[540px] cursor-crosshair select-none touch-pan-x"
              role="img"
              aria-label={`48-hour hourly ${meta.label} forecast line chart`}
              onPointerLeave={(e) => {
                if (e.pointerType === 'mouse') {
                  setHoveredIdx(null);
                }
              }}
            >
            {/* Shaded best ventilation window */}
            {bestWindowCoords && (
              <rect
                x={bestWindowCoords.x}
                y={padTop}
                width={bestWindowCoords.width}
                height={plotH}
                fill="#DCE5D3"
                opacity="0.7"
              />
            )}

            {/* Horizontal grid lines */}
            {yTicks.map((tick) => {
              const y = getY(tick);
              return (
                <g key={tick}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={svgWidth - padRight}
                    y2={y}
                    stroke="#244936"
                    strokeOpacity="0.1"
                    strokeWidth="1"
                  />
                  <text
                    x={padLeft - 8}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-[#4A5D52] text-[12px] font-mono tabular-nums"
                  >
                    {tick}
                  </text>
                </g>
              );
            })}

            {/* Reference guideline line */}
            {meta.guideline !== undefined && meta.guideline <= maxVal && (
              <line
                x1={padLeft}
                y1={getY(meta.guideline)}
                x2={svgWidth - padRight}
                y2={getY(meta.guideline)}
                stroke="#854D0E"
                strokeDasharray="5 4"
                strokeWidth="1.25"
                strokeOpacity="0.75"
              />
            )}

            {/* Primary forecast line */}
            <path
              d={pathData}
              fill="none"
              stroke={meta.stroke}
              strokeWidth="2.25"
              strokeLinejoin="round"
              strokeLinecap="round"
            />

            {/* X axis labels */}
            {xTickIndices.map((idx) => {
              const x = getX(idx);
              const label = formatHourShort(series[idx].time);
              return (
                <text
                  key={idx}
                  x={x}
                  y={svgHeight - 10}
                  textAnchor="middle"
                  className="fill-[#4A5D52] text-[12px] font-mono tabular-nums"
                >
                  {label}
                </text>
              );
            })}

            {/* Hover crosshair and indicator */}
            {hoveredIdx !== null && activePoint && (
              <g>
                <line
                  x1={getX(hoveredIdx)}
                  y1={padTop}
                  x2={getX(hoveredIdx)}
                  y2={padTop + plotH}
                  stroke="#244936"
                  strokeOpacity="0.35"
                  strokeDasharray="3 3"
                />
                {activeVal !== null && (
                  <circle
                    cx={getX(hoveredIdx)}
                    cy={getY(activeVal)}
                    r="4.5"
                    fill="#244936"
                    stroke="#F5F0E3"
                    strokeWidth="2"
                  />
                )}
              </g>
            )}

            {/* Non-overlapping interactive hit columns */}
            {series.map((_, idx) => {
              const prevX = idx === 0 ? padLeft : (getX(idx - 1) + getX(idx)) / 2;
              const nextX =
                idx === series.length - 1 ? svgWidth - padRight : (getX(idx) + getX(idx + 1)) / 2;
              return (
                <rect
                  key={idx}
                  x={prevX}
                  y={padTop}
                  width={Math.max(1, nextX - prevX)}
                  height={plotH}
                  fill="transparent"
                  onPointerEnter={(e) => {
                    if (e.pointerType === 'mouse') setHoveredIdx(idx);
                  }}
                  onClick={() => setHoveredIdx(idx)}
                />
              );
            })}
          </svg>
        </div>
        </>
      )}
    </section>
  );
};
