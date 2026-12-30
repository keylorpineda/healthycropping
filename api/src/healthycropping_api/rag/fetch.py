"""Download official documents into the git-ignored RAG cache, verifying checksums."""

import hashlib
import ssl
import urllib.request
from collections.abc import Callable
from pathlib import Path
from typing import BinaryIO

from healthycropping_api.rag.sources import SourceSpec

USER_AGENT = "HealthyCropping-RAG-fetcher/0.1 (+https://github.com/keylorpineda/healthycropping)"
TIMEOUT_SECONDS = 60

Opener = Callable[[urllib.request.Request], BinaryIO]
ContextFactory = Callable[[], ssl.SSLContext]


class ChecksumMismatchError(RuntimeError):
    """Raised when a downloaded document does not match its configured SHA-256."""


def sha256_of(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for block in iter(lambda: handle.read(1 << 20), b""):
            digest.update(block)
    return digest.hexdigest()


def _open(request: urllib.request.Request, context: ssl.SSLContext) -> BinaryIO:
    response: BinaryIO = urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS, context=context)
    return response


def opener_for(
    source: SourceSpec, context_factory: ContextFactory = ssl.create_default_context
) -> Opener:
    """Opener that verifies the server, completing its certificate chain if configured.

    Some servers omit the intermediate certificate. Browsers download it from its issuer;
    Python does not, so `issuer_certificate_url` names it. The extra certificate only fills
    the gap: the chain must still end in a trusted root.
    """

    def opener(request: urllib.request.Request) -> BinaryIO:
        context = context_factory()
        if source.issuer_certificate_url is not None:
            issuer = urllib.request.Request(
                source.issuer_certificate_url, headers={"User-Agent": USER_AGENT}
            )
            with _open(issuer, context_factory()) as response:
                context.load_verify_locations(cadata=response.read())
        return _open(request, context)

    return opener


def fetch_document(
    source: SourceSpec,
    docs_dir: Path,
    opener: Opener | None = None,
) -> tuple[Path, str]:
    """Return the cached document path and its SHA-256, downloading it if needed.

    A cached file that matches the configured checksum is reused, so repeated runs
    make no requests. A download that does not match is deleted and reported.
    """
    docs_dir.mkdir(parents=True, exist_ok=True)
    target = docs_dir / source.filename
    if target.exists() and (source.sha256 is None or sha256_of(target) == source.sha256):
        return target, sha256_of(target)

    partial = target.with_suffix(target.suffix + ".part")
    request = urllib.request.Request(source.url, headers={"User-Agent": USER_AGENT})
    with (opener or opener_for(source))(request) as response, partial.open("wb") as handle:
        for block in iter(lambda: response.read(1 << 20), b""):
            handle.write(block)

    digest = sha256_of(partial)
    if source.sha256 is not None and digest != source.sha256:
        partial.unlink()
        raise ChecksumMismatchError(
            f"{source.id}: expected sha256 {source.sha256}, downloaded {digest} from {source.url}"
        )
    partial.replace(target)
    return target, digest
