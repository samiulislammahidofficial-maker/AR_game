import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleProvider } from './firebase';
import { tacticalAudio } from './game/audio';
import {
  advanceBlueZone,
  applyArmorPlate,
  applyLootPickup,
  applyMedkitHeal,
  applyReload,
  applySmokeGrenade,
  applyWeaponShot,
  calculateArmorAbsorbedDamage,
  createInitialBlueZone,
  createInitialPlayerState,
  createSimulatedTargets,
  evaluateBlueZoneHazard,
  findMultiplayerHitTarget,
  generateLootDrops,
  generateRoomCode,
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
  returnRoomToLobby,
  reviveTeammateInRoom,
  setRoomFillWithBots,
  startMultiplayerMatch,
  subscribeToRoom,
  switchPlayerTeam,
  sync2v2BotsForStart,
  syncHostZoneState,
  syncSelfPlayerState,
  togglePlayerReady,
  updateBotPlayerState,
} from './game/multiplayer';
import {
  COMBAT_LIVE_FLASH_MS,
  createMatchStartTimestamp,
  evaluatePrepPhase,
  PREP_PHASE_DURATION_MS,
} from './game/prepPhase';
import {
  canJoinTeamSlot,
  canReviveTeammate,
  check2v2WinningTeam,
  findTeammate,
  generateMissing2v2Bots,
  getTeamCounts,
  getValidEnemyTargets,
  isAimingAtTeammate,
  KNOCKDOWN_BLEEDOUT_MS,
  resolve2v2Damage,
  REVIVE_CHANNEL_MS,
  REVIVED_HP,
} from './game/teamBattle';
import { useCameraAndAI } from './hooks/useCameraAndAI';
import { useMotionPhysics } from './hooks/useMotionPhysics';
import { ArLootOverlay } from './components/ArLootOverlay';
import { BottomLeftUtilityHud } from './components/BottomLeftUtilityHud';
import { CompassBar } from './components/CompassBar';
import { FirstPersonWeaponCanvas } from './components/FirstPersonWeaponCanvas';
import { GameOverModal } from './components/GameOverModal';
import { KnockdownReviveHud } from './components/KnockdownReviveHud';
import { LobbyModal } from './components/LobbyModal';
import { PauseModal } from './components/PauseModal';
import { PrepPhaseBanner } from './components/PrepPhaseBanner';
import { SimulatorBackdrop } from './components/SimulatorBackdrop';
import { SimulatorControls } from './components/SimulatorControls';
import { SmokeOverlay } from './components/SmokeOverlay';
import { TacticalCrosshair } from './components/TacticalCrosshair';
import { TacticalMap } from './components/TacticalMap';
import { TitleScreen } from './components/TitleScreen';
import { TopLeftHud, type TeammateHudStatus } from './components/TopLeftHud';
import { VoiceCalloutBadge } from './components/VoiceCalloutBadge';
import { WeaponHud } from './components/WeaponHud';
import { deshiVoice, type VoiceCalloutPayload } from './game/voiceLines';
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
  TeamId,
} from './types/game';

const BEST_STORAGE_KEY = 'dropzone_ar_personal_best_v1';
const LOCAL_SELF_UID = 'local-player';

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

function getAutostartMode(): 'none' | 'solo' | '2v2' {
  if (typeof window === 'undefined') return 'none';
  const param = new URLSearchParams(window.location.search).get('autostart');
  if (param === '2v2') return '2v2';
  if (param === '1') return 'solo';
  return 'none';
}

function getPrepDurationMs(): number {
  if (typeof window === 'undefined') return PREP_PHASE_DURATION_MS;
  const raw = new URLSearchParams(window.location.search).get('prep');
  if (!raw) return PREP_PHASE_DURATION_MS;
  const parsedSec = Number(raw);
  if (Number.isFinite(parsedSec) && parsedSec >= 1 && parsedSec <= 60) {
    return Math.round(parsedSec * 1000);
  }
  return PREP_PHASE_DURATION_MS;
}

