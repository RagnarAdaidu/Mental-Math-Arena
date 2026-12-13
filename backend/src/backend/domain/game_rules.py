from __future__ import annotations

import random

RANGES = {"easy": (1, 12, 0.12), "medium": (2, 36, 0.38), "hard": (5, 99, 0.48)}
COUNTS = {25, 65, 100}


def generate_numbers(
    difficulty: str, count: int, rng: random.Random | None = None
) -> list[int]:
    if difficulty not in RANGES:
        raise ValueError("Unsupported difficulty.")
    if count not in COUNTS:
        raise ValueError("Unsupported challenge count.")
    source = rng or random
    minimum, maximum, negative_chance = RANGES[difficulty]
    numbers = []
    for _ in range(count):
        magnitude = source.randint(minimum, maximum)
        numbers.append(-magnitude if source.random() < negative_chance else magnitude)
    return numbers


def accuracy_for(submitted: int, correct: int) -> int:
    if submitted == correct:
        return 100
    difference = abs(submitted - correct)
    return max(0, round(100 - difference / max(abs(correct), 10) * 100))


def score_for(difficulty: str, accuracy: int, seconds: int, count: int) -> int:
    multiplier = {"easy": 1, "medium": 1.35, "hard": 1.7}[difficulty]
    speed_bonus = max(0, 180 - seconds * 2)
    return round((accuracy * count * 0.25 + speed_bonus) * multiplier)
