from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class RequestModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class PublicUser(BaseModel):
    id: str
    username: str = Field(min_length=2, max_length=30)
    avatar: str = Field(max_length=8)
    totalPoints: int = Field(ge=0)
    gamesPlayed: int = Field(ge=0)
    bestScore: int = Field(ge=0)
    averageAccuracy: int = Field(ge=0, le=100)
    streak: int = Field(ge=0)


class AuthenticatedUser(PublicUser):
    email: str


class Pagination(BaseModel):
    limit: int
    offset: int
    total: int


class UserListResponse(BaseModel):
    items: list[PublicUser]
    pagination: Pagination


class PlayerProfile(BaseModel):
    user: PublicUser
    rank: int
    history: list[dict]
    isFollowing: bool


class LoginRequest(RequestModel):
    email: str = Field(pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$", max_length=254)
    password: str = Field(min_length=6, max_length=128)


class SignupRequest(LoginRequest):
    username: str = Field(min_length=2, max_length=30)


class StartGameRequest(RequestModel):
    difficulty: Literal["easy", "medium", "hard"]
    count: Literal[25, 65, 100] = 65


class GameSubmission(RequestModel):
    submittedAnswer: int
    timeTaken: int = Field(ge=0, le=3600)


class PreferencesUpdate(RequestModel):
    matchNotifications: bool | None = None
