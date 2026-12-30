"""DELETE /me and AccountEraser: full account erasure, retries, isolation, and guards (#218)."""

import logging
import time
from typing import Any

import pytest
from cloudinary import api as cloudinary_api
from cloudinary.exceptions import NotFound as CloudinaryNotFound
from fastapi.testclient import TestClient
from firebase_admin import auth as firebase_auth

from healthycropping_api.auth import AuthenticatedUser, InvalidTokenError
from healthycropping_api.config import Settings
from healthycropping_api.dependencies import FARMS_COLLECTION, PLOTS_COLLECTION, SCANS_COLLECTION
from healthycropping_api.main import create_app
from healthycropping_api.rate_limit import ACCOUNT_DELETE_LIMIT
from healthycropping_api.routers.me import RECENT_LOGIN_MAX_AGE_SECONDS
from healthycropping_api.services.account import (
    AccountEraser,
    CloudinaryPhotoDeleter,
    FirebaseAuthUserDeleter,
    PhotoDeleter,
)
from healthycropping_api.services.ndvi import MonthlyNdvi
from healthycropping_api.services.ndvi_cache import NDVI_CACHE_COLLECTION, NdviCache
from tests.conftest import InMemoryDocumentStore, bearer
from tests.test_farms_plots import new_id
from tests.test_scans import T1, T2, scan_body, sync


class ConfigurableTokenVerifier:
    """Fake token verifier supporting per-token users, auth_time, and post-delete revocation."""

    def __init__(self, users: dict[str, AuthenticatedUser]) -> None:
        self.users = dict(users)
        self.revoked_uids: set[str] = set()

    def verify(self, id_token: str) -> AuthenticatedUser:
        user = self.users.get(id_token)
        if user is None or user.uid in self.revoked_uids:
            raise InvalidTokenError("invalid")
        return user


class FakePhotoDeleter:
    """In-memory Cloudinary photo store supporting prefix deletion and injected failures."""

    def __init__(self, public_ids: set[str] | None = None) -> None:
        self.public_ids: set[str] = set(public_ids or ())
        self.calls: list[tuple[str, str]] = []
        self.error: Exception | None = None

    def delete_prefix(self, prefix: str, folder: str) -> None:
        self.calls.append((prefix, folder))
        if self.error is not None:
            raise self.error
        self.public_ids = {pid for pid in self.public_ids if not pid.startswith(prefix)}


class FakeAuthDeleter:
    """In-memory Firebase Auth deleter supporting injected failures and revocation tracking."""

    def __init__(self, verifier: ConfigurableTokenVerifier | None = None) -> None:
        self.deleted_uids: list[str] = []
        self.error: Exception | None = None
        self._verifier = verifier

    def delete_user(self, uid: str) -> None:
        if self.error is not None:
            raise self.error
        self.deleted_uids.append(uid)
        if self._verifier is not None:
            self._verifier.revoked_uids.add(uid)


class FailingDocumentStore(InMemoryDocumentStore):
    """In-memory store that can inject an error into `delete_where`."""

    def __init__(self) -> None:
        super().__init__()
        self.delete_error: Exception | None = None

    def delete_where(self, collection: str, equals: Any) -> int:
        if self.delete_error is not None:
            raise self.delete_error
        return super().delete_where(collection, equals)


def _fresh_user(uid: str, email: str, age_seconds: int = 10) -> AuthenticatedUser:
    return AuthenticatedUser(
        uid=uid,
        email=email,
        sign_in_provider="password",
        auth_time=int(time.time()) - age_seconds,
    )


def _make_client(
    verifier: ConfigurableTokenVerifier,
    store: InMemoryDocumentStore,
    photo_deleter: PhotoDeleter | None,
    auth_deleter: FakeAuthDeleter,
    settings: Settings | None = None,
) -> TestClient:
    app = create_app(
        settings=settings or Settings(),
        token_verifier=verifier,
        document_store=store,
        photo_deleter=photo_deleter,
        auth_user_deleter=auth_deleter,
    )
    return TestClient(app)


