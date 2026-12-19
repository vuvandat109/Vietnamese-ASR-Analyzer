"""Align the final beam transcript against CTC emissions (including blanks)."""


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
    # The editor uses only timestamps for subtitles. No word review is shown.
    result = []
    pos = 0
    step = duration / len(probs)
    for word in words:
        first = int(path.searchsorted(2 * pos + 1))
        pos += len(word)
        end = int(path.searchsorted(2 * pos))
        result.append(dict(text=word, start=round(offset + first * step, 3),
                           end=round(offset + end * step, 3)))
        pos += 1
    return result
