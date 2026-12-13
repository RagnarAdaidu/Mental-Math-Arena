from backend.core.security import hash_password, secure_cookies, verify_password


def test_password_hash_verification() -> None:
    encoded = hash_password("correct horse")
    assert encoded != "correct horse"
    assert verify_password("correct horse", encoded)
    assert not verify_password("wrong horse", encoded)
    assert not verify_password("correct horse", "malformed")


def test_secure_cookie_setting_is_configurable(monkeypatch) -> None:
    monkeypatch.setenv("MINDSPRINT_COOKIE_SECURE", "true")
    assert secure_cookies()
    monkeypatch.setenv("MINDSPRINT_COOKIE_SECURE", "0")
    assert not secure_cookies()
