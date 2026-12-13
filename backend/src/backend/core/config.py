import os

SESSION_COOKIE_NAME = "mindsprint_session"
SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 14
FRONTEND_ORIGINS = tuple(
    origin.strip()
    for origin in os.getenv(
        "MINDSPRINT_FRONTEND_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    ).split(",")
    if origin.strip()
)
