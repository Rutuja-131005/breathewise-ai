import {
  Activity,
  Bot,
  CalendarCheck,
  Fan,
  Leaf,
  Route,
  UserCog,
} from 'lucide-react';
import { GeminiChatPanel } from '../components/chat/GeminiChatPanel';
import { DashboardOverview } from '../components/dashboard/DashboardOverview';
import { EnvironmentalImpactModule } from '../components/dashboard/EnvironmentalImpactModule';
import { IndoorAirModule } from '../components/dashboard/IndoorAirModule';
import { RecommendationsPanel } from '../components/dashboard/RecommendationsPanel';
import { SustainableCommuteModule } from '../components/dashboard/SustainableCommuteModule';
import { OnboardingProfileForm } from '../components/forms/OnboardingProfileForm';
import type {
  AirQualityResponse,
  AqiScale,
  FilterMaintenanceState,
  ImpactRecord,
  RecommendationBundle,
  SelectedLocation,
  UserProfile,
  WeatherResponse,
} from '../types/breathewise';

export type WorkspaceTab =
  | 'overview'
  | 'recommendations'
  | 'indoor'
  | 'commute'
  | 'impact'
  | 'assistant'
  | 'profile';

interface WorkspacePageProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  location: SelectedLocation;
  airQuality: AirQualityResponse | null;
  weather: WeatherResponse | null;
  scale: AqiScale;
  envLoading: boolean;
  envErrors: { airQuality?: string; weather?: string; general?: string };
  recommendations: RecommendationBundle | null;
  recLoading: boolean;
  recError: string | null;
  profile: UserProfile | null;
  impactRecords: ImpactRecord[];
  filterState: FilterMaintenanceState;
  onSelectLocation: (loc: SelectedLocation) => void;
  onChangeScale: (scale: AqiScale) => void;
  onRefreshEnvironment: () => void;
  onRefreshRecommendations: () => void;
  onSaveProfile: (profile: UserProfile) => void;
  onAddImpactRecord: (record: Omit<ImpactRecord, 'id' | 'timestamp'>) => void;
  onDeleteImpactRecord: (id: string) => void;
  onClearImpactRecords: () => void;
  onSaveFilterState: (next: FilterMaintenanceState) => void;
}

const TABS: Array<{ id: WorkspaceTab; label: string; icon: typeof Activity }> = [
  { id: 'overview', label: 'Live Air & Weather', icon: Activity },
  { id: 'recommendations', label: 'Daily Plan', icon: CalendarCheck },
  { id: 'indoor', label: 'Indoor Air', icon: Fan },
  { id: 'commute', label: 'Commute Planner', icon: Route },
  { id: 'impact', label: 'Impact Dashboard', icon: Leaf },
  { id: 'assistant', label: 'Gemini Assistant', icon: Bot },
  { id: 'profile', label: 'Household Profile', icon: UserCog },
];

export function WorkspacePage({
  activeTab,
  onSelectTab,
  location,
  airQuality,
  weather,
  scale,
  envLoading,
  envErrors,
  recommendations,
  recLoading,
  recError,
  profile,
  impactRecords,
  filterState,
  onSelectLocation,
  onChangeScale,
  onRefreshEnvironment,
  onRefreshRecommendations,
  onSaveProfile,
  onAddImpactRecord,
  onDeleteImpactRecord,
  onClearImpactRecords,
  onSaveFilterState,
}: WorkspacePageProps) {
  const activeScale = airQuality
    ? scale === 'european_aqi'
      ? airQuality.europeanAqi
      : airQuality.usAqi
    : null;

  return (
    <main className="mx-auto max-w-6xl px-6 py-8 lg:px-8">
      {/* Workspace Contextual Header */}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-secondary">
            BreatheWise Assistant Workspace
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-on-surface sm:text-3xl">
            {location.name}
            {location.admin1 ? `, ${location.admin1}` : ''} · {location.country}
          </h1>
        </div>

        <div className="text-xs text-on-surface-variant">
          {activeScale ? (
            <span>
              Live {scale === 'european_aqi' ? 'European AQI' : 'US AQI'}:{' '}
              <strong className="font-mono text-on-surface tabular-nums">
                {activeScale.value ?? 'N/A'}
              </strong>{' '}
              · {activeScale.category}
            </span>
          ) : (
            <span>{envLoading ? 'Fetching live Open-Meteo data…' : 'Live feed awaiting data'}</span>
          )}
        </div>
      </div>

      {/* Responsive Sidebar + Content Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Sidebar Navigation (horizontal scroll on mobile, sticky rail on desktop) */}
        <aside className="lg:col-span-3">
          <nav
            aria-label="Workspace Modules"
            className="flex gap-1.5 overflow-x-auto rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-2 lg:sticky lg:top-20 lg:flex-col"
          >
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectTab(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-secondary text-on-secondary'
                      : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main Active Module Viewport */}
        <section className="min-w-0 lg:col-span-9">
          {activeTab === 'overview' && (
            <DashboardOverview
              location={location}
              airQuality={airQuality}
              weather={weather}
              scale={scale}
              loading={envLoading}
              errors={envErrors}
              onSelectLocation={onSelectLocation}
              onChangeScale={onChangeScale}
              onRefresh={onRefreshEnvironment}
            />
          )}

          {activeTab === 'recommendations' && (
            <RecommendationsPanel
              location={location}
              airQuality={airQuality}
              weather={weather}
              scale={scale}
              bundle={recommendations}
              profile={profile}
              loading={recLoading}
              error={recError}
              onRefresh={onRefreshRecommendations}
              onOpenProfile={() => onSelectTab('profile')}
            />
          )}

          {activeTab === 'indoor' && (
            <IndoorAirModule
              airQuality={airQuality}
              profile={profile}
              filterState={filterState}
              onSaveFilterState={onSaveFilterState}
            />
          )}

          {activeTab === 'commute' && (
            <SustainableCommuteModule
              airQuality={airQuality}
              profile={profile}
              onLogCommute={onAddImpactRecord}
            />
          )}

          {activeTab === 'impact' && (
            <EnvironmentalImpactModule
              records={impactRecords}
              onAddRecord={onAddImpactRecord}
              onDeleteRecord={onDeleteImpactRecord}
              onClearAll={onClearImpactRecords}
            />
          )}

          {activeTab === 'assistant' && (
            <GeminiChatPanel
              location={location}
              airQuality={airQuality}
              weather={weather}
              profile={profile}
              scale={scale}
            />
          )}

          {activeTab === 'profile' && (
            <div className="space-y-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-secondary">
                  Onboarding & Personalization
                </p>
                <h2 className="mt-1 text-xl font-bold text-on-surface">
                  Household Profile & Preferences
                </h2>
              </div>
              <OnboardingProfileForm
                initialProfile={profile}
                currentLocation={location}
                onSave={(saved) => {
                  onSaveProfile(saved);
                  onSelectTab('recommendations');
                }}
              />
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
