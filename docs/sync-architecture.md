# AnchorMem Sync Architecture

## Summary

This document fixes the next-phase sync design for AnchorMem. It is intentionally design-only. No sync runtime, cloud backend, or encryption implementation is part of the current milestone.

## Scope

In scope:

- single-user, multi-device sync
- append-log based synchronization
- replay and materialization on each device

Out of scope:

- collaboration
- shared workspaces
- syncing `memory_embeddings`
- syncing `memory_fts`
- encryption implementation details

## Source of Truth

The sync source of truth is `memory_events`.

Not synced:

- `memories`
- `memory_embeddings`
- `memory_fts`

Rationale:

- `memories` is a materialized projection of the event stream.
- `memory_embeddings` and `memory_fts` are rebuildable indexes and should remain local.

## Initial Topology

The first sync implementation will use:

- server-ordered append log
- per-client cursor
- push then pull replication

Each device:

- writes local events
- uploads unseen events with idempotent push
- pulls newer server-ordered events after its cursor
- rematerializes local state from merged events

## Event Envelope

Every synced event will contain:

- `eventId`
- `memoryId`
- `deviceId`
- `eventType`
- `occurredAt`
- `sequence`
- `schemaVersion`
- `payload`
- `contentHash`

## Materialization Model

Devices do not sync graph state or denormalized rows directly.

Instead, each device:

1. receives ordered events
2. applies merge/conflict rules
3. updates local `memories`
4. rebuilds `memory_links` as derived state where necessary
5. rebuilds embeddings and FTS locally

## Conflict Rules

### Write vs Write on Same `canonicalKey`

- newer `occurredAt` wins
- tie-breaker is lexicographic `(deviceId, sequence)`

### Soft Delete vs Write

- newer event wins using the same ordering rule

### Hard Delete

- creates a tombstone event
- dominates all older write or soft-delete events
- must remain replayable so devices cannot resurrect deleted content from stale local projections

### Supersede Chain

- not synced as separate graph state
- represented as materialized derived state from the ordered event stream

## Future Sync API

These endpoints are fixed for the next phase.

### `POST /sync/push`

Purpose:

- upload one or more locally generated events

Requirements:

- idempotent by `eventId`
- server assigns canonical ordering metadata if needed
- response includes accepted event IDs and latest server cursor

### `GET /sync/pull?cursor=...`

Purpose:

- fetch all events strictly newer than the provided cursor

Requirements:

- stable ordering
- resumable pagination if needed
- response includes next cursor

## Cursor Semantics

- Cursor is opaque to clients.
- Cursor represents a position in the server-ordered event log.
- Clients must persist the last fully applied cursor locally.

## Replay and Failure Behavior

- `push` must be safe to retry.
- Duplicate `eventId` submissions must not create duplicate server events.
- Clients must treat partially applied pulls as incomplete until the final cursor is committed.
- Crash recovery replays from the last committed cursor.

## Bootstrap Flow for a New Device

1. Device creates or imports identity and local storage.
2. Device starts with an empty cursor.
3. Device performs `GET /sync/pull?cursor=` against the empty state.
4. Device replays the full event log locally.
5. Device rebuilds FTS and embeddings after projection.

## Encryption Note

Encryption is a future phase.

Locked assumption for the next phase:

- sync payloads will eventually be encrypted
- encryption design must wrap `memory_events` payloads
- this document does not select the crypto mechanism yet

## Future Migrations

- device registration and rotation
- encrypted event payload envelope
- compaction/snapshot strategy
- partial-history bootstrap
- background projection rebuild optimization
