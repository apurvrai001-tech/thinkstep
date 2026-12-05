import { z } from "zod";
import { startRun } from "../../../../lib/server/tutor-service";
import { errorResponse, json, readJson } from "../../../../lib/server/http";
export const runtime = "nodejs";
export async function POST(request: Request) {
  try { z.strictObject({}).parse(await readJson(request)); return json(startRun()); }
  catch (error) { return errorResponse(error); }
}
