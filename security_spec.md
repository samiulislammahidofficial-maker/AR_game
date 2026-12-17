# Security Specification — DROPZONE AR Multiplayer

## 1. Data Invariants
1. A room document ID (`roomId`) MUST be a 4-character uppercase alphanumeric Room Code (`^[A-Z0-9]{4}$`), matching `data.code`.
2. Only verified authenticated users (`request.auth != null && request.auth.token.email_verified == true`) can read or write match documents.
3. No unauthenticated or non-member list scraping: `rooms` cannot be listed globally; clients must look up a specific Room Code (`get`), and subcollections (`players`, `loot`, `events`) require active membership in `/rooms/{roomId}/players/{uid}` (or Host identity).
4. Once a room reaches `status == "finished"`, no further updates are permitted (Terminal State Locking).
5. `hostId`, `code`, and `createdAt` on a Room are immutable after creation.
6. Only the Room Host may start the match, update Blue Zone shrink coordinates/radius, or spawn loot items.
7. Loot items can only transition from `taken: false` to `taken: true` with `takenBy == request.auth.uid`, affecting only `['taken', 'takenBy', 'updatedAt']`.
8. Opponents in the same room can register combat damage on another alive player ONLY by updating `['hp', 'armor', 'isAlive', 'updatedAt']` with `incoming().hp <= existing().hp` and `incoming().armor <= existing().armor`.
9. All timestamps (`createdAt`, `updatedAt`, `joinedAt`) must strictly equal `request.time`.
10. Kill feed events are append-only (`actorId == request.auth.uid`); updates and deletes are forbidden.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Room Create**: `request.auth == null` creating `/rooms/X7K2`.
2. **Unverified Email Spoof**: `email_verified: false` attempting to create `/rooms/X7K2`.
3. **Ghost / Shadow Field Injection**: Creating `/rooms/X7K2` with extra field `isAdmin: true`.
4. **Host Identity Spoofing**: Creating `/rooms/X7K2` with `hostId: "victim-uid"` when `auth.uid == "attacker-uid"`.
5. **ID Poisoning**: Creating `/rooms/AAAA_1500_CHAR_JUNK` failing `^[A-Z0-9]{4}$`.
6. **Client Timestamp Forgery**: Creating `/rooms/X7K2` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
7. **Non-Host Zone Tampering**: Non-host player updating `zoneRadius: 999` on `/rooms/X7K2`.
8. **Terminal State Resurrection**: Updating `/rooms/X7K2` from `status: "finished"` back to `status: "playing"`.
9. **Loot Double-Claim / Re-Open**: Updating `/rooms/X7K2/loot/loot-1` from `taken: true` back to `taken: false`.
10. **Opponent Healing / Weapon Hijack**: Another player updating `weapon: "pistol"` or increasing `hp` on `/rooms/X7K2/players/victim`.
11. **Outsider Subcollection Read**: Authenticated user who is NOT in `/rooms/X7K2/players` reading `/rooms/X7K2/events`.
12. **Kill Feed Forgery**: Player posting `/rooms/X7K2/events/ev1` with `actorId: "someone-else"` or `text` exceeding 140 chars.
