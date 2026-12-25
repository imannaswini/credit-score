"""Bank-scoped Document Management API endpoints backed by MongoDB and GridFS."""

from __future__ import annotations

from typing import Optional

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    Response,
    UploadFile,
    status,
)

from app.api.customers import get_customer_repository
from app.api.dependencies import get_auth_settings, get_current_active_employee
from app.core.config import Settings
from app.core.database import db_manager
from app.core.security import BankIsolationError
from app.models.document import DocumentCategory, DocumentVerificationStatus
from app.models.employee import EmployeeDocument
from app.repositories.customer_repository import CustomerRepository
from app.repositories.document_repository import DocumentRepository
from app.repositories.employee_repository import RepositoryUnavailableError
from app.schemas.document import (
    DocumentDeleteResponse,
    DocumentListResponse,
    DocumentOcrResponse,
    DocumentOcrReviewRequest,
    DocumentOcrReviewResponse,
    DocumentPublic,
    DocumentReviewRequest,
    DocumentReviewResponse,
    DocumentUploadResponse,
)
from app.services.document_service import (
    DocumentCustomerNotFoundError,
    DocumentNotFoundError,
    DocumentService,
    DuplicateDocumentUploadError,
)
from app.services.document_storage import (
    DocumentFileNotFoundError,
    DocumentStorageError,
    DocumentValidationError,
    GridFSDocumentStorage,
)

router = APIRouter(prefix="/api/documents", tags=["Documents"])

_default_document_repository = DocumentRepository(database_manager=db_manager)
_PAYLOAD_TOO_LARGE_STATUS = getattr(status, "HTTP_413_CONTENT_TOO_LARGE", 413)


def get_document_repository() -> DocumentRepository:
    """Dependency provider for the shared DocumentRepository."""
    return _default_document_repository


def get_document_storage(
    settings: Settings = Depends(get_auth_settings),
) -> GridFSDocumentStorage:
    """Dependency provider for the MongoDB GridFS storage adapter."""
    return GridFSDocumentStorage(database_manager=db_manager, settings=settings)


def get_document_service(
    document_repository: DocumentRepository = Depends(get_document_repository),
    customer_repository: CustomerRepository = Depends(get_customer_repository),
    storage: GridFSDocumentStorage = Depends(get_document_storage),
    settings: Settings = Depends(get_auth_settings),
) -> DocumentService:
    """Dependency provider for DocumentService."""
    return DocumentService(
        document_repository=document_repository,
        customer_repository=customer_repository,
        storage=storage,
        settings=settings,
    )


@router.post(
    "/upload",
    response_model=DocumentUploadResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Upload and store a customer document binary in GridFS with bank-scoped metadata",
)
async def upload_customer_document(
    customer_id: str = Form(..., min_length=3, max_length=64),
    category: DocumentCategory = Form(...),
    document_name: str = Form(..., min_length=2, max_length=160),
    file: UploadFile = File(...),
    current_employee: EmployeeDocument = Depends(get_current_active_employee),
    service: DocumentService = Depends(get_document_service),
    settings: Settings = Depends(get_auth_settings),
) -> DocumentUploadResponse:
    """Validate uploaded PDF/image bytes, persist to GridFS, and store bank-scoped metadata."""
    max_bytes = settings.document_max_file_size_bytes
    try:
        # Read at most max_bytes + 1 to enforce the 10 MB limit without unbounded buffering.
        raw_bytes = await file.read(max_bytes + 1)
    finally:
        await file.close()

    if len(raw_bytes) > max_bytes:
        raise HTTPException(
            status_code=_PAYLOAD_TOO_LARGE_STATUS,
            detail=f"File exceeds maximum allowed size of {max_bytes} bytes (10 MB).",
        )

    try:
        return await service.upload_document(
            current_employee,
            customer_id=customer_id,
            category=category,
            document_name=document_name,
            filename=file.filename,
            declared_content_type=file.content_type,
            data=raw_bytes,
        )
    except DocumentCustomerNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except DuplicateDocumentUploadError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    except DocumentValidationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except (RepositoryUnavailableError, DocumentStorageError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Document storage service is currently unavailable.",
        ) from exc


@router.get(
    "",
    response_model=DocumentListResponse,
    status_code=status.HTTP_200_OK,
    summary="List paginated and filtered customer documents belonging to the authenticated employee's bank",
)
async def list_bank_documents(
    customer_id: Optional[str] = Query(default=None, min_length=3, max_length=64),
    category: Optional[DocumentCategory] = Query(default=None),
    verification_status: Optional[DocumentVerificationStatus] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=200),
    current_employee: EmployeeDocument = Depends(get_current_active_employee),
    service: DocumentService = Depends(get_document_service),
) -> DocumentListResponse:
    """List bank-scoped documents filtered optionally by customer, category, or verification state."""
    try:
        return await service.list_documents(
            current_employee,
            customer_id=customer_id,
            category=category,
            verification_status=verification_status,
            page=page,
            page_size=page_size,
        )
    except DocumentValidationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except RepositoryUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service is currently unavailable.",
        ) from exc


