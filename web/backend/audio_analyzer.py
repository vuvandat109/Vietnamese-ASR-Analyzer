# -*- coding: utf-8 -*-

"""
audio_analyzer.py
Vietnamese ASR Analyzer V13.1 (fixed)

Features:
- WER / CER
- Word alignment DP
- Merge word detection (2 or 3 words)
- Split word detection
- Vietnamese phoneme error analysis
"""

from typing import List, Dict, Any, Optional
import re
import unicodedata
from difflib import SequenceMatcher

import jiwer
from rapidfuzz.distance import Levenshtein

from vietnamese_phoneme import analyze_word


# =====================================================
# CONFIG
# =====================================================

MERGE_THRESHOLD = 0.55
SPLIT_THRESHOLD = 0.65


# =====================================================
# NORMALIZE
# =====================================================

def normalize_word(word: Optional[str]) -> str:
    if word is None:
        return ""

    word = unicodedata.normalize("NFC", str(word))
    word = word.lower()
    word = re.sub(r"[^\w]", "", word, flags=re.UNICODE)

    return word


def normalize_sentence(text: Optional[str]) -> str:
    if not text:
        return ""

    normalized = unicodedata.normalize("NFC", text).lower()
    return " ".join(re.findall(r"[^\W_]+", normalized))


# =====================================================
# WER / CER
# =====================================================

def calculate_score(reference: Optional[str], prediction: Optional[str]) -> Dict[str, float]:
    ref = normalize_sentence(reference)
    hyp = normalize_sentence(prediction)

    # jiwer requires a non-empty reference; guard against div-by-zero style errors
    if not ref and not hyp:
        return {"wer": 0.0, "cer": 0.0}

    if not ref:
        # nothing to compare against: everything predicted is "extra"
        return {"wer": 1.0, "cer": 1.0}

    return {
        "wer": round(jiwer.wer(ref, hyp), 4),
        "cer": round(jiwer.cer(ref, hyp), 4),
    }


# =====================================================
# SIMILARITY
# =====================================================

def remove_tone(text: str) -> str:
    text = unicodedata.normalize("NFD", text)
    text = "".join(c for c in text if unicodedata.category(c) != "Mn")
    return text.replace("đ", "d")


def similarity(a: str, b: str) -> float:
    return SequenceMatcher(None, remove_tone(a), remove_tone(b)).ratio()


# =====================================================
# WORD ALIGNMENT DP
# =====================================================

def aligned_tokens(ref, hyp):
    # Trace back from the end, preserving the previous tie order for fused words.
    rows = []
    for op, a, b, c, d in Levenshtein.opcodes(ref[::-1], hyp[::-1]):
        kind = {"replace": "substitution", "equal": "equal",
                "insert": "extra_word", "delete": "missing_word"}[op]
        for i in range(max(b-a, d-c)):
            rows.append({"type": kind,
                         "reference": ref[-a-i-1] if a+i < b else "",
                         "prediction": hyp[-c-i-1] if c+i < d else ""})
    return rows[::-1]


def word_alignment(reference: Optional[str], prediction: Optional[str]) -> List[Dict[str, str]]:
    ref = normalize_sentence(reference).split()
    hyp = normalize_sentence(prediction).split()
    return post_process_alignment(aligned_tokens(ref, hyp))


