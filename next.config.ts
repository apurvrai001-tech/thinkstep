/* SPDX-License-Identifier: MIT
 * Licensing grant applied 2026-12-21 by owner approval.
 */
import type { NextConfig } from "next";

const config: NextConfig = {
  // Portfolio builds keep credential validation and live generation closed.
  env: { THINKSTEP_FRESH_STAGING: "1" },
  outputFileTracingIncludes: { "/api/mock/*": ["./work/demo/narration/*.mp3"] },
  outputFileTracingRoot: process.cwd(),
};

export default config;
