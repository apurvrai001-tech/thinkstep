# TASK20F proposed client licensing grant

Proposal only. Owner approval is required before applying this grant or publishing v1.1.1.

## Recommended scope

License the combined browser tutoring client under GPL-3.0-only, preserving each incorporated third-party license. This covers the browser application that controls the GPL speech engine and avoids relying on an unsettled separate-program boundary. This is a conservative distribution scope, not a judicial determination of the smallest possible derivative work.

The engine already permits GPL version 3 or later, so choosing version 3 for the combined client is compatible with that choice. Apache-2.0 code can be incorporated into a GPLv3 work with its Apache notices retained. See [GPLv3 sections 1, 5 and 6](https://gcc.gnu.org/onlinedocs/libstdc++/manual/appendix_gpl.html) and [Apache compatibility guidance](https://www.apache.org/licenses/GPL-compatibility).

## Exact proposed notice

> Copyright (c) ThinkStep's respective copyright holders.
>
> The original ThinkStep browser-client software identified in CLIENT-LICENSE-SCOPE.txt is licensed under the GNU General Public License, version 3 only (GPL-3.0-only). You may copy, modify and redistribute it under that license. It is supplied without warranty.
>
> The combined browser client is distributed under GPL version 3. Incorporated third-party components retain their copyright notices and applicable licenses. In particular, the eSpeak NG engine and its adapted glue remain GPL-3.0-or-later, and Kokoro-derived normalization remains Apache-2.0.
>
> This grant applies to the listed software and its original embedded interface text. Separate backend software, private operational material, supplied artwork, standalone narration recordings and standalone curriculum documents retain their existing terms. No such exclusion restricts GPL rights in any material that is actually part of the covered client program.

## Exact file set for approval

The following source set includes original runtime code and local source/type dependencies required to understand and build the client. One server-only Concept Card module is reached through type imports and requires a separate build-support permission below.

```text
app/globals.css
app/layout.tsx
components/TutorWorkspace.tsx
components/brand/BrandMark.tsx
components/brand/NomiPortrait.tsx
components/lesson/LessonWorkspace.tsx
components/lesson/Whiteboard.tsx
components/onboarding/Onboarding.tsx
lib/board/layout.ts
lib/board/stroke-text.ts
lib/board/tutor-actions.ts
lib/board/types.ts
lib/browser-id.ts
lib/key-storage.ts
lib/tutoring/client.ts
lib/tutoring/exercise.ts
lib/tutoring/projection.ts
lib/tutoring/schemas.ts
lib/tutoring/types.ts
lib/voice/VoicePicker.tsx
lib/voice/browser-voice.ts
lib/voice/kokoro-audio.ts
lib/voice/kokoro-client.ts
lib/voice/kokoro.worker.ts
lib/voice/phoneme-port.ts
lib/voice/use-nomi-voice.ts
```

The upstream-derived lib/voice/kokoro-phonemize.ts remains Apache-2.0 with its existing modification notice and participates in the GPLv3 combined distribution. The independent public/nomi-engine program and work/voice-engine build scripts keep their GPL-3.0-or-later terms. Engine source, patch, dependencies and notices retain their upstream terms.

For complete buildable source, additionally authorize redistribution and modification under MIT of original build-support material in package.json, package-lock.json, next.config.ts, tsconfig.json, next-env.d.ts, postcss.config.mjs, eslint.config.mjs, app/page.tsx, app/live/page.tsx, types/hershey.d.ts, types/speech.d.ts, lib/tutoring/concept-card.ts, lib/tutoring/deterministic-guidance.ts, lib/tutoring/policy.ts, lib/tutoring/summary.ts, work/demo/launch.mjs, work/demo/next.config.ts, work/demo/assessment.ts, work/demo/service.ts, work/demo/fixtures.json, work/demo/app/page.tsx and work/demo/app/api/tutor/[action]/route.ts. These are the source/type, fixture and entry-point materials for the existing isolated client demonstration build. Unrelated API/orchestration/database modules keep existing terms. Final source archive must be checked against an actual clean fixture build before distribution. The copied fixed narration assets need permission for distribution with that build while their standalone reuse terms can remain separately documented.

## Dependency compatibility findings

Inspected package-lock versions and installed manifests for the client dependency set.

| Components | Current terms | Result |
| --- | --- | --- |
| React 19.3.1, react-dom 19.3.1, scheduler 0.28.0, Next 16.5.0, styled-jsx 5.1.6, Zod 4.6.7, Hershey 2.1.7 | MIT | Compatible with GPLv3, preserve copyright/license notices. Hershey font data provenance/attribution must be retained with its package. |
| Transformers.js 3.8.1, Kokoro normalization/model, long 5.3.2, flatbuffers 25.9.23 | Apache-2.0 | GPLv3-compatible with notices and modification notices. |
| ONNX Runtime Web 1.22.0-dev.20250409-89f8206ba4, common 1.21.0, Hugging Face Jinja 0.5.13 | MIT | Compatible; ONNX bundled third-party notices already included. |
| protobufjs 7.6.6 | BSD-3-Clause | Compatible with notices. |
| Rebuilt eSpeak NG and glue | GPL-3.0-or-later | Version 3 can be selected for the combined client; corresponding engine source already prepared. |

Runtime lockfile review also found optional native libvips/sharp LGPL-3.0-or-later components and caniuse-lite CC-BY-4.0 metadata. These are not a newly identified incompatibility with GPLv3. Native components belong to the existing server/image tooling distribution and retain their own obligations; caniuse metadata requires attribution where conveyed. Lockfile metadata is not a substitute for retaining the actual notices of components included in a published bundle. No incompatible browser dependency was identified in this focused review.

## Ownership finding and exact owner confirmation

All reachable Git history records one author identity, apurvrai001-tech. That proves recorded authorship, not chain of title. The Nomi UI was imported from owner-supplied source, and exercise/Concept Card material was supplied for the competition. Git history contains no independent assignment or permission establishing authority to grant new licenses for those materials.

Required confirmation: “I control the necessary rights, or have permission from the relevant holders, to license the listed original client software and embedded interface/exercise text under GPL-3.0-only, and the identified build-support software under MIT. This includes the supplied Nomi-derived code and copied curriculum text present in those files. I approve the exact grant above. Third-party licenses and separate asset rights remain as documented.”

If that confirmation cannot be made, obtain permission for the affected supplied material before applying the grant. No source license or ownership transfer is inferred from a public GitHub repository.

## Publication obligations after approval

1. Add the exact scope manifest, GPL text and proposed notice at the repository root. Add SPDX/modification notices to covered original files and preserve upstream Apache/GPL/permissive notices.
2. Update the user-visible license/source page and attribution to describe the combined-client GPL grant accurately. Include copyright, no-warranty, redistribution and license-access notices.
3. Provide complete corresponding client source, type/interface and build scripts for the exact release, plus the already verified engine source archive. Package sanitized, nonsecret source and a buildable fixture environment. Keep credentials, learner records, operational receipts and private backups excluded.
4. Provide equivalent no-charge source access beside the client/object download under GPLv3 section 6(d), preserving access while required. A GitHub tag is useful, but must resolve to the actual deployed code and all required source.
5. Preserve model/dependency attribution, modification dates and recipients' GPL rights. Review whether any bundled content requires holder permission. Standalone assets do not receive a blanket grant.
6. Reuse accepted voice evidence, perform only source/package/build checks affected by licensing changes, then publish and verify hosted assets, source and fixture playback.

## Quota checkpoint

On 2026-12-21 UTC the previous authority's documented expiry, 2026-12-21 08:00 UTC, has passed. Existing Vercel production configuration was retrieved privately; the sensitive quota receipt/allocation and authority material are returned as redacted placeholders through the available CLI channel. Current all-consumer usage and ledger state could not therefore be established. No missing/redacted value is interpreted as zero and no authority was initialized or replenished.

The previous exclusive-custody quiet/reset evidence predates public live activation. Public usage after activation prevents carrying that quiet assumption into a new day without fresh evidence. Before renewing, obtain current project-wide usage with reporting lag and a defensible unobserved-usage bound, or a verified no-consumer quiet interval across the next Pacific-day boundary. Read existing counters/authority through an authorized unredacted local channel, preserve all current-day debits and historical179, and use an existing compatible atomic initializer only after its preconditions hold. The existing zero-baseline initializer refuses existing counters and cannot be used to overwrite active state. Retention and fail-closed admission remain the governing gates.
