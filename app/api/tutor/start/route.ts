import { tutorApi } from "../../../../lib/server/tutor-api";
import { getTutorOrchestration } from "../../../../lib/server/tutor-api-config";

export const runtime = "nodejs";
export const POST = tutorApi(getTutorOrchestration).start;
