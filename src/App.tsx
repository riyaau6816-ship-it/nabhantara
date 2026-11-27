import { useCallback, useEffect, useRef, useState } from 'react';
import { AirAssistantView } from './components/AirAssistantView';
import { AirMonitorView } from './components/AirMonitorView';
import { DailyRoutinesView } from './components/DailyRoutinesView';
import { Header } from './components/Header';
import { IndoorWellnessView } from './components/IndoorWellnessView';
import { PersonalizationDrawer } from './components/PersonalizationDrawer';
import { PollutionIntelligenceView } from './components/PollutionIntelligenceView';
import type {
  AirQualityReport,
  AppModule,
  AssistantMessage,
  CityLocation,
  PersonalizedGuidanceResponse,
  UserPreferences,
} from './types/airQuality';
import {
  loadSavedCity,
  loadSavedPreferences,
  saveCity,
  savePreferences,
} from './utils/airQualityHelpers';

export default function App() {
  const [activeModule, setActiveModule] = useState<AppModule>('monitor');
  const [selectedCity, setSelectedCity] = useState<CityLocation>(() => loadSavedCity());
  const [preferences, setPreferences] = useState<UserPreferences>(() => loadSavedPreferences());
  const [personalizeOpen, setPersonalizeOpen] = useState(false);

  const [report, setReport] = useState<AirQualityReport | null>(null);
  const [aqLoading, setAqLoading] = useState<boolean>(true);
  const [aqError, setAqError] = useState<string | null>(null);

  const [guidance, setGuidance] = useState<PersonalizedGuidanceResponse | null>(null);
  const [guidanceLoading, setGuidanceLoading] = useState<boolean>(false);
  const [guidanceError, setGuidanceError] = useState<string | null>(null);
  const guidanceKeyRef = useRef<string>('');
  const guidanceInFlightRef = useRef<boolean>(false);
  const aqAbortRef = useRef<AbortController | null>(null);

  const [chatMessages, setChatMessages] = useState<AssistantMessage[]>([]);

  const fetchAirQuality = useCallback(async (city: CityLocation) => {
    aqAbortRef.current?.abort();
    const controller = new AbortController();
    aqAbortRef.current = controller;

    setAqLoading(true);
    setAqError(null);
    try {
      const params = new URLSearchParams({
        lat: String(city.latitude),
        lon: String(city.longitude),
        name: city.name,
      });
      if (city.country) params.set('country', city.country);
      if (city.admin1) params.set('admin1', city.admin1);

      const res = await fetch(`/api/air-quality?${params.toString()}`, {
        signal: controller.signal,
      });
      const data = (await res.json()) as AirQualityReport & { error?: string };
      if (!res.ok) {
        setAqError(data.error || 'Failed to retrieve air quality forecast.');
        return;
      }
      setReport(data);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setAqError('Network error connecting to NABHANTARA atmospheric data endpoint.');
    } finally {
      if (!controller.signal.aborted) {
        setAqLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void fetchAirQuality(selectedCity);
    return () => {
      aqAbortRef.current?.abort();
    };
  }, [selectedCity, fetchAirQuality]);

  const fetchGuidance = useCallback(
    async (currentReport: AirQualityReport, currentPrefs: UserPreferences, force = false) => {
      const signature = JSON.stringify({
        lat: currentReport.location.latitude,
        lon: currentReport.location.longitude,
        obs: currentReport.provenance.observationTime,
        prefs: currentPrefs,
      });

      if (!force && guidanceKeyRef.current === signature) {
        return;
      }
      if (guidanceInFlightRef.current && !force) {
        return;
      }

      if (!force) {
        try {
          const cachedRaw = sessionStorage.getItem(`nabhantara_guidance_${signature}`);
          if (cachedRaw) {
            const cachedParsed = JSON.parse(cachedRaw) as PersonalizedGuidanceResponse;
            if (
              Array.isArray(cachedParsed.indoorWellness) &&
              Array.isArray(cachedParsed.sustainableRoutines)
            ) {
              guidanceKeyRef.current = signature;
              setGuidance({ ...cachedParsed, cached: true });
              setGuidanceError(null);
              return;
            }
          }
        } catch {
          // Ignore storage read errors
        }
      }

      guidanceInFlightRef.current = true;
      setGuidanceLoading(true);
      setGuidanceError(null);
      try {
        const { hourly: _omitHourly, ...compactContext } = currentReport;
        const res = await fetch('/api/assistant/guidance', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            airQualityContext: compactContext,
            userPreferences: currentPrefs,
          }),
        });
        const data = (await res.json()) as PersonalizedGuidanceResponse & { error?: string };
        guidanceKeyRef.current = signature;
        if (!res.ok) {
          setGuidanceError(data.error || 'Unable to generate tailored guidance.');
          return;
        }
        setGuidance(data);
        try {
          sessionStorage.setItem(`nabhantara_guidance_${signature}`, JSON.stringify(data));
        } catch {
          // Ignore storage quota errors
        }
      } catch {
        guidanceKeyRef.current = signature;
        setGuidanceError('Network error while requesting Gemini guidance.');
      } finally {
        guidanceInFlightRef.current = false;
        setGuidanceLoading(false);
      }
    },
    []
  );

  // Trigger guidance generation when user visits Indoor Wellness or Daily Routines
  useEffect(() => {
    if ((activeModule === 'indoor' || activeModule === 'routines') && report) {
      void fetchGuidance(report, preferences);
    }
  }, [activeModule, report, preferences, fetchGuidance]);

  const handleSelectCity = (city: CityLocation) => {
    setSelectedCity(city);
    saveCity(city);
    setGuidance(null);
    guidanceKeyRef.current = '';
    setChatMessages([]);
  };

  const handleSavePreferences = (nextPrefs: UserPreferences, nextCity?: CityLocation) => {
    setPreferences(nextPrefs);
    savePreferences(nextPrefs);
    guidanceKeyRef.current = '';
    setGuidance(null);
    if (
      nextCity &&
      (nextCity.name !== selectedCity.name ||
        Math.abs(nextCity.latitude - selectedCity.latitude) > 0.001 ||
        Math.abs(nextCity.longitude - selectedCity.longitude) > 0.001)
    ) {
      handleSelectCity(nextCity);
    }
  };

  return (
    <div className="min-h-screen flex flex-col overflow-x-clip bg-[#F5F0E3] text-[#172D21]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-[#244936] focus:px-4 focus:py-2 focus:text-sm focus:text-[#F5F0E3]"
      >
        Skip to main content
      </a>

      <Header
        activeModule={activeModule}
        onSelectModule={setActiveModule}
        onOpenPersonalize={() => setPersonalizeOpen(true)}
      />

      <main id="main-content" className="mx-auto w-full min-w-0 max-w-[1280px] flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {activeModule === 'monitor' && (
          <AirMonitorView
            selectedCity={selectedCity}
            report={report}
            loading={aqLoading}
            error={aqError}
            onSelectCity={handleSelectCity}
            onRefresh={() => void fetchAirQuality(selectedCity)}
            onNavigateModule={setActiveModule}
          />
        )}

        {activeModule === 'intelligence' && (
          <PollutionIntelligenceView
            report={report}
            loading={aqLoading}
            onNavigateModule={setActiveModule}
          />
        )}

        {activeModule === 'assistant' && (
          <AirAssistantView
            report={report}
            preferences={preferences}
            messages={chatMessages}
            onMessagesChange={setChatMessages}
            onOpenPersonalize={() => setPersonalizeOpen(true)}
          />
        )}

        {activeModule === 'indoor' && (
          <IndoorWellnessView
            report={report}
            preferences={preferences}
            guidance={guidance}
            guidanceLoading={guidanceLoading}
            guidanceError={guidanceError}
            onRefreshGuidance={() => report && void fetchGuidance(report, preferences, true)}
            onOpenPersonalize={() => setPersonalizeOpen(true)}
          />
        )}

        {activeModule === 'routines' && (
          <DailyRoutinesView
            report={report}
            preferences={preferences}
            guidance={guidance}
            guidanceLoading={guidanceLoading}
            guidanceError={guidanceError}
            onRefreshGuidance={() => report && void fetchGuidance(report, preferences, true)}
            onOpenPersonalize={() => setPersonalizeOpen(true)}
          />
        )}
      </main>

      <footer className="border-t border-[#244936]/15 bg-[#F5F0E3]">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-3 px-4 py-6 text-xs text-[#4A5D52] sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div>
            <span className="font-display text-sm font-semibold text-[#244936]">NABHANTARA</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>See the Air. Understand the Impact. Breathe Better.</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <button
              type="button"
              onClick={() => setActiveModule('monitor')}
              className="inline-flex min-h-[44px] items-center hover:text-[#244936] cursor-pointer sm:min-h-0"
            >
              Air Monitor
            </button>
            <button
              type="button"
              onClick={() => setActiveModule('intelligence')}
              className="inline-flex min-h-[44px] items-center hover:text-[#244936] cursor-pointer sm:min-h-0"
            >
              WHO Benchmarks
            </button>
            <button
              type="button"
              onClick={() => setActiveModule('assistant')}
              className="inline-flex min-h-[44px] items-center hover:text-[#244936] cursor-pointer sm:min-h-0"
            >
              Air Assistant
            </button>
            <button
              type="button"
              onClick={() => setPersonalizeOpen(true)}
              className="inline-flex min-h-[44px] items-center hover:text-[#244936] cursor-pointer sm:min-h-0"
            >
              Personalize
            </button>
          </div>
        </div>
      </footer>

      <PersonalizationDrawer
        open={personalizeOpen}
        selectedCity={selectedCity}
        preferences={preferences}
        onClose={() => setPersonalizeOpen(false)}
        onSave={handleSavePreferences}
      />
    </div>
  );
}
