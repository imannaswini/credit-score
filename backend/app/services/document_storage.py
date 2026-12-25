"""Document upload validation and MongoDB GridFS binary storage foundation."""

from __future__ import annotations

from dataclasses import dataclass
import hashlib
import io
import logging
import ntpath
import posixpath
import re
from typing import Any, Iterable, Optional

from bson import ObjectId
from bson.errors import InvalidId
from gridfs import AsyncGridFSBucket
from gridfs.errors import NoFile
from pymongo.errors import PyMongoError

from app.core.config import Settings, get_settings
from app.core.database import DatabaseManager, db_manager
from app.core.security import BankIsolationError, normalize_bank_id
from app.models.document import AllowedDocumentMimeType

logger = logging.getLogger("avenor.services.document_storage")

_SAFE_BASENAME_CHARS = re.compile(r"[^A-Za-z0-9._-]+")
_EXTENSION_TO_MIME: dict[str, AllowedDocumentMimeType] = {
    ".pdf": "application/pdf",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
}


class DocumentValidationError(ValueError):
    """Raised when an uploaded file fails size, filename, MIME, or magic-byte checks."""


class DocumentStorageError(RuntimeError):
    """Raised when the GridFS storage backend is unavailable or fails I/O."""


class DocumentFileNotFoundError(FileNotFoundError):
    """Raised when a requested binary object does not exist in GridFS."""


@dataclass(frozen=True)
class ValidatedUploadFile:
    """Validated file bytes and derived metadata safe for GridFS and MongoDB persistence."""

    safe_filename: str
    extension: str
    content_type: AllowedDocumentMimeType
    file_size_bytes: int
    sha256_checksum: str
    data: bytes


@dataclass(frozen=True)
class RetrievedStoredFile:
    """Binary content and verified metadata retrieved from GridFS."""

    storage_key: str
    filename: str
    content_type: str
    file_size_bytes: int
    sha256_checksum: Optional[str]
    data: bytes


def sanitize_filename(
    raw_filename: Optional[str],
    allowed_extensions: tuple[str, ...] = (".pdf", ".png", ".jpg", ".jpeg", ".webp"),
) -> tuple[str, str]:
    """Strip directory paths and unsafe characters; validate and return (safe_filename, ext)."""
    if not isinstance(raw_filename, str):
        raise DocumentValidationError("Filename is required.")
    if "\x00" in raw_filename:
        raise DocumentValidationError("Filename contains illegal null bytes.")

    # Strip both Windows and POSIX directory components cleanly.
    cleaned = ntpath.basename(posixpath.basename(raw_filename.strip()))
    if not cleaned or cleaned in {".", ".."} or ".." in cleaned:
        raise DocumentValidationError("Filename is invalid or contains path traversal sequences.")

    stem, ext = posixpath.splitext(cleaned)
    ext_lower = ext.lower()
    if ext_lower not in allowed_extensions:
        allowed_list = ", ".join(allowed_extensions)
        raise DocumentValidationError(
            f"Unsupported file extension '{ext_lower or 'none'}'. Allowed formats: {allowed_list}."
        )

    safe_stem = _SAFE_BASENAME_CHARS.sub("_", stem).strip("._-")
    if not safe_stem:
        safe_stem = "document"
    safe_stem = safe_stem[:180]
    safe_filename = f"{safe_stem}{ext_lower}"
    return safe_filename, ext_lower


def detect_file_signature(data: bytes) -> Optional[AllowedDocumentMimeType]:
    """Inspect leading magic bytes to determine genuine PDF/PNG/JPEG/WEBP file signature."""
    if not data:
        return None
    if data.startswith(b"%PDF-"):
        return "application/pdf"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


def compute_sha256_checksum(data: bytes) -> str:
    """Return lowercase 64-char hex SHA-256 checksum for uploaded binary data."""
    return hashlib.sha256(data).hexdigest()


