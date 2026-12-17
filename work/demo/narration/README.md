# Nomi’s bundled narration

The Mock Demo plays pre-rendered English audio by default. The three public clips cover the greeting, preview and opening exercise. This directory contains the private lesson clips. Each MP3 filename is the SHA-256 digest of its exact tutoring sentence in UTF-8. The audio route selects sentences from the current server-authorized reply, requires the session capability and version, and returns the clips in reply order. The detailed assessment and any learner quotations remain in the written summary.

The clips were rendered locally with Kokoro v1.0, its Heart voice (`af_heart`) and kokoro-onnx 0.4.7. Rendering used a 0.90 speaking rate and a 1.05 pitch factor. Audio is mono MP3 at 24 kHz and 64 kbps. The demo includes the finished recordings and requires no model download at launch. [Model card](https://huggingface.co/hexgrad/Kokoro-82M) · [ONNX renderer](https://github.com/thewh1teagle/kokoro-onnx)

When changing the script, regenerate the changed sentences, including their spoken notation, and run the lesson narration coverage tests. The picker also supports local browser voices for learners who prefer them.
