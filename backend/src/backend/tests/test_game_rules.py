import pytest

from backend.domain.game_rules import accuracy_for, generate_numbers, score_for


class FixedRandom:
    def __init__(self, chance: float) -> None:
        self.chance = chance

    def randint(self, minimum: int, maximum: int) -> int:
        assert minimum <= 7 <= maximum
        return 7

    def random(self) -> float:
        return self.chance


def test_generate_numbers_handles_positive_and_negative_draws() -> None:
    assert generate_numbers("easy", 25, FixedRandom(0.99)) == [7] * 25
    assert generate_numbers("easy", 25, FixedRandom(0.0)) == [-7] * 25


@pytest.mark.parametrize("difficulty", ["easy", "medium", "hard"])
@pytest.mark.parametrize("count", [25, 65, 100])
def test_generated_challenge_respects_range_and_count(
    difficulty: str, count: int
) -> None:
    numbers = generate_numbers(difficulty, count)
    minimum, maximum, _ = {
        "easy": (1, 12, 0.12),
        "medium": (2, 36, 0.38),
        "hard": (5, 99, 0.48),
    }[difficulty]
    assert len(numbers) == count
    assert all(minimum <= abs(number) <= maximum for number in numbers)


@pytest.mark.parametrize(("difficulty", "count"), [("unknown", 25), ("easy", 10)])
def test_generation_rejects_unsupported_inputs(difficulty: str, count: int) -> None:
    with pytest.raises(ValueError):
        generate_numbers(difficulty, count)


def test_accuracy_and_score_are_deterministic() -> None:
    assert accuracy_for(42, 42) == 100
    assert accuracy_for(40, 42) == 95
    assert score_for("medium", 100, 30, 25) == 1006
