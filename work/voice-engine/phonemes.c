/* SPDX-License-Identifier: GPL-3.0-or-later
 * Adapted from eSpeak NG emscripten/espeakng_glue.cpp (Eitan Isaacson,
 * Alberto Pettarin). Produce the same IPA trace as synth_ipa_.
 */
#include <stdio.h>
#include <emscripten.h>
#include "espeak-ng/speak_lib.h"

EMSCRIPTEN_KEEPALIVE int nomi_init(void) {
    return espeak_Initialize(AUDIO_OUTPUT_SYNCHRONOUS, 100, NULL,
                            espeakINITIALIZE_DONT_EXIT);
}

EMSCRIPTEN_KEEPALIVE int nomi_phonemes(const char *text, const char *language) {
    if (espeak_SetVoiceByName(language) != EE_OK) return -1;
    espeak_SetSynthCallback(NULL);
    FILE *output = fopen("/nomi-phonemes.txt", "wb");
    if (!output) return -2;
    // The accepted phonemizer emits compact IPA, with spaces only between
    // words. Set IPA mode without an added per-phoneme separator.
    espeak_SetPhonemeTrace(1 << 1, output);
    espeak_ERROR result = espeak_Synth(text, 0, 0, POS_CHARACTER, 0, 0, NULL, NULL);
    espeak_SetPhonemeTrace(0, NULL);
    fclose(output);
    return result == EE_OK ? 0 : -3;
}
