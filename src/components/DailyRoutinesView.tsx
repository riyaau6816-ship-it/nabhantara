import React from 'react';
import { RefreshCw, SlidersHorizontal } from 'lucide-react';
import type {
  AirQualityReport,
  PersonalizedGuidanceResponse,
  UserPreferences,
} from '../types/airQuality';
import {
  ACTIVITY_LABELS,
  COMMUTE_LABELS,
  formatNumeric,
  getUsAqiDescriptor,
} from '../utils/airQualityHelpers';

interface DailyRoutinesViewProps {
  report: AirQualityReport | null;
  preferences: UserPreferences;
  guidance: PersonalizedGuidanceResponse | null;
  guidanceLoading: boolean;
  guidanceError: string | null;
  onRefreshGuidance: () => void;
  onOpenPersonalize: () => void;
}

export const DailyRoutinesView: React.FC<DailyRoutinesViewProps> = ({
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
        Select a city in the Air Monitor to personalize sustainable daily routines.
      </div>
    );
  }

  const aqiDesc = getUsAqiDescriptor(report.current.usAqi);

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="flex flex-col gap-4 border-b border-[#244936]/15 pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 max-w-3xl">
          <p className="text-xs font-medium text-[#4A5D52]">
            Sustainable Daily Routines · {report.location.name}
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-[#172D21] sm:text-3xl">
            Low-Emission Choices &amp; Their Direct Local Impact
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#2F4A3B]">
            Tailored for <strong className="text-[#172D21]">{COMMUTE_LABELS[preferences.commute]}</strong> and{' '}
            <strong className="text-[#172D21]">{ACTIVITY_LABELS[preferences.activity]}</strong> under current US AQI{' '}
            <span className="font-mono font-semibold tabular-nums text-[#172D21]">
              {report.current.usAqi !== null ? Math.round(report.current.usAqi) : 'Unavailable'}
            </span>{' '}
            ({aqiDesc.label}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenPersonalize}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[#244936]/25 bg-[#FCF9F2] px-3.5 py-2 text-xs font-medium text-[#244936] hover:bg-[#DCE5D3] transition-colors cursor-pointer sm:min-h-[40px]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Change Commute &amp; Routine</span>
          </button>
          <button
            type="button"
            onClick={onRefreshGuidance}
            disabled={guidanceLoading}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#244936] px-4 py-2 text-xs font-medium text-[#F5F0E3] hover:bg-[#172D21] transition-colors cursor-pointer disabled:opacity-60 sm:min-h-[40px]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${guidanceLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{guidanceLoading ? 'Updating...' : 'Refresh Routines'}</span>
          </button>
        </div>
      </section>

      {/* Active Mobility & Smog Exposure Tradeoff */}
      <section className="min-w-0 rounded-xl border border-[#244936]/15 bg-[#E8EDE1]/70 p-5 sm:p-6">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3 md:gap-6">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#4A5D52]">Current Exposure Context</p>
            <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#172D21] sm:text-xl">
              PM2.5 {formatNumeric(report.current.pm25, 1)} µg/m³ · NO2 {formatNumeric(report.current.no2, 1)} µg/m³
            </p>
          </div>
          <div className="min-w-0 md:col-span-2">
            <p className="text-sm leading-relaxed text-[#172D21]">
              Lowering local vehicle trips and avoiding open combustion helps reduce street-level nitrogen dioxide (NO2) and primary particulate matter—especially during calm winter days when pollutants accumulate slowly instead of blowing away.
            </p>
          </div>
        </div>
      </section>

      {guidanceLoading && !guidance && (
        <div className="rounded-xl border border-[#244936]/15 bg-[#FCF9F2] p-8 text-center text-sm text-[#3F5949]">
          Tailoring sustainable daily routines for {report.location.name}...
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
            Retry Routine Plan
          </button>
        </div>
      )}

      {guidance && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {guidance.sustainableRoutines.map((item, idx) => (
            <article
              key={`${item.category}-${idx}`}
              className="flex min-w-0 flex-col justify-between rounded-xl border border-[#244936]/15 bg-[#FCF9F2] p-5 sm:p-6"
            >
              <div>
                <p className="text-xs font-medium text-[#4A5D52]">
                  0{idx + 1}. {item.category}
                </p>
                <h2 className="mt-1 font-display text-lg font-semibold text-[#172D21]">
                  {item.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#172D21]">{item.action}</p>
              </div>

              <dl className="mt-4 space-y-2 border-t border-[#244936]/10 pt-4 text-xs leading-relaxed text-[#3F5949]">
                <div>
                  <dt className="font-semibold text-[#172D21]">Direct environmental impact</dt>
                  <dd>{item.whyItHelps}</dd>
                </div>
                <div>
                  <dt className="font-semibold text-[#172D21]">When to adjust for local air conditions</dt>
                  <dd>{item.conditionDependency}</dd>
                </div>
              </dl>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
