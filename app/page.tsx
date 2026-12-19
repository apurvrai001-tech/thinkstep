import { liveTutorEnabled } from "@/lib/server/live-config";
export const dynamic = "force-dynamic";

import TutorWorkspace from "@/components/TutorWorkspace";

export default function Home() {
  return <TutorWorkspace demo hostedDemo liveAvailable={liveTutorEnabled()} />;
}