def _seed_user_data(
    client: TestClient,
    store: InMemoryDocumentStore,
    token: str,
    uid: str,
    *,
    with_photo: bool = True,
) -> dict[str, str]:
    headers = bearer(token)
    farm_resp = client.post(
        "/farms",
        json={"id": new_id(), "name": "La Esperanza", "region": "Tarrazu", "altitude_m": 1650},
        headers=headers,
    )
    assert farm_resp.status_code == 201, farm_resp.text
    farm = farm_resp.json()

    plot_resp = client.post(
        "/plots",
        json={
            "id": new_id(),
            "farm_id": farm["id"],
            "name": "Lote Norte",
            "crop": "coffee",
            "area_ha": 2.5,
        },
        headers=headers,
    )
    assert plot_resp.status_code == 201, plot_resp.text
    plot = plot_resp.json()

    # Soft-deleted farm to verify physical deletion removes tombstones too.
    deleted_farm_resp = client.post(
        "/farms",
        json={"id": new_id(), "name": "Old Farm", "region": "Naranjo"},
        headers=headers,
    )
    assert deleted_farm_resp.status_code == 201, deleted_farm_resp.text
    deleted_farm = deleted_farm_resp.json()
    assert client.delete(f"/farms/{deleted_farm['id']}", headers=headers).status_code == 204

    photo_scan_id = new_id()
    photo_public_id = f"users/{uid}/scans/{photo_scan_id}" if with_photo else None
    soft_deleted_scan = scan_body(
        id=new_id(),
        farm_id=farm["id"],
        plot_id=plot["id"],
        updated_at=T2,
        deleted_at=T2,
    )
    live_scan = scan_body(
        id=photo_scan_id,
        farm_id=farm["id"],
        plot_id=plot["id"],
        cloudinary_public_id=photo_public_id,
        updated_at=T1,
    )
    assert sync(client, live_scan, soft_deleted_scan, token=token).status_code == 200

    NdviCache(store).put(uid, plot["id"], "geom-key", MonthlyNdvi("2026-09", 0.65, 0.9, 4))
    return {
        "farm_id": farm["id"],
        "deleted_farm_id": deleted_farm["id"],
        "plot_id": plot["id"],
        "photo_public_id": photo_public_id or "",
    }


def test_delete_me_erases_all_user_a_data_and_preserves_user_b() -> None:
    store = InMemoryDocumentStore()
    verifier = ConfigurableTokenVerifier(
        {
            "tok-a": _fresh_user("user-a", "a@example.com"),
            "tok-b": _fresh_user("user-b", "b@example.com"),
        }
    )
    photos = FakePhotoDeleter()
    auth_deleter = FakeAuthDeleter(verifier)
    client = _make_client(verifier, store, photos, auth_deleter)

    a_ids = _seed_user_data(client, store, "tok-a", "user-a")
    b_ids = _seed_user_data(client, store, "tok-b", "user-b")
    photos.public_ids.update({a_ids["photo_public_id"], b_ids["photo_public_id"]})

    response = client.delete("/me", headers=bearer("tok-a"))

    assert response.status_code == 200
    assert response.json() == {
        "status": "deleted",
        "erased": ["photos", "documents", "auth_user"],
        "pending": [],
    }
    for collection in (FARMS_COLLECTION, PLOTS_COLLECTION, SCANS_COLLECTION, NDVI_CACHE_COLLECTION):
        assert store.query(collection, {"ownerUid": "user-a"}) == []
        assert len(store.query(collection, {"ownerUid": "user-b"})) >= 1
    # Soft-deleted farm and scan of user-a are physically gone.
    assert store.get(FARMS_COLLECTION, a_ids["deleted_farm_id"]) is None
    assert photos.public_ids == {b_ids["photo_public_id"]}
    assert auth_deleter.deleted_uids == ["user-a"]

    # After account deletion, user-a's still-unexpired token is rejected and cannot recreate data.
    post_delete = client.post(
        "/farms",
        json={"id": new_id(), "name": "Ghost farm", "region": "Tarrazu"},
        headers=bearer("tok-a"),
    )
    assert post_delete.status_code == 401
    assert post_delete.json()["error"]["code"] == "invalid_token"


