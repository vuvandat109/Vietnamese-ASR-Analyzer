import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "web/backend"))
from word_review import align, word_details


class Tokens:
    pad_token_id = 0
    word_delimiter_token = "|"

    def get_vocab(self):
        return {"a": 1, "à": 2, "|": 3}


def test_repeated_symbols_require_blank():
    assert align(np.zeros((2,4)), [1,1], 0) is None
    assert align(np.zeros((3,4)), [1,1], 0).tolist() == [1,2,3]


def test_word_times_confidence_and_alternatives():
    rows = np.full((6,4), .001)
    rows[np.arange(6), [0,1,0,3,2,0]] = .997
    rows[1] = [.001,.51,.488,.001]
    words = word_details("a à", np.log(rows), Tokens(), None, .6, 9)
    assert [(w["start"], w["end"]) for w in words] == [(9.1,9.2),(9.4,9.5)]
    assert words[0]["suggestions"][0] == "à"
    assert words[0]["confidence"] == .51
    assert words[1]["confidence"] == .997


def test_unaligned_transcript_gets_no_invented_timing():
    for value in ("", "b", "aa"):
        assert word_details(value, np.zeros((1,4)), Tokens(), None, .02) == []
