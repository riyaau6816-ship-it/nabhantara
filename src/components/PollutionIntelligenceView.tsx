import React from 'react';
import { AlertCircle, ArrowRight, CheckCircle2, Info, TrendingDown, TrendingUp, Minus } from 'lucide-react';
import type { AirQualityReport, AppModule } from '../types/airQuality';
import { formatNumeric, POLLUTANT_ENCYCLOPEDIA } from '../utils/airQualityHelpers';

interface PollutionIntelligenceViewProps {
  report: AirQualityReport | null;
  loading: boolean;
  onNavigateModule: (module: AppModule) => void;
}

export const PollutionIntelligenceView: React.FC<PollutionIntelligenceViewProps> = ({
  report,
  loading,
  onNavigateModule,
}) => {
  if (loading && !report) {
    return (
      <div className="rounded-xl border border-[#244936]/15 bg-[#FCF9F2] p-10 text-center">
        <p className="font-display text-lg font-medium text-[#172D21]">
          Loading atmospheric intelligence...
        </p>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="rounded-xl border border-[#244936]/15 bg-[#FCF9F2] p-10 text-center">
        <p className="font-display text-lg font-medium text-[#172D21]">No city data selected yet</p>
        <p className="mt-2 text-sm text-[#4A5D52]">
          Select a city in the Air Monitor to analyze pollutant trends and WHO 2021 guideline comparisons.
        </p>
        <button
          type="button"
          onClick={() => onNavigateModule('monitor')}
          className="mt-4 min-h-[44px] rounded-lg bg-[#244936] px-4 py-2 text-sm font-medium text-[#F5F0E3] cursor-pointer sm:min-h-[40px]"
        >
          Go to Air Monitor
        </button>
      </div>
    );
  }

  const TrendIcon =
    report.trend.direction === 'rising'
      ? TrendingUp
      : report.trend.direction === 'improving'
        ? TrendingDown
        : Minus;

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="flex flex-col gap-4 border-b border-[#244936]/15 pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 max-w-3xl">
          <p className="text-xs font-medium text-[#4A5D52]">
            Pollution Intelligence · {report.location.name}
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-[#172D21] sm:text-3xl">
            What the Pollutants Mean &amp; WHO 2021 Benchmarks
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#2F4A3B]">
            Understand how fine particles and combustion gases behave during winter weather, track shifting 12-hour dispersion trends, and compare multi-hour averages strictly against matching WHO 2021 guideline periods.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigateModule('assistant')}
          className="inline-flex min-h-[44px] items-center gap-2 self-start rounded-lg bg-[#244936] px-4 py-2 text-xs font-medium text-[#F5F0E3] hover:bg-[#172D21] transition-colors whitespace-nowrap shrink-0 cursor-pointer sm:min-h-[40px] lg:self-auto"
        >
          <span>Discuss in Air Assistant</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </section>

      {/* WHO 2021 Matching-Period Comparison Table */}
      <section className="min-w-0 rounded-xl border border-[#244936]/15 bg-[#FCF9F2] p-4 sm:p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h2 className="font-display text-xl font-semibold text-[#172D21]">
              WHO 2021 Air Quality Guideline Comparison (Matching Averaging Periods)
            </h2>
            <p className="mt-1 text-sm text-[#3F5949]">
              Each pollutant is compared strictly against its matching 24-hour mean or 8-hour daily maximum mean—never against single instantaneous hourly spikes.
            </p>
          </div>
        </div>

        {/* Scientific Non-Threshold Disclaimer */}
        <div className="mt-4 flex items-start gap-3 rounded-lg border border-[#244936]/20 bg-[#DCE5D3]/50 p-4 text-xs leading-relaxed text-[#172D21]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#244936]" aria-hidden="true" />
          <div>
            <strong>How to read WHO 2021 guidelines:</strong> WHO guideline values (e.g. 15 µg/m³ for 24-hour PM2.5) are health-oriented benchmarks designed to guide long-term exposure reduction. They are <strong>not instant safety thresholds</strong> where air flips from safe to dangerous at a single number.
          </div>
        </div>

        {/* Compact Mobile Comparison Cards (< md) */}
        <div className="mt-5 space-y-3 md:hidden">
          {report.whoComparisons.map((item) => {
            const isBelow = item.status === 'below-guideline';
            const isAbove = item.status === 'above-guideline';
            return (
              <article
                key={item.pollutant}
                className="rounded-lg border border-[#244936]/15 bg-[#F5F0E3]/60 p-4"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#244936]/10 pb-2.5">
                  <div>
                    <h3 className="font-semibold text-[#172D21]">{item.pollutant}</h3>
                    <p className="text-xs text-[#4A5D52]">{item.formula}</p>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <span className="text-base font-semibold text-[#172D21]">
                      {item.observedAverage !== null
                        ? `${formatNumeric(item.observedAverage, 1)} ${item.unit}`
                        : 'Insufficient data'}
                    </span>
                  </div>
                </div>

                <dl className="mt-3 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <dt className="text-[#4A5D52]">Matching Period</dt>
                    <dd className="mt-0.5 font-mono text-[#2F4A3B]">
                      {item.averagingPeriod} ({item.validHoursCount}/24 hrs)
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#4A5D52]">WHO 2021 Benchmark</dt>
                    <dd className="mt-0.5 font-mono tabular-nums text-[#2F4A3B]">
                      {item.whoGuideline2021} {item.unit}
                      {item.ratioToGuideline !== null ? ` (${item.ratioToGuideline}×)` : ''}
                    </dd>
                  </div>
                </dl>

                <div className="mt-3 border-t border-[#244936]/10 pt-2.5">
                  {isBelow && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#244936]">
                      <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Within 24h/8h guideline</span>
                    </span>
                  )}
                  {isAbove && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9A3412]">
                      <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Above WHO 2021 benchmark</span>
                    </span>
                  )}
                  {item.status === 'unavailable' && (
                    <span className="text-xs text-[#4A5D52]">Insufficient period hours</span>
                  )}
                  <p className="mt-1 text-xs leading-relaxed text-[#4A5D52]">{item.note}</p>
                </div>
              </article>
            );
          })}
        </div>

        {/* Tablet & Desktop Data Table (md+) */}
        <div className="mt-5 hidden overflow-x-auto md:block">
          <table className="w-full min-w-[620px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#244936]/15 text-xs font-medium text-[#4A5D52]">
                <th className="py-3 pr-4">Pollutant</th>
                <th className="py-3 pr-4">Matching Period</th>
                <th className="py-3 pr-4">Modelled Period Mean</th>
                <th className="py-3 pr-4">WHO 2021 Benchmark</th>
                <th className="py-3 pr-4">Benchmark Ratio</th>
                <th className="py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#244936]/10">
              {report.whoComparisons.map((item) => {
                const isBelow = item.status === 'below-guideline';
                const isAbove = item.status === 'above-guideline';
                return (
                  <tr key={item.pollutant} className="align-top">
                    <td className="py-4 pr-4">
                      <div className="font-semibold text-[#172D21]">{item.pollutant}</div>
                      <div className="text-xs text-[#4A5D52]">{item.formula}</div>
                    </td>
                    <td className="py-4 pr-4 font-mono text-xs text-[#2F4A3B]">
                      {item.averagingPeriod}
                      <div className="text-[11px] text-[#4A5D52]">
                        ({item.validHoursCount}/24 valid hrs)
                      </div>
                    </td>
                    <td className="py-4 pr-4 font-mono text-base font-semibold tabular-nums text-[#172D21]">
                      {item.observedAverage !== null
                        ? `${formatNumeric(item.observedAverage, 1)} ${item.unit}`
                        : 'Insufficient data'}
                    </td>
                    <td className="py-4 pr-4 font-mono text-sm tabular-nums text-[#2F4A3B]">
                      {item.whoGuideline2021} {item.unit}
                    </td>
                    <td className="py-4 pr-4 font-mono text-sm tabular-nums text-[#2F4A3B]">
                      {item.ratioToGuideline !== null ? `${item.ratioToGuideline}×` : '—'}
                    </td>
                    <td className="py-4">
                      {isBelow && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#244936]">
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          <span>Within 24h/8h guideline</span>
                        </span>
                      )}
                      {isAbove && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9A3412]">
                          <AlertCircle className="h-4 w-4" aria-hidden="true" />
                          <span>Above WHO 2021 benchmark</span>
                        </span>
                      )}
                      {item.status === 'unavailable' && (
                        <span className="text-xs text-[#4A5D52]">Insufficient period hours</span>
                      )}
                      <p className="mt-1 max-w-xs text-xs text-[#4A5D52]">{item.note}</p>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Changing Trend & Winter Meteorology */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="min-w-0 rounded-xl border border-[#244936]/15 bg-[#FCF9F2] p-5 sm:p-6 lg:col-span-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#244936]">
            <TrendIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Short-Term Trend &amp; Dispersion Dynamics</span>
          </div>
          <p className="mt-3 text-base font-medium text-[#172D21]">{report.trend.summary}</p>
          <dl className="mt-4 grid grid-cols-2 gap-4 border-t border-[#244936]/10 pt-4 text-sm">
            <div className="min-w-0">
              <dt className="text-xs text-[#4A5D52]">Current 3h Baseline PM2.5</dt>
              <dd className="mt-1 font-mono text-base font-semibold tabular-nums text-[#172D21] sm:text-lg">
                {report.trend.baselinePm25 !== null ? `${report.trend.baselinePm25} µg/m³` : 'Unavailable'}
              </dd>
            </div>
            <div className="min-w-0">
              <dt className="text-xs text-[#4A5D52]">Next 12h Projected Avg</dt>
              <dd className="mt-1 font-mono text-base font-semibold tabular-nums text-[#172D21] sm:text-lg">
                {report.trend.next12hAvgPm25 !== null ? `${report.trend.next12hAvgPm25} µg/m³` : 'Unavailable'}
              </dd>
            </div>
          </dl>
        </div>

        <div className="min-w-0 rounded-xl border border-[#244936]/15 bg-[#E8EDE1]/70 p-5 sm:p-6 lg:col-span-6">
          <h3 className="font-display text-lg font-semibold text-[#172D21]">
            Why Winter Smog Traps Pollutants Near Street Level
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-[#2F4A3B]">
            During cool, calm evenings and early mornings, a layer of warm air often sits above cold surface air—creating a <strong>temperature inversion</strong>. Combined with low wind speeds (currently{' '}
            <span className="font-mono tabular-nums font-medium text-[#172D21]">
              {report.current.windSpeedKmh !== null ? `${report.current.windSpeedKmh} km/h` : 'unavailable'}
            </span>
            ), vehicle exhaust, residential heating smoke, and road dust remain trapped in the breathing zone until midday sun and stronger winds mix the air column.
          </p>
        </div>
      </section>

      {/* Pollutant Encyclopedia */}
      <section className="space-y-4">
        <h2 className="font-display text-xl font-semibold text-[#172D21]">
          Pollutant Guide &amp; Daily Activity Impact
        </h2>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {POLLUTANT_ENCYCLOPEDIA.map((entry) => {
            const liveCurrent =
              entry.id === 'PM2.5'
                ? report.current.pm25
                : entry.id === 'PM10'
                  ? report.current.pm10
                  : entry.id === 'NO2'
                    ? report.current.no2
                    : report.current.o3;

            return (
              <article
                key={entry.id}
                className="flex min-w-0 flex-col justify-between rounded-xl border border-[#244936]/15 bg-[#FCF9F2] p-5 sm:p-6"
              >
                <div>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#244936]/10 pb-3">
                    <div className="min-w-0">
                      <h3 className="font-display text-lg font-semibold text-[#172D21]">
                        {entry.name}
                      </h3>
                      <p className="text-xs text-[#4A5D52]">{entry.sizeNote}</p>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <span className="block text-[11px] text-[#4A5D52]">Hourly</span>
                      <span className="text-base font-semibold text-[#244936]">
                        {liveCurrent !== null ? `${formatNumeric(liveCurrent, 1)} µg/m³` : 'Unavailable'}
                      </span>
                    </div>
                  </div>

                  <dl className="mt-4 space-y-3 text-sm leading-relaxed text-[#2F4A3B]">
                    <div>
                      <dt className="text-xs font-semibold text-[#172D21]">What it means</dt>
                      <dd className="mt-0.5">{entry.whatItMeans}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold text-[#172D21]">Urban &amp; winter smog role</dt>
                      <dd className="mt-0.5">{entry.winterSmogRole}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold text-[#172D21]">Impact on daily activities</dt>
                      <dd className="mt-0.5">{entry.dailyActivityImpact}</dd>
                    </div>
                  </dl>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};
