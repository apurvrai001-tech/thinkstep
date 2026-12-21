/* SPDX-License-Identifier: MIT
 * Licensing grant applied 2026-12-21 by owner approval.
 */
import { liveTutorEnabled } from "@/lib/server/live-config";
export const dynamic = "force-dynamic";

import TutorWorkspace from "@/components/TutorWorkspace";

export default function Home() {
  return <TutorWorkspace demo hostedDemo liveAvailable={liveTutorEnabled()} />;
}
