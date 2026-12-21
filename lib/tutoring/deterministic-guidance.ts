/* SPDX-License-Identifier: MIT
 * Licensing grant applied 2026-12-21 by owner approval.
 */
import type { Misconception } from "./schemas";
import type { Transition } from "./types";

const hints: Record<Misconception, readonly [string, string]> = {
  incorrect_midpoint: [
    "Which indices currently bound your search, and how could you locate their middle?",
    "Using your current low and high indices, what does floor((low + high) / 2) give?",
  ],
  index_value_confusion: [
    "Does your number name a position in the array or the value stored there?",
    "Can you label the positions starting at zero and match your middle position to its stored value?",
  ],
  comparison_direction: [
    "Which side of a sorted array could still contain a value larger than the one you inspected?",
    "Compare the target with the middle value: which half could still contain it, and why?",
  ],
  boundary_update: [
    "Which boundary should change after your comparison, and which should stay?",
    "If the middle is not the target, should that inspected position remain inside the next search range?",
  ],
  half_not_discarded: [
    "Which part of the current range can your comparison rule out?",
    "Can a value in the discarded half satisfy the comparison you just made?",
  ],
  termination_condition: [
    "What evidence would show that this search is finished?",
    "Does the value at your current middle index equal the target, or is more searching needed?",
  ],
  inspection_count: [
    "Which values did you actually inspect as middle elements?",
    "Count one inspection for each middle element you compared with the target.",
  ],
  insufficient_reasoning: [
    "What initial low and high indices cover the entire array, and how do you find the middle index?",
    "Can you show the boundaries, middle index and comparison decision for each iteration?",
  ],
  unknown: [
    "Which comparison led to your first change of search range?",
    "Starting with the initial boundaries, explain how each middle comparison changes the remaining range.",
  ],
};

export function deterministicGuidance(t: Transition): string {
  const a = t.response.action;
  if (a.kind === "hint") return hints[a.gap ?? "unknown"][a.level - 1];
  if (a.kind === "clarify") return "Could you clarify what you intended to describe in your last message?";
  if (a.kind === "redirect") return "Please return to the Binary Search exercise and submit your search steps, or choose Show Solution.";
  if (a.kind === "rejected") return "This run has ended. Start a new run to continue.";
  if (a.kind === "worked_solution" && a.redirectFirst) {
    return "Please keep submissions focused on the exercise. This run has ended; the worked solution and summary are provided.";
  }
  return "summary" in a ? a.summary.explanation : "This run has ended.";
}
