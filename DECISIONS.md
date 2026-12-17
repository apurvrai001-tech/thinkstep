# Release decisions

The v1.0.0 portfolio uses the owner-accepted local demo with fixed Kokoro Heart narration and bounded rule-based assessment. The existing server policy controls hint budgets and solution disclosure. The audio route serves only the capability-authorized current reply.

The owner accepted the voice and reset behavior by listening. Retain the installed-voice picker for device preferences. Preserve the original competition repository and deployment by publishing to a separate thinkstep-portfolio repository.

Document upstream model and renderer licenses and generated-audio provenance. A project-wide reuse license requires the owner’s selection. This release makes no new source, artwork or generated-audio licensing grant.

## TASK18A independent workspace scrolling

Give desktop shell and grid rows a viewport-bounded height, with shrinkable children. Keep headers, portrait, board toolbar, narration controls and composer outside the conversation history scroller. Reserve narration control height so speaking and replay states preserve board geometry.

Follow history while within 80 pixels of its bottom. An upward scroll beyond that distance pauses following. Reset restores following. Observe both content and container resizing, then clean up observers and visual viewport listeners on exit. Mobile drawer height and bottom inset follow the visual viewport for keyboard resizing.

## TASK18A physical-phone UUID compatibility

Generate browser submission and stroke identifiers with crypto.getRandomValues and standard UUID v4 version and variant bits. This keeps identifiers cryptographically random on the HTTP LAN origin used for phone acceptance, where crypto.randomUUID is unavailable. Reuse this implementation in the tutoring client and whiteboard and include it in the isolated demo launcher.
