import io
import sys
import unittest
from pathlib import Path

import numpy as np
import soundfile as sf

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "web/backend"))
import asr_runtime as asr


def split(samples):
    buf = io.BytesIO()
    sf.write(buf, samples, 16000, format="WAV", subtype="FLOAT")
    buf.seek(0)
    with sf.SoundFile(buf) as audio:
        return list(asr.segments(audio))


class SegmentTests(unittest.TestCase):
    def test_keep_final_window_intact(self):
        for length in (48001, 96000):
            samples = np.zeros(length, dtype=np.float32)
            samples[:32000] = .02
            (chunk, progress), = split(samples)
            np.testing.assert_array_equal(chunk, samples)
            self.assertEqual(progress, 1)

    def test_noisy_tail_and_single_click(self):
        tail = np.random.default_rng(0).normal(0, .0003, 16000).astype("float32")
        tail[500] = .1
        for preview in (True, False):
            self.assertEqual(asr.transcribe_samples(tail, preview), {"raw": "", "words": []})

    def test_long_recording_keeps_all_samples(self):
        signal = np.full(220000, .02, dtype=np.float32)
        signal[48000:65000] = 0
        parts = split(signal)
        self.assertTrue(all(0 < len(a) <= 96000 for a, _ in parts))
        self.assertEqual(parts[-1][1], 1)
        np.testing.assert_array_equal(np.concatenate([a for a, _ in parts]), signal)
