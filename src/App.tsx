import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { AnimatePresence, motion } from 'motion/react';
import { BOGOR_CIOMAS_SPOTS } from './data/bogorSpots';
import type {
  AppSettings,
  DailyFinance,
  DailyFinanceHistoryEntry,
  GeoCoords,
  OrderLog,
  PersonalSpot,
  RestoNote,
  ServiceType,
  TabId,
} from './types/field';
import {
  filterAndSortSpots,
  generateCsvReport,
  getWibClockContext,
} from './utils/fieldLogic';
import { createStructuredOrder, migrateLegacyOrders } from './utils/homeDashboardLogic';
import { compressScreenshotForGemini } from './utils/imageResize';
import {
  parseScreenshotWithGemini,
  resolveGeminiApiKey,
} from './utils/geminiScreenshotService';
import {
  applyConfirmedCandidatesToTrips,
  evaluateCandidatesAgainstExisting,
  type ScreenshotDraftCandidate,
} from './utils/tripLogic';
import {
  evaluateSpotHotspots,
  getRealtimeHourContext,
} from './utils/radarHotspotLogic';
import {
  createDefaultFinance,
  getCurrentPositionPassive,
  getInitialDarkMode,
  getInitialFinance,
  getInitialFinanceHistory,
  getInitialModes,
  getInitialOrders,
  getInitialPersonalSpots,
  getInitialRestoNotes,
  getInitialSettings,
  saveDarkModePreference,
  saveToStorage,
  upsertFinanceHistoryEntry,
  watchPositionPassive,
} from './utils/storage';
import { TopCockpit } from './components/TopCockpit';
import { BottomNav } from './components/BottomNav';
import { ChangelogModal } from './components/ChangelogModal';
import { Toast, type ToastMessage } from './components/Toast';
import { BerandaTab } from './components/BerandaTab';
import { RadarSpotTab } from './components/RadarSpotTab';
import { PolaRiwayatTab } from './components/PolaRiwayatTab';
import { DompetBbmTab } from './components/DompetBbmTab';
import { HistoriTab } from './components/HistoriTab';
import { PengaturanTab } from './components/PengaturanTab';
import { PlaceholderScreen } from './components/PlaceholderScreen';
import {
  ScreenshotConfirmModal,
  type ImportModalState,
} from './components/ScreenshotConfirmModal';
import { UtilitasTab } from './components/UtilitasTab';

