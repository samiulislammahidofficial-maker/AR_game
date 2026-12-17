import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { Eye, Settings, Volume2, VolumeX } from 'lucide-react';
import { auth, googleProvider } from './firebase';
import { tacticalAudio } from './game/audio';
import {
  advanceBlueZone,
  applyLootPickup,
  applyMedkitHeal,
  applyReload,
  applyWeaponShot,
  calculateArmorAbsorbedDamage,
  createInitialBlueZone,
  createInitialPlayerState,
  createSimulatedTargets,
  evaluateBlueZoneHazard,
  findMultiplayerHitTarget,
  generateLootDrops,
  sanitizePlayerName,
  WEAPON_SPECS,
} from './game/combat';
import {
  DEFAULT_SIM_COORDS,
  haversineDistanceMeters,
  normalizeAngleDegrees,
  offsetCoordinates,
  projectLootItems,
  shortestAngleDelta,
} from './game/geo';
import {
  broadcastKillFeedEvent,
  claimMultiplayerLoot,
  createMultiplayerRoom,
  declareRoomWinner,
  joinMultiplayerRoom,
  registerMultiplayerHit,
  startMultiplayerMatch,
  subscribeToRoom,
  syncHostZoneState,
  syncSelfPlayerState,
} from './game/multiplayer';
import { useCameraAndAI } from './hooks/useCameraAndAI';
import { ArLootOverlay } from './components/ArLootOverlay';
import { CompassBar } from './components/CompassBar';
import { GameOverModal } from './components/GameOverModal';
import { LobbyModal } from './components/LobbyModal';
import { PauseModal } from './components/PauseModal';
import { SimulatorBackdrop } from './components/SimulatorBackdrop';
import { SimulatorControls } from './components/SimulatorControls';
import { TacticalCrosshair } from './components/TacticalCrosshair';
import { TacticalMap } from './components/TacticalMap';
import { TitleScreen } from './components/TitleScreen';
import { WeaponHud } from './components/WeaponHud';
import type {
  BlueZoneState,
  Coordinates,
  GamePhase,
  KillFeedEntry,
  LootItem,
  MatchStats,
  MultiplayerRoom,
  PersonalBest,
  PlayerState,
  RemotePlayer,
  SimulatedTarget,
} from './types/game';

const BEST_STORAGE_KEY = 'dropzone_ar_personal_best_v1';

function loadPersonalBest(): PersonalBest {
  try {
    const raw = localStorage.getItem(BEST_STORAGE_KEY);
    if (!raw) return { bestEliminations: 0, bestDamage: 0, matchesPlayed: 0, victories: 0 };
    const parsed = JSON.parse(raw) as Partial<PersonalBest>;
    return {
      bestEliminations: Number(parsed.bestEliminations ?? 0),
      bestDamage: Number(parsed.bestDamage ?? 0),
      matchesPlayed: Number(parsed.matchesPlayed ?? 0),
      victories: Number(parsed.victories ?? 0),
    };
  } catch {
    return { bestEliminations: 0, bestDamage: 0, matchesPlayed: 0, victories: 0 };
  }
}

function savePersonalBest(next: PersonalBest): void {
  try {
    localStorage.setItem(BEST_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota issues
  }
}

function isAutostartEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('autostart') === '1';
}

