/* SPDX-License-Identifier: GPL-3.0-only
 * Licensing grant applied 2026-12-21 by owner approval.
 */
// Client-safe exercise only. Do not re-export the server's Concept Card here.
export const exercise = {
  values: [3, 8, 12, 17, 23, 31, 38, 42, 56],
  target: 31,
  prompt: "Give initial low/high, each middle index and element, boundary updates after comparisons, final index and number of middle elements inspected.",
} as const;
