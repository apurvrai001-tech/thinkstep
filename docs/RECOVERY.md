# Owner-controlled credential recovery

TASK19F-NEON-SCHEDULER added private encrypted supplement ~/.local/share/thinkstep-recovery/offdevice-neon-retention19F-v2. It contains eight exact retention source files, six restricted Neon secret overrides, disabled config and provisioning receipt. Existing independent recovery.key is excluded; prior packages unchanged. Run SHA256SUMS and bundled verify.mjs using the independent key for no-plaintext verification. Local authenticated byte-exact verification passed; off-device verification remains explicitly deferred. Actual restore needs separate approval/new private destinations and must keep execution/trigger disabled; never restore quota state. Function/trigger IDs and activation sequence are in SCHEDULER-REPLACEMENT.md.

TASK19B5 created and verified the retention/Redis-inclusive offdevice-19B5 package using the existing AES-256-GCM mechanism, recovery key and fresh nonce. It matches the unchanged publication .env.local, separate original .env.staging-owner, four operator-only retention files and two new scoped Redis identity files byte-for-byte. The earlier TASK19B2/TASK18E3 envelopes remain intact. The backup includes the current replacement Gemini credential, restricted runtime/policy Neon URLs, restricted Redis token, all versions and active selections of four key rings, admission HMAC, service pins, exercise identity and stored disabled gates. Separate owner configuration remains separately restored; never merge it into runtime configuration.

Quota receipt and epoch/allocation remain absent. The retention URL/password, psql service and CA files are included separately under retention/; worker and heartbeat-reader tokens are under redis/. They are not added to the application runtime environment. The bounded acceptance is closed. Redis counters, database rows, Vercel settings and the unpublished application changes are outside this credential backup. Record the approved source/worktree separately; the current public commit alone does not recreate the unpublished local live integration.

The verified package is at ~/.local/share/thinkstep-recovery/offdevice-19B5. It contains ciphertext, the version-3-compatible recovery utility, manifest, these instructions and SHA256SUMS. The prior offdevice-19B2 package is retained but lacks the new Redis identities. Its recovery key remains at ~/.config/thinkstep-recovery/staging-C/recovery.key. The package excludes the key. Earlier backups and the current key are retained unchanged. File modes are 0600 inside owner-owned 0700 directories. No transfer has been made.

## Manual off-device transfer

1. Select two existing, independently protected off-device destinations. Use an existing private external drive or existing storage account for package A. Use a separate offline device or independently protected existing vault/account for key B. Keep their recovery access independent; placing two folders in one account does not provide that separation. No new subscription is required.
2. Copy the entire offdevice-19B5 folder to destination A using Finder or the storage provider's normal upload UI. Copy that folder only. Its contents should be credentials.aesgcm.json, recover.mjs, manifest.json, RECOVERY.md and SHA256SUMS.
3. Transfer only the existing recovery.key from its separate source directory to destination B. Use the owner's ordinary protected device/vault transfer, without opening the file in a terminal or message. Keep the binary 32-byte file intact. Do not place it beside the ciphertext or use the same storage-account credentials for both destinations.
4. Retrieve both copies to a trusted owner-controlled recovery machine. Keep the retrieved key in a private directory with mode 0700 and file mode 0600, using existing encrypted device storage where filesystem permission protection is unavailable. Verify the retrieved package from inside its directory:

```sh
shasum -a 256 -c SHA256SUMS
node recover.mjs credentials.aesgcm.json /absolute/private/path/to/recovery.key
```

Use Node.js 24. The second command decrypts/authenticates in memory, prints only “Encrypted recovery verified” on success and writes no plaintext. A substituted ciphertext/tag or wrong key fails verification. SHA256SUMS detects transfer corruption; AES-GCM authentication protects encrypted contents. Obtain this instruction and expected package manifest through the trusted owner-local copy if recovery-tool integrity is in doubt.

5. Confirm that the independent off-device copies pass recovery. Only when an actual restore is needed, supply a third argument naming a nonexistent private destination:

```sh
umask 077
node recover.mjs credentials.aesgcm.json /absolute/private/path/to/recovery.key /absolute/private/path/to/new-restore
```

The utility refuses to overwrite an existing destination. It creates directories mode 0700 and runtime.env/owner.env, retention/{connection.env,pg_service.conf,pgpass,root.crt} and redis/{worker.env,reader.env} files mode 0600. The new authenticated payload is version 3; use its bundled recover.mjs, which also handles older version-1/2 payloads. Older utilities reject the new payload rather than silently omitting Redis identities. It verifies authenticated content before writing. If a filesystem failure leaves a partial destination, inspect its private metadata and choose a new destination; never display recovered contents to diagnose the failure. Remove temporary restored plaintext after verification.

Install runtime.env only into the approved publication worktree's private .env.local. Install owner.env only into the separate administrative configuration location. Install retention/ and redis/ only into the operator-private ~/.config/thinkstep-retention directory; never merge them into runtime.env. The Redis reader token alone may later be installed in Vercel under separate approval; the worker token never belongs there. Verify file ownership/modes and Git exclusion before use. Preserve stored live and quota-confirmation flags at 0. Restore does not authorize provider calls, infrastructure mutations, quota ledger initialization, old-key reactivation or deployment. Reconcile current service identity, key validity and quota authority under a separately approved task before enabling anything. Preserve database/Redis daily reservations; never infer a fresh budget from recovered files.

