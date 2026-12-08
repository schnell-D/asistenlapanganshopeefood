import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BOGOR_CIOMAS_SPOTS } from './data/bogorSpots';
import type {
  DailyFinance,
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
import {
  createDefaultFinance,
  getCurrentPositionPassive,
  getInitialDarkMode,
  getInitialFinance,
  getInitialModes,
  getInitialOrders,
  getInitialPersonalSpots,
  getInitialRestoNotes,
  saveDarkModePreference,
  saveToStorage,
} from './utils/storage';
import { TopCockpit } from './components/TopCockpit';
import { BottomNav } from './components/BottomNav';
import { Toast, type ToastMessage } from './components/Toast';
import { RadarSpotTab } from './components/RadarSpotTab';
import { PolaRiwayatTab } from './components/PolaRiwayatTab';
import { DompetBbmTab } from './components/DompetBbmTab';
import { UtilitasTab } from './components/UtilitasTab';

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function App() {
  const [now, setNow] = useState<Date>(() => new Date());
  const clock = useMemo(() => getWibClockContext(now), [now]);

  const [activeTab, setActiveTab] = useState<TabId>('radar');
  const [rainMode, setRainMode] = useState<boolean>(() => getInitialModes().rainMode);
  const [homeMode, setHomeMode] = useState<boolean>(() => getInitialModes().homeMode);
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => getInitialDarkMode());

  const [orders, setOrders] = useState<OrderLog[]>(() => getInitialOrders());
  const [personalSpots, setPersonalSpots] = useState<PersonalSpot[]>(() =>
    getInitialPersonalSpots()
  );
  const [restoNotes, setRestoNotes] = useState<RestoNote[]>(() => getInitialRestoNotes());
  const [finance, setFinance] = useState<DailyFinance>(() =>
    getInitialFinance(getWibClockContext(new Date()).dateKey)
  );

  const [coords, setCoords] = useState<GeoCoords | null>(null);
  const [isLogging, setIsLogging] = useState<ServiceType | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Real-time 1s WIB clock tick
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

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
    const newOrder: OrderLog = {
      id: makeId(),
      service,
      timestamp,
      lat: freshCoords?.lat ?? null,
      lng: freshCoords?.lng ?? null,
    };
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
      ...createDefaultFinance(clock.dateKey),
      dailyTarget: prev.dailyTarget,
    }));
    showToast('Data order & keuangan hari ini direset');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors duration-200 dark:bg-zinc-950 dark:text-zinc-100">
      <TopCockpit
        clock={clock}
        rainMode={rainMode}
        homeMode={homeMode}
        isLogging={isLogging}
        onToggleRain={handleToggleRain}
        onToggleHome={handleToggleHome}
        onQuickLog={handleQuickLog}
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
            {activeTab === 'radar' && (
              <RadarSpotTab
                spots={filteredSpots}
                timePhase={clock.timePhase}
                datePhase={clock.datePhase}
                rainMode={rainMode}
                homeMode={homeMode}
                personalSpots={personalSpots}
                onAddPersonalSpot={handleAddPersonalSpot}
                onDeletePersonalSpot={handleDeletePersonalSpot}
                onNotify={showToast}
              />
            )}

            {activeTab === 'pola' && (
              <PolaRiwayatTab
                orders={orders}
                todayDateKey={clock.dateKey}
                onDeleteOrder={handleDeleteOrder}
              />
            )}

            {activeTab === 'dompet' && (
              <DompetBbmTab
                finance={finance}
                onUpdateFinance={handleUpdateFinance}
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

      <Toast toast={toast} />
      <BottomNav activeTab={activeTab} onSelectTab={setActiveTab} />
    </div>
  );
}