export default function App() {
  const autostartMode = useMemo(() => getAutostartMode(), []);
  const prepDurationMs = useMemo(() => getPrepDurationMs(), []);

  // Auth & Lobby state
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [playerName, setPlayerName] = useState('Vanguard');
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<'create-2v2' | 'create-ffa' | 'join' | null>(null);
  const [startingMatch, setStartingMatch] = useState(false);
  const [returningToLobby, setReturningToLobby] = useState(false);

  // Core Game Phase & Mode
  const [phase, setPhase] = useState<GamePhase>(
    autostartMode === 'solo' ? 'playing' : autostartMode === '2v2' ? 'lobby' : 'title',
  );
  const [simulatorMode, setSimulatorMode] = useState<boolean>(autostartMode !== 'none');
  const [showDebugBoxes, setShowDebugBoxes] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(false);
  const [deshiVoiceEnabled, setDeshiVoiceEnabled] = useState<boolean>(() => deshiVoice.isEnabled());
  const [voiceCallout, setVoiceCallout] = useState<VoiceCalloutPayload | null>(null);
  const [scoped, setScoped] = useState<boolean>(false);
  const [mapExpanded, setMapExpanded] = useState<boolean>(false);
  const [backpackOpen, setBackpackOpen] = useState<boolean>(false);
  const [reloading, setReloading] = useState<boolean>(false);

  // Sensors & Location
  const [coords, setCoords] = useState<Coordinates>(DEFAULT_SIM_COORDS);
  const [headingDeg, setHeadingDeg] = useState<number>(352);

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

  // Multiplayer & Local 2v2 Bot Room State
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [isLocal2v2, setIsLocal2v2] = useState<boolean>(autostartMode === '2v2');
  const [roomData, setRoomData] = useState<MultiplayerRoom | null>(() =>
    autostartMode === '2v2'
      ? {
          code: 'A4K9',
          hostId: LOCAL_SELF_UID,
          mode: '2v2',
          fillWithBots: true,
          status: 'lobby',
          matchStartTimestamp: 0,
          zoneCenterLat: DEFAULT_SIM_COORDS.lat,
          zoneCenterLng: DEFAULT_SIM_COORDS.lng,
          zoneRadius: 60,
          zonePhase: 1,
          secondsUntilNextShrink: 45,
          winnerId: '',
          winnerName: '',
          winnerTeam: 'none',
          playerCount: 1,
        }
      : null,
  );
  const [remotePlayers, setRemotePlayers] = useState<RemotePlayer[]>(() =>
    autostartMode === '2v2'
      ? [
          {
            uid: LOCAL_SELF_UID,
            name: 'Vanguard',
            isHost: true,
            isBot: false,
            team: 'alpha',
            ready: true,
            lat: DEFAULT_SIM_COORDS.lat,
            lng: DEFAULT_SIM_COORDS.lng,
            heading: 352,
            hp: 100,
            armor: 25,
            weapon: 'm416',
            isAlive: true,
            knockedDown: false,
            bleedOutEndsAt: 0,
            lastShotAt: 0,
            eliminations: 0,
            damageDealt: 0,
          },
        ]
      : [],
  );

  // Knockdown / Revive & Friendly-Fire UI state
  const [selfKnockedDown, setSelfKnockedDown] = useState(false);
  const [selfBleedOutEndsAt, setSelfBleedOutEndsAt] = useState(0);
  const [revivingProgress, setRevivingProgress] = useState(0);
  const [friendlyFireWarning, setFriendlyFireWarning] = useState<string | null>(null);
  const [clockNowMs, setClockNowMs] = useState<number>(() => Date.now());

  // 20-Second "Take Cover / Preparation Phase" Synced Countdown State
  const [matchStartTimestamp, setMatchStartTimestamp] = useState<number>(() =>
    autostartMode === 'solo' ? createMatchStartTimestamp(Date.now(), prepDurationMs) : 0,
  );
  const [prepClockMs, setPrepClockMs] = useState<number>(() => Date.now());

  // 3D Weapon + Crosshair Feedback FX Counters
  const [fireSeq, setFireSeq] = useState(0);
  const [reloadSeq, setReloadSeq] = useState(0);
  const [muzzleFlashId, setMuzzleFlashId] = useState(0);
  const [hitMarkerId, setHitMarkerId] = useState(0);
  const [hitIsElimination, setHitIsElimination] = useState(false);
  const [coverHitId, setCoverHitId] = useState(0);
  const [smokeEffectId, setSmokeEffectId] = useState(0);
  const [screenDamageFlash, setScreenDamageFlash] = useState(false);

  // Refs for timers, 3D HUD parallax transform, & throttled sync
  const hudParallaxRef = useRef<HTMLDivElement | null>(null);
  const matchStartTimeRef = useRef<number>(Date.now());
  const lastPrepBeepSecRef = useRef<number | null>(null);
  const combatLiveHornForTsRef = useRef<number>(0);
  const latestPrepLockedRef = useRef<boolean>(false);
  const lastShotAtRef = useRef<number>(0);
  const reloadFallbackTimerRef = useRef<number | null>(null);
  const smokeTimerRef = useRef<number | null>(null);
  const friendlyWarningTimerRef = useRef<number | null>(null);
  const reviveIntervalRef = useRef<number | null>(null);
  const reviveStartedAtRef = useRef<number>(0);
  const lastZoneWarningSoundRef = useRef<number>(0);
  const voiceCalloutTimerRef = useRef<number | null>(null);
  const consecutiveHitsRef = useRef<number>(0);
  const lastHitAtRef = useRef<number>(0);
  const lastSyncedTelemetryRef = useRef<number>(0);
  const lastHostZoneSyncRef = useRef<number>(0);
  const prevRemoteHpRef = useRef<number>(100);
  const latestCoordsRef = useRef(coords);
  const latestHeadingRef = useRef(headingDeg);
  const latestPlayerRef = useRef(player);
  const latestZoneRef = useRef(zone);
  const latestRemotePlayersRef = useRef(remotePlayers);

  latestCoordsRef.current = coords;
  latestHeadingRef.current = headingDeg;
  latestPlayerRef.current = player;
  latestZoneRef.current = zone;
  latestRemotePlayersRef.current = remotePlayers;

  const isFirebaseRoom = Boolean(activeRoomCode);
  const isTeamMatch2v2 = roomData?.mode === '2v2';
  const effectiveMatchStartTs =
    isFirebaseRoom && roomData ? roomData.matchStartTimestamp : matchStartTimestamp;
  const prepState =
    phase === 'playing'
      ? evaluatePrepPhase(effectiveMatchStartTs, prepClockMs, prepDurationMs)
      : evaluatePrepPhase(0, prepClockMs, prepDurationMs);
  latestPrepLockedRef.current = prepState.weaponsLocked;
  const effectiveSelfUid = isFirebaseRoom ? (user?.uid ?? null) : isLocal2v2 ? LOCAL_SELF_UID : null;
  const isRoomHost = Boolean(roomData && effectiveSelfUid && roomData.hostId === effectiveSelfUid);

  const selfRosterEntry = useMemo(
    () => remotePlayers.find((p) => p.uid === effectiveSelfUid) ?? null,
    [remotePlayers, effectiveSelfUid],
  );
  const selfTeam: TeamId = selfRosterEntry?.team ?? 'none';

  // Mirror phase to document.body.dataset.state per game shell contract
  useEffect(() => {
    const mapped = phase === 'lobby' ? 'title' : phase;
    document.body.dataset.state = mapped;
  }, [phase]);

  // Subscribe to Deshi female voice engine so every triggered Bangla callout pops a crisp floating badge
  useEffect(() => {
    return deshiVoice.subscribe((payload) => {
      setVoiceCallout(payload);
      if (voiceCalloutTimerRef.current) window.clearTimeout(voiceCalloutTimerRef.current);
      voiceCalloutTimerRef.current = window.setTimeout(() => {
        setVoiceCallout((curr) => (curr?.seq === payload.seq ? null : curr));
      }, 2500);
    });
  }, []);

  // 250ms clock tick while playing 2v2 for crisp bleed-out countdown displays
  useEffect(() => {
    if (phase !== 'playing' || !isTeamMatch2v2) return;
    const id = window.setInterval(() => setClockNowMs(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [phase, isTeamMatch2v2]);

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

  // Phone Gyroscope Tilt, Accelerometer Walk Bob & Desktop Mouse Sway Hook
  const {
    motionRef,
    sensorPermissionState,
    requestSensorPermissions,
    triggerWalkPulse,
  } = useMotionPhysics({
    enabled: phase === 'playing' && !mapExpanded,
    simulatorMode,
  });

  // Direct GPU-composited HUD 3D parallax + 50ms micro-shake callback (zero React re-renders!)
  const handleHudMotionTransform = useCallback((xPx: number, yPx: number) => {
    const el = hudParallaxRef.current;
    if (!el) return;
    el.style.transform = `translate3d(${xPx.toFixed(2)}px, ${yPx.toFixed(2)}px, 0)`;
  }, []);

  const pushLocalFeed = useCallback((text: string, kind: KillFeedEntry['kind']) => {
    const entry: KillFeedEntry = {
      id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text,
      kind,
      timestamp: Date.now(),
    };
    setKillFeed((prev) => [entry, ...prev].slice(0, 6));
  }, []);

  const showFriendlyWarning = useCallback((text: string) => {
    setFriendlyFireWarning(text);
    if (friendlyWarningTimerRef.current) window.clearTimeout(friendlyWarningTimerRef.current);
    friendlyWarningTimerRef.current = window.setTimeout(() => {
      setFriendlyFireWarning(null);
    }, 1100);
  }, []);

  const recordMatchOutcome = useCallback(
    (
      outcome: 'victory' | 'defeat',
      causeOfEnd: string,
      snapshotPlayer?: PlayerState,
      winnerTeam: TeamId = 'none',
    ) => {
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
        winnerTeam,
      };
      setMatchStats(stats);
      setPhase('gameover');
      setMapExpanded(false);
      setScoped(false);
      setRevivingProgress(0);
      if (outcome === 'victory') {
        deshiVoice.trigger('victory', { bypassCooldown: true });
      } else {
        deshiVoice.trigger('elimination');
      }
      if (reviveIntervalRef.current) {
        window.clearInterval(reviveIntervalRef.current);
        reviveIntervalRef.current = null;
      }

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
      () => {},
      { enableHighAccuracy: true, maximumAge: 1500, timeout: 10000 },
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
    setIsLocal2v2(false);
    setRoomData(null);
    setRemotePlayers([]);
    void signOut(auth);
  }, []);

  // Firebase Multiplayer Room Subscription
  useEffect(() => {
    if (!activeRoomCode || !user) return;

    const unsub = subscribeToRoom(
      activeRoomCode,
      (room) => {
        setRoomData(room);
        setZone((prev) => ({
          ...prev,
          center: { lat: room.zoneCenterLat, lng: room.zoneCenterLng },
          radiusMeters: room.zoneRadius,
          phase: room.zonePhase,
          secondsUntilNextShrink: room.secondsUntilNextShrink,
        }));

        if (room.status === 'lobby') {
          // Host clicked "Return to Lobby" for rematch!
          setMatchStartTimestamp(0);
          setPhase((curr) => {
            if (curr === 'gameover') {
              setPlayer(createInitialPlayerState());
              setSelfKnockedDown(false);
              setSelfBleedOutEndsAt(0);
              setMatchStats(null);
              prevRemoteHpRef.current = 100;
              return 'lobby';
            }
            return curr;
          });
        } else if (room.status === 'playing') {
          if (room.matchStartTimestamp > 0) {
            setMatchStartTimestamp(room.matchStartTimestamp);
            setPrepClockMs(Date.now());
          }
          setPhase((curr) => {
            if (curr === 'lobby') {
              setPlayer(createInitialPlayerState());
              setSelfKnockedDown(false);
              setSelfBleedOutEndsAt(0);
              prevRemoteHpRef.current = 100;
              lastPrepBeepSecRef.current = null;
              matchStartTimeRef.current = Date.now();
              return 'playing';
            }
            return curr;
          });
        } else if (room.status === 'finished') {
          setPhase((curr) => {
            if (curr === 'playing' || curr === 'paused') {
              const myEntry = latestRemotePlayersRef.current.find((p) => p.uid === user.uid);
              const weWon =
                room.mode === '2v2'
                  ? Boolean(myEntry && room.winnerTeam !== 'none' && myEntry.team === room.winnerTeam)
                  : room.winnerId === user.uid;
              const cause =
                room.mode === '2v2'
                  ? room.winnerTeam === 'alpha'
                    ? 'Team Bravo eliminated — Team Alpha dominates the dropzone!'
                    : 'Team Alpha eliminated — Team Bravo dominates the dropzone!'
                  : weWon
                    ? 'You are the last survivor standing!'
                    : `${room.winnerName || 'Another player'} won the match.`;
              recordMatchOutcome(weWon ? 'victory' : 'defeat', cause, undefined, room.winnerTeam);
            }
            return curr;
          });
        }
      },
      (players) => {
        setRemotePlayers(players);
        const aliveCount = players.filter((p) => p.isAlive).length;
        setPlayer((prev) => ({ ...prev, aliveCount: Math.max(1, aliveCount) }));

        // Reconcile damage, knockdown, or teammate revive from Firestore
        const selfDoc = players.find((p) => p.uid === user.uid);
        if (selfDoc) {
          if (selfDoc.hp < prevRemoteHpRef.current) {
            setScreenDamageFlash(true);
            window.setTimeout(() => setScreenDamageFlash(false), 260);
            if (selfDoc.hp > 0 && selfDoc.hp <= 35) {
              deshiVoice.trigger('zone_low_hp');
            }
          }

          // Revived by teammate! (went from knockedDown -> !knockedDown with 50 HP)
          if (selfKnockedDown && !selfDoc.knockedDown && selfDoc.isAlive && selfDoc.hp > 0) {
            tacticalAudio.playHeal();
            setSelfKnockedDown(false);
            setSelfBleedOutEndsAt(0);
            setPlayer((prev) => ({ ...prev, hp: selfDoc.hp }));
          } else {
            if (!selfKnockedDown && selfDoc.knockedDown) {
              deshiVoice.trigger('elimination');
            }
            setSelfKnockedDown(selfDoc.knockedDown);
            setSelfBleedOutEndsAt(selfDoc.bleedOutEndsAt);
            setPlayer((prev) => {
              const nextHp = Math.min(prev.hp, selfDoc.hp);
              const nextArmor = Math.min(prev.armor, selfDoc.armor);
              if (nextHp === prev.hp && nextArmor === prev.armor) return prev;
              return { ...prev, hp: nextHp, armor: nextArmor };
            });
          }

          prevRemoteHpRef.current = selfDoc.hp;

          if (!selfDoc.isAlive && !selfDoc.knockedDown) {
            setPhase((curr) => {
              if (curr === 'playing' && roomData?.mode !== '2v2') {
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
  }, [activeRoomCode, user, recordMatchOutcome, roomData?.mode, selfKnockedDown]);

  // Multiplayer & 2v2 Winner Detection
  useEffect(() => {
    if (phase !== 'playing' || !roomData || roomData.status !== 'playing') return;

    if (roomData.mode === '2v2') {
      const winningTeam = check2v2WinningTeam(remotePlayers);
      if (!winningTeam) return;

      const label = winningTeam === 'alpha' ? 'Team Alpha' : 'Team Bravo';
      if (isFirebaseRoom && activeRoomCode && user) {
        if (isRoomHost || selfTeam === winningTeam) {
          void declareRoomWinner(activeRoomCode, `team-${winningTeam}`, label, winningTeam).catch(
            () => {},
          );
        }
      } else if (isLocal2v2) {
        setRoomData((prev) =>
          prev
            ? { ...prev, status: 'finished', winnerId: `team-${winningTeam}`, winnerName: label, winnerTeam: winningTeam }
            : prev,
        );
        const weWon = selfTeam === winningTeam;
        recordMatchOutcome(
          weWon ? 'victory' : 'defeat',
          winningTeam === 'alpha'
            ? 'Team Bravo wiped out — Team Alpha wins!'
            : 'Team Alpha wiped out — Team Bravo wins!',
          latestPlayerRef.current,
          winningTeam,
        );
      }
      return;
    }

    // Classic FFA Winner Check
    if (isFirebaseRoom && activeRoomCode && user && remotePlayers.length >= 2) {
      const survivors = remotePlayers.filter((p) => p.isAlive && p.hp > 0);
      if (survivors.length === 1) {
        const winner = survivors[0];
        if (winner.uid === user.uid || isRoomHost) {
          void declareRoomWinner(activeRoomCode, winner.uid, winner.name, 'none').catch(() => {});
        }
      }
    }
  }, [
    phase,
    roomData,
    remotePlayers,
    isFirebaseRoom,
    isLocal2v2,
    activeRoomCode,
    user,
    isRoomHost,
    selfTeam,
    recordMatchOutcome,
  ]);

  // Throttled self telemetry sync to Firestore OR local 2v2 roster
  const syncMyTelemetryNow = useCallback(
    (
      override?: Partial<{
        hp: number;
        armor: number;
        weapon: PlayerState['weapons'][number]['id'];
        isAlive: boolean;
        knockedDown: boolean;
        bleedOutEndsAt: number;
        lastShotAt: number;
        eliminations: number;
        damageDealt: number;
      }>,
    ) => {
      const p = latestPlayerRef.current;
      const activeWeapon = p.weapons[p.activeWeaponIndex]?.id ?? 'm416';
      const hp = override?.hp ?? p.hp;
      const armor = override?.armor ?? p.armor;
      const weapon = override?.weapon ?? activeWeapon;
      const knockedDown = override?.knockedDown ?? selfKnockedDown;
      const bleedOutEndsAt = override?.bleedOutEndsAt ?? selfBleedOutEndsAt;
      const isAlive = override?.isAlive ?? (hp > 0 || knockedDown);
      const eliminations = override?.eliminations ?? p.eliminations;
      const damageDealt = override?.damageDealt ?? p.damageDealt;
      const lastShotAt = override?.lastShotAt;

      if (isLocal2v2) {
        setRemotePlayers((prev) =>
          prev.map((entry) =>
            entry.uid === LOCAL_SELF_UID
              ? {
                  ...entry,
                  lat: latestCoordsRef.current.lat,
                  lng: latestCoordsRef.current.lng,
                  heading: latestHeadingRef.current,
                  hp,
                  armor,
                  weapon,
                  isAlive,
                  knockedDown,
                  bleedOutEndsAt,
                  lastShotAt: lastShotAt ?? entry.lastShotAt,
                  eliminations,
                  damageDealt,
                }
              : entry,
          ),
        );
        return;
      }

      if (!activeRoomCode || !user) return;
      lastSyncedTelemetryRef.current = Date.now();
      void syncSelfPlayerState(activeRoomCode, {
        lat: latestCoordsRef.current.lat,
        lng: latestCoordsRef.current.lng,
        heading: latestHeadingRef.current,
        hp,
        armor,
        weapon,
        isAlive,
        knockedDown,
        bleedOutEndsAt,
        lastShotAt,
        eliminations,
        damageDealt,
      }).catch(() => {});
    },
    [activeRoomCode, user, isLocal2v2, selfKnockedDown, selfBleedOutEndsAt],
  );

  useEffect(() => {
    if ((!activeRoomCode && !isLocal2v2) || phase !== 'playing') return;
    const id = window.setInterval(() => {
      if (isLocal2v2 || Date.now() - lastSyncedTelemetryRef.current >= 1200) {
        syncMyTelemetryNow();
      }
    }, 1300);
    return () => window.clearInterval(id);
  }, [activeRoomCode, isLocal2v2, phase, syncMyTelemetryNow]);

  // 2v2 Bot AI Simulation & Knockdown Bleed-out Timer (runs on Host / Local 2v2)
  useEffect(() => {
    if (phase !== 'playing' || !isTeamMatch2v2 || !isRoomHost) return;

    const id = window.setInterval(() => {
      const now = Date.now();
      const roster = latestRemotePlayersRef.current;

      // 1. Check 30-second bleed-out expiration for any knocked-down players
      for (const p of roster) {
        if (p.isAlive && p.knockedDown && p.bleedOutEndsAt > 0 && now >= p.bleedOutEndsAt) {
          if (p.uid === effectiveSelfUid) {
            setSelfKnockedDown(false);
            setSelfBleedOutEndsAt(0);
            syncMyTelemetryNow({ hp: 0, isAlive: false, knockedDown: false, bleedOutEndsAt: 0 });
            pushLocalFeed(`${p.name} bled out!`, 'elimination');
          } else if (p.isBot) {
            if (isFirebaseRoom && activeRoomCode) {
              void updateBotPlayerState(activeRoomCode, p.uid, {
                hp: 0,
                isAlive: false,
                knockedDown: false,
                bleedOutEndsAt: 0,
              }).catch(() => {});
              void broadcastKillFeedEvent(activeRoomCode, {
                text: `${p.name} bled out!`,
                kind: 'elimination',
              }).catch(() => {});
            } else {
              setRemotePlayers((prev) =>
                prev.map((x) =>
                  x.uid === p.uid
                    ? { ...x, hp: 0, isAlive: false, knockedDown: false, bleedOutEndsAt: 0 }
                    : x,
                ),
              );
              pushLocalFeed(`${p.name} bled out!`, 'elimination');
            }
          }
        }
      }

      // 2. Drive lively bot patrolling & occasional gunshots (triggers 3-second enemy red pings on map!)
      const bots = roster.filter((p) => p.isBot && p.isAlive && !p.knockedDown);
      if (bots.length === 0) return;

      let allyDamagedThisTick = false;

      for (const bot of bots) {
        const nextHeading = normalizeAngleDegrees(bot.heading + (Math.random() - 0.5) * 40);
        const stepPos = offsetCoordinates({ lat: bot.lat, lng: bot.lng }, 1.6, nextHeading);
        const distFromZone = haversineDistanceMeters(stepPos, latestZoneRef.current.center);
        const safePos =
          distFromZone > Math.max(12, latestZoneRef.current.radiusMeters - 6)
            ? latestZoneRef.current.center
            : stepPos;

        // Hold fire during 20s Take Cover Prep Phase; patrol into cover only
        const firesShot = !latestPrepLockedRef.current && Math.random() < 0.35;
        const nextShotAt = firesShot ? now : bot.lastShotAt;

        if (isFirebaseRoom && activeRoomCode) {
          void updateBotPlayerState(activeRoomCode, bot.uid, {
            lat: safePos.lat,
            lng: safePos.lng,
            heading: nextHeading,
            lastShotAt: nextShotAt,
          }).catch(() => {});
        } else {
          setRemotePlayers((prev) =>
            prev.map((x) =>
              x.uid === bot.uid
                ? { ...x, lat: safePos.lat, lng: safePos.lng, heading: nextHeading, lastShotAt: nextShotAt }
                : x,
            ),
          );
        }

        // If an enemy bot fires in local 2v2, occasionally chip ally bot HP (at most once per tick)
        if (
          isLocal2v2 &&
          !allyDamagedThisTick &&
          firesShot &&
          bot.team !== selfTeam &&
          Math.random() < 0.32
        ) {
          const allyBot = roster.find(
            (x) => x.isBot && x.team === selfTeam && x.isAlive && !x.knockedDown,
          );
          if (allyBot) {
            allyDamagedThisTick = true;
            const outcome = resolve2v2Damage(allyBot, roster, 24, now);
            setRemotePlayers((prev) =>
              prev.map((x) => {
                if (x.uid === allyBot.uid) {
                  return {
                    ...x,
                    hp: outcome.nextHp,
                    armor: outcome.nextArmor,
                    isAlive: outcome.nextIsAlive,
                    knockedDown: outcome.nextKnockedDown,
                    bleedOutEndsAt: outcome.nextBleedOutEndsAt,
                  };
                }
                if (x.uid === bot.uid) {
                  return { ...x, damageDealt: x.damageDealt + outcome.hpDamage };
                }
                return x;
              }),
            );
            if (outcome.newlyKnockedDown) {
              pushLocalFeed(
                `${bot.name} KNOCKED DOWN ${allyBot.name}! Move within 5m to revive!`,
                'hit',
              );
            }
          }
        }
      }
    }, 2200);

    return () => window.clearInterval(id);
  }, [
    phase,
    isTeamMatch2v2,
    isRoomHost,
    isFirebaseRoom,
    isLocal2v2,
    activeRoomCode,
    effectiveSelfUid,
    selfTeam,
    syncMyTelemetryNow,
    pushLocalFeed,
  ]);

  // Lobby Actions (Create 2v2, Create FFA, Join, Local 2v2 Bot Test)
  const handleCreateRoom = useCallback(
    async (mode: '2v2' | 'ffa') => {
      setLobbyError(null);
      setBusyAction(mode === '2v2' ? 'create-2v2' : 'create-ffa');
      try {
        const signedInUser = await ensureSignedIn();
        if (!signedInUser) return;
        const freshPlayer = createInitialPlayerState();
        setPlayer(freshPlayer);
        setSelfKnockedDown(false);
        setSelfBleedOutEndsAt(0);
        prevRemoteHpRef.current = 100;
        setIsLocal2v2(false);
        const res = await createMultiplayerRoom(
          playerName || signedInUser.displayName || 'Commander',
          latestCoordsRef.current,
          latestHeadingRef.current,
          mode,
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
    },
    [ensureSignedIn, playerName],
  );

  const handleStartLocal2v2Lobby = useCallback(() => {
    setLobbyError(null);
    setActiveRoomCode(null);
    setIsLocal2v2(true);
    setSimulatorMode(true);
    const origin = latestCoordsRef.current;
    const freshZone = createInitialBlueZone(origin);
    const freshLoot = generateLootDrops(origin, 8, 45);
    const code = generateRoomCode();
    const cleanName = sanitizePlayerName(playerName) || 'Vanguard';

    setZone(freshZone);
    setLoot(freshLoot);
    setPlayer(createInitialPlayerState());
    setSelfKnockedDown(false);
    setSelfBleedOutEndsAt(0);
    setMatchStats(null);
    setKillFeed([]);
    setRoomData({
      code,
      hostId: LOCAL_SELF_UID,
      mode: '2v2',
      fillWithBots: true,
      status: 'lobby',
      matchStartTimestamp: 0,
      zoneCenterLat: freshZone.center.lat,
      zoneCenterLng: freshZone.center.lng,
      zoneRadius: freshZone.radiusMeters,
      zonePhase: freshZone.phase,
      secondsUntilNextShrink: freshZone.secondsUntilNextShrink,
      winnerId: '',
      winnerName: '',
      winnerTeam: 'none',
      playerCount: 1,
    });
    setRemotePlayers([
      {
        uid: LOCAL_SELF_UID,
        name: cleanName,
        isHost: true,
        isBot: false,
        team: 'alpha',
        ready: true,
        lat: origin.lat,
        lng: origin.lng,
        heading: latestHeadingRef.current,
        hp: 100,
        armor: 25,
        weapon: 'm416',
        isAlive: true,
        knockedDown: false,
        bleedOutEndsAt: 0,
        lastShotAt: 0,
        eliminations: 0,
        damageDealt: 0,
      },
    ]);
    setPhase('lobby');
  }, [playerName]);

  const handleJoinMatch = useCallback(
    async (roomCode: string) => {
      setLobbyError(null);
      setBusyAction('join');
      try {
        const signedInUser = await ensureSignedIn();
        if (!signedInUser) return;
        const freshPlayer = createInitialPlayerState();
        setPlayer(freshPlayer);
        setSelfKnockedDown(false);
        setSelfBleedOutEndsAt(0);
        prevRemoteHpRef.current = 100;
        setIsLocal2v2(false);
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

  const handleSwitchTeam = useCallback(
    (targetTeam: 'alpha' | 'bravo') => {
      if (!effectiveSelfUid) return;
      if (!canJoinTeamSlot(latestRemotePlayersRef.current, effectiveSelfUid, targetTeam)) return;

      if (isLocal2v2) {
        setRemotePlayers((prev) =>
          prev.map((p) => (p.uid === LOCAL_SELF_UID ? { ...p, team: targetTeam } : p)),
        );
      } else if (activeRoomCode) {
        void switchPlayerTeam(activeRoomCode, targetTeam).catch(() => {});
      }
    },
    [effectiveSelfUid, isLocal2v2, activeRoomCode],
  );

  const handleToggleReady = useCallback(() => {
    if (!effectiveSelfUid) return;
    const current = latestRemotePlayersRef.current.find((p) => p.uid === effectiveSelfUid);
    const nextReady = !current?.ready;

    if (isLocal2v2) {
      setRemotePlayers((prev) =>
        prev.map((p) => (p.uid === LOCAL_SELF_UID ? { ...p, ready: nextReady } : p)),
      );
    } else if (activeRoomCode) {
      void togglePlayerReady(activeRoomCode, nextReady).catch(() => {});
    }
  }, [effectiveSelfUid, isLocal2v2, activeRoomCode]);

  const handleToggleFillWithBots = useCallback(() => {
    if (!roomData || !isRoomHost) return;
    const next = !roomData.fillWithBots;
    if (isLocal2v2) {
      setRoomData((prev) => (prev ? { ...prev, fillWithBots: next } : prev));
    } else if (activeRoomCode) {
      void setRoomFillWithBots(activeRoomCode, next).catch(() => {});
    }
  }, [roomData, isRoomHost, isLocal2v2, activeRoomCode]);

  const handleHostStartMatch = useCallback(async () => {
    if (!roomData) return;
    setStartingMatch(true);
    try {
      const now = Date.now();
      const syncedStartTs = createMatchStartTimestamp(now, prepDurationMs);
      matchStartTimeRef.current = now;
      lastPrepBeepSecRef.current = null;
      setPrepClockMs(now);
      setMatchStartTimestamp(syncedStartTs);
      const origin = latestCoordsRef.current;

      if (isLocal2v2) {
        const humans = latestRemotePlayersRef.current.filter((p) => !p.isBot);
        const bots = roomData.fillWithBots ? generateMissing2v2Bots(humans, origin) : [];
        const fullRoster = [...humans, ...bots].map((p) => ({
          ...p,
          hp: 100,
          armor: 25,
          isAlive: true,
          knockedDown: false,
          bleedOutEndsAt: 0,
          lastShotAt: 0,
          eliminations: 0,
          damageDealt: 0,
        }));
        setRemotePlayers(fullRoster);
        setRoomData((prev) =>
          prev
            ? {
                ...prev,
                status: 'playing',
                matchStartTimestamp: syncedStartTs,
                winnerTeam: 'none',
              }
            : prev,
        );
        setPlayer(createInitialPlayerState());
        setSelfKnockedDown(false);
        setSelfBleedOutEndsAt(0);
        setHeadingDeg(352);
        setKillFeed([
          {
            id: `start-2v2-${now}`,
            text: `TAKE COVER! ${Math.round(prepDurationMs / 1000)}s preparation phase — weapons locked`,
            kind: 'system',
            timestamp: now,
          },
        ]);
        setPhase('playing');
        return;
      }

      if (!activeRoomCode) return;
      if (roomData.mode === '2v2' && roomData.fillWithBots) {
        await sync2v2BotsForStart(activeRoomCode, latestRemotePlayersRef.current, origin);
      }
      await startMultiplayerMatch(activeRoomCode, latestZoneRef.current, syncedStartTs);
      await broadcastKillFeedEvent(activeRoomCode, {
        text:
          roomData.mode === '2v2'
            ? `TAKE COVER! 2v2 Match ${activeRoomCode} — 20s prep phase`
            : `TAKE COVER! Match ${activeRoomCode} — 20s prep phase`,
        kind: 'system',
      });
      setPhase('playing');
    } catch (err) {
      setLobbyError(err instanceof Error ? err.message : 'Unable to start match.');
    } finally {
      setStartingMatch(false);
    }
  }, [roomData, isLocal2v2, activeRoomCode, prepDurationMs]);

  // Return to Lobby (Rematch for same 4 players)
  const handleReturnToLobby = useCallback(async () => {
    if (!roomData) return;
    setReturningToLobby(true);
    try {
      const origin = latestCoordsRef.current;
      const freshZone = createInitialBlueZone(origin);
      setZone(freshZone);
      setPlayer(createInitialPlayerState());
      setSelfKnockedDown(false);
      setSelfBleedOutEndsAt(0);
      setMatchStartTimestamp(0);
      setMatchStats(null);
      setScoped(false);
      setReloading(false);

      if (isLocal2v2) {
        const humans = latestRemotePlayersRef.current
          .filter((p) => !p.isBot)
          .map((p) => ({
            ...p,
            hp: 100,
            armor: 25,
            isAlive: true,
            knockedDown: false,
            bleedOutEndsAt: 0,
            lastShotAt: 0,
            eliminations: 0,
            damageDealt: 0,
            ready: true,
          }));
        setRemotePlayers(humans);
        setLoot(generateLootDrops(origin, 8, 45));
        setRoomData((prev) =>
          prev
            ? {
                ...prev,
                status: 'lobby',
                matchStartTimestamp: 0,
                winnerId: '',
                winnerName: '',
                winnerTeam: 'none',
                zoneRadius: 60,
                zonePhase: 1,
                secondsUntilNextShrink: 45,
              }
            : prev,
        );
        setPhase('lobby');
        return;
      }

      if (activeRoomCode && isRoomHost) {
        await returnRoomToLobby(activeRoomCode, latestRemotePlayersRef.current);
        setPhase('lobby');
      }
    } finally {
      setReturningToLobby(false);
    }
  }, [roomData, isLocal2v2, activeRoomCode, isRoomHost]);

  const handleStartSoloPractice = useCallback(() => {
    const now = Date.now();
    const syncedStartTs = createMatchStartTimestamp(now, prepDurationMs);
    setLobbyError(null);
    setActiveRoomCode(null);
    setIsLocal2v2(false);
    setRoomData(null);
    setRemotePlayers([]);
    const startOrigin = latestCoordsRef.current;
    setPlayer(createInitialPlayerState());
    setSelfKnockedDown(false);
    setSelfBleedOutEndsAt(0);
    setZone(createInitialBlueZone(startOrigin));
    setLoot(generateLootDrops(startOrigin, 8, 45));
    setSimulatedTargets(createSimulatedTargets());
    setKillFeed([
      {
        id: `start-${now}`,
        text: `TAKE COVER! ${Math.round(prepDurationMs / 1000)}s prep phase — grab loot & find cover`,
        kind: 'system',
        timestamp: now,
      },
    ]);
    setMatchStats(null);
    setScoped(false);
    setMapExpanded(false);
    setBackpackOpen(false);
    setSmokeEffectId(0);
    setReloading(false);
    lastPrepBeepSecRef.current = null;
    setPrepClockMs(now);
    setMatchStartTimestamp(syncedStartTs);
    matchStartTimeRef.current = now;
    setPhase('playing');
  }, [prepDurationMs]);

  const handleExitToTitle = useCallback(() => {
    setActiveRoomCode(null);
    setIsLocal2v2(false);
    setRoomData(null);
    setRemotePlayers([]);
    setMapExpanded(false);
    setBackpackOpen(false);
    setSmokeEffectId(0);
    setScoped(false);
    setReloading(false);
    setSelfKnockedDown(false);
    setSelfBleedOutEndsAt(0);
    setRevivingProgress(0);
    setMatchStartTimestamp(0);
    setPhase('title');
  }, []);

  // 20-Second Synced Preparation Phase Ticker (auto-stops after 1.5s Combat Live flash)
  useEffect(() => {
    if (phase !== 'playing' || effectiveMatchStartTs <= 0) return;
    const stopAfterMs = effectiveMatchStartTs + COMBAT_LIVE_FLASH_MS + 150;
    if (Date.now() >= stopAfterMs) {
      setPrepClockMs(Date.now());
      return;
    }

    setPrepClockMs(Date.now());
    const id = window.setInterval(() => {
      const now = Date.now();
      setPrepClockMs(now);
      if (now >= stopAfterMs) {
        window.clearInterval(id);
      }
    }, 100);

    return () => window.clearInterval(id);
  }, [phase, effectiveMatchStartTs]);

  // Final 5-second Web Audio countdown beeps (5, 4, 3, 2, 1)
  useEffect(() => {
    if (phase !== 'playing' || !prepState.isPrepPhase || prepState.beepSecond === null) return;
    if (lastPrepBeepSecRef.current === prepState.beepSecond) return;
    lastPrepBeepSecRef.current = prepState.beepSecond;
    tacticalAudio.playPrepCountdownBeep(prepState.beepSecond);
  }, [phase, prepState.isPrepPhase, prepState.beepSecond]);

  // Sharp Web Audio horn/siren + combat-live log the instant countdown hits 0
  useEffect(() => {
    if (phase !== 'playing' || !prepState.isCombatLiveFlash || effectiveMatchStartTs <= 0) return;
    if (combatLiveHornForTsRef.current === effectiveMatchStartTs) return;
    combatLiveHornForTsRef.current = effectiveMatchStartTs;
    tacticalAudio.playCombatLiveHorn();
    pushLocalFeed('COMBAT LIVE — ENGAGE! Weapons unlocked & Blue Zone active!', 'system');
  }, [phase, prepState.isCombatLiveFlash, effectiveMatchStartTs, pushLocalFeed]);

  // Blue Zone Countdown + Hazard Tick (every 500ms while playing; paused during 20s Prep Phase)
  useEffect(() => {
    if (phase !== 'playing') return;

    const tickMs = 500;
    const dtSec = tickMs / 1000;

    const id = window.setInterval(() => {
      // Do not shrink Blue Zone or deal zone damage during the 20s Take Cover Prep Phase
      if (latestPrepLockedRef.current) return;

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
          } else {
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

      if (!activeRoomCode && !isLocal2v2) {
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

      const currentZone = latestZoneRef.current;
      const currentCoords = latestCoordsRef.current;
      const currentPlayer = latestPlayerRef.current;
      const hazard = evaluateBlueZoneHazard(currentCoords, currentZone, currentPlayer.hp, dtSec);

      if (hazard.isOutsideZone && !selfKnockedDown) {
        if (Date.now() - lastZoneWarningSoundRef.current >= 2400) {
          lastZoneWarningSoundRef.current = Date.now();
          tacticalAudio.playZoneWarning();
          deshiVoice.trigger('zone_low_hp');
        }
        const nextPlayer = { ...currentPlayer, hp: hazard.nextHp };
        setPlayer(nextPlayer);

        if (hazard.nextHp <= 0) {
          if (isTeamMatch2v2 && effectiveSelfUid) {
            const selfEntry = latestRemotePlayersRef.current.find((x) => x.uid === effectiveSelfUid);
            if (selfEntry) {
              const outcome = resolve2v2Damage(
                { ...selfEntry, hp: 1, armor: 0 },
                latestRemotePlayersRef.current,
                10,
                Date.now(),
              );
              setSelfKnockedDown(outcome.nextKnockedDown);
              setSelfBleedOutEndsAt(outcome.nextBleedOutEndsAt);
              syncMyTelemetryNow({
                hp: 0,
                isAlive: outcome.nextIsAlive,
                knockedDown: outcome.nextKnockedDown,
                bleedOutEndsAt: outcome.nextBleedOutEndsAt,
              });
              if (outcome.newlyKnockedDown) {
                deshiVoice.trigger('elimination');
                pushLocalFeed(`${playerName} was KNOCKED DOWN by the Blue Zone!`, 'zone');
              }
            }
          } else {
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
      }
    }, tickMs);

    return () => window.clearInterval(id);
  }, [
    phase,
    activeRoomCode,
    isLocal2v2,
    isRoomHost,
    isTeamMatch2v2,
    effectiveSelfUid,
    selfKnockedDown,
    playerName,
    pushLocalFeed,
    recordMatchOutcome,
    syncMyTelemetryNow,
  ]);

  // Derived AR loot projection, 2v2 team scoreboard, teammate status, & revive eligibility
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

  const teamCounts = useMemo(
    () => (isTeamMatch2v2 ? getTeamCounts(remotePlayers) : null),
    [isTeamMatch2v2, remotePlayers],
  );

  const teammate = useMemo(
    () => (isTeamMatch2v2 ? findTeammate(remotePlayers, effectiveSelfUid) : null),
    [isTeamMatch2v2, remotePlayers, effectiveSelfUid],
  );

  const teammateDistance = useMemo(() => {
    if (!teammate) return Infinity;
    return haversineDistanceMeters(coords, { lat: teammate.lat, lng: teammate.lng });
  }, [coords, teammate]);

  const teammateStatus: TeammateHudStatus | null = useMemo(() => {
    if (!teammate) return null;
    const bleedSec = teammate.knockedDown
      ? Math.max(0, Math.ceil((teammate.bleedOutEndsAt - clockNowMs) / 1000))
      : 0;
    return {
      name: teammate.name,
      hp: teammate.hp,
      distanceMeters: teammateDistance,
      isAlive: teammate.isAlive,
      knockedDown: teammate.knockedDown,
      bleedOutSecondsLeft: bleedSec,
    };
  }, [teammate, teammateDistance, clockNowMs]);

  const reviveCheck = useMemo(
    () =>
      canReviveTeammate(
        coords,
        player.hp > 0 || !selfKnockedDown,
        selfKnockedDown,
        teammate,
        simulatorMode,
      ),
    [coords, player.hp, selfKnockedDown, teammate, simulatorMode],
  );

  // Revive 3-Second Channel Handlers
  const handleCancelRevive = useCallback(() => {
    if (reviveIntervalRef.current) {
      window.clearInterval(reviveIntervalRef.current);
      reviveIntervalRef.current = null;
    }
    setRevivingProgress(0);
  }, []);

  const handleStartRevive = useCallback(() => {
    if (reviveIntervalRef.current || !teammate || !teammate.knockedDown || !reviveCheck.canRevive) {
      return;
    }
    reviveStartedAtRef.current = Date.now();
    setRevivingProgress(0.05);

    reviveIntervalRef.current = window.setInterval(() => {
      const elapsed = Date.now() - reviveStartedAtRef.current;
      const p = Math.min(1, elapsed / REVIVE_CHANNEL_MS);
      setRevivingProgress(p);

      if (p >= 1) {
        if (reviveIntervalRef.current) {
          window.clearInterval(reviveIntervalRef.current);
          reviveIntervalRef.current = null;
        }
        setRevivingProgress(0);
        tacticalAudio.playHeal();

        if (isLocal2v2) {
          setRemotePlayers((prev) =>
            prev.map((x) =>
              x.uid === teammate.uid
                ? { ...x, hp: REVIVED_HP, knockedDown: false, bleedOutEndsAt: 0 }
                : x,
            ),
          );
          pushLocalFeed(`Revived ${teammate.name} (+${REVIVED_HP} HP)!`, 'loot');
        } else if (activeRoomCode) {
          void reviveTeammateInRoom(activeRoomCode, teammate.uid).catch(() => {});
          void broadcastKillFeedEvent(activeRoomCode, {
            text: `${playerName} revived ${teammate.name} (${REVIVED_HP} HP)`,
            kind: 'loot',
            targetId: teammate.uid,
          }).catch(() => {});
        }
      }
    }, 60);
  }, [teammate, reviveCheck.canRevive, isLocal2v2, activeRoomCode, playerName, pushLocalFeed]);

  // Check if an ENEMY target is aligned in crosshair (excludes teammates in 2v2!)
  const alignedEnemyTarget = useMemo(() => {
    if (cameraStatus === 'active') return null;
    if (isFirebaseRoom || isLocal2v2) {
      const validEnemies = getValidEnemyTargets(
        effectiveSelfUid || '',
        remotePlayers,
        roomData?.mode || 'ffa',
      );
      return findMultiplayerHitTarget(
        effectiveSelfUid || '',
        coords,
        headingDeg,
        validEnemies,
        12,
        50,
      );
    }
    const candidate = simulatedTargets
      .filter((t) => !t.eliminated)
      .find((t) => Math.abs(shortestAngleDelta(headingDeg, t.bearingDeg)) <= 8);
    return candidate ?? null;
  }, [
    cameraStatus,
    isFirebaseRoom,
    isLocal2v2,
    effectiveSelfUid,
    remotePlayers,
    roomData?.mode,
    coords,
    headingDeg,
    simulatedTargets,
  ]);

  const crosshairLocked = personInCrosshair || Boolean(alignedEnemyTarget);

  // Fire Handler (Locked during 20s Prep Phase; 3D Recoil + Haptics + MediaPipe Selfie Segmenter + 2v2 No-Friendly-Fire & Knockdown)
  const handleFire = useCallback(async () => {
    if (
      phase !== 'playing' ||
      reloading ||
      mapExpanded ||
      selfKnockedDown ||
      latestPrepLockedRef.current
    ) {
      return;
    }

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

    // Trigger crisp Web Audio gunshot, 3D weapon recoil/muzzle/casing, and mobile haptic kick
    tacticalAudio.playGunshot(activeWeapon.id);
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(35);
    }
    setFireSeq((n) => n + 1);
    setMuzzleFlashId((n) => n + 1);

    // Record gunshot timestamp so enemies see our brief 3-second red ping on their mini-map
    if (isFirebaseRoom || isLocal2v2) {
      syncMyTelemetryNow({ lastShotAt: now });
    }

    // Run MediaPipe selfie_segmenter on the live video frame (exact center + 5x5 radius)
    let aiConfirmedPerson = false;
    if (cameraStatus === 'active') {
      const seg = segmentCurrentFrame();
      aiConfirmedPerson = seg.result.hit;
    }

    // Multiplayer OR Local 2v2 Team Match Hit Registration
    if ((isFirebaseRoom || isLocal2v2) && effectiveSelfUid && roomData) {
      const roster = latestRemotePlayersRef.current;

      // 1. Filter out teammates strictly in 2v2 mode (No Friendly Fire!)
      const validEnemies = getValidEnemyTargets(effectiveSelfUid, roster, roomData.mode);

      // Find opposing-team target within ±15° and 50m (allow hitting knocked enemies to finish them too)
      const targetMatch = findMultiplayerHitTarget(
        effectiveSelfUid,
        latestCoordsRef.current,
        latestHeadingRef.current,
        validEnemies.map((e) => ({ ...e, hp: e.knockedDown ? 1 : e.hp })),
        15,
        50,
      );

      // Check if player fired directly toward their own teammate when no enemy was in line
      if (!targetMatch && roomData.mode === '2v2') {
        const aimedMate = isAimingAtTeammate(
          effectiveSelfUid,
          latestCoordsRef.current,
          latestHeadingRef.current,
          roster,
          15,
          50,
        );
        if (aimedMate && (aiConfirmedPerson || cameraStatus !== 'active')) {
          const shotMiss = applyWeaponShot(currentPlayer, false);
          setPlayer(shotMiss.nextState);
          showFriendlyWarning(`FRIENDLY (${aimedMate.name}) — HOLD FIRE`);
          return;
        }
      }

      const simulatorTargetConfirmed =
        cameraStatus !== 'active' && simulatorMode && Boolean(targetMatch);
      const hitConfirmed = Boolean(targetMatch) && (aiConfirmedPerson || simulatorTargetConfirmed);

      const shot = applyWeaponShot(currentPlayer, hitConfirmed);
      setPlayer(shot.nextState);

      if (hitConfirmed && targetMatch) {
        const realOpponent = roster.find((x) => x.uid === targetMatch.player.uid);
        if (!realOpponent) return;

        // Track consecutive hit streak for "আরো জোরে মার শালারে!"
        const nextStreak = now - lastHitAtRef.current <= 5000 ? consecutiveHitsRef.current + 1 : 1;
        consecutiveHitsRef.current = nextStreak;
        lastHitAtRef.current = now;

        if (roomData.mode === '2v2') {
          const outcome = resolve2v2Damage(realOpponent, roster, spec.damage, now);
          setHitIsElimination(outcome.eliminated || outcome.newlyKnockedDown);
          setHitMarkerId((n) => n + 1);
          tacticalAudio.playHitMarker(outcome.eliminated || outcome.newlyKnockedDown);
          if (outcome.eliminated || outcome.newlyKnockedDown) {
            deshiVoice.trigger('elimination');
          } else {
            deshiVoice.trigger('hit', { consecutiveHits: nextStreak, damage: spec.damage });
          }

          const nextDamageDealt = shot.nextState.damageDealt;
          const nextElims = outcome.eliminated
            ? currentPlayer.eliminations + 1
            : currentPlayer.eliminations;

          setPlayer((prev) => ({
            ...prev,
            eliminations: nextElims,
            damageDealt: nextDamageDealt,
          }));

          if (isLocal2v2) {
            setRemotePlayers((prev) =>
              prev.map((x) => {
                if (x.uid === realOpponent.uid) {
                  return {
                    ...x,
                    hp: outcome.nextHp,
                    armor: outcome.nextArmor,
                    isAlive: outcome.nextIsAlive,
                    knockedDown: outcome.nextKnockedDown,
                    bleedOutEndsAt: outcome.nextBleedOutEndsAt,
                  };
                }
                if (outcome.wipedTeammateUid && x.uid === outcome.wipedTeammateUid) {
                  return { ...x, hp: 0, isAlive: false, knockedDown: false, bleedOutEndsAt: 0 };
                }
                if (x.uid === LOCAL_SELF_UID) {
                  return { ...x, eliminations: nextElims, damageDealt: nextDamageDealt };
                }
                return x;
              }),
            );
          } else if (activeRoomCode) {
            void registerMultiplayerHit(
              activeRoomCode,
              realOpponent.uid,
              outcome.nextHp,
              outcome.nextArmor,
              outcome.nextIsAlive,
              outcome.nextKnockedDown,
              outcome.nextBleedOutEndsAt,
            ).catch(() => {});
            if (outcome.wipedTeammateUid) {
              void registerMultiplayerHit(
                activeRoomCode,
                outcome.wipedTeammateUid,
                0,
                0,
                false,
                false,
                0,
              ).catch(() => {});
            }
            syncMyTelemetryNow({ eliminations: nextElims, damageDealt: nextDamageDealt });
          }

          if (outcome.newlyKnockedDown) {
            const msg = `${playerName} KNOCKED DOWN ${realOpponent.name} [${spec.name}]`;
            if (activeRoomCode) {
              void broadcastKillFeedEvent(activeRoomCode, {
                text: msg,
                kind: 'hit',
                targetId: realOpponent.uid,
                weapon: spec.name,
              }).catch(() => {});
            } else {
              pushLocalFeed(msg, 'hit');
            }
          } else if (outcome.eliminated) {
            const msg = outcome.teamWiped
              ? `${playerName} WIPED OUT ${realOpponent.name} [${spec.name}]`
              : `${playerName} eliminated ${realOpponent.name} [${spec.name}]`;
            if (activeRoomCode) {
              void broadcastKillFeedEvent(activeRoomCode, {
                text: msg,
                kind: 'elimination',
                targetId: realOpponent.uid,
                weapon: spec.name,
              }).catch(() => {});
            } else {
              pushLocalFeed(msg, 'elimination');
            }
          } else {
            pushLocalFeed(
              `Hit ${realOpponent.name} -${outcome.hpDamage} HP (${outcome.armorAbsorbed} armor) · ${Math.round(targetMatch.distanceMeters)}m`,
              'hit',
            );
          }
        } else {
          // Classic FFA Multiplayer
          const dmg = calculateArmorAbsorbedDamage(realOpponent.hp, realOpponent.armor, spec.damage);
          setHitIsElimination(dmg.eliminated);
          setHitMarkerId((n) => n + 1);
          tacticalAudio.playHitMarker(dmg.eliminated);
          if (dmg.eliminated) {
            deshiVoice.trigger('elimination');
          } else {
            deshiVoice.trigger('hit', { consecutiveHits: nextStreak, damage: spec.damage });
          }

          if (activeRoomCode) {
            void registerMultiplayerHit(
              activeRoomCode,
              realOpponent.uid,
              dmg.nextHp,
              dmg.nextArmor,
              !dmg.eliminated,
            ).catch(() => {});
          }

          if (dmg.eliminated) {
            syncMyTelemetryNow({
              eliminations: shot.nextState.eliminations,
              damageDealt: shot.nextState.damageDealt,
            });
            if (activeRoomCode) {
              void broadcastKillFeedEvent(activeRoomCode, {
                text: `${playerName} eliminated ${realOpponent.name} [${spec.name}]`,
                kind: 'elimination',
                targetId: realOpponent.uid,
                weapon: spec.name,
              }).catch(() => {});
            }
          } else {
            pushLocalFeed(
              `Hit ${realOpponent.name} -${dmg.hpDamage} HP (${dmg.armorAbsorbed} armor) · ${Math.round(targetMatch.distanceMeters)}m`,
              'hit',
            );
          }
        }
      } else {
        consecutiveHitsRef.current = 0;
        setCoverHitId((n) => n + 1);
        tacticalAudio.playCoverHit();
      }
      return;
    }

    // Solo / Indoor Practice Mode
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
      const nextStreak = now - lastHitAtRef.current <= 5000 ? consecutiveHitsRef.current + 1 : 1;
      consecutiveHitsRef.current = nextStreak;
      lastHitAtRef.current = now;

      let eliminatedNow = shot.eliminated;
      if (simTarget) {
        const remaining = simTarget.hp - spec.damage;
        eliminatedNow = remaining <= 0;
        setSimulatedTargets((prev) =>
          prev.map((t) => {
            if (t.id !== simTarget.id) return t;
            if (remaining <= 0) return { ...t, hp: 0, eliminated: true };
            return { ...t, hp: remaining };
          }),
        );
      }

      setHitIsElimination(eliminatedNow);
      setHitMarkerId((n) => n + 1);
      tacticalAudio.playHitMarker(eliminatedNow);
      if (eliminatedNow) {
        deshiVoice.trigger('elimination');
      } else {
        deshiVoice.trigger('hit', { consecutiveHits: nextStreak, damage: spec.damage });
      }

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
      consecutiveHitsRef.current = 0;
      setCoverHitId((n) => n + 1);
      tacticalAudio.playCoverHit();
    }
  }, [
    phase,
    reloading,
    mapExpanded,
    selfKnockedDown,
    cameraStatus,
    segmentCurrentFrame,
    isFirebaseRoom,
    isLocal2v2,
    effectiveSelfUid,
    roomData,
    simulatorMode,
    playerName,
    activeRoomCode,
    simulatedTargets,
    pushLocalFeed,
    showFriendlyWarning,
    syncMyTelemetryNow,
    recordMatchOutcome,
  ]);

  // 4-Stage Visible 3D Reload Completion Callback (~2.0s synced with Stage 4 Chamber & Ready)
  const handleReloadComplete = useCallback(() => {
    if (reloadFallbackTimerRef.current) {
      window.clearTimeout(reloadFallbackTimerRef.current);
      reloadFallbackTimerRef.current = null;
    }
    setPlayer((prev) => applyReload(prev).nextState);
    setReloading(false);
  }, []);

  const handleReload = useCallback(() => {
    if (phase !== 'playing' || reloading || selfKnockedDown) return;
    const currentPlayer = latestPlayerRef.current;
    const activeWeapon = currentPlayer.weapons[currentPlayer.activeWeaponIndex];
    if (!activeWeapon) return;
    const spec = WEAPON_SPECS[activeWeapon.id];
    if (activeWeapon.ammoInMag >= spec.magSize || activeWeapon.reserveAmmo <= 0) return;

    setReloading(true);
    setScoped(false);
    setReloadSeq((n) => n + 1);
    deshiVoice.trigger('reload');

    // Safety fallback timer in case WebGL is unavailable on a device
    if (reloadFallbackTimerRef.current) window.clearTimeout(reloadFallbackTimerRef.current);
    reloadFallbackTimerRef.current = window.setTimeout(() => {
      handleReloadComplete();
    }, 2500);
  }, [phase, reloading, selfKnockedDown, handleReloadComplete]);

  useEffect(() => {
    return () => {
      if (reloadFallbackTimerRef.current) window.clearTimeout(reloadFallbackTimerRef.current);
      if (smokeTimerRef.current) window.clearTimeout(smokeTimerRef.current);
      if (friendlyWarningTimerRef.current) window.clearTimeout(friendlyWarningTimerRef.current);
      if (voiceCalloutTimerRef.current) window.clearTimeout(voiceCalloutTimerRef.current);
      if (reviveIntervalRef.current) window.clearInterval(reviveIntervalRef.current);
    };
  }, []);

  // Weapon Quick-Swap
  const handleSelectWeapon = useCallback(
    (index: number) => {
      if (reloadFallbackTimerRef.current) {
        window.clearTimeout(reloadFallbackTimerRef.current);
        reloadFallbackTimerRef.current = null;
      }
      setReloading(false);
      setPlayer((prev) => {
        if (index < 0 || index >= prev.weapons.length || index === prev.activeWeaponIndex) {
          return prev;
        }
        const nextWeapon = prev.weapons[index];
        if (activeRoomCode || isLocal2v2) {
          syncMyTelemetryNow({ weapon: nextWeapon.id });
        }
        return { ...prev, activeWeaponIndex: index };
      });
    },
    [activeRoomCode, isLocal2v2, syncMyTelemetryNow],
  );

  // Medkit Heal
  const handleUseMedkit = useCallback(() => {
    if (selfKnockedDown) return;
    const res = applyMedkitHeal(latestPlayerRef.current);
    if (!res.healed) return;
    tacticalAudio.playHeal();
    deshiVoice.trigger('medkit');
    setPlayer(res.nextState);
    pushLocalFeed(`Used Medkit (+${res.amount} HP)`, 'loot');
    if (activeRoomCode || isLocal2v2) {
      syncMyTelemetryNow({ hp: res.nextState.hp });
    }
  }, [selfKnockedDown, activeRoomCode, isLocal2v2, pushLocalFeed, syncMyTelemetryNow]);

  // Throw Smoke Grenade
  const handleThrowSmoke = useCallback(() => {
    if (selfKnockedDown) return;
    const res = applySmokeGrenade(latestPlayerRef.current);
    if (!res.thrown) return;
    tacticalAudio.playSmokeGrenade();
    deshiVoice.trigger('smoke');
    setPlayer(res.nextState);
    setSmokeEffectId((n) => n + 1);
    if (smokeTimerRef.current) window.clearTimeout(smokeTimerRef.current);
    smokeTimerRef.current = window.setTimeout(() => {
      setSmokeEffectId(0);
    }, 4600);
    pushLocalFeed(`Deployed Smoke Grenade (x${res.remaining} left)`, 'system');
  }, [selfKnockedDown, pushLocalFeed]);

  // Apply Armor Plate from Backpack
  const handleApplyArmorPlate = useCallback(() => {
    if (selfKnockedDown) return;
    const res = applyArmorPlate(latestPlayerRef.current);
    if (!res.applied) return;
    tacticalAudio.playLootPickup('rare');
    setPlayer(res.nextState);
    pushLocalFeed(`Applied Armor Plate (+${res.amount} Shield)`, 'loot');
    if (activeRoomCode || isLocal2v2) {
      syncMyTelemetryNow({ armor: res.nextState.armor });
    }
  }, [selfKnockedDown, activeRoomCode, isLocal2v2, pushLocalFeed, syncMyTelemetryNow]);

  // Loot Pickup
  const handlePickUpLoot = useCallback(
    async (lootId: string) => {
      if (selfKnockedDown) return;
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

      if (activeRoomCode || isLocal2v2) {
        const activeWeapon = nextState.weapons[nextState.activeWeaponIndex]?.id ?? 'm416';
        syncMyTelemetryNow({
          armor: nextState.armor,
          weapon: activeWeapon,
        });
      }
    },
    [selfKnockedDown, loot, activeRoomCode, isLocal2v2, pushLocalFeed, syncMyTelemetryNow],
  );

  // Simulator GPS movement (3.5m per step along bearing + triggers 3D figure-8 walking bob!)
  const handleSimulatorStep = useCallback(
    (bearingDeg: number) => {
      triggerWalkPulse(0.9);
      setCoords((prev) => offsetCoordinates(prev, 3.5, bearingDeg));
    },
    [triggerWalkPulse],
  );

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      tacticalAudio.setMuted(next);
      return next;
    });
  }, []);

  const handleToggleDeshiVoice = useCallback(() => {
    setDeshiVoiceEnabled((prev) => {
      const next = !prev;
      deshiVoice.setEnabled(next);
      return next;
    });
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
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
        if (backpackOpen) {
          setBackpackOpen(false);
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
      } else if (key === 'b') {
        setBackpackOpen((b) => !b);
      } else if (key === 'g') {
        handleThrowSmoke();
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
    backpackOpen,
    simulatorMode,
    handleStartSoloPractice,
    handleFire,
    handleReload,
    handleUseMedkit,
    handleThrowSmoke,
    handleSelectWeapon,
    handleSimulatorStep,
  ]);

  const activeWeaponId = player.weapons[player.activeWeaponIndex]?.id ?? 'm416';
  const selfBleedOutSeconds = selfKnockedDown
    ? Math.max(0, (selfBleedOutEndsAt - clockNowMs) / 1000)
    : 0;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0B0D0F] text-[#F8FAFC]">
      {/* Title / Mode Selection Screen */}
      {phase === 'title' && (
        <TitleScreen
          aiStatus={aiStatus}
          aiError={aiError}
          simulatorMode={simulatorMode}
          onToggleSimulatorMode={() => setSimulatorMode((s) => !s)}
          compassPermissionState={sensorPermissionState}
          onRequestCompassPermission={() => void requestSensorPermissions()}
          userDisplayName={user?.displayName ?? null}
          userEmail={user?.email ?? null}
          authLoading={authLoading}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          playerName={playerName}
          onPlayerNameChange={setPlayerName}
          onCreate2v2Match={() => handleCreateRoom('2v2')}
          onCreateFfaMatch={() => handleCreateRoom('ffa')}
          onJoinMatch={handleJoinMatch}
          onStartLocal2v2Lobby={handleStartLocal2v2Lobby}
          onStartSoloPractice={handleStartSoloPractice}
          lobbyError={lobbyError}
          busyAction={busyAction}
          personalBest={personalBest}
        />
      )}

      {/* Pre-Match 2v2 / FFA Multiplayer Lobby */}
      {phase === 'lobby' && roomData && (
        <LobbyModal
          room={roomData}
          players={remotePlayers}
          selfUid={effectiveSelfUid}
          lootCount={loot.length}
          starting={startingMatch}
          isLocalBotRoom={isLocal2v2}
          onSwitchTeam={handleSwitchTeam}
          onToggleReady={handleToggleReady}
          onToggleFillWithBots={handleToggleFillWithBots}
          onStartMatch={() => void handleHostStartMatch()}
          onLeaveRoom={handleExitToTitle}
        />
      )}

      {/* Active Gameplay Viewport + 3D First-Person Weapon + Tactical HUD */}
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
              selfUid={effectiveSelfUid}
              simulatedTargets={simulatedTargets}
              isMultiplayer={isFirebaseRoom}
              matchMode={roomData?.mode || 'ffa'}
              selfTeam={selfTeam}
              showDebugBoxes={showDebugBoxes}
            />
          )}

          {/* Shrinking Blue Zone Edge Vignette Pulse (suppressed during 20s Prep Phase) */}
          {isOutsideZone && !prepState.blueZonePaused && (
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

          {/* Transparent Three.js First-Person 3D Weapon Viewmodel (z-[12]: ABOVE video, BELOW HUD) */}
          <FirstPersonWeaponCanvas
            activeWeaponId={activeWeaponId}
            scoped={scoped}
            fireSeq={fireSeq}
            reloadSeq={reloadSeq}
            visible={!mapExpanded}
            knockedDown={selfKnockedDown}
            motionRef={motionRef}
            onReloadComplete={handleReloadComplete}
            onHudTransform={handleHudMotionTransform}
          />

          {/* Smoke Grenade Translucent Cloud Overlay */}
          {!mapExpanded && <SmokeOverlay smokeId={smokeEffectId} />}

          {/* Subtle 3D Gyro Parallax & 50ms Fire Micro-Shake Layer for Crosshair + AR Overlay */}
          <div
            ref={hudParallaxRef}
            className="pointer-events-none fixed inset-0 z-20 will-change-transform"
          >
            {!mapExpanded && (
              <ArLootOverlay
                projectedLoot={projectedLoot}
                onPickUp={(lootId) => void handlePickUpLoot(lootId)}
              />
            )}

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
          </div>

          {/* Top Left: Settings + Audio (Row 1), Weapon Pills (Row 2), Active Weapon Card (Row 3), 2v2 Teammate Status Pill (Row 4) */}
          {!mapExpanded && (
            <TopLeftHud
              player={player}
              muted={muted}
              reloading={reloading}
              activeRoomCode={roomData?.code ?? activeRoomCode}
              teammateStatus={teammateStatus}
              onOpenSettings={() => {
                setBackpackOpen(false);
                setPhase('paused');
              }}
              onToggleMute={handleToggleMute}
              onSelectWeapon={handleSelectWeapon}
            />
          )}

          {/* Top Center: Live Compass + 2v2 Team Scoreboard (or Alive) + Zone Timer */}
          <CompassBar
            headingDeg={headingDeg}
            aliveCount={player.aliveCount}
            zoneSecondsLeft={zone.secondsUntilNextShrink}
            zoneRadiusMeters={zone.radiusMeters}
            zonePhase={zone.phase}
            isOutsideZone={isOutsideZone}
            distanceFromZoneEdge={distanceFromZoneEdge}
            prepPaused={prepState.blueZonePaused}
            teamScoreboard={
              teamCounts
                ? {
                    alphaAlive: teamCounts.alphaAlive,
                    bravoAlive: teamCounts.bravoAlive,
                    selfTeam,
                  }
                : null
            }
          />

          {/* 20-Second "TAKE COVER" Preparation Countdown & 1.5s "COMBAT LIVE — ENGAGE!" Flash */}
          {!mapExpanded && (
            <PrepPhaseBanner
              isPrepPhase={prepState.isPrepPhase}
              isCombatLiveFlash={prepState.isCombatLiveFlash}
              remainingSeconds={prepState.remainingSeconds}
              progressRatio={prepState.progressRatio}
              simulatorMode={simulatorMode}
            />
          )}

          {/* Top Right: Compact Leaflet Mini-Map (Cyan Teammate Arrow + 3s Enemy Gunshot Pings in 2v2) */}
          <TacticalMap
            playerCoords={coords}
            headingDeg={headingDeg}
            zone={zone}
            loot={loot}
            remotePlayers={remotePlayers}
            selfUid={effectiveSelfUid}
            matchMode={roomData?.mode || 'ffa'}
            selfTeam={selfTeam}
            expanded={mapExpanded}
            onToggleExpand={() => {
              setBackpackOpen(false);
              setMapExpanded((m) => !m);
            }}
          />

          {/* Right Middle (below mini-map): Indoor Simulator Controls */}
          {simulatorMode && !mapExpanded && (
            <SimulatorControls
              headingDeg={headingDeg}
              onHeadingChange={(deg) => setHeadingDeg(normalizeAngleDegrees(deg))}
              onStepDirection={handleSimulatorStep}
            />
          )}

          {/* 2v2 Knockdown Bleed-out, 3s Revive Channel Button & Friendly-Fire Warning */}
          {!mapExpanded && isTeamMatch2v2 && (
            <KnockdownReviveHud
              selfKnockedDown={selfKnockedDown}
              selfBleedOutSeconds={selfBleedOutSeconds}
              teammateKnockedDown={Boolean(teammate?.knockedDown && teammate.isAlive)}
              teammateName={teammate?.name ?? null}
              teammateDistanceMeters={teammateDistance}
              teammateBleedOutSeconds={teammateStatus?.bleedOutSecondsLeft ?? 0}
              canReviveNow={reviveCheck.canRevive}
              revivingProgress={revivingProgress}
              friendlyFireWarning={friendlyFireWarning}
              onStartRevive={handleStartRevive}
              onCancelRevive={handleCancelRevive}
            />
          )}

          {/* Bottom Left: Compact Utility Column (Backpack, Medkit, Smoke) + Kill Feed underneath */}
          {!mapExpanded && (
            <BottomLeftUtilityHud
              player={player}
              killFeed={killFeed}
              backpackOpen={backpackOpen}
              onToggleBackpack={() => setBackpackOpen((o) => !o)}
              onUseMedkit={handleUseMedkit}
              onThrowSmoke={handleThrowSmoke}
              onApplyArmorPlate={handleApplyArmorPlate}
            />
          )}

          {/* Floating Bangla Combat Voice Callout Badge */}
          {!mapExpanded && phase === 'playing' && (
            <VoiceCalloutBadge callout={voiceCallout} />
          )}

          {/* Bottom Center (Ultra-Compact Shield & HP) + Bottom Right (Vertical RLD / 2X / FIRE Column) */}
          {!mapExpanded && (
            <WeaponHud
              player={player}
              scoped={scoped}
              reloading={reloading || selfKnockedDown}
              weaponsLocked={prepState.weaponsLocked || selfKnockedDown}
              onFire={() => void handleFire()}
              onReload={handleReload}
              onToggleScope={() => setScoped((s) => !s)}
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
          deshiVoiceEnabled={deshiVoiceEnabled}
          onToggleDeshiVoice={handleToggleDeshiVoice}
          isMultiplayer={isFirebaseRoom || isLocal2v2}
          roomCode={roomData?.code ?? activeRoomCode}
          onResume={() => setPhase('playing')}
          onRestart={handleStartSoloPractice}
          onExitToTitle={handleExitToTitle}
        />
      )}

      {/* Victory / Defeat / 2v2 Team Scoreboard & Rematch Modal */}
      {phase === 'gameover' && matchStats && (
        <GameOverModal
          stats={matchStats}
          winnerName={roomData?.winnerName || playerName}
          isMultiplayer={isFirebaseRoom}
          is2v2={isTeamMatch2v2}
          winnerTeam={matchStats.winnerTeam ?? roomData?.winnerTeam ?? 'none'}
          scoreboardPlayers={remotePlayers}
          selfUid={effectiveSelfUid}
          isRoomHost={isRoomHost}
          returningToLobby={returningToLobby}
          onPlayAgain={handleStartSoloPractice}
          onReturnToLobby={isTeamMatch2v2 ? () => void handleReturnToLobby() : undefined}
          onExitToTitle={handleExitToTitle}
        />
      )}
    </div>
  );
}