def compare_document(reference, prediction):
    # Align globally before assigning words to reference sentences. Insertions
    # on a boundary stay with the preceding sentence, except at the very start.
    ref = normalize_sentence(reference)
    hyp = normalize_sentence(prediction)
    ref_words = ref.split()
    rows = aligned_tokens(ref_words, hyp.split())
    sentences, details, groups = [], [], []
    cursor = 0
    for raw in re.split(r"(?<!\d)[.!?…]+|[.!?…]+(?!\d)|[\r\n]+", reference):
        line = normalize_sentence(raw)
        if not line:
            continue
        size = len(line.split())
        start = cursor
        remaining = size
        while cursor < len(rows) and (remaining or not rows[cursor]["reference"]):
            remaining -= bool(rows[cursor]["reference"])
            cursor += 1
        chunk = rows[start:cursor]
        actual = " ".join(r["prediction"] for r in chunk if r["prediction"])
        edits = sum(r["type"] != "equal" for r in chunk)
        grouped = post_process_alignment(chunk)
        offset = len(details)
        groups.extend(grouped)
        details.extend(analyze_sentence_phoneme(grouped))
        sentences.append({"reference": line, "prediction": actual,
                          "start": offset, "end": len(details), "edits": edits,
                          "wer": round(edits / size, 4),
                          "cer": round(Levenshtein.distance(line, actual) / len(line), 4)})
    edits = sum(r["type"] != "equal" for r in rows)
    return {"audio": "", "ground_truth": reference, "prediction": prediction,
            "wer": round(edits / len(ref_words), 4),
            "cer": round(Levenshtein.distance(ref, hyp) / len(ref), 4),
            "status": "Sai" if edits else "Đúng",
            "errors": unique_order([e for r in details if r["type"] != "equal" for e in r["errors"]]),
            "word_analysis": details, "alignment": groups, "sentences": sentences}


def post_process_alignment(alignment: List[Dict[str, str]]) -> List[Dict[str, str]]:
    result = []
    i = 0

    while i < len(alignment):
        current = alignment[i]

        # =====================================
        # MERGE 3 WORDS
        # ví dụ: a b c -> abc
        # (checked before merge-2 so it isn't
        # shadowed by a partial 2-word match)
        # =====================================

        if (
            i + 2 < len(alignment)
            and alignment[i]["type"] == "missing_word"
            and alignment[i + 1]["type"] == "missing_word"
            and alignment[i + 2]["type"] == "substitution"
        ):
            merged_ref = (
                alignment[i]["reference"]
                + alignment[i + 1]["reference"]
                + alignment[i + 2]["reference"]
            )

            score = similarity(merged_ref, alignment[i + 2]["prediction"])

            if score >= MERGE_THRESHOLD:
                result.append({
                    "type": "merge_word",
                    "reference": (
                        alignment[i]["reference"]
                        + " " + alignment[i + 1]["reference"]
                        + " " + alignment[i + 2]["reference"]
                    ),
                    "prediction": alignment[i + 2]["prediction"],
                })
                i += 3
                continue

        # =====================================
        # MERGE 2 WORDS
        # ví dụ: là anh -> lãn
        # =====================================

        if (
            i + 1 < len(alignment)
            and current["type"] == "missing_word"
            and alignment[i + 1]["type"] == "substitution"
        ):
            next_item = alignment[i + 1]
            merged_ref = current["reference"] + next_item["reference"]

            score = similarity(merged_ref, next_item["prediction"])

            if score >= MERGE_THRESHOLD:
                result.append({
                    "type": "merge_word",
                    "reference": current["reference"] + " " + next_item["reference"],
                    "prediction": next_item["prediction"],
                })
                i += 2
                continue

        # =====================================
        # SPLIT WORD
        # ví dụ: abc -> a bc
        # =====================================

        # Backtracking can place the extra token before the substitution.
        if (i + 1 < len(alignment) and current["type"] == "extra_word"
                and alignment[i + 1]["type"] == "substitution"):
            following = alignment[i + 1]
            if current["prediction"] + following["prediction"] == following["reference"]:
                result.append({
                    "type": "split_word",
                    "reference": following["reference"],
                    "prediction": current["prediction"] + " " + following["prediction"],
                })
                i += 2
                continue

        if (
            i + 1 < len(alignment)
            and current["type"] == "substitution"
            and alignment[i + 1]["type"] == "extra_word"
        ):
            combined = current["prediction"] + alignment[i + 1]["prediction"]
            score = similarity(current["reference"], combined)

            if score >= SPLIT_THRESHOLD:
                result.append({
                    "type": "split_word",
                    "reference": current["reference"],
                    "prediction": current["prediction"] + " " + alignment[i + 1]["prediction"],
                })
                i += 2
                continue

        result.append(current)
        i += 1

    return result


# =====================================================
# UNIQUE LIST, KEEP ORDER
# =====================================================

def unique_order(items: List[str]) -> List[str]:
    result = []
    for item in items:
        if item not in result:
            result.append(item)
    return result


