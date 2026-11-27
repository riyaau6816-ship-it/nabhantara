import React from 'react';
import { RefreshCw, SlidersHorizontal, Wind } from 'lucide-react';
import type {
  AirQualityReport,
  PersonalizedGuidanceResponse,
  UserPreferences,
} from '../types/airQuality';
import {
  COOKING_LABELS,
  formatHourShort,
  formatNumeric,
  HOUSEHOLD_LABELS,
} from '../utils/airQualityHelpers';

interface IndoorWellnessViewProps {
  report: AirQualityReport | null;
  preferences: UserPreferences;
  guidance: PersonalizedGuidanceResponse | null;
  guidanceLoading: boolean;
  guidanceError: string | null;
  onRefreshGuidance: () => void;
  onOpenPersonalize: () => void;
}

export const IndoorWellnessView: React.FC<IndoorWellnessViewProps> = ({
  report,
  preferences,
  guidance,
  guidanceLoading,
  guidanceError,
  onRefreshGuidance,
  onOpenPersonalize,
}) => {
  if (!report) {
    return (
      <div className="rounded-xl border border-[#244936]/15 bg-[#FCF9F2] p-10 text-center text-sm text-[#4A5D52]">
        Select a city in the Air Monitor to tailor indoor air wellness recommendations.
      </div>
    );
  }

  const bestWindow = report.trend.bestWindow;
  const highOutdoorPm = report.current.pm25 !== null && report.current.pm25 > 35;

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="flex flex-col gap-4 border-b border-[#244936]/15 pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 max-w-3xl">
          <p className="text-xs font-medium text-[#4A5D52]">
            Indoor Air Wellness · {report.location.name}
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-[#172D21] sm:text-3xl">
            Cleaner Indoor Air Conditioned on Outdoor Weather
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#2F4A3B]">
            Tailored for <strong className="text-[#172D21]">{HOUSEHOLD_LABELS[preferences.household]}</strong> · Cooking setup:{' '}
            <strong className="text-[#172D21]">{COOKING_LABELS[preferences.cooking]}</strong> · HEPA Purifier:{' '}
            <strong className="text-[#172D21]">{preferences.hasAirPurifier ? 'Available' : 'None'}</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenPersonalize}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#244936]/25 bg-[#FCF9F2] px-3.5 py-2 text-xs font-medium text-[#244936] hover:bg-[#DCE5D3] transition-colors cursor-pointer sm:min-h-[40px]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Update Household</span>
          </button>
          <button
            type="button"
            onClick={onRefreshGuidance}
            disabled={guidanceLoading}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#244936] px-4 py-2 text-xs font-medium text-[#F5F0E3] hover:bg-[#172D21] transition-colors cursor-pointer disabled:opacity-60 sm:min-h-[40px]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${guidanceLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{guidanceLoading ? 'Generating...' : 'Refresh AI Plan'}</span>
          </button>
        </div>
      </section>

      {/* Outdoor-to-Indoor Ventilation Timing Anchor */}
      <section className="min-w-0 rounded-xl border border-[#244936]/15 bg-[#DCE5D3]/55 p-5 sm:p-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="min-w-0 lg:col-span-7">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#244936]">
              <Wind className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Ventilation Timing vs. Outdoor Smog</span>
            </div>
            <h2 className="mt-2 font-display text-xl font-semibold text-[#172D21]">
              {highOutdoorPm
                ? 'Keep windows closed during peak haze; ventilate briefly only in cleaner windows'
                : 'Moderate-to-clean window supports brief cross-ventilation'}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#2F4A3B]">
              Current outdoor PM2.5 is{' '}
              <span className="font-mono font-semibold tabular-nums text-[#172D21]">
                {formatNumeric(report.current.pm25, 1)} µg/m³
              </span>{' '}
              with{' '}
              <span className="font-mono font-semibold tabular-nums text-[#172D21]">
                {formatNumeric(report.current.windSpeedKmh, 1)} km/h
              </span>{' '}
              wind and{' '}
              <span className="font-mono font-semibold tabular-nums text-[#172D21]">
                {formatNumeric(report.current.humidityPct, 0)}%
              </span>{' '}
              relative humidity. Opening windows when outdoor PM2.5 is elevated or winds are stagnant draws outdoor particulates indoors; instead, time short 10–15 minute cross-ventilation during higher-wind midday hours or your lowest-PM2.5 window.
            </p>
          </div>

          <div className="flex min-w-0 flex-col justify-center rounded-lg border border-[#244936]/15 bg-[#FCF9F2] p-4 sm:p-5 lg:col-span-5">
            <p className="text-xs font-medium text-[#4A5D52]">Recommended 24h Ventilation Window</p>
            {bestWindow ? (
              <>
                <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#244936] sm:text-2xl">
                  {formatHourShort(bestWindow.startTime)} – {formatHourShort(bestWindow.endTime)}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-[#3F5949]">{bestWindow.rationale}</p>
              </>
            ) : (
              <p className="mt-2 text-sm text-[#4A5D52]">
                Ventilation window unavailable from current hourly forecast series.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Gemini Tailored Indoor Wellness Plan */}
      {guidanceLoading && !guidance && (
        <div className="rounded-xl border border-[#244936]/15 bg-[#FCF9F2] p-8 text-center text-sm text-[#3F5949]">
          Generating personalized indoor air wellness plan from {report.location.name}&apos;s live data...
        </div>
      )}

      {guidanceError && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-[#9A3412]/30 bg-[#F5DDD2] p-5 sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="text-sm text-[#7C2D12]">{guidanceError}</p>
          <button
            type="button"
            onClick={onRefreshGuidance}
            className="min-h-[44px] self-start rounded-lg bg-[#7C2D12] px-4 py-2 text-xs font-medium text-[#F5F0E3] cursor-pointer shrink-0 sm:min-h-[40px] sm:self-auto"
          >
            Retry AI Guidance
          </button>
        </div>
      )}

      {guidance && (
        <section className="space-y-5">
          <div className="min-w-0 rounded-xl border border-[#244936]/15 bg-[#FCF9F2] p-5 sm:p-6">
            <p className="text-xs font-medium text-[#4A5D52]">Gemini Assessment · {report.location.name}</p>
            <p className="mt-2 text-sm leading-relaxed text-[#172D21]">{guidance.conditionSummary}</p>
            <p className="mt-2 text-sm leading-relaxed text-[#2F4A3B]">
              <strong className="text-[#172D21]">Outdoor precaution:</strong> {guidance.outdoorPrecaution}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {guidance.indoorWellness.map((item, idx) => (
              <article
                key={`${item.category}-${idx}`}
                className="flex min-w-0 flex-col justify-between rounded-xl border border-[#244936]/15 bg-[#FCF9F2] p-5 sm:p-6"
              >
                <div>
                  <p className="text-xs font-medium text-[#4A5D52]">
                    0{idx + 1}. {item.category}
                  </p>
                  <h3 className="mt-1 font-display text-lg font-semibold text-[#172D21]">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#172D21]">{item.action}</p>
                </div>

                <dl className="mt-4 space-y-2 border-t border-[#244936]/10 pt-4 text-xs leading-relaxed text-[#3F5949]">
                  <div>
                    <dt className="font-semibold text-[#172D21]">Why it helps</dt>
                    <dd>{item.whyItHelps}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-[#172D21]">When it depends on weather &amp; outdoor air</dt>
                    <dd>{item.conditionDependency}</dd>
                  </div>
                </dl>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
