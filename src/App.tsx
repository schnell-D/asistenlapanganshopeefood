import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BOGOR_CIOMAS_SPOTS } from './data/bogorSpots';
import type {
  AppSettings,
  ChatMessage,
  DailyFinance,
  DailyFinanceHistoryEntry,
  GeoCoords,
  ManualOnBidDayOverride,
  OnBidSession,
  OrderEvalMode,
  OrderLog,
  PersonalSpot,
  PopupEvaluationDecision,
  PopupEvaluationRecord,
  PopupExtractionData,
  RestoNote,
  RestoreMode,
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
  formatGeminiErrorDetails,
  parsePopupScreenshotWithGemini,
  parseScreenshotWithGemini,
  resolveGeminiModel,
} from './utils/geminiScreenshotService';
import {
  matchPopupEvaluationsWithImportedTrips,
  type PopupEvaluationComputed,
} from './utils/orderEvalLogic';
import {
  buildAppBackupPayload,
  mergeBackupData,
  parseAndSummarizeBackup,
  shouldShowBackupReminder,
  type ParsedBackupBundle,
} from './utils/backupLogic';
import {
  applyConfirmedCandidatesToTrips,
  evaluateCandidatesAgainstExisting,
  type ScreenshotDraftCandidate,
} from './utils/tripLogic';
import {
  evaluateSpotHotspots,
  getRealtimeHourContext,
} from './utils/radarHotspotLogic';
import { getLabelDisplayName } from './utils/labelConfig';
import {
  findActiveOnBidSession,
  isOnBidSessionOver12Hours,
  startOnBidSession,
  stopOnBidSession,
  stopOnBidSessionAtClockTime,
  upsertManualOnBidOverride,
} from './utils/targetAndOnBidLogic';
import {
  createDefaultFinance,
  getCurrentPositionPassive,
  getInitialChatMessages,
  getInitialFinance,
  getInitialFinanceHistory,
  getInitialLastBackupAt,
  getInitialManualOnBidOverrides,
  getInitialModes,
  getInitialOnBidSessions,
  getInitialOrders,
  getInitialPersonalSpots,
  getInitialPopupEvaluations,
  getInitialRestoNotes,
  getInitialSettings,
  saveChatMessages,
  saveDarkModePreference,
  saveLastBackupAt,
  saveManualOnBidOverrides,
  saveOnBidSessions,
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
import { StatistikTab } from './components/StatistikTab';
import { ChatAsistenTab } from './components/ChatAsistenTab';
import {
  ScreenshotConfirmModal,
  type ImportModalState,
} from './components/ScreenshotConfirmModal';
import {
  OrderEvalModal,
  type OrderEvalModalState,
} from './components/OrderEvalModal';
import { RestoreConfirmModal } from './components/RestoreConfirmModal';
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

  const [activeTab, setActiveTab] = useState<TabId>('beranda');
  const [isChangelogOpen, setIsChangelogOpen] = useState<boolean>(false);
  const [rainMode, setRainMode] = useState<boolean>(() => getInitialModes().rainMode);
  const [homeMode, setHomeMode] = useState<boolean>(() => getInitialModes().homeMode);

  const [settings, setSettings] = useState<AppSettings>(() => getInitialSettings());
  const [orders, setOrders] = useState<OrderLog[]>(() => getInitialOrders(getInitialSettings()));
  const [popupEvaluations, setPopupEvaluations] = useState<PopupEvaluationRecord[]>(() =>
    getInitialPopupEvaluations()
  );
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
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() =>
    getInitialChatMessages()
  );
  const [importModal, setImportModal] = useState<ImportModalState>({ status: 'closed' });
  const [orderEvalModal, setOrderEvalModal] = useState<OrderEvalModalState>({
    status: 'closed',
  });
  const [lastBackupAt, setLastBackupAt] = useState<number | null>(() =>
    getInitialLastBackupAt()
  );
  const [onBidSessions, setOnBidSessions] = useState<OnBidSession[]>(() =>
    getInitialOnBidSessions()
  );
  const [manualOnBidOverrides, setManualOnBidOverrides] = useState<
    ManualOnBidDayOverride[]
  >(() => getInitialManualOnBidOverrides());
  const [overdueStopSession, setOverdueStopSession] = useState<OnBidSession | null>(
    null
  );
  const dismissedOverdueIdRef = useRef<string | null>(null);
  const [pendingRestore, setPendingRestore] = useState<{
    bundle: ParsedBackupBundle;
    fileName: string;
  } | null>(null);
  const activeGeminiModel = useMemo(() => resolveGeminiModel(settings), [settings]);
  const structuredTrips = useMemo(
    () => migrateLegacyOrders(orders, settings).orders,
    [orders, settings]
  );

  const realtimeHour = useMemo(() => getRealtimeHourContext(now), [now]);
  const minuteBucketKey = `${clock.dateKey}-${realtimeHour.hour}-${realtimeHour.minute}`;
  const backupReminder = useMemo(
    () =>
      shouldShowBackupReminder({
        lastBackupAt,
        orders,
        popupEvaluations,
        nowMs: now.getTime(),
      }),
    [lastBackupAt, orders, popupEvaluations, minuteBucketKey]
  );
  const lastMinuteBucketRef = useRef<string>(minuteBucketKey);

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

  // Enforce unified dark theme class on <html>
  useEffect(() => {
    document.documentElement.classList.add('dark');
    saveDarkModePreference(true);
  }, []);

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
    saveToStorage('popupEvaluations', popupEvaluations);
  }, [popupEvaluations]);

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

  useEffect(() => {
    saveChatMessages(chatMessages);
  }, [chatMessages]);

  useEffect(() => {
    saveOnBidSessions(onBidSessions);
  }, [onBidSessions]);

  useEffect(() => {
    saveManualOnBidOverrides(manualOnBidOverrides);
  }, [manualOnBidOverrides]);

  useEffect(() => {
    const active = findActiveOnBidSession(onBidSessions);
    if (!active) {
      dismissedOverdueIdRef.current = null;
      return;
    }
    if (
      isOnBidSessionOver12Hours(active, now.getTime()) &&
      dismissedOverdueIdRef.current !== active.id &&
      !overdueStopSession
    ) {
      setOverdueStopSession(active);
    }
  }, [onBidSessions, minuteBucketKey, overdueStopSession]);

  const showToast = useCallback(
    (text: string, type: 'success' | 'error' = 'success') => {
      setToast({ id: Date.now(), text, type });
    },
    []
  );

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

  const handleStartOnBid = () => {
    const nowMs = Date.now();
    const active = findActiveOnBidSession(onBidSessions);
    if (active) {
      if (isOnBidSessionOver12Hours(active, nowMs)) {
        setOverdueStopSession(active);
      }
      return;
    }
    const newSession = startOnBidSession({
      id: makeId(),
      dateKey: clock.dateKey,
      nowMs,
    });
    setOnBidSessions((prev) => [newSession, ...prev]);
    showToast(`Sesi On-Bid dimulai (${clock.shortTime} WIB)`);
  };

  const handleStopOnBid = () => {
    const nowMs = Date.now();
    const active = findActiveOnBidSession(onBidSessions);
    if (!active) return;
    if (isOnBidSessionOver12Hours(active, nowMs)) {
      setOverdueStopSession(active);
      return;
    }
    setOnBidSessions((prev) =>
      prev.map((s) => (s.id === active.id ? stopOnBidSession(s, nowMs) : s))
    );
    showToast(`Sesi On-Bid dihentikan (${clock.shortTime} WIB)`);
  };

  const handleConfirmOverdueStop = (clockHHMM: string) => {
    if (!overdueStopSession) return;
    try {
      const stopped = stopOnBidSessionAtClockTime(overdueStopSession, clockHHMM);
      setOnBidSessions((prev) =>
        prev.map((s) => (s.id === stopped.id ? stopped : s))
      );
      setOverdueStopSession(null);
      showToast(`Sesi On-Bid ditutup pukul ${clockHHMM} WIB`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Format jam selesai tidak valid.',
        'error'
      );
    }
  };

  const handleSaveManualOnBidDay = (dateKey: string, hours: number | null) => {
    setManualOnBidOverrides((prev) =>
      upsertManualOnBidOverride(prev, dateKey, hours, Date.now())
    );
    showToast(
      hours === null
        ? `Jam on-bid manual tanggal ${dateKey} dihapus`
        : `Jam on-bid ${dateKey} disimpan (${hours.toFixed(1)} jam)`
    );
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
    const csvContent = generateCsvReport({
      orders,
      finance,
      popupEvaluations,
      settings,
    });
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
    const allFiles = Array.from(fileList);
    if (allFiles.length === 0) return;

    const selectedFiles = allFiles.slice(0, 6);
    if (allFiles.length > 6) {
      showToast('Maksimal 6 screenshot per impor; 6 gambar pertama akan diproses.');
    }

    const collectedCandidates: ScreenshotDraftCandidate[] = [];
    const errors: string[] = [];
    let suggestSettingsFromError = false;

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
          model: activeGeminiModel,
          todayDateKey: clock.dateKey,
        });
        collectedCandidates.push(...extracted);
      } catch (err) {
        const details = formatGeminiErrorDetails(err);
        if (details.suggestSettings) {
          suggestSettingsFromError = true;
        }
        errors.push(details.message);
      }
    }

    if (collectedCandidates.length === 0) {
      setImportModal({
        status: 'error',
        message:
          errors[0] ||
          'Tidak ada data order yang berhasil dibaca dari screenshot.',
        suggestSettings: suggestSettingsFromError,
      });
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

  const handleEvaluatePopupOrder = async (file: File) => {
    const startedAt =
      typeof performance !== 'undefined' ? performance.now() : Date.now();
    setOrderEvalModal({
      status: 'processing',
      fileName: file.name,
    });

    try {
      const resizedPayload = await compressScreenshotForGemini(file, {
        maxWidth: 700,
        quality: 0.75,
      });
      const result = await parsePopupScreenshotWithGemini({
        payload: resizedPayload,
        model: activeGeminiModel,
      });
      const totalElapsedMs = Math.max(
        result.durationMs,
        Math.round(
          (typeof performance !== 'undefined' ? performance.now() : Date.now()) -
            startedAt
        )
      );
      setOrderEvalModal({
        status: 'result',
        popup: result.popup,
        mode: 'baru',
        durationMs: totalElapsedMs,
      });
    } catch (err) {
      const details = formatGeminiErrorDetails(err);
      setOrderEvalModal({
        status: 'error',
        message: details.message,
        suggestSettings: details.suggestSettings,
      });
    }
  };

  const handleChangeOrderEvalMode = (mode: OrderEvalMode) => {
    setOrderEvalModal((prev) =>
      prev.status === 'result' ? { ...prev, mode } : prev
    );
  };

  const handleUpdateOrderEvalPopup = (nextPopup: PopupExtractionData) => {
    setOrderEvalModal((prev) =>
      prev.status === 'result' ? { ...prev, popup: nextPopup } : prev
    );
  };

  const handleDecidePopupOrder = (
    decision: PopupEvaluationDecision,
    computed: PopupEvaluationComputed
  ) => {
    const nowDate = new Date();
    const nowClock = getWibClockContext(nowDate);
    const record: PopupEvaluationRecord = {
      id: makeId(),
      tanggal: nowClock.dateKey,
      jam: nowClock.shortTime,
      timestamp: nowDate.getTime(),
      resto: computed.restoDisplay,
      restos: computed.restos,
      tarif: computed.tarif ?? 0,
      tip: computed.tip,
      label: computed.label,
      estimasiMenit: computed.estimasiMenit,
      rpPerJam: computed.rpPerJam,
      mode: computed.mode,
      keputusan: decision,
      cod: computed.cod,
      gabungan: computed.gabungan,
    };
    setPopupEvaluations((prev) => [record, ...prev]);
    setOrderEvalModal({ status: 'closed' });
    showToast(
      `Keputusan ${decision} disimpan (${getLabelDisplayName(computed.label)} · ${computed.estimasiMenit} mnt).`
    );
  };

  const handleSaveConfirmedImports = () => {
    if (importModal.status !== 'confirm') return;
    const currentTrips = migrateLegacyOrders(orders, settings).orders;
    const result = applyConfirmedCandidatesToTrips(
      importModal.candidates,
      currentTrips,
      settings
    );
    const matchRes = matchPopupEvaluationsWithImportedTrips(
      result.nextTrips,
      popupEvaluations
    );
    setOrders(result.nextTrips);
    if (matchRes.matchedCount > 0) {
      setPopupEvaluations(matchRes.evaluations);
    }
    setImportModal({ status: 'closed' });
    showToast(
      `Tersimpan: ${result.addedCount} trip baru${
        result.updatedCount > 0 ? `, ${result.updatedCount} Riwayat dilengkapi` : ''
      }${
        matchRes.matchedCount > 0
          ? `, ${matchRes.matchedCount} estimasi dicocokkan`
          : ''
      }${result.skippedCount > 0 ? ` (${result.skippedCount} dilewati)` : ''}.`
    );
  };

  const handleDownloadBackup = () => {
    const backupNow = new Date();
    const payload = buildAppBackupPayload({
      orders,
      popupEvaluations,
      settings,
      personalSpots,
      restoNotes,
      finance,
      financeHistory,
      modes: { rainMode, homeMode },
      onBidSessions,
      manualOnBidOverrides,
      exportedDateKey: clock.dateKey,
      now: backupNow,
    });
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `asisten-shopeefood-backup-${clock.dateKey}.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    const ts = backupNow.getTime();
    setLastBackupAt(ts);
    saveLastBackupAt(ts);
    showToast('Cadangan JSON berhasil diunduh.');
  };

  const handleSelectRestoreFile = async (file: File) => {
    try {
      const text = await file.text();
      const bundle = parseAndSummarizeBackup(text, settings);
      setPendingRestore({ bundle, fileName: file.name });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal membaca file cadangan JSON.';
      showToast(msg, 'error');
    }
  };

  const handleConfirmRestore = (mode: RestoreMode) => {
    if (!pendingRestore) return;
    const outcome = mergeBackupData({
      current: {
        orders,
        popupEvaluations,
        settings,
        personalSpots,
        restoNotes,
        finance,
        financeHistory,
        modes: { rainMode, homeMode },
        onBidSessions,
        manualOnBidOverrides,
      },
      incoming: pendingRestore.bundle,
      mode,
    });

    setOrders(outcome.nextOrders);
    setPopupEvaluations(outcome.nextEvaluations);
    setSettings(outcome.nextSettings);
    setPersonalSpots(outcome.nextPersonalSpots);
    setRestoNotes(outcome.nextRestoNotes);
    setFinanceHistory(outcome.nextFinanceHistory);
    setOnBidSessions(outcome.nextOnBidSessions);
    setManualOnBidOverrides(outcome.nextManualOnBidOverrides);

    if (mode === 'replace') {
      if (outcome.nextFinance) {
        setFinance({
          ...outcome.nextFinance,
          dailyTarget: outcome.nextSettings.dailyTarget,
        });
      } else {
        setFinance((prev) => ({
          ...prev,
          dailyTarget: outcome.nextSettings.dailyTarget,
        }));
      }
      if (outcome.nextModes) {
        setRainMode(Boolean(outcome.nextModes.rainMode));
        setHomeMode(Boolean(outcome.nextModes.homeMode));
      }
    }

    setPendingRestore(null);
    if (mode === 'replace') {
      showToast(
        `Semua data dipulihkan (${outcome.addedTrips} trip, ${outcome.addedEvals} penilaian).`
      );
    } else {
      showToast(
        `Digabungkan: +${outcome.addedTrips} trip & +${outcome.addedEvals} penilaian (${outcome.skippedDuplicateTrips} duplikat dilewati).`
      );
    }
  };

  return (
    <div className="min-h-screen bg-canvas text-ink">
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
                popupEvaluations={popupEvaluations}
                finance={finance}
                settings={settings}
                onBidSessions={onBidSessions}
                manualOnBidOverrides={manualOnBidOverrides}
                overdueStopSession={overdueStopSession}
                todayDateKey={clock.dateKey}
                currentHourWib={clock.hour}
                nowMs={now.getTime()}
                backupReminder={backupReminder}
                onNavigate={setActiveTab}
                onImportScreenshots={handleImportScreenshots}
                onEvaluatePopupOrder={handleEvaluatePopupOrder}
                onStartOnBid={handleStartOnBid}
                onStopOnBid={handleStopOnBid}
                onConfirmOverdueStop={handleConfirmOverdueStop}
                onDismissOverdueModal={() => {
                  if (overdueStopSession) {
                    dismissedOverdueIdRef.current = overdueStopSession.id;
                  }
                  setOverdueStopSession(null);
                }}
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
                popupEvaluations={popupEvaluations}
                settings={settings}
                onBidSessions={onBidSessions}
                manualOnBidOverrides={manualOnBidOverrides}
                todayDateKey={clock.dateKey}
                onSaveManualOnBidDay={handleSaveManualOnBidDay}
                onDeleteTrip={handleDeleteOrder}
                onBackHome={() => setActiveTab('beranda')}
              />
            )}

            {activeTab === 'statistik' && (
              <StatistikTab
                orders={orders}
                popupEvaluations={popupEvaluations}
                settings={settings}
                onBidSessions={onBidSessions}
                manualOnBidOverrides={manualOnBidOverrides}
                todayDateKey={clock.dateKey}
                onImportScreenshots={handleImportScreenshots}
                onBackHome={() => setActiveTab('beranda')}
              />
            )}

            {activeTab === 'chat' && (
              <ChatAsistenTab
                messages={chatMessages}
                orders={orders}
                popupEvaluations={popupEvaluations}
                finance={finance}
                settings={settings}
                onBidSessions={onBidSessions}
                manualOnBidOverrides={manualOnBidOverrides}
                hotspots={hotspotEvaluations}
                onSaveMessages={setChatMessages}
                onOpenSettings={() => setActiveTab('pengaturan')}
                onBackHome={() => setActiveTab('beranda')}
                onNotify={showToast}
              />
            )}

            {activeTab === 'pengaturan' && (
              <PengaturanTab
                settings={settings}
                lastBackupAt={lastBackupAt}
                onUpdateSettings={handleUpdateSettings}
                onDownloadBackup={handleDownloadBackup}
                onSelectRestoreFile={handleSelectRestoreFile}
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
      <OrderEvalModal
        state={orderEvalModal}
        trips={structuredTrips}
        settings={settings}
        onChangeMode={handleChangeOrderEvalMode}
        onUpdatePopup={handleUpdateOrderEvalPopup}
        onDecide={handleDecidePopupOrder}
        onCancel={() => setOrderEvalModal({ status: 'closed' })}
        onOpenSettings={() => {
          setOrderEvalModal({ status: 'closed' });
          setActiveTab('pengaturan');
        }}
      />
      <RestoreConfirmModal
        bundle={pendingRestore?.bundle ?? null}
        fileName={pendingRestore?.fileName ?? ''}
        onConfirm={handleConfirmRestore}
        onCancel={() => setPendingRestore(null)}
      />
      <Toast toast={toast} />
      <BottomNav activeTab={activeTab} onSelectTab={setActiveTab} />
    </div>
  );
}
