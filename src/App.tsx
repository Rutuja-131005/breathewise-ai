import { useCallback, useEffect, useState } from 'react';
import { InfoModal } from './components/InfoModal';
import { Navbar, type AppView } from './components/Navbar';
import type { DocArticle } from './data/breathewiseData';
import { LandingPage } from './pages/LandingPage';
import { WorkspacePage, type WorkspaceTab } from './pages/WorkspacePage';
import { fetchEnvironmentData, fetchRecommendations } from './services/apiClient';
import {
  loadFilterState,
  loadImpactRecords,
  loadProfile,
  loadSelectedLocation,
  saveFilterState,
  saveImpactRecords,
  saveProfile,
  saveSelectedLocation,
} from './services/storageService';
import type {
  AirQualityResponse,
  AqiScale,
  FilterMaintenanceState,
  ImpactRecord,
  RecommendationBundle,
  SelectedLocation,
  UserProfile,
  WeatherResponse,
} from './types/breathewise';

const VALID_TABS: WorkspaceTab[] = [
  'overview',
  'recommendations',
  'indoor',
  'commute',
  'impact',
  'assistant',
  'profile',
];

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('landing');
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('overview');

  const [profile, setProfile] = useState<UserProfile | null>(() => loadProfile());
  const [location, setLocation] = useState<SelectedLocation>(() => loadSelectedLocation());
  const [scale, setScale] = useState<AqiScale>(
    () => loadProfile()?.preferredAqiScale ?? 'us_aqi'
  );

  const [airQuality, setAirQuality] = useState<AirQualityResponse | null>(null);
  const [weather, setWeather] = useState<WeatherResponse | null>(null);
  const [envLoading, setEnvLoading] = useState<boolean>(false);
  const [envErrors, setEnvErrors] = useState<{
    airQuality?: string;
    weather?: string;
    general?: string;
  }>({});

  const [recommendations, setRecommendations] = useState<RecommendationBundle | null>(null);
  const [recLoading, setRecLoading] = useState<boolean>(false);
  const [recError, setRecError] = useState<string | null>(null);

  const [impactRecords, setImpactRecords] = useState<ImpactRecord[]>(() =>
    loadImpactRecords()
  );
  const [filterState, setFilterState] = useState<FilterMaintenanceState>(() =>
    loadFilterState()
  );
  const [activeDoc, setActiveDoc] = useState<DocArticle | null>(null);

  const loadEnvironment = useCallback(
    async (targetLocation: SelectedLocation, refresh = false) => {
      setEnvLoading(true);
      setEnvErrors({});
      try {
        const bundle = await fetchEnvironmentData(targetLocation, { refresh });
        setAirQuality(bundle.airQuality);
        setWeather(bundle.weather);
        setEnvErrors(bundle.errors ?? {});
      } catch (err) {
        setAirQuality(null);
        setWeather(null);
        setEnvErrors({
          general:
            err instanceof Error
              ? err.message
              : 'Unable to retrieve live air quality and weather data.',
        });
      } finally {
        setEnvLoading(false);
      }
    },
    []
  );

  const loadRecommendations = useCallback(async () => {
    setRecLoading(true);
    setRecError(null);
    try {
      const bundle = await fetchRecommendations({
        airQuality,
        weather,
        profile,
        preferredScale: scale,
      });
      setRecommendations(bundle);
    } catch (err) {
      setRecError(
        err instanceof Error
          ? err.message
          : 'Unable to compute daily recommendations.'
      );
    } finally {
      setRecLoading(false);
    }
  }, [airQuality, weather, profile, scale]);

  useEffect(() => {
    void loadEnvironment(location, false);
  }, [location, loadEnvironment]);

  useEffect(() => {
    if (!envLoading) {
      void loadRecommendations();
    }
  }, [envLoading, loadRecommendations]);

  const handleSelectLocation = (next: SelectedLocation) => {
    setLocation(next);
    saveSelectedLocation(next);
  };

  const handleSaveProfile = (saved: UserProfile) => {
    setProfile(saved);
    saveProfile(saved);
    setLocation(saved.location);
    setScale(saved.preferredAqiScale);
  };

  const handleAddImpactRecord = (record: Omit<ImpactRecord, 'id' | 'timestamp'>) => {
    const fullRecord: ImpactRecord = {
      ...record,
      id: `imp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
    };
    setImpactRecords((prev) => {
      const next = [fullRecord, ...prev];
      saveImpactRecords(next);
      return next;
    });
  };

  const handleDeleteImpactRecord = (id: string) => {
    setImpactRecords((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveImpactRecords(next);
      return next;
    });
  };

  const handleClearImpactRecords = () => {
    setImpactRecords([]);
    saveImpactRecords([]);
  };

  const handleSaveFilterState = (next: FilterMaintenanceState) => {
    setFilterState(next);
    saveFilterState(next);
  };

  const handleNavigateView = (view: AppView, tab?: string) => {
    setActiveView(view);
    if (tab && VALID_TABS.includes(tab as WorkspaceTab)) {
      setWorkspaceTab(tab as WorkspaceTab);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const heroError =
    envErrors.general || envErrors.airQuality || envErrors.weather || null;

  return (
    <div className="min-h-screen bg-surface text-on-surface">
      <Navbar activeView={activeView} onNavigateView={handleNavigateView} />

      {activeView === 'landing' ? (
        <LandingPage
          location={location}
          airQuality={airQuality}
          weather={weather}
          profile={profile}
          scale={scale}
          loading={envLoading}
          error={heroError}
          onSelectLocation={handleSelectLocation}
          onChangeScale={setScale}
          onRefresh={() => void loadEnvironment(location, true)}
          onOpenWorkspace={(tab) => handleNavigateView('workspace', tab ?? 'overview')}
          onOpenDoc={setActiveDoc}
        />
      ) : (
        <WorkspacePage
          activeTab={workspaceTab}
          onSelectTab={setWorkspaceTab}
          location={location}
          airQuality={airQuality}
          weather={weather}
          scale={scale}
          envLoading={envLoading}
          envErrors={envErrors}
          recommendations={recommendations}
          recLoading={recLoading}
          recError={recError}
          profile={profile}
          impactRecords={impactRecords}
          filterState={filterState}
          onSelectLocation={handleSelectLocation}
          onChangeScale={setScale}
          onRefreshEnvironment={() => void loadEnvironment(location, true)}
          onRefreshRecommendations={() => void loadRecommendations()}
          onSaveProfile={handleSaveProfile}
          onAddImpactRecord={handleAddImpactRecord}
          onDeleteImpactRecord={handleDeleteImpactRecord}
          onClearImpactRecords={handleClearImpactRecords}
          onSaveFilterState={handleSaveFilterState}
        />
      )}

      <InfoModal article={activeDoc} onClose={() => setActiveDoc(null)} />
    </div>
  );
}
