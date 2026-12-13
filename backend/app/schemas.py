from __future__ import annotations

import re
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

USERNAME_RE = re.compile(r"^[A-Za-z0-9_]{3,20}$")
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$")


def level_from_xp(xp: int) -> int:
    return int((max(0, xp) / 100) ** 0.5) + 1


class RegisterIn(BaseModel):
    username: str = Field(min_length=3, max_length=20)
    password: str = Field(min_length=8, max_length=64)
    email: str | None = Field(default=None, max_length=255)
    display_name: str | None = Field(default=None, max_length=32)

    @field_validator("username")
    @classmethod
    def valid_username(cls, value: str) -> str:
        if not USERNAME_RE.match(value):
            raise ValueError("Use 3-20 letters, numbers or underscores.")
        return value

    @field_validator("email")
    @classmethod
    def valid_email(cls, value: str | None) -> str | None:
        if value is None or value == "":
            return None
        if not EMAIL_RE.match(value):
            raise ValueError("Enter a valid email address.")
        return value.lower()


class LoginIn(BaseModel):
    identifier: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=1, max_length=64)


class GuestIn(BaseModel):
    display_name: str | None = Field(default=None, max_length=32)


class ConvertIn(BaseModel):
    username: str = Field(min_length=3, max_length=20)
    password: str = Field(min_length=8, max_length=64)
    email: str | None = Field(default=None, max_length=255)

    @field_validator("username")
    @classmethod
    def valid_username(cls, value: str) -> str:
        if not USERNAME_RE.match(value):
            raise ValueError("Use 3-20 letters, numbers or underscores.")
        return value

    @field_validator("email")
    @classmethod
    def valid_email(cls, value: str | None) -> str | None:
        if value is None or value == "":
            return None
        if not EMAIL_RE.match(value):
            raise ValueError("Enter a valid email address.")
        return value.lower()


class UserPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    display_name: str
    rating: int
    xp: int
    level: int
    wins: int
    losses: int
    draws: int
    total_games: int
    win_rate: float
    streak: int
    best_streak: int
    is_guest: bool
    theme: str
    piece_set: str
    opponent_piece_set: str
    created_at: datetime


class UserPrivate(UserPublic):
    email: str | None = None
    extra_settings: dict[str, Any] = {}
    is_admin: bool = False


def to_public(user) -> UserPublic:
    return UserPublic(
        id=user.id,
        username=user.username,
        display_name=user.display_name,
        rating=user.rating,
        xp=user.xp,
        level=level_from_xp(user.xp),
        wins=user.wins,
        losses=user.losses,
        draws=user.draws,
        total_games=user.wins + user.losses + user.draws,
        win_rate=round(user.wins / (user.wins + user.losses + user.draws) * 100, 1)
        if (user.wins + user.losses + user.draws)
        else 0.0,
        streak=user.streak,
        best_streak=user.best_streak,
        is_guest=user.is_guest,
        theme=user.theme,
        piece_set=user.piece_set,
        opponent_piece_set=user.opponent_piece_set,
        created_at=user.created_at,
    )


def to_private(user) -> UserPrivate:
    from app.core.config import settings

    return UserPrivate(
        **to_public(user).model_dump(),
        email=user.email,
        extra_settings=user.extra_settings or {},
        is_admin=user.username.strip().lower() in settings.admins,
    )


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserPrivate


class SettingsIn(BaseModel):
    display_name: str | None = Field(default=None, max_length=32)
    theme: str | None = Field(default=None, max_length=24)
    piece_set: str | None = Field(default=None, max_length=24)
    opponent_piece_set: str | None = Field(default=None, max_length=24)
    extra_settings: dict[str, Any] | None = None


class GameResultIn(BaseModel):
    """Offline / AI result reported by the client. Validated and capped server side."""

    board_type: Literal[
        "classic3", "classic4", "classic5", "ultimate", "othello", "connect4"
    ]
    mode: Literal["ai", "local"]
    result: Literal["win", "loss", "draw"]
    move_count: int = Field(ge=1, le=81)
    difficulty: Literal["easy", "medium", "hard", "expert"] | None = None


class GameHistoryItem(BaseModel):
    id: int
    mode: str
    board_type: str
    difficulty: str | None
    outcome: str
    opponent: str
    move_count: int
    xp: int
    rating_delta: int
    finished_at: datetime


class GameResultOut(BaseModel):
    xp_awarded: int
    xp_total: int
    level: int
    unlocked: list[str] = []


