from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.orm import sessionmaker

from backend.infrastructure.database import create_database_engine
from backend.infrastructure.models import Base, User, UserSession


def test_sqlite_data_survives_engine_recreation(tmp_path) -> None:
    database_url = f"sqlite:///{tmp_path / 'persistent.sqlite3'}"
    first_engine = create_database_engine(database_url)
    Base.metadata.create_all(first_engine)
    first_factory = sessionmaker(bind=first_engine, expire_on_commit=False)
    with first_factory() as session:
        user = User(
            username="PersistentPlayer",
            username_normalized="persistentplayer",
            email="persistent@example.com",
            password_hash="argon-hash",
            avatar="PE",
            created_at=datetime.now(UTC),
        )
        session.add(user)
        session.flush()
        session.add(
            UserSession(
                user_id=user.id,
                expires_at=datetime.now(UTC),
            )
        )
        user_id = user.id
        session.commit()
    first_engine.dispose()

    second_engine = create_database_engine(database_url)
    second_factory = sessionmaker(bind=second_engine, expire_on_commit=False)
    with second_factory() as session:
        persisted_user = session.scalar(select(User).where(User.id == user_id))
        assert persisted_user is not None
        assert persisted_user.email == "persistent@example.com"
        assert session.scalar(select(UserSession.user_id)) == user_id
    second_engine.dispose()