Keep earlier decrypt-key versions while approved retained database/backup envelopes need them. This task rotates or generates no key. The current active replacement was verified present in the archive, but no provider authentication was performed. TASK19B2 authenticated only the new restricted retention login and executed the read-only preflight, not cleanup. Its password was generated with 256 bits of randomness; no existing credential/key was rotated.

## Owner confirmation

Confirm all of the following without sending any file contents or secret values:

- Package A is stored off this Mac, and its checksums pass after retrieval.
- Key B is off this Mac in independently protected storage, separated from A.
- Both destinations remain accessible if this Mac is lost, with independent recovery methods.
- The recovered pair passes the no-plaintext recovery command on a trusted machine.
- The separately required source/worktree and database recovery arrangements are accounted for.

Until those confirmations arrive, off-device recovery remains pending. Local authenticated recovery was verified during TASK18E3, including exact runtime/owner recovery to temporary private files, permission checks and bad-tag rejection. Temporary plaintext files were removed afterward. The staged package remains outside Git.

## TASK19B2 current verification

Latest transfer package: five files,585,568bytes, outside Git; existing independent recovery.key excluded. Manifest/checksums passed. Verified authenticated recovery of runtime.env, owner.env and all four retention files, byte-exactness/permissions, no-overwrite refusal and tampered-tag rejection; temporary restored plaintext removed. New utility verifies old and new payloads; original old utility rejects payload2. No off-device upload occurred. Owner must transfer/retrieve/confirm the NEW package with the existing separately stored key; earlier package confirmation alone would not cover retention credentials. Source/database/Redis/Vercel recovery remain separate tasks.

## TASK19B5 current verification

Latest package is offdevice-19B5: five files, 584,792 bytes, outside Git; independent recovery.key excluded. It contains eight authenticated private files: runtime, owner, four retention files and two Redis ACL token files. SHA256SUMS passed; authenticated no-plaintext recovery, byte-exact eight-file restore, 0700/0600 permissions, no-overwrite refusal and tampered-tag rejection passed. Temporary plaintext restore was removed. The previous offdevice-19B2 package remains unchanged but is no longer sufficient to recover the new Redis identities. No off-device upload occurred; owner must transfer and retrieve the new package and independent key, then confirm recovery without sending contents. Redis ledger state and historical quota reservations are never restored from this package.


## TASK19C source and content recovery

Prepared owner-private `~/.local/share/thinkstep-recovery/offdevice-19C` using the existing independent recovery key, AES-256-GCM and a distinct authenticated context. It contains four encrypted artifacts: a 250-file snapshot of tracked and reviewed untracked source (including required audio), a verified Git bundle of HEAD and v1.0.0/v1.0.1 history, the four curriculum tables as JSON, and an explicit content restore SQL script. Total package size at preparation: 12,142,939 bytes. Source manifest records file hashes and original HEAD. Ignored/private configuration, learner sessions and Redis state are excluded. The database export used pinned direct certificate-verified TLS and a repeatable-read READ ONLY transaction; each curriculum table contains one row. No hosted write occurred.

Keep BOTH offdevice-19B5 and offdevice-19C at destination A; keep the existing recovery.key independently at destination B. Retrieve copies of both packages and key before claiming recovery readiness. For each package run `shasum -a 256 -c SHA256SUMS`. For credentials use the earlier recover.mjs command. For each of the four `*.aesgcm.json` files in offdevice-19C run `node verify.mjs /absolute/retrieved/artifact /absolute/retrieved/recovery.key`; this authenticates in memory without plaintext. Use the trusted local utility/checksums when validating retrieved code. An optional third argument writes a new private file, refusing overwrite. Never print recovered file contents.

For an actual source restore, decrypt the source archive to protected temporary storage, extract into a new private directory, and compare all files with manifest hashes. Decrypt/verify the Git bundle and import it only into a separate recovery repository; retain uncommitted source separately. The snapshot precedes this task's documentation additions. For an actual database restore, use a separately approved empty isolated database, reviewed migrations and grants from the source snapshot, then review/apply content-restore.sql with ON_ERROR_STOP. It uses explicit columns/identity values and repairs the two content identity sequences. Match the encrypted solution key version to the credential package before authorizing application decryption. Schema-owner/LOGIN reconstruction requires separate approval; do not replay provisioning scripts blindly. This is content-only recovery, not a full catalog dump or proof of an executed database restore. No restore SQL was executed, hosted recovery settings changed, sessions resurrected or quota reservations rolled back.

Local package checksums, four authenticated byte-exact decryptions and Git bundle verification passed. Off-device retrieval and full isolated database restore remain unverified. Existing provider recovery history alone is not this content backup and must not be used to undo retention or quota accounting.


TASK19D owner decision: independent off-device retrieval/key recovery verification explicitly deferred. Preserve all existing packages and key. Owner-confirmed Drive upload is not authenticated retrieved-copy verification. Accepted risk: loss/inaccessibility of local or unverified independent copies may prevent source, credential and encrypted curriculum recovery. No backup files modified in TASK19D.