const GOOGLE_MAPS_API_KEY =
  (import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? '').trim();

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function App() {
  const [now, setNow] = useState<Date>(() => new Date());
  const clock = useMemo(() => getWibClockContext(now), [now]);

  const [activeTab, setActiveTab] = useState<TabId>('beranda');
  const [isChangelogOpen, setIsChangelogOpen] = useState<boolean>(false);
  const [rainMode, setRainMode] = useState<boolean>(() => getInitialModes().rainMode);
  const [homeMode, setHomeMode] = useState<boolean>(() => getInitialModes().homeMode);
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => getInitialDarkMode());

  const [settings, setSettings] = useState<AppSettings>(() => getInitialSettings());
  const [orders, setOrders] = useState<OrderLog[]>(() => getInitialOrders(getInitialSettings()));
  const [personalSpots, setPersonalSpots] = useState<PersonalSpot[]>(() =>
    getInitialPersonalSpots()
  );
  const [restoNotes, setRestoNotes] = useState<RestoNote[]>(() => getInitialRestoNotes());
  const [finance, setFinance] = useState<DailyFinance>(() =>
    getInitialFinance(
      getWibClockContext(new Date()).dateKey,
      getInitialSettings().dailyTarget
    )
  );
  const [financeHistory, setFinanceHistory] = useState<DailyFinanceHistoryEntry[]>(() =>
    getInitialFinanceHistory()
  );

  const [coords, setCoords] = useState<GeoCoords | null>(null);
  const [isFollowingGps, setIsFollowingGps] = useState<boolean>(true);
  const [isRefreshingGps, setIsRefreshingGps] = useState<boolean>(false);
  const [gpsMessage, setGpsMessage] = useState<string | null>(null);
  const [hotspotCheckAt, setHotspotCheckAt] = useState<Date>(() => new Date());
  const [isLogging, setIsLogging] = useState<ServiceType | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [hasMapsQuotaError, setHasMapsQuotaError] = useState<boolean>(false);
  const [importModal, setImportModal] = useState<ImportModalState>({ status: 'closed' });
  const activeGeminiKey = useMemo(() => resolveGeminiApiKey(settings), [settings]);

  const realtimeHour = useMemo(() => getRealtimeHourContext(now), [now]);
  const minuteBucketKey = `${clock.dateKey}-${realtimeHour.hour}-${realtimeHour.minute}`;
  const lastMinuteBucketRef = useRef<string>(minuteBucketKey);

  useEffect(() => {
    const handleQuotaExceeded = () => {
      setHasMapsQuotaError(true);
    };
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
  }, []);

  // Real-time 1s WIB clock tick
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Automatically keep active hotspot recommendations synced to current real-time minute/hour
  useEffect(() => {
    if (minuteBucketKey !== lastMinuteBucketRef.current) {
      lastMinuteBucketRef.current = minuteBucketKey;
      setHotspotCheckAt(new Date());
    }
  }, [minuteBucketKey]);

  // Passive realtime GPS watch while Follow GPS mode is active
  useEffect(() => {
    if (!isFollowingGps) return;
    const stopWatch = watchPositionPassive(
      (freshCoords) => {
        setCoords(freshCoords);
        setGpsMessage(null);
      },
      (reason) => {
        setGpsMessage(reason);
      }
    );
    return stopWatch;
  }, [isFollowingGps]);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDarkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveDarkModePreference(isDarkMode);
  }, [isDarkMode]);

  // Persist domain state
  useEffect(() => {
    saveToStorage('settings', settings);
  }, [settings]);

  useEffect(() => {
    saveToStorage('modes', { rainMode, homeMode });
  }, [rainMode, homeMode]);

  useEffect(() => {
    saveToStorage('orders', orders);
  }, [orders]);

  useEffect(() => {
    saveToStorage('personalSpots', personalSpots);
  }, [personalSpots]);

  useEffect(() => {
    saveToStorage('restoNotes', restoNotes);
  }, [restoNotes]);

  useEffect(() => {
    saveToStorage('finance', finance);
    setFinanceHistory((prevHist) => {
      const updated = upsertFinanceHistoryEntry(prevHist, finance);
      saveToStorage('financeHistory', updated);
      return updated;
    });
  }, [finance]);

  const showToast = useCallback((text: string) => {
    setToast({ id: Date.now(), text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => {
      setToast(null);
    }, 2800);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const filteredSpots = useMemo(
    () =>
      filterAndSortSpots(BOGOR_CIOMAS_SPOTS, {
        timePhase: clock.timePhase,
        rainMode,
        homeMode,
        datePhase: clock.datePhase,
      }),
    [clock.timePhase, clock.datePhase, rainMode, homeMode]
  );

  const hotspotEvaluations = useMemo(
    () =>
      evaluateSpotHotspots({
        spots: filteredSpots,
        orders,
        personalSpots,
        driverCoords: coords,
        now: hotspotCheckAt,
        rainMode,
        homeMode,
        timePhase: clock.timePhase,
        datePhase: clock.datePhase,
      }),
    [
      clock.datePhase,
      clock.timePhase,
      coords,
      filteredSpots,
      homeMode,
      hotspotCheckAt,
      orders,
      personalSpots,
      rainMode,
    ]
  );

  const handleToggleFollowGps = () => {
    setIsFollowingGps((prev) => {
      const next = !prev;
      showToast(
        next ? 'Ikuti GPS aktif: radar mengikuti posisi Anda' : 'Mode Ikuti GPS dijeda'
      );
      return next;
    });
  };

  const handleRefreshGpsAndHotspots = async () => {
    setIsRefreshingGps(true);
    setHotspotCheckAt(new Date());
    const freshCoords = await getCurrentPositionPassive(true);
    setIsRefreshingGps(false);
    if (freshCoords) {
      setCoords(freshCoords);
      setGpsMessage(null);
      showToast(
        `GPS diperbarui (${realtimeHour.currentTimeLabel}) · akurasi ±${freshCoords.accuracy ?? '-'} m`
      );
    } else {
      showToast(`Titik aktif jam ${realtimeHour.currentTimeLabel} disegarkan`);
    }
  };

  const handleToggleRain = () => {
    setRainMode((prev) => {
      const next = !prev;
      showToast(
        next
          ? 'Mode Hujan aktif: filter titik berteduh layak'
          : 'Mode Hujan dimatikan'
      );
      return next;
    });
  };

  const handleToggleHome = () => {
    setHomeMode((prev) => {
      const next = !prev;
      showToast(
        next
          ? 'Mode Pulang aktif: urut koridor menuju Ciomas'
          : 'Mode Pulang dimatikan'
      );
      return next;
    });
  };

  const handleQuickLog = async (service: ServiceType) => {
    setIsLogging(service);
    const freshCoords = await getCurrentPositionPassive();
    if (freshCoords) {
      setCoords(freshCoords);
    }
    const timestamp = Date.now();
    const newOrder = createStructuredOrder(
      {
        id: makeId(),
        service,
        timestamp,
        lat: freshCoords?.lat ?? null,
        lng: freshCoords?.lng ?? null,
      },
      settings
    );
    setOrders((prev) => [newOrder, ...prev]);
    setIsLogging(null);

    const logClock = getWibClockContext(new Date(timestamp));
    showToast(
      freshCoords
        ? `Tercatat ${service} jam ${logClock.shortTime} WIB + GPS`
        : `Tercatat ${service} jam ${logClock.shortTime} WIB`
    );
  };

  const handleDeleteOrder = (id: string) => {
    setOrders((prev) => prev.filter((o) => o.id !== id));
    showToast('Catatan order dihapus');
  };

  const handleAddPersonalSpot = (spot: Omit<PersonalSpot, 'id' | 'createdAt'>) => {
    const newSpot: PersonalSpot = {
      ...spot,
      id: makeId(),
      createdAt: new Date().toISOString(),
    };
    setPersonalSpots((prev) => [newSpot, ...prev]);
  };

  const handleDeletePersonalSpot = (id: string) => {
    setPersonalSpots((prev) => prev.filter((s) => s.id !== id));
    showToast('Spot pribadi dihapus');
  };

  const handleUpdateFinance = (patch: Partial<DailyFinance>) => {
    setFinance((prev) => ({
      ...prev,
      ...patch,
      dateKey: clock.dateKey,
    }));
    if (typeof patch.dailyTarget === 'number' && patch.dailyTarget >= 10000) {
      setSettings((prev) => ({ ...prev, dailyTarget: patch.dailyTarget! }));
    }
  };

  const handleUpdateSettings = (next: AppSettings) => {
    setSettings(next);
    setFinance((prev) => ({
      ...prev,
      dailyTarget: next.dailyTarget,
    }));
  };

  const handleAddRestoNote = (note: Omit<RestoNote, 'id' | 'createdAt'>) => {
    const newNote: RestoNote = {
      ...note,
      id: makeId(),
      createdAt: new Date().toISOString(),
    };
    setRestoNotes((prev) => [newNote, ...prev]);
  };

  const handleDeleteRestoNote = (id: string) => {
    setRestoNotes((prev) => prev.filter((n) => n.id !== id));
    showToast('Catatan resto dihapus');
  };

  const handleExportCsv = () => {
    const csvContent = generateCsvReport({ orders, finance });
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `shopeefood-lapangan-${clock.dateKey}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('File CSV riwayat & keuangan diunduh');
  };

  const handleResetDailyData = () => {
    setOrders((prev) =>
      prev.filter((o) => getWibClockContext(new Date(o.timestamp)).dateKey !== clock.dateKey)
    );
    setFinance((prev) => ({
      ...createDefaultFinance(clock.dateKey, settings.dailyTarget),
      dailyTarget: prev.dailyTarget,
    }));
    showToast('Data order & keuangan hari ini direset');
  };

  const handleImportScreenshots = async (fileList: FileList) => {
    if (!activeGeminiKey) {
      setImportModal({ status: 'missing-key' });
      return;
    }

    const allFiles = Array.from(fileList);
    if (allFiles.length === 0) return;

    const selectedFiles = allFiles.slice(0, 6);
    if (allFiles.length > 6) {
      showToast('Maksimal 6 screenshot per impor; 6 gambar pertama akan diproses.');
    }

    const collectedCandidates: ScreenshotDraftCandidate[] = [];
    const errors: string[] = [];

    for (let i = 0; i < selectedFiles.length; i++) {
      const file = selectedFiles[i];
      setImportModal({
        status: 'processing',
        currentIndex: i + 1,
        totalFiles: selectedFiles.length,
        currentFileName: file.name,
        errors: [...errors],
      });

      try {
        const resizedPayload = await compressScreenshotForGemini(file);
        const extracted = await parseScreenshotWithGemini({
          payload: resizedPayload,
          apiKey: activeGeminiKey,
          todayDateKey: clock.dateKey,
        });
        collectedCandidates.push(...extracted);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : `Gagal memproses "${file.name}".`;
        errors.push(msg);
      }
    }

    if (collectedCandidates.length === 0) {
      setImportModal({ status: 'closed' });
      showToast(errors[0] || 'Tidak ada data order yang berhasil dibaca dari screenshot.');
      return;
    }

    const currentTrips = migrateLegacyOrders(orders, settings).orders;
    const evaluated = evaluateCandidatesAgainstExisting(collectedCandidates, currentTrips);

    setImportModal({
      status: 'confirm',
      candidates: evaluated,
      errors,
    });
  };

  const handleUpdateCandidate = (
    draftId: string,
    updater: (prev: ScreenshotDraftCandidate) => ScreenshotDraftCandidate
  ) => {
    setImportModal((prevState) => {
      if (prevState.status !== 'confirm') return prevState;
      const currentTrips = migrateLegacyOrders(orders, settings).orders;
      const modified = prevState.candidates.map((item) =>
        item.draftId === draftId ? updater(item) : item
      );

      // Preserve explicit inclusion toggles when the user manually clicked checkbox,
      // while re-evaluating duplicate/merge badges if date/time/total/orderNo changed.
      const reEvaluated = evaluateCandidatesAgainstExisting(modified, currentTrips).map(
        (reItem, idx) => {
          const prevItem = modified[idx];
          const wasIncludedManuallyChanged =
            prevItem.draftId === draftId &&
            prevItem.included !== prevState.candidates[idx].included;
          return wasIncludedManuallyChanged
            ? { ...reItem, included: prevItem.included }
            : reItem;
        }
      );

      return {
        ...prevState,
        candidates: reEvaluated,
      };
    });
  };

  const handleSaveConfirmedImports = () => {
    if (importModal.status !== 'confirm') return;
    const currentTrips = migrateLegacyOrders(orders, settings).orders;
    const result = applyConfirmedCandidatesToTrips(
      importModal.candidates,
      currentTrips,
      settings
    );
    setOrders(result.nextTrips);
    setImportModal({ status: 'closed' });
    showToast(
      `Tersimpan: ${result.addedCount} trip baru${
        result.updatedCount > 0 ? `, ${result.updatedCount} Riwayat dilengkapi` : ''
      }${result.skippedCount > 0 ? ` (${result.skippedCount} dilewati)` : ''}.`
    );
  };

  const appShell = (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors duration-200 dark:bg-[#111111] dark:text-white">
      {hasMapsQuotaError && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <TopCockpit
        clock={clock}
        rainMode={rainMode}
        homeMode={homeMode}
        isLogging={isLogging}
        onToggleRain={handleToggleRain}
        onToggleHome={handleToggleHome}
        onQuickLog={handleQuickLog}
        onOpenChangelog={() => setIsChangelogOpen(true)}
        onGoHome={() => setActiveTab('beranda')}
      />

      <main className="mx-auto max-w-6xl px-3 pb-24 pt-4 sm:px-6 sm:pt-6">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            id={`panel-${activeTab}`}
            role="tabpanel"
            aria-labelledby={`tab-${activeTab}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          >
            {activeTab === 'beranda' && (
              <BerandaTab
                orders={orders}
                finance={finance}
                settings={settings}
                todayDateKey={clock.dateKey}
                currentHourWib={clock.hour}
                hasGeminiApiKey={Boolean(activeGeminiKey)}
                onNavigate={setActiveTab}
                onImportScreenshots={handleImportScreenshots}
                onMissingGeminiKey={() => setImportModal({ status: 'missing-key' })}
              />
            )}

            {activeTab === 'radar' && (
              <RadarSpotTab
                hotspots={hotspotEvaluations}
                timePhase={clock.timePhase}
                datePhase={clock.datePhase}
                rainMode={rainMode}
                homeMode={homeMode}
                personalSpots={personalSpots}
                driverCoords={coords}
                isFollowingGps={isFollowingGps}
                isRefreshingGps={isRefreshingGps}
                gpsMessage={gpsMessage}
                realtimeHour={realtimeHour}
                isDarkMode={isDarkMode}
                hasMapsApiKey={Boolean(GOOGLE_MAPS_API_KEY)}
                onToggleFollowGps={handleToggleFollowGps}
                onRefreshGpsAndHotspots={handleRefreshGpsAndHotspots}
                onAddPersonalSpot={handleAddPersonalSpot}
                onDeletePersonalSpot={handleDeletePersonalSpot}
                onNotify={showToast}
              />
            )}

            {activeTab === 'pola' && (
              <PolaRiwayatTab
                orders={orders}
                todayDateKey={clock.dateKey}
                isDarkMode={isDarkMode}
                hasMapsApiKey={Boolean(GOOGLE_MAPS_API_KEY)}
                onDeleteOrder={handleDeleteOrder}
              />
            )}

            {activeTab === 'dompet' && (
              <DompetBbmTab
                finance={finance}
                financeHistory={financeHistory}
                settings={settings}
                onUpdateFinance={handleUpdateFinance}
              />
            )}

            {activeTab === 'histori' && (
              <HistoriTab
                orders={orders}
                settings={settings}
                todayDateKey={clock.dateKey}
                onDeleteTrip={handleDeleteOrder}
                onBackHome={() => setActiveTab('beranda')}
              />
            )}

            {activeTab === 'statistik' && (
              <PlaceholderScreen
                title="Statistik"
                onBackHome={() => setActiveTab('beranda')}
              />
            )}

            {activeTab === 'pengaturan' && (
              <PengaturanTab
                settings={settings}
                onUpdateSettings={handleUpdateSettings}
                onOpenUtilitas={() => setActiveTab('utilitas')}
                onBackHome={() => setActiveTab('beranda')}
                onNotify={showToast}
              />
            )}

            {activeTab === 'utilitas' && (
              <UtilitasTab
                coords={coords}
                onUpdateCoords={setCoords}
                restoNotes={restoNotes}
                onAddRestoNote={handleAddRestoNote}
                onDeleteRestoNote={handleDeleteRestoNote}
                isDarkMode={isDarkMode}
                onToggleDarkMode={() => setIsDarkMode((v) => !v)}
                onExportCsv={handleExportCsv}
                onResetDailyData={handleResetDailyData}
                onNotify={showToast}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      <ChangelogModal
        isOpen={isChangelogOpen}
        onClose={() => setIsChangelogOpen(false)}
      />
      <ScreenshotConfirmModal
        state={importModal}
        todayDateKey={clock.dateKey}
        settings={settings}
        onUpdateCandidate={handleUpdateCandidate}
        onSaveAll={handleSaveConfirmedImports}
        onCancel={() => setImportModal({ status: 'closed' })}
        onOpenSettings={() => {
          setImportModal({ status: 'closed' });
          setActiveTab('pengaturan');
        }}
      />
      <Toast toast={toast} />
      <BottomNav activeTab={activeTab} onSelectTab={setActiveTab} />
    </div>
  );

  if (!GOOGLE_MAPS_API_KEY) {
    return appShell;
  }

  return (
    <APIProvider
      apiKey={GOOGLE_MAPS_API_KEY}
      libraries={['marker']}
      language="id"
      region="ID"
    >
      {appShell}
    </APIProvider>
  );
}