export default function App() {
  const autostart = useMemo(() => isAutostartEnabled(), []);

  // Auth & Lobby state
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [playerName, setPlayerName] = useState('Vanguard');
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<'create' | 'join' | null>(null);
  const [startingMatch, setStartingMatch] = useState(false);

  // Core Game Phase & Mode
  const [phase, setPhase] = useState<GamePhase>(autostart ? 'playing' : 'title');
  const [simulatorMode, setSimulatorMode] = useState<boolean>(autostart);
  const [showDebugBoxes, setShowDebugBoxes] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(false);
  const [scoped, setScoped] = useState<boolean>(false);
  const [mapExpanded, setMapExpanded] = useState<boolean>(false);
  const [reloading, setReloading] = useState<boolean>(false);

  // Sensors & Location
  const [coords, setCoords] = useState<Coordinates>(DEFAULT_SIM_COORDS);
  const [headingDeg, setHeadingDeg] = useState<number>(10);
  const [compassPermissionState, setCompassPermissionState] = useState<
    'prompt' | 'granted' | 'denied' | 'unsupported'
  >('prompt');

  // Solo / Shared Match State
  const [player, setPlayer] = useState<PlayerState>(() => createInitialPlayerState());
  const [zone, setZone] = useState<BlueZoneState>(() => createInitialBlueZone(DEFAULT_SIM_COORDS));
  const [loot, setLoot] = useState<LootItem[]>(() => generateLootDrops(DEFAULT_SIM_COORDS, 8, 45));
  const [simulatedTargets, setSimulatedTargets] = useState<SimulatedTarget[]>(() =>
    createSimulatedTargets(),
  );
  const [killFeed, setKillFeed] = useState<KillFeedEntry[]>([]);
  const [matchStats, setMatchStats] = useState<MatchStats | null>(null);
  const [personalBest, setPersonalBest] = useState<PersonalBest>(() => loadPersonalBest());

  // Multiplayer Room State
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [roomData, setRoomData] = useState<MultiplayerRoom | null>(null);
  const [remotePlayers, setRemotePlayers] = useState<RemotePlayer[]>([]);

  // Feedback FX counters
  const [muzzleFlashId, setMuzzleFlashId] = useState(0);
  const [hitMarkerId, setHitMarkerId] = useState(0);
  const [hitIsElimination, setHitIsElimination] = useState(false);
  const [coverHitId, setCoverHitId] = useState(0);
  const [screenDamageFlash, setScreenDamageFlash] = useState(false);

  // Refs for timers & throttled sync
  const matchStartTimeRef = useRef<number>(Date.now());
  const lastShotAtRef = useRef<number>(0);
  const reloadTimerRef = useRef<number | null>(null);
  const lastZoneWarningSoundRef = useRef<number>(0);
  const lastSyncedTelemetryRef = useRef<number>(0);
  const lastHostZoneSyncRef = useRef<number>(0);
  const prevRemoteHpRef = useRef<number>(100);
  const latestCoordsRef = useRef(coords);
  const latestHeadingRef = useRef(headingDeg);
  const latestPlayerRef = useRef(player);
  const latestZoneRef = useRef(zone);

  latestCoordsRef.current = coords;
  latestHeadingRef.current = headingDeg;
  latestPlayerRef.current = player;
  latestZoneRef.current = zone;

  const isMultiplayer = Boolean(activeRoomCode);
  const isRoomHost = Boolean(roomData && user && roomData.hostId === user.uid);

  // Mirror phase to document.body.dataset.state per game shell contract
  useEffect(() => {
    const mapped = phase === 'lobby' ? 'title' : phase;
    document.body.dataset.state = mapped;
  }, [phase]);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthLoading(false);
      if (firebaseUser?.displayName) {
        setPlayerName((prev) =>
          prev === 'Vanguard' ? sanitizePlayerName(firebaseUser.displayName || 'Vanguard') : prev,
        );
      }
    });
    return unsub;
  }, []);

  // Single-camera + MediaPipe Tasks Vision ImageSegmenter (selfie_segmenter) hook
  const {
    videoRef,
    aiStatus,
    aiError,
    cameraStatus,
    personInCrosshair,
    debugMask,
    segmentCurrentFrame,
  } = useCameraAndAI({
    enabled: phase === 'playing',
    simulatorMode,
    autoDetectLive: phase === 'playing' && !mapExpanded,
    captureDebugMask: showDebugBoxes,
  });

  const pushLocalFeed = useCallback((text: string, kind: KillFeedEntry['kind']) => {
    const entry: KillFeedEntry = {
      id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text,
      kind,
      timestamp: Date.now(),
    };
    setKillFeed((prev) => [entry, ...prev].slice(0, 6));
  }, []);

  const recordMatchOutcome = useCallback(
    (outcome: 'victory' | 'defeat', causeOfEnd: string, snapshotPlayer?: PlayerState) => {
      const p = snapshotPlayer ?? latestPlayerRef.current;
      const survivalSeconds = Math.max(1, (Date.now() - matchStartTimeRef.current) / 1000);
      const stats: MatchStats = {
        outcome,
        eliminations: p.eliminations,
        hits: p.hits,
        shotsFired: p.shotsFired,
        damageDealt: p.damageDealt,
        lootCollected: p.lootCollected,
        survivalSeconds,
        causeOfEnd,
      };
      setMatchStats(stats);
      setPhase('gameover');
      setMapExpanded(false);

      setPersonalBest((prev) => {
        const next: PersonalBest = {
          bestEliminations: Math.max(prev.bestEliminations, stats.eliminations),
          bestDamage: Math.max(prev.bestDamage, stats.damageDealt),
          matchesPlayed: prev.matchesPlayed + 1,
          victories: prev.victories + (outcome === 'victory' ? 1 : 0),
        };
        savePersonalBest(next);
        return next;
      });
    },
    [],
  );

  // Real-time Geolocation tracking when NOT in Simulator Mode
  useEffect(() => {
    if (simulatorMode || !navigator.geolocation) return;

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
      },
      () => {
        // Keep current coordinates if GPS permission is denied or unavailable
      },
      {
        enableHighAccuracy: true,
        maximumAge: 1500,
        timeout: 10000,
      },
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [simulatorMode]);

  // Real-time DeviceOrientation compass heading when NOT in Simulator Mode
  useEffect(() => {
    if (simulatorMode) return;

    const handleOrientation = (event: DeviceOrientationEvent) => {
      const iosHeading = (event as DeviceOrientationEvent & { webkitCompassHeading?: number })
        .webkitCompassHeading;
      if (typeof iosHeading === 'number' && Number.isFinite(iosHeading)) {
        setHeadingDeg(normalizeAngleDegrees(iosHeading));
      } else if (typeof event.alpha === 'number' && Number.isFinite(event.alpha)) {
        setHeadingDeg(normalizeAngleDegrees(360 - event.alpha));
      }
    };

    window.addEventListener('deviceorientation', handleOrientation, true);
    return () => {
      window.removeEventListener('deviceorientation', handleOrientation, true);
    };
  }, [simulatorMode]);

  const handleRequestCompassPermission = useCallback(async () => {
    const DeviceOrientation = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (!DeviceOrientation) {
      setCompassPermissionState('unsupported');
      return;
    }
    if (typeof DeviceOrientation.requestPermission === 'function') {
      try {
        const res = await DeviceOrientation.requestPermission();
        setCompassPermissionState(res === 'granted' ? 'granted' : 'denied');
      } catch {
        setCompassPermissionState('denied');
      }
    } else {
      setCompassPermissionState('granted');
    }
  }, []);

  // Auth helpers
  const ensureSignedIn = useCallback(async (): Promise<User | null> => {
    if (auth.currentUser) return auth.currentUser;
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      return cred.user;
    } catch (err) {
      setLobbyError(
        err instanceof Error ? err.message : 'Google Sign-In was cancelled or blocked.',
      );
      return null;
    }
  }, []);

  const handleSignIn = useCallback(() => {
    setLobbyError(null);
    void ensureSignedIn();
  }, [ensureSignedIn]);

  const handleSignOut = useCallback(() => {
    setActiveRoomCode(null);
    setRoomData(null);
    setRemotePlayers([]);
    void signOut(auth);
  }, []);

  // Multiplayer Room Subscription
  useEffect(() => {
    if (!activeRoomCode || !user) return;

    const unsub = subscribeToRoom(
      activeRoomCode,
      (room) => {
        setRoomData(room);
        // Sync Blue Zone from Firestore room (non-host follows room; host initializes from it)
        setZone((prev) => ({
          ...prev,
          center: { lat: room.zoneCenterLat, lng: room.zoneCenterLng },
          radiusMeters: room.zoneRadius,
          phase: room.zonePhase,
          secondsUntilNextShrink: room.secondsUntilNextShrink,
        }));

        if (room.status === 'playing') {
          setPhase((curr) => {
            if (curr === 'lobby') {
              matchStartTimeRef.current = Date.now();
              return 'playing';
            }
            return curr;
          });
        } else if (room.status === 'finished') {
          setPhase((curr) => {
            if (curr === 'playing' || curr === 'paused') {
              const weWon = room.winnerId === user.uid;
              recordMatchOutcome(
                weWon ? 'victory' : 'defeat',
                weWon
                  ? 'You are the last survivor standing!'
                  : `${room.winnerName || 'Another player'} won the match.`,
              );
            }
            return curr;
          });
        }
      },
      (players) => {
        setRemotePlayers(players);
        const aliveCount = players.filter((p) => p.isAlive).length;
        setPlayer((prev) => ({ ...prev, aliveCount: Math.max(1, aliveCount) }));

        // Reconcile damage dealt to US by opponents in Firestore
        const selfDoc = players.find((p) => p.uid === user.uid);
        if (selfDoc) {
          if (selfDoc.hp < prevRemoteHpRef.current) {
            setScreenDamageFlash(true);
            window.setTimeout(() => setScreenDamageFlash(false), 260);
          }
          prevRemoteHpRef.current = selfDoc.hp;

          setPlayer((prev) => {
            // Only apply lower HP/armor from remote hit registration so local heals aren't clobbered before sync
            const nextHp = Math.min(prev.hp, selfDoc.hp);
            const nextArmor = Math.min(prev.armor, selfDoc.armor);
            if (nextHp === prev.hp && nextArmor === prev.armor) return prev;
            return { ...prev, hp: nextHp, armor: nextArmor };
          });

          if (!selfDoc.isAlive || selfDoc.hp <= 0) {
            setPhase((curr) => {
              if (curr === 'playing') {
                recordMatchOutcome('defeat', 'You were eliminated by an opponent.');
              }
              return curr;
            });
          }
        }
      },
      (syncedLoot) => {
        setLoot(syncedLoot);
      },
      (syncedEvents) => {
        setKillFeed(syncedEvents.slice(0, 6));
      },
      (err) => {
        setLobbyError(err.message);
      },
    );

    return unsub;
  }, [activeRoomCode, user, recordMatchOutcome]);

  // Multiplayer Winner Check (last survivor when >= 2 players joined)
  useEffect(() => {
    if (!isMultiplayer || !activeRoomCode || !roomData || roomData.status !== 'playing' || !user) {
      return;
    }
    if (remotePlayers.length < 2) return;

    const survivors = remotePlayers.filter((p) => p.isAlive && p.hp > 0);
    if (survivors.length === 1) {
      const winner = survivors[0];
      if (winner.uid === user.uid || isRoomHost) {
        void declareRoomWinner(activeRoomCode, winner.uid, winner.name).catch(() => {});
      }
    }
  }, [isMultiplayer, activeRoomCode, roomData, remotePlayers, user, isRoomHost]);

  // Throttled self telemetry sync to Firestore (>= 1s cadence)
  const syncMyTelemetryNow = useCallback(
    (override?: Partial<{ hp: number; armor: number; weapon: PlayerState['weapons'][number]['id']; isAlive: boolean; eliminations: number }>) => {
      if (!activeRoomCode || !user) return;
      const p = latestPlayerRef.current;
      const activeWeapon = p.weapons[p.activeWeaponIndex]?.id ?? 'pistol';
      const hp = override?.hp ?? p.hp;
      const armor = override?.armor ?? p.armor;
      const weapon = override?.weapon ?? activeWeapon;
      const isAlive = override?.isAlive ?? hp > 0;
      const eliminations = override?.eliminations ?? p.eliminations;

      lastSyncedTelemetryRef.current = Date.now();
      void syncSelfPlayerState(activeRoomCode, {
        lat: latestCoordsRef.current.lat,
        lng: latestCoordsRef.current.lng,
        heading: latestHeadingRef.current,
        hp,
        armor,
        weapon,
        isAlive,
        eliminations,
      }).catch(() => {});
    },
    [activeRoomCode, user],
  );

  useEffect(() => {
    if (!activeRoomCode || !user || phase !== 'playing') return;
    const id = window.setInterval(() => {
      if (Date.now() - lastSyncedTelemetryRef.current >= 1200) {
        syncMyTelemetryNow();
      }
    }, 1300);
    return () => window.clearInterval(id);
  }, [activeRoomCode, user, phase, syncMyTelemetryNow]);

  // Lobby Actions
  const handleCreateMatch = useCallback(async () => {
    setLobbyError(null);
    setBusyAction('create');
    try {
      const signedInUser = await ensureSignedIn();
      if (!signedInUser) return;
      const freshPlayer = createInitialPlayerState();
      setPlayer(freshPlayer);
      prevRemoteHpRef.current = 100;
      const res = await createMultiplayerRoom(
        playerName || signedInUser.displayName || 'Commander',
        latestCoordsRef.current,
        latestHeadingRef.current,
      );
      setActiveRoomCode(res.roomCode);
      setZone(res.zone);
      setLoot(res.loot);
      setKillFeed([]);
      setPhase('lobby');
    } catch (err) {
      setLobbyError(err instanceof Error ? err.message : 'Failed to create room.');
    } finally {
      setBusyAction(null);
    }
  }, [ensureSignedIn, playerName]);

  const handleJoinMatch = useCallback(
    async (roomCode: string) => {
      setLobbyError(null);
      setBusyAction('join');
      try {
        const signedInUser = await ensureSignedIn();
        if (!signedInUser) return;
        const freshPlayer = createInitialPlayerState();
        setPlayer(freshPlayer);
        prevRemoteHpRef.current = 100;
        const res = await joinMultiplayerRoom(
          roomCode,
          playerName || signedInUser.displayName || 'Operator',
          latestCoordsRef.current,
          latestHeadingRef.current,
        );
        setActiveRoomCode(res.roomCode);
        setRoomData(res.room);
        setKillFeed([]);
        setPhase(res.room.status === 'playing' ? 'playing' : 'lobby');
      } catch (err) {
        setLobbyError(err instanceof Error ? err.message : 'Failed to join room.');
      } finally {
        setBusyAction(null);
      }
    },
    [ensureSignedIn, playerName],
  );

  const handleHostStartMatch = useCallback(async () => {
    if (!activeRoomCode) return;
    setStartingMatch(true);
    try {
      matchStartTimeRef.current = Date.now();
      await startMultiplayerMatch(activeRoomCode, latestZoneRef.current);
      await broadcastKillFeedEvent(activeRoomCode, {
        text: `Match ${activeRoomCode} deployed · Safe Zone 60m`,
        kind: 'system',
      });
      setPhase('playing');
    } catch (err) {
      setLobbyError(err instanceof Error ? err.message : 'Unable to start match.');
    } finally {
      setStartingMatch(false);
    }
  }, [activeRoomCode]);

  const handleStartSoloPractice = useCallback(() => {
    setLobbyError(null);
    setActiveRoomCode(null);
    setRoomData(null);
    setRemotePlayers([]);
    const startOrigin = latestCoordsRef.current;
    setPlayer(createInitialPlayerState());
    setZone(createInitialBlueZone(startOrigin));
    setLoot(generateLootDrops(startOrigin, 8, 45));
    setSimulatedTargets(createSimulatedTargets());
    setKillFeed([
      {
        id: `start-${Date.now()}`,
        text: 'Dropzone live · 8 AR loot crates deployed within 45m',
        kind: 'system',
        timestamp: Date.now(),
      },
    ]);
    setMatchStats(null);
    setScoped(false);
    setMapExpanded(false);
    matchStartTimeRef.current = Date.now();
    setPhase('playing');
  }, []);

  const handleExitToTitle = useCallback(() => {
    setActiveRoomCode(null);
    setRoomData(null);
    setRemotePlayers([]);
    setMapExpanded(false);
    setScoped(false);
    setReloading(false);
    setPhase('title');
  }, []);

  // Blue Zone Countdown + Hazard Tick (every 500ms while playing)
  useEffect(() => {
    if (phase !== 'playing') return;

    const tickMs = 500;
    const dtSec = tickMs / 1000;

    const id = window.setInterval(() => {
      // Advance zone timer locally; in multiplayer only Host writes shrunk state to Firestore
      setZone((prev) => {
        const { nextZone, shrunk } = advanceBlueZone(prev, dtSec);
        if (shrunk) {
          tacticalAudio.playZoneWarning();
          const msg =
            nextZone.radiusMeters > 0
              ? `Blue Zone shrunk to ${Math.round(nextZone.radiusMeters)}m (Phase ${nextZone.phase})`
              : 'Final Blue Zone collapse! Move to center!';
          if (activeRoomCode && isRoomHost) {
            void syncHostZoneState(activeRoomCode, nextZone).catch(() => {});
            void broadcastKillFeedEvent(activeRoomCode, { text: msg, kind: 'zone' }).catch(() => {});
          } else if (!activeRoomCode) {
            pushLocalFeed(msg, 'zone');
          }
        } else if (
          activeRoomCode &&
          isRoomHost &&
          Date.now() - lastHostZoneSyncRef.current >= 5000
        ) {
          lastHostZoneSyncRef.current = Date.now();
          void syncHostZoneState(activeRoomCode, nextZone).catch(() => {});
        }
        return nextZone;
      });

      // Gently drift simulated targets in Solo mode so practice feels alive
      if (!activeRoomCode) {
        setSimulatedTargets((prev) =>
          prev.map((t) =>
            t.eliminated
              ? t
              : {
                  ...t,
                  bearingDeg: normalizeAngleDegrees(t.bearingDeg + t.driftDir * 0.45),
                },
          ),
        );
      }

      // Check Blue Zone HP drain (3 HP/sec outside safe radius)
      const currentZone = latestZoneRef.current;
      const currentCoords = latestCoordsRef.current;
      const currentPlayer = latestPlayerRef.current;
      const hazard = evaluateBlueZoneHazard(currentCoords, currentZone, currentPlayer.hp, dtSec);

      if (hazard.isOutsideZone) {
        if (Date.now() - lastZoneWarningSoundRef.current >= 2400) {
          lastZoneWarningSoundRef.current = Date.now();
          tacticalAudio.playZoneWarning();
        }
        const nextPlayer = { ...currentPlayer, hp: hazard.nextHp };
        setPlayer(nextPlayer);

        if (hazard.nextHp <= 0) {
          if (activeRoomCode) {
            syncMyTelemetryNow({ hp: 0, isAlive: false });
            void broadcastKillFeedEvent(activeRoomCode, {
              text: `${playerName} was eliminated by the Blue Zone`,
              kind: 'zone',
            }).catch(() => {});
          }
          recordMatchOutcome('defeat', 'Eliminated by the shrinking Blue Zone.', nextPlayer);
        }
      }
    }, tickMs);

    return () => window.clearInterval(id);
  }, [
    phase,
    activeRoomCode,
    isRoomHost,
    playerName,
    pushLocalFeed,
    recordMatchOutcome,
    syncMyTelemetryNow,
  ]);

  // Derived AR loot projection & zone status
  const projectedLoot = useMemo(
    () => projectLootItems(coords, headingDeg, loot, 30),
    [coords, headingDeg, loot],
  );

  const distanceFromZoneCenter = useMemo(
    () => haversineDistanceMeters(coords, zone.center),
    [coords, zone.center],
  );
  const isOutsideZone = distanceFromZoneCenter > zone.radiusMeters;
  const distanceFromZoneEdge = Math.max(0, distanceFromZoneCenter - zone.radiusMeters);

  // Check if a simulated target (or multiplayer opponent in simulator fallback) is aligned in crosshair
  const alignedSimulatedTarget = useMemo(() => {
    if (cameraStatus === 'active') return null;
    if (isMultiplayer) {
      return findMultiplayerHitTarget(
        user?.uid || '',
        coords,
        headingDeg,
        remotePlayers,
        10,
        50,
      );
    }
    const candidate = simulatedTargets
      .filter((t) => !t.eliminated)
      .find((t) => Math.abs(shortestAngleDelta(headingDeg, t.bearingDeg)) <= 8);
    return candidate ?? null;
  }, [cameraStatus, isMultiplayer, user?.uid, coords, headingDeg, remotePlayers, simulatedTargets]);

  const crosshairLocked = personInCrosshair || Boolean(alignedSimulatedTarget);

  // Fire Handler (AI COCO-SSD + Multiplayer ±15° / 50m Hit Registration + Solo Practice)
  const handleFire = useCallback(async () => {
    if (phase !== 'playing' || reloading || mapExpanded) return;

    const currentPlayer = latestPlayerRef.current;
    const activeWeapon = currentPlayer.weapons[currentPlayer.activeWeaponIndex];
    if (!activeWeapon) return;
    const spec = WEAPON_SPECS[activeWeapon.id];

    const now = Date.now();
    if (now - lastShotAtRef.current < spec.fireRateMs) return;
    lastShotAtRef.current = now;

    if (activeWeapon.ammoInMag <= 0) {
      tacticalAudio.playEmptyClick();
      return;
    }

    tacticalAudio.playGunshot(activeWeapon.id);
    setMuzzleFlashId((n) => n + 1);

    // Run MediaPipe selfie_segmenter on the live video frame and verify exact center pixel + 5x5 radius
    let aiConfirmedPerson = false;
    if (cameraStatus === 'active') {
      const seg = segmentCurrentFrame();
      aiConfirmedPerson = seg.result.hit;
    }

    // In Multiplayer: confirm person mask via MediaPipe (or simulator target lock when testing indoors without webcam)
    if (isMultiplayer && activeRoomCode && user) {
      const targetMatch = findMultiplayerHitTarget(
        user.uid,
        latestCoordsRef.current,
        latestHeadingRef.current,
        remotePlayers,
        15,
        50,
      );

      const simulatorTargetConfirmed =
        cameraStatus !== 'active' && simulatorMode && Boolean(targetMatch);
      const hitConfirmed = Boolean(targetMatch) && (aiConfirmedPerson || simulatorTargetConfirmed);

      const shot = applyWeaponShot(currentPlayer, hitConfirmed);
      setPlayer(shot.nextState);

      if (hitConfirmed && targetMatch) {
        const opponent = targetMatch.player;
        const dmg = calculateArmorAbsorbedDamage(opponent.hp, opponent.armor, spec.damage);

        setHitIsElimination(dmg.eliminated);
        setHitMarkerId((n) => n + 1);
        tacticalAudio.playHitMarker(dmg.eliminated);

        // Deduct armor + HP in Firestore
        void registerMultiplayerHit(
          activeRoomCode,
          opponent.uid,
          dmg.nextHp,
          dmg.nextArmor,
          !dmg.eliminated,
        ).catch(() => {});

        if (dmg.eliminated) {
          const nextElims = shot.nextState.eliminations;
          syncMyTelemetryNow({ eliminations: nextElims });
          void broadcastKillFeedEvent(activeRoomCode, {
            text: `${playerName} eliminated ${opponent.name} [${spec.name}]`,
            kind: 'elimination',
            targetId: opponent.uid,
            weapon: spec.name,
          }).catch(() => {});
        } else {
          pushLocalFeed(
            `Hit ${opponent.name} -${dmg.hpDamage} HP (${dmg.armorAbsorbed} armor) · ${Math.round(targetMatch.distanceMeters)}m`,
            'hit',
          );
        }
      } else {
        // Crosshair center pixel hit wall / sofa / cover instead of a person mask -> COVER HIT spark
        setCoverHitId((n) => n + 1);
        tacticalAudio.playCoverHit();
      }
      return;
    }

    // Solo / Indoor Practice mode
    const simTarget =
      cameraStatus !== 'active'
        ? simulatedTargets
            .filter((t) => !t.eliminated)
            .find((t) => Math.abs(shortestAngleDelta(latestHeadingRef.current, t.bearingDeg)) <= 7)
        : undefined;

    const hitConfirmed = aiConfirmedPerson || Boolean(simTarget);
    const shot = applyWeaponShot(currentPlayer, hitConfirmed);
    setPlayer(shot.nextState);

    if (hitConfirmed) {
      let eliminatedNow = shot.eliminated;
      if (simTarget) {
        const remaining = simTarget.hp - spec.damage;
        eliminatedNow = remaining <= 0;
        setSimulatedTargets((prev) =>
          prev.map((t) => {
            if (t.id !== simTarget.id) return t;
            if (remaining <= 0) {
              return { ...t, hp: 0, eliminated: true };
            }
            return { ...t, hp: remaining };
          }),
        );
      }

      setHitIsElimination(eliminatedNow);
      setHitMarkerId((n) => n + 1);
      tacticalAudio.playHitMarker(eliminatedNow);

      if (eliminatedNow) {
        const label = simTarget ? simTarget.name : 'Hostile Target';
        pushLocalFeed(`${playerName} eliminated ${label} [${spec.name}]`, 'elimination');
        if (shot.nextState.aliveCount <= 1) {
          recordMatchOutcome(
            'victory',
            'All hostiles eliminated — last survivor standing!',
            shot.nextState,
          );
        }
      } else {
        const label = simTarget ? simTarget.name : 'Person Target';
        pushLocalFeed(`Hit ${label} -${spec.damage} HP [${spec.name}]`, 'hit');
      }
    } else {
      // Missed person mask (hit wall, sofa, or cover) -> brief "COVER HIT" spark on crosshair
      setCoverHitId((n) => n + 1);
      tacticalAudio.playCoverHit();
    }
  }, [
    phase,
    reloading,
    mapExpanded,
    cameraStatus,
    segmentCurrentFrame,
    isMultiplayer,
    activeRoomCode,
    user,
    remotePlayers,
    simulatorMode,
    playerName,
    simulatedTargets,
    pushLocalFeed,
    syncMyTelemetryNow,
    recordMatchOutcome,
  ]);

  // Reload Handler
  const handleReload = useCallback(() => {
    if (phase !== 'playing' || reloading) return;
    const currentPlayer = latestPlayerRef.current;
    const activeWeapon = currentPlayer.weapons[currentPlayer.activeWeaponIndex];
    if (!activeWeapon) return;
    const spec = WEAPON_SPECS[activeWeapon.id];
    if (activeWeapon.ammoInMag >= spec.magSize || activeWeapon.reserveAmmo <= 0) return;

    setReloading(true);
    tacticalAudio.playReload();

    if (reloadTimerRef.current) window.clearTimeout(reloadTimerRef.current);
    reloadTimerRef.current = window.setTimeout(() => {
      setPlayer((prev) => applyReload(prev).nextState);
      setReloading(false);
    }, Math.min(spec.reloadMs, 950));
  }, [phase, reloading]);

  useEffect(() => {
    return () => {
      if (reloadTimerRef.current) window.clearTimeout(reloadTimerRef.current);
    };
  }, []);

  // Weapon Quick-Swap
  const handleSelectWeapon = useCallback(
    (index: number) => {
      setReloading(false);
      setPlayer((prev) => {
        if (index < 0 || index >= prev.weapons.length) return prev;
        const nextWeapon = prev.weapons[index];
        if (activeRoomCode) {
          syncMyTelemetryNow({ weapon: nextWeapon.id });
        }
        return { ...prev, activeWeaponIndex: index };
      });
    },
    [activeRoomCode, syncMyTelemetryNow],
  );

  // Medkit Heal
  const handleUseMedkit = useCallback(() => {
    const res = applyMedkitHeal(latestPlayerRef.current);
    if (!res.healed) return;
    tacticalAudio.playHeal();
    setPlayer(res.nextState);
    pushLocalFeed(`Used Medkit (+${res.amount} HP)`, 'loot');
    if (activeRoomCode) {
      syncMyTelemetryNow({ hp: res.nextState.hp });
    }
  }, [activeRoomCode, pushLocalFeed, syncMyTelemetryNow]);

  // Loot Pickup (Marks taken: true in Firestore for multiplayer rooms)
  const handlePickUpLoot = useCallback(
    async (lootId: string) => {
      const target = loot.find((item) => item.id === lootId && !item.collected);
      if (!target) return;

      if (activeRoomCode) {
        const claimed = await claimMultiplayerLoot(activeRoomCode, lootId);
        if (!claimed) {
          pushLocalFeed(`${target.name} was already claimed by another player`, 'system');
          return;
        }
      } else {
        setLoot((prev) =>
          prev.map((item) => (item.id === lootId ? { ...item, collected: true } : item)),
        );
      }

      tacticalAudio.playLootPickup(target.rarity);
      const { nextState, message } = applyLootPickup(latestPlayerRef.current, target);
      setPlayer(nextState);
      pushLocalFeed(message, 'loot');

      if (activeRoomCode) {
        const activeWeapon = nextState.weapons[nextState.activeWeaponIndex]?.id ?? 'pistol';
        syncMyTelemetryNow({
          armor: nextState.armor,
          weapon: activeWeapon,
        });
      }
    },
    [loot, activeRoomCode, pushLocalFeed, syncMyTelemetryNow],
  );

  // Simulator GPS movement (3.5m per step along bearing)
  const handleSimulatorStep = useCallback((bearingDeg: number) => {
    setCoords((prev) => offsetCoordinates(prev, 3.5, bearingDeg));
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      tacticalAudio.setMuted(next);
      return next;
    });
  }, []);

  // Keyboard shortcuts (WASD in Simulator Mode, Space Fire, R Reload, Z Scope, M Map, 1-4 Weapons, Esc/P Pause)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Do not hijack typing inside inputs
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (phase === 'title') {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleStartSoloPractice();
        }
        return;
      }

      if (e.key === 'Escape' || e.key.toLowerCase() === 'p') {
        if (mapExpanded) {
          setMapExpanded(false);
          return;
        }
        if (phase === 'playing') setPhase('paused');
        else if (phase === 'paused') setPhase('playing');
        return;
      }

      if (phase !== 'playing') return;

      const key = e.key.toLowerCase();
      if (key === ' ') {
        e.preventDefault();
        void handleFire();
      } else if (key === 'r') {
        handleReload();
      } else if (key === 'z') {
        setScoped((s) => !s);
      } else if (key === 'm') {
        setMapExpanded((m) => !m);
      } else if (key === 'h') {
        handleUseMedkit();
      } else if (key === '1' || key === '2' || key === '3' || key === '4') {
        handleSelectWeapon(Number(key) - 1);
      } else if (simulatorMode) {
        if (key === 'w' || e.key === 'ArrowUp') {
          e.preventDefault();
          handleSimulatorStep(0);
        } else if (key === 's' || e.key === 'ArrowDown') {
          e.preventDefault();
          handleSimulatorStep(180);
        } else if (key === 'a' || e.key === 'ArrowLeft') {
          e.preventDefault();
          handleSimulatorStep(270);
        } else if (key === 'd' || e.key === 'ArrowRight') {
          e.preventDefault();
          handleSimulatorStep(90);
        } else if (key === 'q') {
          setHeadingDeg((h) => normalizeAngleDegrees(h - 8));
        } else if (key === 'e') {
          setHeadingDeg((h) => normalizeAngleDegrees(h + 8));
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    phase,
    mapExpanded,
    simulatorMode,
    handleStartSoloPractice,
    handleFire,
    handleReload,
    handleUseMedkit,
    handleSelectWeapon,
    handleSimulatorStep,
  ]);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0B0D0F] text-[#F8FAFC]">
      {/* Title / Multiplayer Room Select Screen */}
      {phase === 'title' && (
        <TitleScreen
          aiStatus={aiStatus}
          aiError={aiError}
          simulatorMode={simulatorMode}
          onToggleSimulatorMode={() => setSimulatorMode((s) => !s)}
          compassPermissionState={compassPermissionState}
          onRequestCompassPermission={() => void handleRequestCompassPermission()}
          userDisplayName={user?.displayName ?? null}
          userEmail={user?.email ?? null}
          authLoading={authLoading}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          playerName={playerName}
          onPlayerNameChange={setPlayerName}
          onCreateMatch={handleCreateMatch}
          onJoinMatch={handleJoinMatch}
          onStartSoloPractice={handleStartSoloPractice}
          lobbyError={lobbyError}
          busyAction={busyAction}
          personalBest={personalBest}
        />
      )}

      {/* Pre-Match Multiplayer Lobby */}
      {phase === 'lobby' && roomData && (
        <LobbyModal
          room={roomData}
          players={remotePlayers}
          selfUid={user?.uid ?? null}
          lootCount={loot.length}
          starting={startingMatch}
          onStartMatch={() => void handleHostStartMatch()}
          onLeaveRoom={handleExitToTitle}
        />
      )}

      {/* Active Gameplay Viewport + Tactical HUD */}
      {(phase === 'playing' || phase === 'paused' || phase === 'gameover') && (
        <>
          {/* Single-Camera Full-Screen Background Rear Video Feed */}
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className={`fixed inset-0 w-full h-full object-cover z-0 transition-transform duration-150 ${
              cameraStatus === 'active' ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
            style={{
              transform: scoped ? 'scale(2)' : 'scale(1)',
              transformOrigin: 'center center',
            }}
          />

          {/* Tactical Simulator Horizon & Targets when camera isn't active */}
          {cameraStatus !== 'active' && (
            <SimulatorBackdrop
              headingDeg={headingDeg}
              scoped={scoped}
              playerCoords={coords}
              remotePlayers={remotePlayers}
              selfUid={user?.uid ?? null}
              simulatedTargets={simulatedTargets}
              isMultiplayer={isMultiplayer}
              showDebugBoxes={showDebugBoxes}
            />
          )}

          {/* Shrinking Blue Zone Edge Vignette Pulse */}
          {isOutsideZone && (
            <div
              data-testid="blue-zone-vignette"
              aria-hidden="true"
              className="pointer-events-none fixed inset-0 z-10 animate-zone-vignette"
              style={{
                boxShadow: 'inset 0 0 85px 28px rgba(14, 165, 233, 0.72)',
              }}
            />
          )}

          {/* Incoming Damage Red Flash */}
          {screenDamageFlash && (
            <div
              aria-hidden="true"
              className="pointer-events-none fixed inset-0 z-10"
              style={{
                boxShadow: 'inset 0 0 90px 30px rgba(239, 68, 68, 0.7)',
              }}
            />
          )}

          {/* Top Left: Compact Controls + Room Code + Live Kill Feed */}
          <div className="pointer-events-none fixed top-[74px] sm:top-2 left-2 z-30 flex flex-col gap-1.5 max-w-[60vw] sm:max-w-[270px]">
            <div className="pointer-events-auto flex items-center gap-1.5">
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setPhase('paused');
                }}
                aria-label="Open settings and pause menu"
                className="min-w-[40px] min-h-[40px] bg-black/70 hover:bg-black/90 text-white border border-white/25 rounded-sm flex items-center justify-center cursor-pointer"
              >
                <Settings className="w-4 h-4" />
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  handleToggleMute();
                }}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                className="min-w-[40px] min-h-[40px] bg-black/70 hover:bg-black/90 text-white border border-white/25 rounded-sm flex items-center justify-center cursor-pointer"
              >
                {muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setShowDebugBoxes((d) => !d);
                }}
                aria-label="Toggle AI Debug Boxes"
                aria-pressed={showDebugBoxes}
                className={`min-w-[40px] min-h-[40px] px-2 border rounded-sm flex items-center justify-center gap-1 text-[10px] font-mono-num font-bold cursor-pointer ${
                  showDebugBoxes
                    ? 'bg-emerald-600/85 text-white border-emerald-300'
                    : 'bg-black/70 text-slate-300 border-white/25 hover:bg-black/90'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">AI</span>
              </button>

              {activeRoomCode && (
                <div className="px-2 py-1.5 bg-black/75 border border-amber-400/50 rounded-sm font-mono-num text-[11px] font-bold text-amber-300">
                  {activeRoomCode}
                </div>
              )}
            </div>

            {/* Live Kill Feed */}
            {killFeed.length > 0 && (
              <div
                aria-live="polite"
                data-testid="kill-feed"
                className="flex flex-col gap-1 mt-0.5"
              >
                {killFeed.slice(0, 4).map((entry) => (
                  <div
                    key={entry.id}
                    className={`px-2 py-1 rounded-xs bg-black/65 border-l-2 text-[11px] leading-snug hud-text-shadow truncate ${
                      entry.kind === 'elimination'
                        ? 'border-amber-400 text-amber-200 font-semibold'
                        : entry.kind === 'hit'
                          ? 'border-red-400 text-red-200'
                          : entry.kind === 'zone'
                            ? 'border-sky-400 text-sky-200'
                            : entry.kind === 'loot'
                              ? 'border-emerald-400 text-emerald-200'
                              : 'border-slate-400 text-slate-200'
                    }`}
                  >
                    {entry.text}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Top Center: Live Compass + Alive + Zone Timer */}
          <CompassBar
            headingDeg={headingDeg}
            aliveCount={player.aliveCount}
            zoneSecondsLeft={zone.secondsUntilNextShrink}
            zoneRadiusMeters={zone.radiusMeters}
            zonePhase={zone.phase}
            isOutsideZone={isOutsideZone}
            distanceFromZoneEdge={distanceFromZoneEdge}
          />

          {/* Top Right: Compact Leaflet Mini-Map (Tap to Expand Full-Screen) */}
          <TacticalMap
            playerCoords={coords}
            headingDeg={headingDeg}
            zone={zone}
            loot={loot}
            remotePlayers={remotePlayers}
            selfUid={user?.uid ?? null}
            expanded={mapExpanded}
            onToggleExpand={() => setMapExpanded((m) => !m)}
          />

          {/* Compass-Projected Floating AR Loot + 6m Pick Up Prompt */}
          {!mapExpanded && (
            <ArLootOverlay
              projectedLoot={projectedLoot}
              onPickUp={(lootId) => void handlePickUpLoot(lootId)}
            />
          )}

          {/* Center Dynamic Crosshair, 2x Scope, Muzzle Flash, Hit-Marker, COVER HIT Spark & AI Mask */}
          {!mapExpanded && (
            <TacticalCrosshair
              lockedOnTarget={crosshairLocked}
              scoped={scoped}
              muzzleFlashId={muzzleFlashId}
              hitMarkerId={hitMarkerId}
              hitIsElimination={hitIsElimination}
              coverHitId={coverHitId}
              showDebugMask={showDebugBoxes}
              debugMask={debugMask}
            />
          )}

          {/* Bottom Left: Indoor Simulator Controls (when Simulator Mode is enabled) */}
          {simulatorMode && !mapExpanded && (
            <SimulatorControls
              headingDeg={headingDeg}
              onHeadingChange={(deg) => setHeadingDeg(normalizeAngleDegrees(deg))}
              onStepDirection={handleSimulatorStep}
            />
          )}

          {/* Bottom Center & Right: Vitals, Active Weapon, Quick-Swap, Medkit, Fire/Reload/2x */}
          {!mapExpanded && (
            <WeaponHud
              player={player}
              scoped={scoped}
              reloading={reloading}
              onFire={() => void handleFire()}
              onReload={handleReload}
              onToggleScope={() => setScoped((s) => !s)}
              onSelectWeapon={handleSelectWeapon}
              onUseMedkit={handleUseMedkit}
            />
          )}
        </>
      )}

      {/* Pause / Settings Modal */}
      {phase === 'paused' && (
        <PauseModal
          simulatorMode={simulatorMode}
          onToggleSimulatorMode={() => setSimulatorMode((s) => !s)}
          showDebugBoxes={showDebugBoxes}
          onToggleDebugBoxes={() => setShowDebugBoxes((d) => !d)}
          muted={muted}
          onToggleMute={handleToggleMute}
          isMultiplayer={isMultiplayer}
          roomCode={activeRoomCode}
          onResume={() => setPhase('playing')}
          onRestart={handleStartSoloPractice}
          onExitToTitle={handleExitToTitle}
        />
      )}

      {/* Victory / Defeat Modal */}
      {phase === 'gameover' && matchStats && (
        <GameOverModal
          stats={matchStats}
          winnerName={roomData?.winnerName || playerName}
          isMultiplayer={isMultiplayer}
          onPlayAgain={handleStartSoloPractice}
          onExitToTitle={handleExitToTitle}
        />
      )}
    </div>
  );
}