def is_duplicate_checksum(existing_checksums: Iterable[str], candidate_checksum: str) -> bool:
    """Check whether a normalized SHA-256 digest already exists for the customer."""
    normalized = candidate_checksum.strip().lower()
    return any(item.strip().lower() == normalized for item in existing_checksums)


def validate_and_inspect_upload(
    *,
    filename: Optional[str],
    declared_content_type: Optional[str],
    data: bytes,
    settings: Optional[Settings] = None,
) -> ValidatedUploadFile:
    """Validate uploaded bytes against size limits, extension, MIME header, and magic bytes."""
    resolved = settings or get_settings()
    if not isinstance(data, (bytes, bytearray)) or len(data) == 0:
        raise DocumentValidationError("Uploaded file must not be empty.")

    raw_bytes = bytes(data)
    max_bytes = resolved.document_max_file_size_bytes
    if len(raw_bytes) > max_bytes:
        raise DocumentValidationError(
            f"File exceeds maximum allowed size of {max_bytes} bytes (10 MB)."
        )

    safe_filename, ext_lower = sanitize_filename(
        filename,
        allowed_extensions=resolved.document_allowed_extensions,
    )
    expected_mime = _EXTENSION_TO_MIME.get(ext_lower)
    if expected_mime is None or expected_mime not in resolved.document_allowed_mime_types:
        raise DocumentValidationError(f"Unsupported MIME mapping for extension '{ext_lower}'.")

    normalized_declared = (
        declared_content_type.split(";")[0].strip().lower()
        if isinstance(declared_content_type, str) and declared_content_type.strip()
        else None
    )
    if normalized_declared is not None:
        if normalized_declared not in resolved.document_allowed_mime_types:
            raise DocumentValidationError(
                f"Unsupported declared MIME type '{normalized_declared}'."
            )
        if normalized_declared != expected_mime:
            raise DocumentValidationError(
                f"Declared MIME type '{normalized_declared}' does not match extension '{ext_lower}'."
            )

    detected_mime = detect_file_signature(raw_bytes)
    if detected_mime is None:
        raise DocumentValidationError(
            "File signature does not match supported binary formats (PDF, PNG, JPEG, WEBP)."
        )
    if detected_mime != expected_mime:
        raise DocumentValidationError(
            f"File signature '{detected_mime}' does not match expected format '{expected_mime}'."
        )

    checksum = compute_sha256_checksum(raw_bytes)
    return ValidatedUploadFile(
        safe_filename=safe_filename,
        extension=ext_lower,
        content_type=detected_mime,
        file_size_bytes=len(raw_bytes),
        sha256_checksum=checksum,
        data=raw_bytes,
    )


