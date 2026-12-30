"""Protected routes require a valid Firebase ID bearer token."""

import contextlib
from collections.abc import Iterator
from typing import Any

import firebase_admin
import pytest
from fastapi.testclient import TestClient
from firebase_admin import auth as firebase_auth
from firebase_admin import credentials
from firebase_admin import exceptions as firebase_exceptions
from google.auth.credentials import AnonymousCredentials
from google.auth.exceptions import TransportError

from healthycropping_api.auth import (
    FirebaseTokenVerifier,
    InvalidTokenError,
    VerifierUnavailableError,
)
from tests.conftest import EXPIRED_TOKEN, UNAVAILABLE_TOKEN, VALID_TOKEN


def _bearer(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_valid_token_returns_caller_identity(client: TestClient) -> None:
    response = client.get("/me", headers=_bearer(VALID_TOKEN))

    assert response.status_code == 200
    assert response.json() == {
        "uid": "user-a",
        "email": "a@example.com",
        "sign_in_provider": "password",
    }


@pytest.mark.parametrize(
    ("headers", "code"),
    [
        ({}, "missing_token"),
        ({"Authorization": "Basic dXNlcjpwYXNz"}, "missing_token"),
        ({"Authorization": "Bearer"}, "missing_token"),
        (_bearer("not.a.jwt"), "invalid_token"),
        (_bearer(EXPIRED_TOKEN), "expired_token"),
    ],
    ids=["missing", "wrong-scheme", "empty-bearer", "malformed", "expired"],
)
def test_rejected_tokens_return_401(client: TestClient, headers: dict[str, str], code: str) -> None:
    response = client.get("/me", headers=headers)

    assert response.status_code == 401
    assert response.headers["WWW-Authenticate"] == "Bearer"
    assert response.json()["error"]["code"] == code


def test_unreachable_verifier_returns_503(client: TestClient) -> None:
    response = client.get("/me", headers=_bearer(UNAVAILABLE_TOKEN))

    assert response.status_code == 503
    assert response.json()["error"]["code"] == "auth_unavailable"


def _stub_verify(
    monkeypatch: pytest.MonkeyPatch,
    outcome: dict[str, Any] | Exception,
    captured_calls: list[dict[str, Any]] | None = None,
) -> None:
    def verify_id_token(
        id_token: str, app: object = None, check_revoked: bool = False
    ) -> dict[str, Any]:
        if captured_calls is not None:
            captured_calls.append({"id_token": id_token, "check_revoked": check_revoked})
        if isinstance(outcome, Exception):
            raise outcome
        return outcome

    monkeypatch.setattr(firebase_auth, "verify_id_token", verify_id_token)
    monkeypatch.setattr(FirebaseTokenVerifier, "_get_app", lambda self: None)


def test_firebase_verifier_returns_user_from_claims(monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list[dict[str, Any]] = []
    _stub_verify(
        monkeypatch, {"uid": "user-b", "email": "b@example.com", "auth_time": 1_700_000_000}, calls
    )

    user = FirebaseTokenVerifier("demo-project").verify("token")

    assert (user.uid, user.email, user.auth_time) == ("user-b", "b@example.com", 1_700_000_000)
    assert user.sign_in_provider is None
    assert calls == [{"id_token": "token", "check_revoked": True}]


@pytest.mark.parametrize("raw_auth_time", [None, "1700000000", True, 1700000000.5])
def test_firebase_verifier_ignores_malformed_auth_time(
    monkeypatch: pytest.MonkeyPatch, raw_auth_time: object
) -> None:
    _stub_verify(monkeypatch, {"uid": "user-b", "auth_time": raw_auth_time})

    assert FirebaseTokenVerifier("demo-project").verify("token").auth_time is None


def test_firebase_verifier_reads_the_google_sign_in_provider(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _stub_verify(
        monkeypatch,
        {
            "uid": "user-g",
            "email": "g@gmail.com",
            "firebase": {"sign_in_provider": "google.com", "identities": {"google.com": ["1"]}},
        },
    )

    user = FirebaseTokenVerifier("demo-project").verify("token")

    assert (user.uid, user.email, user.sign_in_provider) == ("user-g", "g@gmail.com", "google.com")


@pytest.mark.parametrize("firebase_claim", ["google.com", {"sign_in_provider": 3}, None])
def test_firebase_verifier_ignores_malformed_provider_claims(
    monkeypatch: pytest.MonkeyPatch, firebase_claim: object
) -> None:
    _stub_verify(monkeypatch, {"uid": "user-g", "firebase": firebase_claim})

    assert FirebaseTokenVerifier("demo-project").verify("token").sign_in_provider is None


@pytest.mark.parametrize(
    ("error", "reason"),
    [
        (firebase_auth.ExpiredIdTokenError("Token expired", None), "expired"),
        (firebase_auth.RevokedIdTokenError("Token revoked"), "invalid"),
        (firebase_auth.InvalidIdTokenError("Bad signature"), "invalid"),
        (firebase_auth.UserDisabledError("User disabled"), "invalid"),
        (firebase_auth.UserNotFoundError("User deleted"), "invalid"),
    ],
)
def test_firebase_verifier_maps_token_errors(
    monkeypatch: pytest.MonkeyPatch, error: Exception, reason: str
) -> None:
    _stub_verify(monkeypatch, error)

    with pytest.raises(InvalidTokenError) as caught:
        FirebaseTokenVerifier("demo-project").verify("token")
    assert caught.value.reason == reason


def test_firebase_verifier_rejects_claims_without_uid(monkeypatch: pytest.MonkeyPatch) -> None:
    _stub_verify(monkeypatch, {"email": "b@example.com"})

    with pytest.raises(InvalidTokenError):
        FirebaseTokenVerifier("demo-project").verify("token")


class _FakeTransportError(TransportError):
    def __init__(self, message: str) -> None:
        Exception.__init__(self, message)


@pytest.mark.parametrize(
    "error",
    [
        firebase_auth.CertificateFetchError("offline", None),
        firebase_exceptions.UnavailableError("connection lost"),
        firebase_exceptions.DeadlineExceededError("timeout"),
        _FakeTransportError("network unreachable"),
    ],
    ids=["cert-fetch", "unavailable", "deadline-exceeded", "transport-error"],
)
def test_firebase_verifier_maps_backend_failures_to_unavailable(
    monkeypatch: pytest.MonkeyPatch, error: Exception
) -> None:
    _stub_verify(monkeypatch, error)

    with pytest.raises(VerifierUnavailableError):
        FirebaseTokenVerifier("demo-project").verify("token")


@pytest.fixture
def isolated_firebase_app(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    # Stand-in for Application Default Credentials, which CI does not have.
    anonymous = AnonymousCredentials()  # type: ignore[no-untyped-call]
    monkeypatch.setattr(credentials.ApplicationDefault, "get_credential", lambda self: anonymous)
    yield
    with contextlib.suppress(ValueError):
        firebase_admin.delete_app(firebase_admin.get_app())


@pytest.mark.usefixtures("isolated_firebase_app")
def test_real_firebase_verifier_rejects_malformed_token() -> None:
    # The SDK rejects a token that is not a JWT before fetching any signing keys.
    with pytest.raises(InvalidTokenError) as caught:
        FirebaseTokenVerifier("demo-project").verify("not.a.jwt")
    assert caught.value.reason == "invalid"