# =====================================================
# PHONEME ERROR ANALYSIS
# =====================================================

def detect_word_error(reference: str, prediction: str):
    try:
        detail = analyze_word(reference, prediction)
    except Exception:
        return ["unknown_error"], None

    errors = []

    try:
        if not detail["initial"]["correct"]:
            errors.append("initial_consonant_error")

        if not detail["nucleus"]["correct"]:
            errors.append("nucleus_error")

        if not detail["final"]["correct"]:
            errors.append("final_consonant_error")

        if not detail["tone"]["correct"]:
            errors.append("tone_error")

    except Exception:
        errors.append("unknown_error")

    return errors, detail


# =====================================================
# ERROR CLASSIFIER
# =====================================================

def simple_error_check(alignment: List[Dict[str, str]]) -> List[str]:
    errors = []

    for item in alignment:
        typ = item["type"]

        if typ in ["missing_word", "extra_word", "merge_word", "split_word"]:
            errors.append(typ)

        elif typ == "substitution":
            e, _ = detect_word_error(item["reference"], item["prediction"])
            errors.extend(e)

    return unique_order(errors)


# =====================================================
# SENTENCE PHONEME DETAIL
# =====================================================

def analyze_sentence_phoneme(alignment: List[Dict[str, str]]) -> List[Dict[str, Any]]:
    """
    Takes an already-computed alignment (list of dicts from word_alignment)
    and returns per-item phoneme error detail.
    """
    output = []

    for item in alignment:
        typ = item.get("type", "")
        ref = item.get("reference", "")
        hyp = item.get("prediction", "")

        if typ == "substitution":
            errors, detail = detect_word_error(ref, hyp)
            output.append({
                "type": typ,
                "reference": ref,
                "prediction": hyp,
                "errors": errors,
                "detail": detail,
            })
        else:
            output.append({
                "type": typ,
                "reference": ref,
                "prediction": hyp,
                "errors": [typ],
                "detail": None,
            })

    return output


def analyze_text_pair_phoneme(reference: Optional[str], prediction: Optional[str]) -> List[Dict[str, Any]]:
    """
    Convenience wrapper: computes alignment from raw reference/prediction
    strings and returns phoneme detail. Kept separate from
    analyze_sentence_phoneme() to avoid ambiguous overloaded signatures.
    """
    alignment = word_alignment(reference, prediction)
    return analyze_sentence_phoneme(alignment)


# =====================================================
# COMPLETE ANALYSIS
# =====================================================

def analyze_result(audio: str, reference: Optional[str], prediction: Optional[str]) -> Dict[str, Any]:
    score = calculate_score(reference, prediction)

    # alignment computed only once, reused below
    alignment = word_alignment(reference, prediction)

    errors = simple_error_check(alignment)
    detail = analyze_sentence_phoneme(alignment)

    return {
        "audio": audio,
        "ground_truth": reference,
        "prediction": prediction,
        "wer": score["wer"],
        "cer": score["cer"],
        "status": "Đúng" if not errors else "Sai",
        "errors": errors,
        "word_analysis": detail,
        "alignment": alignment,
    }


def analyze_text_pair(reference: Optional[str], prediction: Optional[str]) -> Dict[str, Any]:
    return analyze_result("test.mp3", reference, prediction)


# =====================================================
# QUICK TEST
# =====================================================

if __name__ == "__main__":
    tests = [
        ("là anh đây chỉ thăm hỏi đôi lời", "lãn đây chỉ tham hội đôi lời"),
        ("mày mà chạy nữa", "mày mà chảy nữa"),
        ("xin chào", "xin chào"),
        (None, "xin chào"),
        ("xin chào", None),
        ("", ""),
    ]

    for ref, hyp in tests:
        print("=" * 60)
        print("REFERENCE:", ref)
        print("PREDICTION:", hyp)
        print()

        try:
            alignment = word_alignment(ref, hyp)
            print("ALIGNMENT:")
            print(alignment)
            print()

            print("ERROR:")
            print(simple_error_check(alignment))
            print()

            print("SCORE:")
            print(calculate_score(ref, hyp))

        except Exception as e:
            print("EXCEPTION:", e)