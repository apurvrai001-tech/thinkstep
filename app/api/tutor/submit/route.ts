import { tutorApi } from "../../../../lib/server/tutor-api";
import { getTutorOrchestration } from "../../../../lib/server/tutor-api-config";

export const runtime = "nodejs";
export const maxDuration = 60;
export const POST = tutorApi(getTutorOrchestration).submit;
