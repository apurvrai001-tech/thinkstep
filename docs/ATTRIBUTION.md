# Audio provenance and licensing

Nomi’s demo narration was generated locally from ThinkStep’s scripted tutor sentences using Kokoro v1.0 and its American English Heart voice (`af_heart`). Rendering used kokoro-onnx 0.4.7, a 0.90 speaking rate and 1.05 pitch factor. The finished recordings use mono MP3 at 24 kHz and 64 kbps. The repository contains 68 clips. The generation model, voice weights and Python environment are outside the release.

Kokoro’s publisher identifies the model weights as Apache License 2.0. Heart is listed in the publisher’s English voice inventory. The renderer is MIT licensed, copyright 2025 github.com/thewh1teagle. The included license texts preserve those upstream notices for reference. [Model card](https://huggingface.co/hexgrad/Kokoro-82M) · [Voice inventory](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md) · [Renderer license](https://github.com/thewh1teagle/kokoro-onnx/blob/main/LICENSE)

The MP3s are generated recordings of this project’s tutoring script. This release documents the upstream model and tool licenses. It grants no additional standalone reuse license for the project’s script, recordings, source or supplied Nomi artwork. The owner has not selected a project-wide open-source or Creative Commons license. Upstream licenses apply to their respective materials.

The recordings contain fixed tutoring sentences. Learner text and microphone recordings are excluded from the audio assets. Lesson clips live under `work/demo/narration` and are served only for the session’s current authorized reply. The three public clips live under `public/nomi-audio`.
