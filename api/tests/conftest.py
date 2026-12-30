"""Shared fixtures: an app wired to a fake token verifier and an in-memory store."""

import copy
import time
from collections.abc import Iterator, Mapping
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from healthycropping_api.auth import AuthenticatedUser, InvalidTokenError, VerifierUnavailableError
from healthycropping_api.config import Settings
from healthycropping_api.main import create_app
from healthycropping_api.rate_limit import limiter
from healthycropping_api.store import DocumentAlreadyExistsError

VALID_TOKEN = "valid-token"
USER_B_TOKEN = "user-b-token"
# A Google-authenticated user (#80): its own uid, provider "google.com".
GOOGLE_TOKEN = "google-token"
EXPIRED_TOKEN = "expired-token"
UNAVAILABLE_TOKEN = "unavailable-token"
TEST_ORIGIN = "http://localhost:8081"


class FakeTokenVerifier:
    """`VALID_TOKEN` is user A, `USER_B_TOKEN` is user B; other sentinels fail."""

    def verify(self, id_token: str) -> AuthenticatedUser:
        now = int(time.time())
        if id_token == VALID_TOKEN:
            return AuthenticatedUser(
                uid="user-a", email="a@example.com", sign_in_provider="password", auth_time=now
            )
        if id_token == GOOGLE_TOKEN:
            return AuthenticatedUser(
                uid="user-g", email="g@gmail.com", sign_in_provider="google.com", auth_time=now
            )
        if id_token == USER_B_TOKEN:
            return AuthenticatedUser(uid="user-b", email="b@example.com", auth_time=now)
        if id_token == EXPIRED_TOKEN:
            raise InvalidTokenError("expired")
        if id_token == UNAVAILABLE_TOKEN:
            raise VerifierUnavailableError()
        raise InvalidTokenError("invalid")


class FakeAuthUserDeleter:
    """In-memory `AuthUserDeleter` recording deleted UIDs."""

    def __init__(self) -> None:
        self.deleted_uids: list[str] = []

    def delete_user(self, uid: str) -> None:
        self.deleted_uids.append(uid)


class InMemoryDocumentStore:
    """`DocumentStore` over nested dicts; returns copies like a real database would."""

    def __init__(self) -> None:
        self.collections: dict[str, dict[str, dict[str, Any]]] = {}

    def get(self, collection: str, doc_id: str) -> dict[str, Any] | None:
        document = self.collections.get(collection, {}).get(doc_id)
        return copy.deepcopy(document)

    def create(self, collection: str, doc_id: str, data: dict[str, Any]) -> None:
        documents = self.collections.setdefault(collection, {})
        if doc_id in documents:
            raise DocumentAlreadyExistsError(doc_id)
        documents[doc_id] = copy.deepcopy(data)

    def update(self, collection: str, doc_id: str, changes: dict[str, Any]) -> None:
        self.collections[collection][doc_id].update(copy.deepcopy(changes))

    def query(self, collection: str, equals: Mapping[str, Any]) -> list[dict[str, Any]]:
        return [
            copy.deepcopy(document)
            for document in self.collections.get(collection, {}).values()
            if all(document.get(field) == value for field, value in equals.items())
        ]

    def delete_where(self, collection: str, equals: Mapping[str, Any]) -> int:
        if not equals:
            raise ValueError("equals must not be empty")
        documents = self.collections.get(collection)
        if not documents:
            return 0
        matching = [
            doc_id
            for doc_id, document in documents.items()
            if all(document.get(field) == value for field, value in equals.items())
        ]
        for doc_id in matching:
            del documents[doc_id]
        return len(matching)


def bearer(token: str = VALID_TOKEN) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def store() -> InMemoryDocumentStore:
    return InMemoryDocumentStore()


@pytest.fixture
def app(store: InMemoryDocumentStore) -> FastAPI:
    return create_app(
        Settings(cors_origins=(TEST_ORIGIN,)),
        FakeTokenVerifier(),
        store,
        auth_user_deleter=FakeAuthUserDeleter(),
    )


@pytest.fixture
def client(app: FastAPI) -> TestClient:
    return TestClient(app)


@pytest.fixture(autouse=True)
def reset_rate_limits() -> Iterator[None]:
    """The slowapi limiter is process-wide; give every test a fresh quota."""
    limiter.reset()
    yield
    limiter.reset()