def test_prefix_trailing_slash_does_not_touch_similar_uid_photos() -> None:
    store = InMemoryDocumentStore()
    verifier = ConfigurableTokenVerifier({"tok-a": _fresh_user("user-a", "a@example.com")})
    photos = FakePhotoDeleter(
        {
            "users/user-a/scans/photo-1",
            "users/user-ab/scans/photo-2",
        }
    )
    auth_deleter = FakeAuthDeleter(verifier)
    client = _make_client(verifier, store, photos, auth_deleter)

    response = client.delete("/me", headers=bearer("tok-a"))

    assert response.status_code == 200
    assert photos.calls == [("users/user-a/scans/", "users/user-a/scans")]
    assert photos.public_ids == {"users/user-ab/scans/photo-2"}


@pytest.mark.parametrize(
    "auth_time",
    [
        pytest.param(None, id="missing-auth-time"),
        pytest.param(int(time.time()) - RECENT_LOGIN_MAX_AGE_SECONDS - 1, id="stale-session"),
    ],
)
def test_stale_or_missing_auth_time_returns_403_and_deletes_nothing(
    auth_time: int | None,
) -> None:
    store = InMemoryDocumentStore()
    user = AuthenticatedUser(uid="user-a", email="a@example.com", auth_time=auth_time)
    verifier = ConfigurableTokenVerifier({"tok-a": user})
    photos = FakePhotoDeleter({"users/user-a/scans/p1"})
    auth_deleter = FakeAuthDeleter(verifier)
    client = _make_client(verifier, store, photos, auth_deleter)
    _seed_user_data(client, store, "tok-a", "user-a")

    response = client.delete("/me", headers=bearer("tok-a"))

    assert response.status_code == 403
    assert response.json()["error"]["code"] == "recent_login_required"
    assert photos.calls == []
    assert photos.public_ids == {"users/user-a/scans/p1"}
    assert auth_deleter.deleted_uids == []
    assert len(store.query(FARMS_COLLECTION, {"ownerUid": "user-a"})) == 2
    assert len(store.query(SCANS_COLLECTION, {"ownerUid": "user-a"})) == 2


def test_photos_failure_keeps_auth_user_and_retry_succeeds() -> None:
    store = FailingDocumentStore()
    verifier = ConfigurableTokenVerifier({"tok-a": _fresh_user("user-a", "a@example.com")})
    photos = FakePhotoDeleter({"users/user-a/scans/p1"})
    photos.error = RuntimeError("cloudinary outage")
    auth_deleter = FakeAuthDeleter(verifier)
    client = _make_client(verifier, store, photos, auth_deleter)
    _seed_user_data(client, store, "tok-a", "user-a")

    first = client.delete("/me", headers=bearer("tok-a"))

    assert first.status_code == 503
    assert first.json() == {
        "status": "partial",
        "erased": [],
        "pending": ["photos", "documents", "auth_user"],
    }
    assert auth_deleter.deleted_uids == []
    assert store.query(FARMS_COLLECTION, {"ownerUid": "user-a"}) != []

    photos.error = None
    retry = client.delete("/me", headers=bearer("tok-a"))

    assert retry.status_code == 200
    assert retry.json() == {
        "status": "deleted",
        "erased": ["photos", "documents", "auth_user"],
        "pending": [],
    }
    assert photos.public_ids == set()
    assert auth_deleter.deleted_uids == ["user-a"]


