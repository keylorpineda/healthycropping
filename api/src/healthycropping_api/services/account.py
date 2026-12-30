"""Account erasure service: removes Cloudinary photos, Firestore data, and Firebase Auth user."""

import contextlib
import logging
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any, Final, Protocol

from cloudinary import api as cloudinary_api
from cloudinary.exceptions import NotFound as CloudinaryNotFound
from firebase_admin import auth as firebase_auth

from healthycropping_api.dependencies import FARMS_COLLECTION, PLOTS_COLLECTION, SCANS_COLLECTION
from healthycropping_api.firebase import get_firebase_app
from healthycropping_api.repositories import OWNER_FIELD
from healthycropping_api.routers.scans import scan_folder
from healthycropping_api.schemas import ErasureStatus, ErasureStep
from healthycropping_api.services.ndvi_cache import NDVI_CACHE_COLLECTION
from healthycropping_api.store import DocumentStore

logger = logging.getLogger(__name__)

# Every Firestore collection holding user-owned documents keyed by `ownerUid`.
USER_COLLECTIONS: Final[tuple[str, ...]] = (
    FARMS_COLLECTION,
    PLOTS_COLLECTION,
    SCANS_COLLECTION,
    NDVI_CACHE_COLLECTION,
)
SCAN_PHOTO_FIELD: Final = "cloudinary_public_id"
_MAX_DELETE_PAGES: Final = 100


class PhotoDeletionNotConfiguredError(RuntimeError):
    """The user has uploaded scan photos, but Cloudinary credentials are not configured."""


class PhotoDeleter(Protocol):
    def delete_prefix(self, prefix: str, folder: str) -> None:
        """Delete every photo under `prefix` (must end with `/`) and remove `folder` if empty."""
        ...


class AuthUserDeleter(Protocol):
    def delete_user(self, uid: str) -> None:
        """Delete the user from the authentication provider (missing user counts as success)."""
        ...


class CloudinaryPhotoDeleter:
    """Deletes a user's Cloudinary scan resources and empty folder using per-call credentials."""

    def __init__(self, cloud_name: str, api_key: str, api_secret: str) -> None:
        self._cloud_name = cloud_name
        self._api_key = api_key
        self._api_secret = api_secret

    def delete_prefix(self, prefix: str, folder: str) -> None:
        if not prefix.endswith("/"):
            raise ValueError("prefix must end with '/'")
        creds: dict[str, Any] = {
            "cloud_name": self._cloud_name,
            "api_key": self._api_key,
            "api_secret": self._api_secret,
        }
        next_cursor: str | None = None
        for _ in range(_MAX_DELETE_PAGES):
            options = dict(creds)
            if next_cursor is not None:
                options["next_cursor"] = next_cursor
            result = cloudinary_api.delete_resources_by_prefix(prefix, invalidate=True, **options)
            if not result.get("partial"):
                break
            cursor = result.get("next_cursor")
            next_cursor = cursor if isinstance(cursor, str) and cursor else None
        else:
            raise RuntimeError("Cloudinary partial deletion exceeded page limit.")

        # The parent folder is named after the uid, so it has to go too.
        for path in (folder, folder.rpartition("/")[0]):
            with contextlib.suppress(CloudinaryNotFound):
                cloudinary_api.delete_folder(path, **creds)


class FirebaseAuthUserDeleter:
    """Deletes a Firebase Auth user lazily; a missing user counts as already deleted."""

    def __init__(self, project_id: str | None) -> None:
        self._project_id = project_id

    def _get_app(self) -> Any:
        return get_firebase_app(self._project_id)

    def delete_user(self, uid: str) -> None:
        try:
            firebase_auth.delete_user(uid, app=self._get_app())
        except firebase_auth.UserNotFoundError:
            return


@dataclass(frozen=True)
class AccountErasureResult:
    erased: tuple[ErasureStep, ...]
    pending: tuple[ErasureStep, ...]

    @property
    def completed(self) -> bool:
        return not self.pending

    @property
    def status(self) -> ErasureStatus:
        return "deleted" if self.completed else "partial"


class AccountEraser:
    """Erases all server-side user data in a safe, retryable order:

    1. `photos`: Cloudinary resources under `scan_folder(uid) + "/"` and empty folder.
    2. `documents`: physical deletion across every user-owned Firestore collection.
    3. `auth_user`: Firebase Auth user.

    A failed step stops the sequence. The scan documents are the only record that photos
    exist, so they stay until the photos are gone, and the account stays until everything
    else is gone so that the caller can still sign in and retry.
    """

    def __init__(
        self,
        store: DocumentStore,
        photo_deleter: PhotoDeleter | None,
        auth_deleter: AuthUserDeleter,
    ) -> None:
        self._store = store
        self._photo_deleter = photo_deleter
        self._auth_deleter = auth_deleter

    def _erase_photos(self, uid: str) -> None:
        if self._photo_deleter is None:
            scans = self._store.query(SCANS_COLLECTION, {OWNER_FIELD: uid})
            if any(bool(scan.get(SCAN_PHOTO_FIELD)) for scan in scans):
                raise PhotoDeletionNotConfiguredError(
                    "Photo deletion requires Cloudinary credentials."
                )
            return
        folder = scan_folder(uid)
        self._photo_deleter.delete_prefix(f"{folder}/", folder)

    def _erase_documents(self, uid: str) -> None:
        for collection in USER_COLLECTIONS:
            self._store.delete_where(collection, {OWNER_FIELD: uid})

    def _erase_auth_user(self, uid: str) -> None:
        try:
            self._auth_deleter.delete_user(uid)
        except firebase_auth.UserNotFoundError:
            return

    def erase(self, uid: str) -> AccountErasureResult:
        steps: tuple[tuple[ErasureStep, Callable[[str], None]], ...] = (
            ("photos", self._erase_photos),
            ("documents", self._erase_documents),
            ("auth_user", self._erase_auth_user),
        )
        for position, (step, action) in enumerate(steps):
            try:
                action(uid)
            except Exception as exc:
                # Never log uid, email, public_id, or exception messages that may include them.
                logger.warning(
                    "Account erasure step failed: step=%s error=%s", step, type(exc).__name__
                )
                return self._result(steps, done=position)
        return self._result(steps, done=len(steps))

    @staticmethod
    def _result(
        steps: tuple[tuple[ErasureStep, Callable[[str], None]], ...], done: int
    ) -> AccountErasureResult:
        names = tuple(name for name, _ in steps)
        return AccountErasureResult(erased=names[:done], pending=names[done:])