class GridFSDocumentStorage:
    """MongoDB GridFS binary storage adapter enforcing bank-scoped metadata ownership."""

    def __init__(
        self,
        database_manager: DatabaseManager = db_manager,
        settings: Optional[Settings] = None,
        bucket_factory: Any = AsyncGridFSBucket,
    ) -> None:
        self._db_manager = database_manager
        self._settings = settings or get_settings()
        self._bucket_factory = bucket_factory

    def _get_bucket(self) -> Any:
        if not self._db_manager.is_initialized:
            raise DocumentStorageError("MongoDB GridFS storage is not initialized.")
        try:
            db = self._db_manager.get_database()
        except RuntimeError as exc:
            raise DocumentStorageError("MongoDB GridFS storage is not initialized.") from exc
        return self._bucket_factory(db, bucket_name=self._settings.document_gridfs_bucket_name)

    @staticmethod
    def _parse_storage_key(storage_key: str) -> ObjectId:
        if not isinstance(storage_key, str) or not storage_key.strip():
            raise DocumentFileNotFoundError("Invalid empty GridFS storage_key.")
        try:
            return ObjectId(storage_key.strip())
        except InvalidId as exc:
            raise DocumentFileNotFoundError("Malformed GridFS storage_key.") from exc

    async def store_file(
        self,
        validated: ValidatedUploadFile,
        *,
        bank_id: str,
        customer_id: str,
        document_id: str,
        category: str,
        uploaded_by_employee_id: str,
    ) -> str:
        """Store validated binary file bytes in GridFS and return ObjectId hex storage_key."""
        normalized_bank = normalize_bank_id(bank_id)
        bucket = self._get_bucket()
        metadata = {
            "bank_id": normalized_bank,
            "customer_id": customer_id.strip().upper(),
            "document_id": document_id.strip().upper(),
            "category": category,
            "content_type": validated.content_type,
            "sha256_checksum": validated.sha256_checksum,
            "file_size_bytes": validated.file_size_bytes,
            "uploaded_by_employee_id": uploaded_by_employee_id.strip(),
        }
        stream = io.BytesIO(validated.data)
        try:
            file_id = await bucket.upload_from_stream(
                validated.safe_filename,
                stream,
                metadata=metadata,
            )
            return str(file_id)
        except PyMongoError as exc:
            logger.warning("GridFS store_file failed (%s).", type(exc).__name__)
            raise DocumentStorageError(
                f"GridFS write failed ({type(exc).__name__})."
            ) from exc

    async def retrieve_file(
        self,
        storage_key: str,
        *,
        expected_bank_id: str,
    ) -> RetrievedStoredFile:
        """Retrieve stored file bytes from GridFS after verifying bank ownership metadata."""
        normalized_bank = normalize_bank_id(expected_bank_id)
        object_id = self._parse_storage_key(storage_key)
        bucket = self._get_bucket()

        try:
            grid_out = await bucket.open_download_stream(object_id)
            meta = getattr(grid_out, "metadata", None) or {}
            owner_bank = meta.get("bank_id")
            if not isinstance(owner_bank, str) or normalize_bank_id(owner_bank) != normalized_bank:
                raise BankIsolationError(
                    "GridFS document bank ownership does not match expected bank."
                )
            data = await grid_out.read()
            filename = str(getattr(grid_out, "filename", None) or "document")
            content_type = str(meta.get("content_type") or "application/octet-stream")
            checksum = meta.get("sha256_checksum")
            return RetrievedStoredFile(
                storage_key=str(object_id),
                filename=filename,
                content_type=content_type,
                file_size_bytes=len(data),
                sha256_checksum=str(checksum) if checksum else None,
                data=data,
            )
        except NoFile as exc:
            raise DocumentFileNotFoundError("Stored document binary not found in GridFS.") from exc
        except PyMongoError as exc:
            logger.warning("GridFS retrieve_file failed (%s).", type(exc).__name__)
            raise DocumentStorageError(
                f"GridFS read failed ({type(exc).__name__})."
            ) from exc

    async def delete_file(
        self,
        storage_key: str,
        *,
        expected_bank_id: str,
    ) -> None:
        """Verify bank ownership metadata and delete a binary object from GridFS."""
        normalized_bank = normalize_bank_id(expected_bank_id)
        object_id = self._parse_storage_key(storage_key)
        bucket = self._get_bucket()

        try:
            grid_out = await bucket.open_download_stream(object_id)
            meta = getattr(grid_out, "metadata", None) or {}
            owner_bank = meta.get("bank_id")
            if not isinstance(owner_bank, str) or normalize_bank_id(owner_bank) != normalized_bank:
                raise BankIsolationError(
                    "Cross-bank GridFS deletion is forbidden."
                )
            await bucket.delete(object_id)
        except NoFile as exc:
            raise DocumentFileNotFoundError("Stored document binary not found in GridFS.") from exc
        except PyMongoError as exc:
            logger.warning("GridFS delete_file failed (%s).", type(exc).__name__)
            raise DocumentStorageError(
                f"GridFS delete failed ({type(exc).__name__})."
            ) from exc