def test_documents_failure_keeps_auth_user_and_retry_succeeds() -> None:
    store = FailingDocumentStore()
    verifier = ConfigurableTokenVerifier({"tok-a": _fresh_user("user-a", "a@example.com")})
    photos = FakePhotoDeleter({"users/user-a/scans/p1"})
    auth_deleter = FakeAuthDeleter(verifier)
    client = _make_client(verifier, store, photos, auth_deleter)
    _seed_user_data(client, store, "tok-a", "user-a")
    store.delete_error = RuntimeError("firestore unavailable")

    first = client.delete("/me", headers=bearer("tok-a"))

    assert first.status_code == 503
    assert first.json() == {
        "status": "partial",
        "erased": ["photos"],
        "pending": ["documents", "auth_user"],
    }
    assert photos.public_ids == set()
    assert auth_deleter.deleted_uids == []

    store.delete_error = None
    retry = client.delete("/me", headers=bearer("tok-a"))

    assert retry.status_code == 200
    assert retry.json() == {
        "status": "deleted",
        "erased": ["photos", "documents", "auth_user"],
        "pending": [],
    }
    assert store.query(FARMS_COLLECTION, {"ownerUid": "user-a"}) == []
    assert auth_deleter.deleted_uids == ["user-a"]


def test_both_photos_and_documents_failure_keeps_auth_user() -> None:
    store = FailingDocumentStore()
    verifier = ConfigurableTokenVerifier({"tok-a": _fresh_user("user-a", "a@example.com")})
    photos = FakePhotoDeleter({"users/user-a/scans/p1"})
    photos.error = RuntimeError("cloudinary down")
    store.delete_error = RuntimeError("firestore down")
    auth_deleter = FakeAuthDeleter(verifier)
    client = _make_client(verifier, store, photos, auth_deleter)

    response = client.delete("/me", headers=bearer("tok-a"))

    assert response.status_code == 503
    assert response.json() == {
        "status": "partial",
        "erased": [],
        "pending": ["photos", "documents", "auth_user"],
    }
    assert auth_deleter.deleted_uids == []


def test_auth_user_failure_reports_pending_and_retry_succeeds() -> None:
    store = InMemoryDocumentStore()
    verifier = ConfigurableTokenVerifier({"tok-a": _fresh_user("user-a", "a@example.com")})
    photos = FakePhotoDeleter({"users/user-a/scans/p1"})
    auth_deleter = FakeAuthDeleter(verifier)
    auth_deleter.error = RuntimeError("auth backend unavailable")
    client = _make_client(verifier, store, photos, auth_deleter)
    _seed_user_data(client, store, "tok-a", "user-a")

    first = client.delete("/me", headers=bearer("tok-a"))

    assert first.status_code == 503
    assert first.json() == {
        "status": "partial",
        "erased": ["photos", "documents"],
        "pending": ["auth_user"],
    }
    assert auth_deleter.deleted_uids == []

    auth_deleter.error = None
    retry = client.delete("/me", headers=bearer("tok-a"))

    assert retry.status_code == 200
    assert retry.json() == {
        "status": "deleted",
        "erased": ["photos", "documents", "auth_user"],
        "pending": [],
    }
    assert auth_deleter.deleted_uids == ["user-a"]


def test_repeating_account_eraser_after_auth_user_deleted_succeeds() -> None:
    store = InMemoryDocumentStore()
    photos = FakePhotoDeleter()

    class DeletingOnceAuthDeleter:
        def __init__(self) -> None:
            self.deleted: set[str] = set()

        def delete_user(self, uid: str) -> None:
            if uid in self.deleted:
                raise firebase_auth.UserNotFoundError("already deleted")
            self.deleted.add(uid)

    eraser = AccountEraser(store, photos, DeletingOnceAuthDeleter())

    first = eraser.erase("user-a")
    second = eraser.erase("user-a")

    assert first.completed is True
    assert second.completed is True
    assert second.erased == ("photos", "documents", "auth_user")
    assert second.pending == ()


