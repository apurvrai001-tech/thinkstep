/* SPDX-License-Identifier: MIT
 * Licensing grant applied 2026-12-21 by owner approval.
 */
import { defineConfig } from "eslint/config";
import next from "eslint-config-next/core-web-vitals";
import typescript from "eslint-config-next/typescript";
export default defineConfig([...next, ...typescript, { ignores: ["coverage/**", "public/nomi-engine/espeak-engine.mjs"] }]);