class LeaderboardEntry(BaseModel):
    rank: int
    username: str
    display_name: str
    rating: int
    level: int
    wins: int
    losses: int
    draws: int
    points: int


class AchievementOut(BaseModel):
    id: str
    name: str
    description: str
    xp_reward: int
    icon: str
    unlocked: bool
    unlocked_at: datetime | None = None


class AchievementListOut(BaseModel):
    achievements: list[AchievementOut]
    unlocked_count: int
    total_count: int


Relationship = Literal["none", "friend", "pending_in", "pending_out", "blocked", "self"]


class PersonOut(BaseModel):
    id: int
    username: str
    display_name: str
    rating: int
    level: int
    online: bool
    relationship: Relationship = "none"
    win_rate: float = 0.0
    last_seen_at: datetime | None = None


def person_out(user, relationship: Relationship = "none", online: bool = False) -> PersonOut:
    games = user.wins + user.losses + user.draws
    return PersonOut(
        id=user.id,
        username=user.username,
        display_name=user.display_name,
        rating=user.rating,
        level=level_from_xp(user.xp),
        online=online,
        relationship=relationship,
        win_rate=round(user.wins / games * 100, 1) if games else 0.0,
        last_seen_at=getattr(user, "last_seen_at", None),
    )


class FriendRequestOut(BaseModel):
    id: int
    direction: Literal["incoming", "outgoing"]
    person: PersonOut
    created_at: datetime


class FriendRequestsOut(BaseModel):
    incoming: list[FriendRequestOut]
    outgoing: list[FriendRequestOut]


class FriendSummaryOut(BaseModel):
    friends: int
    incoming: int
    outgoing: int
    unread: int = 0
    invites: int = 0


class PersonListOut(BaseModel):
    people: list[PersonOut]


class MessageOut(BaseModel):
    id: int
    body: str
    from_me: bool
    created_at: datetime
    read_at: datetime | None = None


class ChatHistoryOut(BaseModel):
    person: PersonOut
    messages: list[MessageOut]
    can_reply: bool = True


class ThreadOut(BaseModel):
    person: PersonOut
    last_body: str
    last_at: datetime
    unread: int


class ThreadsOut(BaseModel):
    threads: list[ThreadOut]


class ReplaySeatOut(BaseModel):
    username: str
    display_name: str


class ReplayMoveOut(BaseModel):
    mark: str
    index: int | None = None
    board: int | None = None
    cell: int


class ReplayOut(BaseModel):
    id: int
    board_type: str
    room_code: str | None
    finished_at: datetime
    starter: str
    you: str | None
    x: ReplaySeatOut | None
    o: ReplaySeatOut | None
    moves: list[ReplayMoveOut]
    status: str
    winner: str | None


class StoreItemOut(BaseModel):
    kind: Literal["theme", "piece"]
    id: str
    name: str
    hint: str
    price: int
    owned: bool
    equipped: bool


class StoreOut(BaseModel):
    xp: int
    xp_available: int
    items: list[StoreItemOut]


class RoomInviteOut(BaseModel):
    id: int
    code: str
    board_type: str
    person: PersonOut
    created_at: datetime


class RoomInvitesOut(BaseModel):
    incoming: list[RoomInviteOut]
    outgoing: list[RoomInviteOut]


class RoomInviteAcceptOut(BaseModel):
    code: str


REPORT_REASONS = {
    "harassment",
    "cheating",
    "spam",
    "offensive_name",
    "other",
}


class ReportIn(BaseModel):
    username: str = Field(min_length=3, max_length=20)
    reason: Literal[
        "harassment", "cheating", "spam", "offensive_name", "other"
    ]
    details: str | None = Field(default=None, max_length=500)


class ReportOut(BaseModel):
    id: int
    reason: str
    status: str
    created_at: datetime


class ReportPlayerOut(BaseModel):
    username: str
    display_name: str


class ReportAdminOut(ReportOut):
    details: str | None = None
    reporter: ReportPlayerOut
    target: ReportPlayerOut
    target_banned: bool = False


class ReportStatusIn(BaseModel):
    status: Literal["open", "reviewed", "actioned", "dismissed"]


class DailyPuzzleOut(BaseModel):
    day: str
    board: list[str | None]
    turn: str
    win_in: int
    xp_reward: int
    solved: bool
    solved_at: datetime | None = None


class DailySolveIn(BaseModel):
    moves: list[int] = Field(min_length=1, max_length=9)


class DailySolveOut(BaseModel):
    xp_awarded: int
    xp_total: int
    level: int
    unlocked: list[str] = []
