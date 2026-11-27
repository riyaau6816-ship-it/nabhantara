import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type {
  ActivityPreference,
  CityLocation,
  CommutePreference,
  CookingSetup,
  HouseholdSensitivity,
  UserPreferences,
} from '../types/airQuality';
import {
  ACTIVITY_LABELS,
  COMMUTE_LABELS,
  COOKING_LABELS,
  HOUSEHOLD_LABELS,
  PRESET_CITIES,
} from '../utils/airQualityHelpers';

interface PersonalizationDrawerProps {
  open: boolean;
  selectedCity: CityLocation;
  preferences: UserPreferences;
  onClose: () => void;
  onSave: (prefs: UserPreferences, city?: CityLocation) => void;
}

export const PersonalizationDrawer: React.FC<PersonalizationDrawerProps> = ({
  open,
  selectedCity,
  preferences,
  onClose,
  onSave,
}) => {
  const [draft, setDraft] = useState<UserPreferences>(preferences);
  const [cityQuery, setCityQuery] = useState('');
  const [cityResults, setCityResults] = useState<CityLocation[]>([]);
  const [pendingCity, setPendingCity] = useState<CityLocation>(selectedCity);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (open) {
      previousFocusRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setDraft(preferences);
      setPendingCity(selectedCity);
      setCityQuery('');
      setCityResults([]);
      setSearchError(null);
      const focusTimer = window.setTimeout(() => {
        closeButtonRef.current?.focus();
      }, 0);
      return () => window.clearTimeout(focusTimer);
    }
    if (previousFocusRef.current) {
      previousFocusRef.current.focus();
      previousFocusRef.current = null;
    }
  }, [open, preferences, selectedCity]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    const trimmed = cityQuery.trim();
    if (trimmed.length < 2) {
      setCityResults([]);
      setSearchError(null);
      setSearching(false);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      setSearchError(null);
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        const data = (await res.json()) as { results?: CityLocation[]; error?: string };
        if (!res.ok) {
          setSearchError(data.error || 'City lookup failed.');
          setCityResults([]);
        } else {
          setCityResults(data.results ?? []);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setSearchError('Unable to reach city search service.');
        setCityResults([]);
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 300);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [cityQuery]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(draft, pendingCity);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#172D21]/45"
      role="dialog"
      aria-modal="true"
      aria-labelledby="personalize-heading"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-lg flex-col border-l border-[#244936]/20 bg-[#F5F0E3] shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-[#244936]/15 px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 id="personalize-heading" className="font-display text-lg font-semibold text-[#172D21] sm:text-xl">
              Personalize Your Air Guidance
            </h2>
            <p className="text-xs text-[#4A5D52]">
              Tailors the Gemini Assistant, Indoor Wellness, and Daily Routines.
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close personalization panel"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#244936]/20 bg-[#FCF9F2] text-[#244936] hover:bg-[#DCE5D3] cursor-pointer sm:h-10 sm:w-10"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto overscroll-contain p-4 space-y-5 sm:p-6 sm:space-y-6">
          {/* City Selection */}
          <div>
            <label htmlFor="pref-city-search" className="block text-xs font-semibold text-[#172D21]">
              City or Location
            </label>
            <p className="mt-0.5 text-xs text-[#4A5D52]">
              Active: <strong className="text-[#244936]">{pendingCity.name}</strong> ({pendingCity.country})
            </p>
            <input
              id="pref-city-search"
              type="text"
              value={cityQuery}
              onChange={(e) => setCityQuery(e.target.value)}
              placeholder="Search to change city..."
              className="mt-2 min-h-[44px] w-full rounded-lg border border-[#244936]/25 bg-[#FCF9F2] px-3.5 text-base text-[#172D21] sm:text-sm"
            />
            {searching && <p className="mt-1 text-xs text-[#4A5D52]">Searching...</p>}
            {searchError && <p className="mt-1 text-xs text-[#9A3412]">{searchError}</p>}
            {cityResults.length > 0 && (
              <ul className="mt-1.5 divide-y divide-[#244936]/10 rounded-lg border border-[#244936]/20 bg-[#FCF9F2]">
                {cityResults.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setPendingCity(c);
                        setCityQuery('');
                        setCityResults([]);
                      }}
                      className="min-h-[44px] w-full px-3 py-2 text-left text-xs hover:bg-[#DCE5D3]/60 cursor-pointer"
                    >
                      <strong className="text-[#172D21]">{c.name}</strong>
                      {c.admin1 ? `, ${c.admin1}` : ''} · {c.country}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-2 flex flex-wrap gap-1.5">
              {PRESET_CITIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setPendingCity(c)}
                  className={`min-h-[44px] rounded-md px-3 py-1.5 text-xs cursor-pointer sm:min-h-[34px] sm:px-2.5 sm:py-1 ${
                    pendingCity.name === c.name
                      ? 'bg-[#244936] text-[#F5F0E3]'
                      : 'bg-[#DCE5D3]/70 text-[#244936] hover:bg-[#DCE5D3]'
                  }`}
                >
                  {c.name}
                </button>
              ))}
            </div>
          </div>

          {/* Commute Preference */}
          <div>
            <label htmlFor="pref-commute" className="block text-xs font-semibold text-[#172D21]">
              Daily Commute Preference
            </label>
            <select
              id="pref-commute"
              value={draft.commute}
              onChange={(e) => setDraft({ ...draft, commute: e.target.value as CommutePreference })}
              className="mt-1.5 min-h-[44px] w-full rounded-lg border border-[#244936]/25 bg-[#FCF9F2] px-3 text-base text-[#172D21] sm:text-sm"
            >
              {(Object.keys(COMMUTE_LABELS) as CommutePreference[]).map((key) => (
                <option key={key} value={key}>
                  {COMMUTE_LABELS[key]}
                </option>
              ))}
            </select>
          </div>

          {/* Activity Preference */}
          <div>
            <label htmlFor="pref-activity" className="block text-xs font-semibold text-[#172D21]">
              Indoor / Outdoor Activity Preference
            </label>
            <select
              id="pref-activity"
              value={draft.activity}
              onChange={(e) => setDraft({ ...draft, activity: e.target.value as ActivityPreference })}
              className="mt-1.5 min-h-[44px] w-full rounded-lg border border-[#244936]/25 bg-[#FCF9F2] px-3 text-base text-[#172D21] sm:text-sm"
            >
              {(Object.keys(ACTIVITY_LABELS) as ActivityPreference[]).map((key) => (
                <option key={key} value={key}>
                  {ACTIVITY_LABELS[key]}
                </option>
              ))}
            </select>
          </div>

          {/* Household Profile */}
          <div>
            <label htmlFor="pref-household" className="block text-xs font-semibold text-[#172D21]">
              Household Profile
            </label>
            <select
              id="pref-household"
              value={draft.household}
              onChange={(e) => setDraft({ ...draft, household: e.target.value as HouseholdSensitivity })}
              className="mt-1.5 min-h-[44px] w-full rounded-lg border border-[#244936]/25 bg-[#FCF9F2] px-3 text-base text-[#172D21] sm:text-sm"
            >
              {(Object.keys(HOUSEHOLD_LABELS) as HouseholdSensitivity[]).map((key) => (
                <option key={key} value={key}>
                  {HOUSEHOLD_LABELS[key]}
                </option>
              ))}
            </select>
          </div>

          {/* Cooking Setup */}
          <div>
            <label htmlFor="pref-cooking" className="block text-xs font-semibold text-[#172D21]">
              Kitchen &amp; Cooking Setup
            </label>
            <select
              id="pref-cooking"
              value={draft.cooking}
              onChange={(e) => setDraft({ ...draft, cooking: e.target.value as CookingSetup })}
              className="mt-1.5 min-h-[44px] w-full rounded-lg border border-[#244936]/25 bg-[#FCF9F2] px-3 text-base text-[#172D21] sm:text-sm"
            >
              {(Object.keys(COOKING_LABELS) as CookingSetup[]).map((key) => (
                <option key={key} value={key}>
                  {COOKING_LABELS[key]}
                </option>
              ))}
            </select>
          </div>

          {/* Air Purifier */}
          <label className="flex min-h-[44px] items-center gap-3 rounded-lg border border-[#244936]/20 bg-[#FCF9F2] px-4 py-3 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.hasAirPurifier}
              onChange={(e) => setDraft({ ...draft, hasAirPurifier: e.target.checked })}
              className="h-4 w-4 accent-[#244936]"
            />
            <span className="text-sm text-[#172D21]">
              We have a HEPA air purifier available indoors
            </span>
          </label>

          {/* Optional Household Notes */}
          <div>
            <label htmlFor="pref-notes" className="block text-xs font-semibold text-[#172D21]">
              Optional Lifestyle Context
            </label>
            <textarea
              id="pref-notes"
              rows={3}
              maxLength={240}
              value={draft.householdNotes}
              onChange={(e) => setDraft({ ...draft, householdNotes: e.target.value })}
              placeholder="e.g., School drop-off at 08:00, ground-floor apartment facing main road..."
              className="mt-1.5 w-full rounded-lg border border-[#244936]/25 bg-[#FCF9F2] p-3 text-base text-[#172D21] placeholder:text-[#4A5D52]/70 sm:text-sm"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-[#244936]/15 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-lg border border-[#244936]/25 bg-[#FCF9F2] px-4 py-2 text-sm font-medium text-[#244936] hover:bg-[#DCE5D3] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] rounded-lg bg-[#244936] px-5 py-2 text-sm font-medium text-[#F5F0E3] hover:bg-[#172D21] cursor-pointer"
            >
              Save Preferences
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
