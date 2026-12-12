# AYA Security Specification

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections (`chats`, `messages`, `projects`, `tasks`) belongs strictly to the authenticated, email-verified user whose `request.auth.uid == userId`.
2. Every `ChatMessage` under `/users/{userId}/chats/{chatId}/messages/{messageId}` cannot exist without an existing parent `/users/{userId}/chats/{chatId}` document, and its `chatId` and `userId` fields must match the path variables.
3. All document IDs (`userId`, `chatId`, `messageId`, `projectId`, `taskId`) must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
4. All `createdAt` and `updatedAt` timestamps must equal `request.time` on creation, `createdAt` and ownership IDs (`uid`, `userId`, `chatId`) are immutable after creation, and `updatedAt` must equal `request.time` on updates.
5. `UserProfile` contains PII (`email`); reads and lists are strictly restricted to the owner (`request.auth.uid == userId`).
6. No unvalidated keys ("ghost fields") or oversized strings are allowed; every `create` uses `hasAll` + `hasOnly` and every `update` uses `affectedKeys().hasOnly(...)` wrapped by `isValid[Entity]()`.
7. Once a `WorkspaceTask` reaches `status == 'completed'`, terminal state locking prevents modifying its core task definition unless explicitly toggled or owned cleanly — wait: for tasks, we lock completed tasks against changing `type`, `durationSeconds`, or `title` once `status == 'completed'`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Identity Spoofing (Profile Create)**: Authenticated user `alice` tries to create `/users/bob` with `uid: "bob"`. Expected: `PERMISSION_DENIED`.
2. **Cross-Tenant Chat Read/List**: User `alice` tries to list `/users/bob/chats`. Expected: `PERMISSION_DENIED`.
3. **Unverified Email Write**: User with `email_verified: false` attempts to write `/users/alice/projects/proj1`. Expected: `PERMISSION_DENIED`.
4. **Ghost / Shadow Field Injection**: Owner `alice` writes `/users/alice` including an extra field `isAdmin: true`. Expected: `PERMISSION_DENIED`.
5. **Orphaned Message Write**: Owner `alice` attempts to create `/users/alice/chats/nonexistent_chat/messages/m1`. Expected: `PERMISSION_DENIED`.
6. **Chat ID Mismatch**: Owner `alice` creates `/users/alice/chats/chat1/messages/m1` with `chatId: "chat2"`. Expected: `PERMISSION_DENIED`.
7. **Timestamp Forgery**: Owner `alice` creates `/users/alice/projects/p1` with `createdAt` set to a past client timestamp instead of `request.time`. Expected: `PERMISSION_DENIED`.
8. **Immutable Field Mutation**: Owner `alice` updates `/users/alice/chats/c1` changing `userId` or `createdAt`. Expected: `PERMISSION_DENIED`.
9. **Path ID Poisoning**: User attempts to create `/users/alice/tasks/bad..id!@#` with invalid characters or >128 chars. Expected: `PERMISSION_DENIED`.
10. **Value Poisoning on Update**: Owner updates `/users/alice/tasks/t1` with `title` of 5,000 characters (exceeds 200 char limit) or invalid `status: "hacked"`. Expected: `PERMISSION_DENIED`.
11. **Terminal State Violation**: Owner attempts to mutate `title` or `type` of a `WorkspaceTask` whose existing `status` is `'completed'`. Expected: `PERMISSION_DENIED`.
12. **Type Spoofing on Robot Config**: Owner updates `/users/alice` setting `robotConfig.color` to a number `12345` instead of a string. Expected: `PERMISSION_DENIED`.