def test_firebase_auth_user_deleter_treats_user_not_found_as_success(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def fake_delete_user(uid: str, app: object = None) -> None:
        raise firebase_auth.UserNotFoundError("no such user")

    monkeypatch.setattr(firebase_auth, "delete_user", fake_delete_user)
    monkeypatch.setattr(FirebaseAuthUserDeleter, "_get_app", lambda self: None)

    FirebaseAuthUserDeleter("demo-project").delete_user("user-a")


def test_unconfigured_cloudinary_succeeds_when_user_has_no_photos() -> None:
    store = InMemoryDocumentStore()
    verifier = ConfigurableTokenVerifier({"tok-a": _fresh_user("user-a", "a@example.com")})
    auth_deleter = FakeAuthDeleter(verifier)
    client = _make_client(verifier, store, photo_deleter=None, auth_deleter=auth_deleter)
    _seed_user_data(client, store, "tok-a", "user-a", with_photo=False)

    response = client.delete("/me", headers=bearer("tok-a"))

    assert response.status_code == 200
    assert response.json() == {
        "status": "deleted",
        "erased": ["photos", "documents", "auth_user"],
        "pending": [],
    }
    assert auth_deleter.deleted_uids == ["user-a"]


def test_unconfigured_cloudinary_fails_photos_when_user_has_scan_photo() -> None:
    store = InMemoryDocumentStore()
    verifier = ConfigurableTokenVerifier({"tok-a": _fresh_user("user-a", "a@example.com")})
    auth_deleter = FakeAuthDeleter(verifier)
    client = _make_client(verifier, store, photo_deleter=None, auth_deleter=auth_deleter)
    _seed_user_data(client, store, "tok-a", "user-a", with_photo=True)

    response = client.delete("/me", headers=bearer("tok-a"))

    assert response.status_code == 503
    assert response.json() == {
        "status": "partial",
        "erased": [],
        "pending": ["photos", "documents", "auth_user"],
    }
    assert auth_deleter.deleted_uids == []


def test_unconfigured_cloudinary_fails_even_for_soft_deleted_scan_with_photo() -> None:
    store = InMemoryDocumentStore()
    verifier = ConfigurableTokenVerifier({"tok-a": _fresh_user("user-a", "a@example.com")})
    auth_deleter = FakeAuthDeleter(verifier)
    client = _make_client(verifier, store, photo_deleter=None, auth_deleter=auth_deleter)
    scan_id = new_id()
    deleted_photo_scan = scan_body(
        id=scan_id,
        cloudinary_public_id=f"users/user-a/scans/{scan_id}",
        updated_at=T2,
        deleted_at=T2,
    )
    assert sync(client, deleted_photo_scan, token="tok-a").status_code == 200

    response = client.delete("/me", headers=bearer("tok-a"))

    assert response.status_code == 503
    # The scan is the only trace of the photo: a retry must still see it and fail again.
    retry = client.delete("/me", headers=bearer("tok-a"))
    for reply in (response, retry):
        assert reply.json()["pending"] == ["photos", "documents", "auth_user"]
    assert auth_deleter.deleted_uids == []


def test_cloudinary_photo_deleter_repeats_partial_and_ignores_missing_folder(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    prefix_calls: list[tuple[str, dict[str, Any]]] = []
    folder_calls: list[tuple[str, dict[str, Any]]] = []
    responses = iter(
        [
            {"deleted": {"a": "deleted"}, "partial": True, "next_cursor": "cursor-1"},
            {"deleted": {"b": "deleted"}, "partial": True},
            {"deleted": {"c": "deleted"}, "partial": False},
        ]
    )

    def fake_delete_by_prefix(prefix: str, **options: Any) -> dict[str, Any]:
        prefix_calls.append((prefix, dict(options)))
        return next(responses)

    def fake_delete_folder(path: str, **options: Any) -> dict[str, Any]:
        folder_calls.append((path, dict(options)))
        raise CloudinaryNotFound("Can't find folder")

    monkeypatch.setattr(cloudinary_api, "delete_resources_by_prefix", fake_delete_by_prefix)
    monkeypatch.setattr(cloudinary_api, "delete_folder", fake_delete_folder)

    deleter = CloudinaryPhotoDeleter("demo-cloud", "key-1", "secret-1")
    deleter.delete_prefix("users/user-a/scans/", "users/user-a/scans")

    expected_creds = {"cloud_name": "demo-cloud", "api_key": "key-1", "api_secret": "secret-1"}
    delete_options = {**expected_creds, "invalidate": True}
    assert prefix_calls == [
        ("users/user-a/scans/", delete_options),
        ("users/user-a/scans/", {**delete_options, "next_cursor": "cursor-1"}),
        ("users/user-a/scans/", delete_options),
    ]
    assert folder_calls == [
        ("users/user-a/scans", expected_creds),
        ("users/user-a", expected_creds),
    ]


def test_cloudinary_photo_deleter_rejects_prefix_without_trailing_slash() -> None:
    deleter = CloudinaryPhotoDeleter("demo-cloud", "key-1", "secret-1")

    with pytest.raises(ValueError, match="/"):
        deleter.delete_prefix("users/user-a/scans", "users/user-a/scans")


def test_delete_me_requires_token_and_rejects_revoked_token() -> None:
    store = InMemoryDocumentStore()
    verifier = ConfigurableTokenVerifier({"tok-a": _fresh_user("user-a", "a@example.com")})
    verifier.revoked_uids.add("user-a")
    client = _make_client(verifier, store, FakePhotoDeleter(), FakeAuthDeleter(verifier))

    missing = client.delete("/me")
    revoked = client.delete("/me", headers=bearer("tok-a"))

    assert missing.status_code == 401
    assert missing.json()["error"]["code"] == "missing_token"
    assert revoked.status_code == 401
    assert revoked.json()["error"]["code"] == "invalid_token"


def test_delete_me_rate_limit_is_ten_per_hour_per_user() -> None:
    assert ACCOUNT_DELETE_LIMIT == "10/hour"
    store = InMemoryDocumentStore()
    verifier = ConfigurableTokenVerifier(
        {
            "tok-a": _fresh_user("user-a", "a@example.com"),
            "tok-b": _fresh_user("user-b", "b@example.com"),
        }
    )
    # Keep user-a authenticated across retries by failing auth_user or not revoking in fake.
    auth_deleter = FakeAuthDeleter(verifier=None)
    client = _make_client(verifier, store, FakePhotoDeleter(), auth_deleter)

    for attempt in range(1, 11):
        res = client.delete("/me", headers=bearer("tok-a"))
        assert res.status_code == 200, f"attempt {attempt} failed: {res.text}"

    limited = client.delete("/me", headers=bearer("tok-a"))
    assert limited.status_code == 429
    assert limited.json()["error"]["code"] == "rate_limited"
    assert 1 <= int(limited.headers["Retry-After"]) <= 3600

    # User B has an independent quota.
    other = client.delete("/me", headers=bearer("tok-b"))
    assert other.status_code == 200


def test_in_memory_store_delete_where_rejects_empty_equals() -> None:
    store = InMemoryDocumentStore()
    with pytest.raises(ValueError, match="equals"):
        store.delete_where("farms", {})


def test_logs_never_contain_uid_email_or_public_id(caplog: pytest.LogCaptureFixture) -> None:
    uid = "uid-secret-123"
    email = "secret-farmer@example.com"
    public_id = f"users/{uid}/scans/photo-999"

    store = FailingDocumentStore()
    photos = FakePhotoDeleter({public_id})
    photos.error = RuntimeError(f"failed for {uid} {email} {public_id}")
    store.delete_error = ValueError(f"store boom for {uid}")
    auth_deleter = FakeAuthDeleter()
    eraser = AccountEraser(store, photos, auth_deleter)

    with caplog.at_level(logging.WARNING, logger="healthycropping_api.services.account"):
        result = eraser.erase(uid)

    assert result.pending == ("photos", "documents", "auth_user")

    # Each later step fails in turn once the previous one works.
    photos.error = None
    with caplog.at_level(logging.WARNING, logger="healthycropping_api.services.account"):
        assert eraser.erase(uid).pending == ("documents", "auth_user")

    store.delete_error = None
    auth_deleter.error = KeyError(f"auth failed for {uid} {email}")
    with caplog.at_level(logging.WARNING, logger="healthycropping_api.services.account"):
        auth_result = eraser.erase(uid)

    assert auth_result.pending == ("auth_user",)
    combined = "\n".join(record.getMessage() for record in caplog.records)
    assert "photos" in combined
    assert "RuntimeError" in combined
    assert "documents" in combined
    assert "ValueError" in combined
    assert "auth_user" in combined
    assert "KeyError" in combined
    assert uid not in combined
    assert email not in combined
    assert public_id not in combined
