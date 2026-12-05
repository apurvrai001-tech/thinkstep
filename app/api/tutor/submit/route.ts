import { requestCredential } from "../../../../lib/server/request-credential";
import { submitRun } from "../../../../lib/server/tutor-service";
import { errorResponse, json, readJson } from "../../../../lib/server/http";
export const runtime = "nodejs";
export const maxDuration = 30;
export async function POST(request: Request) {
  try { return json(await submitRun(await readJson(request), requestCredential(request))); }
  catch (error) { return errorResponse(error); }
}
