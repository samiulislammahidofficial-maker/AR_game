import {
  collection,
  doc,
  getDoc,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type {
  BlueZoneState,
  Coordinates,
  KillFeedEntry,
  LootItem,
  MultiplayerRoom,
  RemotePlayer,
  WeaponId,
} from '../types/game';
import {
  createInitialBlueZone,
  generateLootDrops,
  generateRoomCode,
  sanitizePlayerName,
  sanitizeRoomCode,
} from './combat';

function clampNum(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

export async function createMultiplayerRoom(
  playerName: string,
  startCoords: Coordinates,
  heading: number,
): Promise<{ roomCode: string; zone: BlueZoneState; loot: LootItem[] }> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in with Google to create a multiplayer match.');

  const cleanName = sanitizePlayerName(playerName) || 'Commander';
  const safeLat = clampNum(startCoords.lat, -90, 90);
  const safeLng = clampNum(startCoords.lng, -180, 180);
  const safeHeading = clampNum(((heading % 360) + 360) % 360, 0, 360);

  // Pick a unique 4-character Room Code
  let roomCode = generateRoomCode();
  for (let attempt = 0; attempt < 6; attempt++) {
    const candidateRef = doc(db, 'rooms', roomCode);
    try {
      const snap = await getDoc(candidateRef);
      if (!snap.exists()) break;
      roomCode = generateRoomCode();
    } catch {
      break;
    }
  }

  const zone = createInitialBlueZone({ lat: safeLat, lng: safeLng });
  const loot = generateLootDrops({ lat: safeLat, lng: safeLng }, 8, 45);
  const roomPath = `rooms/${roomCode}`;

  try {
    await setDoc(doc(db, 'rooms', roomCode), {
      code: roomCode,
      hostId: user.uid,
      status: 'lobby',
      zoneCenterLat: clampNum(zone.center.lat, -90, 90),
      zoneCenterLng: clampNum(zone.center.lng, -180, 180),
      zoneRadius: zone.radiusMeters,
      zonePhase: zone.phase,
      secondsUntilNextShrink: zone.secondsUntilNextShrink,
      winnerId: '',
      winnerName: '',
      playerCount: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, roomPath);
  }

  // Batch-write host player + 8 loot drops so everyone sees exact same loot coordinates
  const batch = writeBatch(db);
  batch.set(doc(db, 'rooms', roomCode, 'players', user.uid), {
    uid: user.uid,
    name: cleanName,
    isHost: true,
    lat: safeLat,
    lng: safeLng,
    heading: safeHeading,
    hp: 100,
    armor: 25,
    weapon: 'pistol',
    isAlive: true,
    eliminations: 0,
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  for (const item of loot) {
    batch.set(doc(db, 'rooms', roomCode, 'loot', item.id), {
      id: item.id,
      name: item.name.slice(0, 40),
      category: item.category,
      rarity: item.rarity,
      weaponId: item.weaponId ?? '',
      armorAmount: item.armorAmount ?? 0,
      ammoAmount: item.ammoAmount ?? 0,
      lat: clampNum(item.coords.lat, -90, 90),
      lng: clampNum(item.coords.lng, -180, 180),
      taken: false,
      takenBy: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${roomPath}/init`);
  }

  return { roomCode, zone, loot };
}

export async function joinMultiplayerRoom(
  rawCode: string,
  playerName: string,
  startCoords: Coordinates,
  heading: number,
): Promise<{ roomCode: string; room: MultiplayerRoom }> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in with Google to join a multiplayer match.');

  const roomCode = sanitizeRoomCode(rawCode);
  if (roomCode.length !== 4) {
    throw new Error('Enter a valid 4-character Room Code (e.g. X7K2).');
  }

  const cleanName = sanitizePlayerName(playerName) || 'Operator';
  const roomRef = doc(db, 'rooms', roomCode);
  const roomPath = `rooms/${roomCode}`;

  let roomSnap;
  try {
    roomSnap = await getDoc(roomRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, roomPath);
  }

  if (!roomSnap.exists()) {
    throw new Error(`Room ${roomCode} was not found. Double-check the code.`);
  }

  const data = roomSnap.data();
  const room: MultiplayerRoom = {
    code: String(data.code),
    hostId: String(data.hostId),
    status: data.status as MultiplayerRoom['status'],
    zoneCenterLat: Number(data.zoneCenterLat),
    zoneCenterLng: Number(data.zoneCenterLng),
    zoneRadius: Number(data.zoneRadius),
    zonePhase: Number(data.zonePhase),
    secondsUntilNextShrink: Number(data.secondsUntilNextShrink),
    winnerId: String(data.winnerId ?? ''),
    winnerName: String(data.winnerName ?? ''),
    playerCount: Number(data.playerCount ?? 1),
  };

  const playerRef = doc(db, 'rooms', roomCode, 'players', user.uid);
  const existingPlayerSnap = await getDoc(playerRef).catch(() => null);

  if (!existingPlayerSnap?.exists()) {
    if (room.status !== 'lobby') {
      throw new Error(`Match ${roomCode} has already started or finished.`);
    }

    const batch = writeBatch(db);
    batch.set(playerRef, {
      uid: user.uid,
      name: cleanName,
      isHost: room.hostId === user.uid,
      lat: clampNum(startCoords.lat, -90, 90),
      lng: clampNum(startCoords.lng, -180, 180),
      heading: clampNum(((heading % 360) + 360) % 360, 0, 360),
      hp: 100,
      armor: 25,
      weapon: 'pistol',
      isAlive: true,
      eliminations: 0,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(roomRef, {
      playerCount: increment(1),
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${roomPath}/players/${user.uid}`);
    }
  }

  return { roomCode, room };
}

export async function startMultiplayerMatch(roomCode: string, zone: BlueZoneState): Promise<void> {
  const path = `rooms/${roomCode}`;
  try {
    await updateDoc(doc(db, 'rooms', roomCode), {
      status: 'playing',
      zoneCenterLat: clampNum(zone.center.lat, -90, 90),
      zoneCenterLng: clampNum(zone.center.lng, -180, 180),
      zoneRadius: clampNum(zone.radiusMeters, 0, 1000),
      zonePhase: clampNum(zone.phase, 1, 20),
      secondsUntilNextShrink: clampNum(zone.secondsUntilNextShrink, 0, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncHostZoneState(roomCode: string, zone: BlueZoneState): Promise<void> {
  const path = `rooms/${roomCode}`;
  try {
    await updateDoc(doc(db, 'rooms', roomCode), {
      zoneRadius: clampNum(zone.radiusMeters, 0, 1000),
      zonePhase: clampNum(zone.phase, 1, 20),
      secondsUntilNextShrink: clampNum(Math.round(zone.secondsUntilNextShrink), 0, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncSelfPlayerState(
  roomCode: string,
  payload: {
    lat: number;
    lng: number;
    heading: number;
    hp: number;
    armor: number;
    weapon: WeaponId;
    isAlive: boolean;
    eliminations: number;
  },
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const path = `rooms/${roomCode}/players/${uid}`;
  try {
    await updateDoc(doc(db, 'rooms', roomCode, 'players', uid), {
      lat: clampNum(payload.lat, -90, 90),
      lng: clampNum(payload.lng, -180, 180),
      heading: clampNum(((payload.heading % 360) + 360) % 360, 0, 360),
      hp: clampNum(Math.round(payload.hp), 0, 100),
      armor: clampNum(Math.round(payload.armor), 0, 100),
      weapon: payload.weapon,
      isAlive: payload.isAlive,
      eliminations: clampNum(Math.round(payload.eliminations), 0, 100),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function claimMultiplayerLoot(roomCode: string, lootId: string): Promise<boolean> {
  const uid = auth.currentUser?.uid;
  if (!uid) return false;
  const path = `rooms/${roomCode}/loot/${lootId}`;
  try {
    await updateDoc(doc(db, 'rooms', roomCode, 'loot', lootId), {
      taken: true,
      takenBy: uid,
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    // If another player already claimed it milliseconds earlier, fail gracefully
    if (error instanceof Error && error.message.includes('permission')) {
      return false;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function registerMultiplayerHit(
  roomCode: string,
  targetUid: string,
  nextHp: number,
  nextArmor: number,
  isAlive: boolean,
): Promise<void> {
  const path = `rooms/${roomCode}/players/${targetUid}`;
  try {
    await updateDoc(doc(db, 'rooms', roomCode, 'players', targetUid), {
      hp: clampNum(Math.round(nextHp), 0, 100),
      armor: clampNum(Math.round(nextArmor), 0, 100),
      isAlive,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function broadcastKillFeedEvent(
  roomCode: string,
  event: {
    text: string;
    kind: KillFeedEntry['kind'];
    targetId?: string;
    weapon?: string;
  },
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const eventId = `ev-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const path = `rooms/${roomCode}/events/${eventId}`;
  try {
    await setDoc(doc(db, 'rooms', roomCode, 'events', eventId), {
      text: event.text.slice(0, 140),
      kind: event.kind,
      actorId: uid,
      targetId: (event.targetId ?? '').slice(0, 128),
      weapon: (event.weapon ?? '').slice(0, 24),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function declareRoomWinner(
  roomCode: string,
  winnerId: string,
  winnerName: string,
): Promise<void> {
  const path = `rooms/${roomCode}`;
  try {
    await updateDoc(doc(db, 'rooms', roomCode), {
      status: 'finished',
      winnerId: winnerId.slice(0, 128),
      winnerName: sanitizePlayerName(winnerName) || 'Champion',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeToRoom(
  roomCode: string,
  onRoom: (room: MultiplayerRoom) => void,
  onPlayers: (players: RemotePlayer[]) => void,
  onLoot: (loot: LootItem[]) => void,
  onEvents: (events: KillFeedEntry[]) => void,
  onError: (err: Error) => void,
): Unsubscribe {
  const unsubRoom = onSnapshot(
    doc(db, 'rooms', roomCode),
    (snap) => {
      if (!snap.exists()) return;
      const d = snap.data();
      onRoom({
        code: String(d.code),
        hostId: String(d.hostId),
        status: d.status as MultiplayerRoom['status'],
        zoneCenterLat: Number(d.zoneCenterLat),
        zoneCenterLng: Number(d.zoneCenterLng),
        zoneRadius: Number(d.zoneRadius),
        zonePhase: Number(d.zonePhase),
        secondsUntilNextShrink: Number(d.secondsUntilNextShrink),
        winnerId: String(d.winnerId ?? ''),
        winnerName: String(d.winnerName ?? ''),
        playerCount: Number(d.playerCount ?? 1),
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, `rooms/${roomCode}`);
      } catch (e) {
        onError(e as Error);
      }
    },
  );

  const unsubPlayers = onSnapshot(
    query(collection(db, 'rooms', roomCode, 'players'), limit(50)),
    (snap) => {
      const list: RemotePlayer[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          uid: String(d.uid),
          name: String(d.name),
          isHost: Boolean(d.isHost),
          lat: Number(d.lat),
          lng: Number(d.lng),
          heading: Number(d.heading),
          hp: Number(d.hp),
          armor: Number(d.armor),
          weapon: (d.weapon as WeaponId) || 'pistol',
          isAlive: Boolean(d.isAlive),
          eliminations: Number(d.eliminations ?? 0),
        };
      });
      onPlayers(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, `rooms/${roomCode}/players`);
      } catch (e) {
        onError(e as Error);
      }
    },
  );

  const unsubLoot = onSnapshot(
    query(collection(db, 'rooms', roomCode, 'loot'), limit(32)),
    (snap) => {
      const list: LootItem[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: String(d.id),
          name: String(d.name),
          category: d.category as LootItem['category'],
          rarity: d.rarity as LootItem['rarity'],
          weaponId: d.weaponId ? (d.weaponId as WeaponId) : undefined,
          armorAmount: Number(d.armorAmount ?? 0),
          ammoAmount: Number(d.ammoAmount ?? 0),
          coords: {
            lat: Number(d.lat),
            lng: Number(d.lng),
          },
          collected: Boolean(d.taken),
        };
      });
      onLoot(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, `rooms/${roomCode}/loot`);
      } catch (e) {
        onError(e as Error);
      }
    },
  );

  const unsubEvents = onSnapshot(
    query(
      collection(db, 'rooms', roomCode, 'events'),
      orderBy('createdAt', 'desc'),
      limit(12),
    ),
    (snap) => {
      const list: KillFeedEntry[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        const ts =
          d.createdAt && typeof d.createdAt.toMillis === 'function'
            ? d.createdAt.toMillis()
            : Date.now();
        return {
          id: docSnap.id,
          text: String(d.text),
          kind: (d.kind as KillFeedEntry['kind']) || 'system',
          timestamp: ts,
        };
      });
      onEvents(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, `rooms/${roomCode}/events`);
      } catch (e) {
        onError(e as Error);
      }
    },
  );

  return () => {
    unsubRoom();
    unsubPlayers();
    unsubLoot();
    unsubEvents();
  };
}