@router.get(
    "/customer/{customer_id}",
    response_model=DocumentListResponse,
    status_code=status.HTTP_200_OK,
    summary="List uploaded documents for a specific customer within the authenticated employee's bank",
)
async def list_customer_documents(
    customer_id: str,
    category: Optional[DocumentCategory] = Query(default=None),
    verification_status: Optional[DocumentVerificationStatus] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=200),
    current_employee: EmployeeDocument = Depends(get_current_active_employee),
    service: DocumentService = Depends(get_document_service),
) -> DocumentListResponse:
    """Verify customer ownership in bank_id and list all documents uploaded for that customer."""
    try:
        return await service.list_documents(
            current_employee,
            customer_id=customer_id,
            category=category,
            verification_status=verification_status,
            page=page,
            page_size=page_size,
            verify_customer_exists=True,
        )
    except DocumentCustomerNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except DocumentValidationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except RepositoryUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service is currently unavailable.",
        ) from exc


@router.get(
    "/{document_id}",
    response_model=DocumentPublic,
    status_code=status.HTTP_200_OK,
    summary="Fetch metadata for a specific document within the authenticated employee's bank",
)
async def get_bank_document(
    document_id: str,
    current_employee: EmployeeDocument = Depends(get_current_active_employee),
    service: DocumentService = Depends(get_document_service),
) -> DocumentPublic:
    """Retrieve one document's metadata strictly scoped by authenticated bank_id."""
    try:
        return await service.get_document(current_employee, document_id)
    except DocumentValidationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except DocumentNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except RepositoryUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service is currently unavailable.",
        ) from exc


@router.get(
    "/{document_id}/download",
    status_code=status.HTTP_200_OK,
    summary="Download or preview the stored document binary from GridFS",
)
async def download_bank_document(
    document_id: str,
    inline: bool = Query(default=False),
    current_employee: EmployeeDocument = Depends(get_current_active_employee),
    service: DocumentService = Depends(get_document_service),
) -> Response:
    """Stream validated GridFS binary bytes with strict bank isolation and safe headers."""
    try:
        metadata, stored = await service.download_document(current_employee, document_id)
    except DocumentValidationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except (DocumentNotFoundError, DocumentFileNotFoundError) as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except BankIsolationError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except (RepositoryUnavailableError, DocumentStorageError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Document storage service is currently unavailable.",
        ) from exc

    disposition = "inline" if inline else "attachment"
    safe_filename = metadata.original_filename.replace('"', "")
    return Response(
        content=stored.data,
        media_type=metadata.content_type,
        headers={
            "Content-Disposition": f'{disposition}; filename="{safe_filename}"',
            "Content-Length": str(stored.file_size_bytes),
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "no-store",
        },
    )


@router.post(
    "/{document_id}/ocr",
    response_model=DocumentOcrResponse,
    status_code=status.HTTP_200_OK,
    summary="Run or re-run real Automated OCR extraction on a stored GridFS document",
)
async def run_bank_document_ocr(
    document_id: str,
    current_employee: EmployeeDocument = Depends(get_current_active_employee),
    service: DocumentService = Depends(get_document_service),
) -> DocumentOcrResponse:
    """Retrieve stored binary from GridFS and persist structured OCR extraction results."""
    try:
        return await service.run_document_ocr(current_employee, document_id)
    except DocumentValidationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except (DocumentNotFoundError, DocumentFileNotFoundError) as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except BankIsolationError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except (RepositoryUnavailableError, DocumentStorageError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Document OCR or storage service is currently unavailable.",
        ) from exc


@router.patch(
    "/{document_id}/ocr-review",
    response_model=DocumentOcrReviewResponse,
    status_code=status.HTTP_200_OK,
    summary="Edit, accept, or reject OCR-extracted fields prior to document verification",
)
async def review_bank_document_ocr(
    document_id: str,
    payload: DocumentOcrReviewRequest,
    current_employee: EmployeeDocument = Depends(get_current_active_employee),
    service: DocumentService = Depends(get_document_service),
) -> DocumentOcrReviewResponse:
    """Save officer edits and accept/reject dispositions on extracted OCR fields."""
    try:
        return await service.review_document_ocr(current_employee, document_id, payload)
    except DocumentValidationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except DocumentNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except RepositoryUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service is currently unavailable.",
        ) from exc


@router.patch(
    "/{document_id}/review",
    response_model=DocumentReviewResponse,
    status_code=status.HTTP_200_OK,
    summary="Review, verify, or reject a customer document with officer remarks",
)
async def review_bank_document(
    document_id: str,
    payload: DocumentReviewRequest,
    current_employee: EmployeeDocument = Depends(get_current_active_employee),
    service: DocumentService = Depends(get_document_service),
) -> DocumentReviewResponse:
    """Update a bank-scoped document verification status with reviewer audit fields."""
    try:
        return await service.review_document(current_employee, document_id, payload)
    except DocumentValidationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except DocumentNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except RepositoryUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service is currently unavailable.",
        ) from exc


@router.delete(
    "/{document_id}",
    response_model=DocumentDeleteResponse,
    status_code=status.HTTP_200_OK,
    summary="Delete a document binary and metadata record within the authenticated employee's bank",
)
async def delete_bank_document(
    document_id: str,
    current_employee: EmployeeDocument = Depends(get_current_active_employee),
    service: DocumentService = Depends(get_document_service),
) -> DocumentDeleteResponse:
    """Remove a customer document from GridFS and MongoDB metadata cleanly."""
    try:
        return await service.delete_document(current_employee, document_id)
    except DocumentValidationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except DocumentNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except BankIsolationError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except (RepositoryUnavailableError, DocumentStorageError) as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Document storage service is currently unavailable.",
        ) from exc
