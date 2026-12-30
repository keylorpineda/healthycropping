"""FirestoreDocumentStore translates the protocol into Firestore client calls."""

from typing import Any

import pytest
from google.api_core.exceptions import AlreadyExists

from healthycropping_api.store import (
    MAX_DELETE_BATCH,
    DocumentAlreadyExistsError,
    FirestoreDocumentStore,
)


class FakeSnapshot:
    def __init__(
        self, data: dict[str, Any] | None, reference: "FakeDocument | None" = None
    ) -> None:
        self.exists = data is not None
        self._data = data
        self.reference = reference

    def to_dict(self) -> dict[str, Any] | None:
        return self._data


class FakeDocument:
    def __init__(self, collection: "FakeCollection", doc_id: str) -> None:
        self._documents = collection.documents
        self._doc_id = doc_id

    def get(self) -> FakeSnapshot:
        return FakeSnapshot(self._documents.get(self._doc_id), self)

    def create(self, data: dict[str, Any]) -> None:
        if self._doc_id in self._documents:
            raise AlreadyExists("exists")  # type: ignore[no-untyped-call]
        self._documents[self._doc_id] = dict(data)

    def update(self, changes: dict[str, Any]) -> None:
        self._documents[self._doc_id].update(changes)

    def delete(self) -> None:
        self._documents.pop(self._doc_id, None)


class FakeWriteBatch:
    def __init__(self, committed_sizes: list[int]) -> None:
        self._pending: list[FakeDocument] = []
        self._committed_sizes = committed_sizes

    def delete(self, reference: FakeDocument) -> None:
        self._pending.append(reference)

    def commit(self) -> None:
        assert len(self._pending) <= MAX_DELETE_BATCH
        self._committed_sizes.append(len(self._pending))
        for ref in self._pending:
            ref.delete()
        self._pending.clear()


class FakeQuery:
    def __init__(
        self,
        collection: "FakeCollection",
        filters: list[Any],
        limit_count: int | None = None,
    ) -> None:
        self._collection = collection
        self._documents = collection.documents
        self.filters = filters
        self._limit = limit_count

    def where(self, *, filter: Any) -> "FakeQuery":
        return FakeQuery(self._collection, [*self.filters, filter], self._limit)

    def limit(self, count: int) -> "FakeQuery":
        return FakeQuery(self._collection, self.filters, count)

    def stream(self) -> list[FakeSnapshot]:
        matched = [
            FakeSnapshot(data, self._collection.document(doc_id))
            for doc_id, data in self._documents.items()
            if all(data.get(f.field_path) == f.value for f in self.filters if f.op_string == "==")
        ]
        if self._limit is not None:
            return matched[: self._limit]
        return matched


class FakeCollection(FakeQuery):
    def __init__(self) -> None:
        self.documents: dict[str, dict[str, Any]] = {}
        super().__init__(self, [])

    def document(self, doc_id: str) -> FakeDocument:
        return FakeDocument(self, doc_id)


class FakeClient:
    def __init__(self) -> None:
        self.collections: dict[str, FakeCollection] = {}
        self.batch_sizes: list[int] = []

    def collection(self, name: str) -> FakeCollection:
        return self.collections.setdefault(name, FakeCollection())

    def batch(self) -> FakeWriteBatch:
        return FakeWriteBatch(self.batch_sizes)


@pytest.fixture
def firestore_store() -> FirestoreDocumentStore:
    return FirestoreDocumentStore(FakeClient)


def test_create_get_update(firestore_store: FirestoreDocumentStore) -> None:
    firestore_store.create("farms", "f1", {"id": "f1", "name": "A"})
    firestore_store.update("farms", "f1", {"name": "B"})

    assert firestore_store.get("farms", "f1") == {"id": "f1", "name": "B"}
    assert firestore_store.get("farms", "missing") is None


def test_create_existing_raises(firestore_store: FirestoreDocumentStore) -> None:
    firestore_store.create("farms", "f1", {"id": "f1"})

    with pytest.raises(DocumentAlreadyExistsError):
        firestore_store.create("farms", "f1", {"id": "f1"})


def test_query_applies_every_equality_filter(firestore_store: FirestoreDocumentStore) -> None:
    firestore_store.create("plots", "p1", {"ownerUid": "a", "farm_id": "f1", "deleted_at": None})
    firestore_store.create("plots", "p2", {"ownerUid": "a", "farm_id": "f2", "deleted_at": None})
    firestore_store.create("plots", "p3", {"ownerUid": "b", "farm_id": "f1", "deleted_at": None})

    result = firestore_store.query("plots", {"ownerUid": "a", "farm_id": "f1", "deleted_at": None})

    assert result == [{"ownerUid": "a", "farm_id": "f1", "deleted_at": None}]


def test_client_is_created_once_and_lazily() -> None:
    calls: list[FakeClient] = []

    def factory() -> FakeClient:
        calls.append(FakeClient())
        return calls[-1]

    firestore_store = FirestoreDocumentStore(factory)
    assert calls == []

    firestore_store.get("farms", "f1")
    firestore_store.get("plots", "p1")
    assert len(calls) == 1


def test_delete_where_physically_deletes_matching_including_soft_deleted() -> None:
    fake_client = FakeClient()
    firestore_store = FirestoreDocumentStore(lambda: fake_client)
    firestore_store.create("scans", "s1", {"ownerUid": "a", "deleted_at": None})
    firestore_store.create("scans", "s2", {"ownerUid": "a", "deleted_at": "2026-01-01T00:00:00Z"})
    firestore_store.create("scans", "s3", {"ownerUid": "b", "deleted_at": None})

    deleted = firestore_store.delete_where("scans", {"ownerUid": "a"})

    assert deleted == 2
    assert firestore_store.get("scans", "s1") is None
    assert firestore_store.get("scans", "s2") is None
    assert firestore_store.get("scans", "s3") == {"ownerUid": "b", "deleted_at": None}


def test_delete_where_batches_over_500_documents() -> None:
    fake_client = FakeClient()
    firestore_store = FirestoreDocumentStore(lambda: fake_client)
    for index in range(1205):
        firestore_store.create("scans", f"s-{index}", {"ownerUid": "a"})
    firestore_store.create("scans", "other", {"ownerUid": "b"})

    deleted = firestore_store.delete_where("scans", {"ownerUid": "a"})

    assert deleted == 1205
    assert fake_client.batch_sizes == [500, 500, 205]
    assert firestore_store.query("scans", {"ownerUid": "a"}) == []
    assert firestore_store.query("scans", {"ownerUid": "b"}) == [{"ownerUid": "b"}]


def test_delete_where_rejects_empty_equals() -> None:
    created: list[FakeClient] = []

    def factory() -> FakeClient:
        created.append(FakeClient())
        return created[-1]

    firestore_store = FirestoreDocumentStore(factory)

    with pytest.raises(ValueError, match="equals"):
        firestore_store.delete_where("scans", {})
    assert created == []
