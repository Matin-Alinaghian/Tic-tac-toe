"""Achievement registry. Adding one means adding an entry here — the router and
the unlock pipeline read this list, so nothing else needs to change."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Callable


@dataclass(frozen=True)
class AchievementDef:
    id: str
    name: str
    description: str
    xp_reward: int
    icon: str
    check: Callable[[dict], bool] = field(repr=False)


def _stats(user) -> dict:
    return {
        "wins": user.wins,
        "losses": user.losses,
        "draws": user.draws,
        "games": user.wins + user.losses + user.draws,
        "streak": user.streak,
        "best_streak": user.best_streak,
        "online_games": user.online_games,
        "ai_hard_wins": user.ai_hard_wins,
        "rating": user.rating,
    }


ACHIEVEMENTS: tuple[AchievementDef, ...] = (
    AchievementDef(
        id="first_victory",
        name="First Victory",
        description="Win your first match.",
        xp_reward=50,
        icon="trophy",
        check=lambda u: u.wins >= 1,
    ),
    AchievementDef(
        id="first_online_match",
        name="Into the Arena",
        description="Finish your first online match.",
        xp_reward=40,
        icon="globe",
        check=lambda u: u.online_games >= 1,
    ),
    AchievementDef(
        id="ten_wins",
        name="Ten Wins",
        description="Win 10 matches.",
        xp_reward=100,
        icon="medal",
        check=lambda u: u.wins >= 10,
    ),
    AchievementDef(
        id="fifty_wins",
        name="Arena Veteran",
        description="Win 50 matches.",
        xp_reward=300,
        icon="crown",
        check=lambda u: u.wins >= 50,
    ),
    AchievementDef(
        id="hundred_matches",
        name="Century",
        description="Play 100 matches.",
        xp_reward=250,
        icon="layers",
        check=lambda u: u.wins + u.losses + u.draws >= 100,
    ),
    AchievementDef(
        id="ai_slayer",
        name="AI Slayer",
        description="Beat the AI on hard or expert.",
        xp_reward=120,
        icon="chip",
        check=lambda u: u.ai_hard_wins >= 1,
    ),
    AchievementDef(
        id="winning_streak",
        name="Winning Streak",
        description="Win 5 matches in a row.",
        xp_reward=150,
        icon="flame",
        check=lambda u: u.best_streak >= 5,
    ),
    AchievementDef(
        id="draw_master",
        name="Deadlock",
        description="Draw 10 matches.",
        xp_reward=60,
        icon="scale",
        check=lambda u: u.draws >= 10,
    ),
    AchievementDef(
        id="rising_star",
        name="Rising Star",
        description="Reach a rating of 1200.",
        xp_reward=200,
        icon="star",
        check=lambda u: u.rating >= 1200,
    ),
)

ACHIEVEMENT_BY_ID: dict[str, AchievementDef] = {a.id: a for a in ACHIEVEMENTS}


def evaluate(user) -> list[AchievementDef]:
    """Every achievement the user now qualifies for."""
    return [a for a in ACHIEVEMENTS if a.check(user)]


def stats_of(user) -> dict:
    return _stats(user)
