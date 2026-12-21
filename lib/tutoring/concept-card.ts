/* SPDX-License-Identifier: MIT
 * Licensing grant applied 2026-12-21 by owner approval.
 */
import "server-only";
import { exercise } from "./exercise";

// Grounded in PROJECT.md. Correctness concerns the requested practice trace;
// extra theoretical explanations are not prerequisites for a correct assessment.
export const conceptCard = {
  exercise,
  principles: [
    "Binary Search operates on a sorted array.",
    "Compare the target with the middle element to decide which half to discard.",
    "For this ascending array, a greater target moves low past mid; a smaller target moves high before mid.",
  ],
  assessmentBoundary: "Accept equivalent prose and tables. Accept the official sample correct answer without demanding additional theory beyond the reasoning it demonstrates.",
} as const;

export interface TraceStep {
  readonly step: number;
  readonly low: number;
  readonly high: number;
  readonly mid: number;
  readonly value: number;
  readonly decision: string;
}
export const referenceTrace = [
  { step: 1, low: 0, high: 8, mid: 4, value: 23, decision: "Set low = 5" },
  { step: 2, low: 5, high: 8, mid: 6, value: 38, decision: "Set high = 5" },
  { step: 3, low: 5, high: 5, mid: 5, value: 31, decision: "Target found" },
] as const satisfies readonly TraceStep[];
export const referenceResult = { index: 5, inspectedElements: 3 } as const;
