import type { Misconception } from "../tutoring/schemas";

// Recognize complete, unambiguous help requests only. A topic keyword inside
// arbitrary prose is insufficient; unmatched inputs retain the model assessment.
export function contextualHelpGap(text: string, previousGap?: Misconception): Misconception | undefined {
  if (text.length > 250) return;
  const normalized = text.toLowerCase().replaceAll("’", "'").replace(/\s+/g, " ").trim();
  const question = normalized
    .replace(/[.!?]\s+(?:can|could) you (?:explain (?:why|that|it)(?: again)?|help me)[.!?]*$/, "")
    .replace(/[.!?]+$/, "");
  if (/^(?:i (?:am|m) (?:still )?(?:confused|lost|stuck|unsure)|i'm (?:still )?(?:confused|lost|stuck|unsure)|i (?:still )?(?:don't understand|can't follow|don't get it|have no idea)|(?:can|could) you (?:explain (?:that|it|why)(?: again)?|give me (?:a )?hint)|help(?: me)?|still confused|not sure)$/.test(question)) {
    return previousGap ?? "insufficient_reasoning";
  }
  const specific = question.replace(
    /^(?:(?:i am|i'm) (?:still )?(?:confused|unsure) about |i (?:still )?(?:don't understand|don't know) |(?:can|could) you explain |please explain )/,
    "",
  );
  if (/^(?:which (?:boundary|pointer) (?:changes|moves|should (?:change|move)|(?:do|should) (?:i|we) (?:change|move|update))(?: when (?:the )?target is (?:larger|smaller|greater|less)(?: than (?:the )?middle(?: value)?)?)?|why (?:do|should) (?:i|we) (?:move|update|change) (?:low|high)(?: instead of (?:low|high))?)$/.test(specific)) {
    return "boundary_update";
  }
  if (/^(?:how (?:do|can|should) (?:i|we) (?:find|calculate|choose) (?:the )?(?:midpoint|middle index)|how (?:is|do we calculate) the midpoint(?: calculated)?|what is the midpoint)$/.test(specific)) {
    return "incorrect_midpoint";
  }
  if (/^(?:what is the difference between (?:the )?index and (?:the )?value|why (?:do|should) (?:i|we) compare (?:the )?target (?:with|to) (?:the )?middle value)$/.test(specific)) {
    return specific.startsWith("what") ? "index_value_confusion" : "comparison_direction";
  }
  if (/^(?:how (?:do|can|should) (?:i|we) start (?:the )?(?:binary search|exercise)|how does binary search work|binary search|the binary search exercise)$/.test(specific)) {
    return "insufficient_reasoning";
  }
}
