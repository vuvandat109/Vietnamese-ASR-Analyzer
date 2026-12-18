"""Align the final beam transcript against CTC emissions (including blanks)."""
from unicodedata import normalize

import numpy as np


def align(probs, ids, blank):
    states = np.full(2 * len(ids) + 1, blank, dtype=int)
    states[1::2] = ids
    skip = np.zeros(len(states), dtype=bool)
    skip[2:] = (states[2:] != blank) & (states[2:] != states[:-2])
    scores = np.full(len(states), -np.inf)
    scores[0] = 0
    back = np.zeros((len(probs), len(states)), dtype=np.uint8)
    for t, row in enumerate(probs):
        options = np.full((3, len(states)), -np.inf)
        options[0] = scores
        options[1, 1:] = scores[:-1]
        options[2, 2:] = scores[:-2]
        options[2, ~skip] = -np.inf
        back[t] = options.argmax(axis=0)
        scores = options.max(axis=0) + row[states]
    state = len(states) - 2 + int(scores[-1] > scores[-2])
    if not np.isfinite(scores[state]):
        return None
    path = np.empty(len(probs), dtype=int)
    for t in reversed(range(len(path))):
        path[t] = state
        state -= int(back[t, state])
    return path


def alternatives(word, peaks, chars, lm, context, following):
    # Rank acoustically supported edits with the same Vietnamese LM as the ASR.
    candidates = {}

    def add(value, delta):
        if not value or value == word or delta < -10:
            return
        if not any(c in "aeiouy" for c in normalize("NFD", value.lower())):
            return
        if lm:
            if value not in lm.uni:
                return
            delta += .7 * lm.word_score(context, value)
            if following:
                delta += .45 * lm.word_score((context[1], value), following)
        candidates[value] = max(candidates.get(value, -np.inf), delta)

    for i, (row, token) in enumerate(peaks):
        for index in np.argsort(-row)[:8]:
            char = chars.get(index)
            if char is not None:
                add(word[:i] + char + word[i+1:], float(row[index]-row[token]))
    return sorted(candidates, key=candidates.get, reverse=True)[:3]


def word_details(text, probs, tokenizer, lm, duration, offset=0):
    words = text.split()
    if not words:
        return []
    vocab = tokenizer.get_vocab()
    blank = tokenizer.pad_token_id
    separator = tokenizer.word_delimiter_token
    symbols = separator.join(words)
    if any(c not in vocab for c in symbols):
        return []
    ids = [vocab[c] for c in symbols]
    path = align(probs, ids, blank)
    if path is None:
        return []
    chars = {v: k for k, v in vocab.items() if len(k) == 1 and k.isalpha()}
    chars[blank] = ""
    result = []
    pos = 0
    context = ("<s>", "<s>")
    step = duration / len(probs)
    for i, word in enumerate(words):
        peaks = []
        first = int(path.searchsorted(2*pos+1))
        for j in range(pos, pos+len(word)):
            start, end = path.searchsorted([2*j+1, 2*j+2])
            token = ids[j]
            peak = start + probs[start:end, token].argmax()
            peaks.append((probs[peak], token))
        # Geometric mean of aligned character peaks, not calibrated accuracy.
        confidence = float(np.exp(np.mean([row[k] for row, k in peaks])))
        following = words[i+1] if i+1 < len(words) else None
        result.append(dict(text=word, start=round(offset+first*step, 3),
                           end=round(offset+int(end)*step, 3),
                           confidence=round(confidence, 4),
                           suggestions=alternatives(word, peaks, chars, lm, context, following)))
        context = (context[1], word)
        pos += len(word)+1
    return result
