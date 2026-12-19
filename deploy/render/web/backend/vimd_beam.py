"""Vietnamese word trigram and CTC prefix beam search for the ViMD checkpoint."""
import gzip
import json
import math
from collections import Counter
from functools import lru_cache

import numpy as np


NEG = -math.inf


def logadd(x, y):
    if x < y:
        x, y = y, x
    return x if y == NEG else x + math.log1p(math.exp(y - x))


class VietnameseBeam:
    def __init__(self, folder):
        with gzip.open(folder / "vimd_trigram.json.gz", "rt", encoding="utf8") as f:
            self.uni, self.bi, self.tri = json.load(f)
        self.total = sum(self.uni.values())
        self.prefix = Counter()
        for word, count in self.uni.items():
            for end in range(1, len(word) + 1):
                self.prefix[word[:end]] += count
        vocab = json.loads((folder / "vocab.json").read_text(encoding="utf8"))
        self.blank = vocab["[PAD]"]
        self.tokens = {i: char for char, i in vocab.items() if len(char) == 1}
        self.uni["<s>"] = self.uni["</s>"]
        self.bi["<s> <s>"] = self.uni["</s>"]

    @lru_cache(maxsize=60000)
    def word_score(self, context, word):
        # Interpolate with shorter histories when a context is rare.
        a, b = context
        pair = b + " " + word
        history = a + " " + b
        probability = (self.uni.get(word, 0) + 0.1) / (self.total + 0.1 * len(self.uni))
        probability = (self.bi.get(pair, 0) + 15 * probability) / (self.uni.get(b, 0) + 15)
        probability = (self.tri.get(history + " " + word, 0) + 8 * probability) / (self.bi.get(history, 0) + 8)
        return math.log(probability)

    def decode(self, log_probs, weight=0.7, bonus=2.5, width=64):
        # Keys hold the completed text and unfinished word. Scores keep
        # blank and nonblank paths separate for repeated CTC characters.
        start = ("", "", ("<s>", "<s>"))
        beams = {start: [0.0, NEG]}
        best = log_probs.max(axis=1)
        was_blank = False
        for frame, peak in zip(log_probs, best):
            blank = float(frame[self.blank])
            if blank > -0.0001:
                if not was_blank:
                    beams = {key: [logadd(*scores), NEG] for key, scores in beams.items()}
                was_blank = True
                continue
            was_blank = False
            choices = [(self.tokens[i], float(frame[i])) for i in np.flatnonzero(frame >= peak - 8)
                       if i in self.tokens]
            candidates = {}
            for key, (pb, pn) in beams.items():
                text, partial, context = key
                total = logadd(pb, pn)
                same = candidates.setdefault(key, [NEG, NEG])
                same[0] = logadd(same[0], total + blank)
                last = partial[-1:] or ("|" if text else "")
                for char, score in choices:
                    previous = total
                    if char == last:
                        same[1] = logadd(same[1], pn + score)
                        previous = pb
                    if previous == NEG:
                        continue
                    if char == "|":
                        if not partial:
                            continue
                        new = (text + partial + " ", "", (context[1], partial))
                        score += weight * self.word_score(context, partial) + bonus
                    else:
                        new = (text, partial + char, context)
                        # Penalize each extra character beyond a known prefix so
                        # a long string of fused syllables cannot escape word costs.
                        if new[1] not in self.prefix:
                            score -= weight * 3.0
                    target = candidates.setdefault(new, [NEG, NEG])
                    target[1] = logadd(target[1], previous + score)

            def rank(key):
                partial = key[1]
                # Look ahead only for pruning. Charge the real LM score once at word end.
                hint = math.log((self.prefix[partial] + 0.1) / self.total) if partial else 0
                return logadd(*candidates[key]) + weight * hint * 0.55

            top = sorted(candidates, key=rank, reverse=True)[:width]
            beams = {key: candidates[key] for key in top}

        def final(key):
            _, partial, context = key
            score = logadd(*beams[key])
            if partial:
                score += weight * self.word_score(context, partial) + bonus
                context = (context[1], partial)
            return score + weight * self.word_score(context, "</s>")

        text, partial, _ = max(beams, key=final)
        return (text + partial).strip()
