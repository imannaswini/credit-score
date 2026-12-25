"""Real automated OCR extraction and structured field parsing for PDF and image documents."""

from __future__ import annotations

from dataclasses import dataclass
import io
import logging
import re
import threading
import time
from typing import Any, Literal, Optional

import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError

from app.models.document import (
    DocumentCategory,
    DocumentProcessingStatus,
    ExtractedOcrField,
    OcrConfidenceLevel,
)

logger = logging.getLogger("avenor.services.document_ocr")

_MAX_IMAGE_EDGE_PX = 2800
_MIN_UP_SCALE_WIDTH_PX = 700
_MAX_PDF_PAGES_DEFAULT = 10
_MIN_NATIVE_PDF_CHARS = 25
_NATIVE_PDF_CONFIDENCE = 0.98
_MAX_STORED_TEXT_CHARS = 24000

_ocr_engine_lock = threading.Lock()
_cached_rapidocr_engine: Any = None
_cached_engine_error: Optional[str] = None


class OcrUnavailableError(RuntimeError):
    """Raised when real OCR runtime dependencies or models cannot be initialized."""


class OcrExtractionError(RuntimeError):
    """Raised when an uploaded PDF or image cannot be decoded or OCR-processed."""


@dataclass(frozen=True)
class OcrTextLine:
    """Single extracted text line with originating page number and model confidence."""

    page_number: int
    text: str
    confidence: float


@dataclass(frozen=True)
class DocumentOcrResult:
    """Complete structured OCR output persisted on a customer document record."""

    processing_status: DocumentProcessingStatus
    ocr_engine: Optional[str]
    page_count: Optional[int]
    raw_text: Optional[str]
    extracted_fields: list[ExtractedOcrField]
    processing_ms: int
    error_message: Optional[str] = None


def resolve_confidence_level(confidence: float) -> OcrConfidenceLevel:
    """Classify numeric OCR confidence into high, medium, or low bands."""
    if confidence >= 0.85:
        return "high"
    if confidence >= 0.65:
        return "medium"
    return "low"


def _get_rapidocr_engine() -> Any:
    """Lazily initialize and cache the thread-safe RapidOCR ONNX engine."""
    global _cached_rapidocr_engine, _cached_engine_error
    if _cached_rapidocr_engine is not None:
        return _cached_rapidocr_engine
    if _cached_engine_error is not None:
        raise OcrUnavailableError(_cached_engine_error)

    with _ocr_engine_lock:
        if _cached_rapidocr_engine is not None:
            return _cached_rapidocr_engine
        if _cached_engine_error is not None:
            raise OcrUnavailableError(_cached_engine_error)
        try:
            from rapidocr_onnxruntime import RapidOCR

            _cached_rapidocr_engine = RapidOCR()
            return _cached_rapidocr_engine
        except Exception as exc:
            _cached_engine_error = (
                f"Automated OCR runtime unavailable ({type(exc).__name__})."
            )
            logger.warning("Failed to initialize RapidOCR engine (%s).", type(exc).__name__)
            raise OcrUnavailableError(_cached_engine_error) from exc


def _prepare_rgb_image(image: Image.Image) -> np.ndarray:
    """Normalize orientation, color channels, and resolution for CPU OCR accuracy."""
    transposed = ImageOps.exif_transpose(image)
    if transposed.mode in {"RGBA", "LA"} or (
        transposed.mode == "P" and "transparency" in transposed.info
    ):
        rgba = transposed.convert("RGBA")
        background = Image.new("RGB", rgba.size, (255, 255, 255))
        background.paste(rgba, mask=rgba.split()[3])
        rgb = background
    elif transposed.mode != "RGB":
        rgb = transposed.convert("RGB")
    else:
        rgb = transposed

    width, height = rgb.size
    max_side = max(width, height)
    if max_side > _MAX_IMAGE_EDGE_PX:
        scale = _MAX_IMAGE_EDGE_PX / max_side
        rgb = rgb.resize(
            (max(1, int(width * scale)), max(1, int(height * scale))),
            Image.Resampling.LANCZOS,
        )
    elif width < _MIN_UP_SCALE_WIDTH_PX and max_side < 1400:
        scale = min(2.0, _MIN_UP_SCALE_WIDTH_PX / max(1, width))
        if scale > 1.1:
            rgb = rgb.resize(
                (max(1, int(width * scale)), max(1, int(height * scale))),
                Image.Resampling.LANCZOS,
            )
    return np.asarray(rgb)


def _run_rapidocr_on_image(image: Image.Image, page_number: int) -> list[OcrTextLine]:
    """Run ONNX RapidOCR on one PIL image and sort output into reading-order lines."""
    engine = _get_rapidocr_engine()
    image_array = _prepare_rgb_image(image)
    raw_results, _ = engine(image_array)
    if not raw_results:
        return []

    parsed_boxes: list[tuple[float, float, str, float]] = []
    for entry in raw_results:
        if not isinstance(entry, (list, tuple)) or len(entry) < 3:
            continue
        box, text_val, conf_val = entry[0], entry[1], entry[2]
        cleaned_text = str(text_val).strip()
        if not cleaned_text:
            continue
        try:
            confidence = max(0.0, min(1.0, float(conf_val)))
        except (TypeError, ValueError):
            confidence = 0.0
        try:
            y_top = min(float(pt[1]) for pt in box)
            x_left = min(float(pt[0]) for pt in box)
        except Exception:
            y_top, x_left = 0.0, 0.0
        parsed_boxes.append((y_top, x_left, cleaned_text, confidence))

    # Bucket Y coordinates within 12px so side-by-side labels/values read left-to-right.
    parsed_boxes.sort(key=lambda item: (round(item[0] / 12.0), item[1]))
    return [
        OcrTextLine(page_number=page_number, text=text, confidence=round(conf, 4))
        for _, _, text, conf in parsed_boxes
    ]


def _extract_pdf_lines(
    data: bytes,
    *,
    max_pages: int = _MAX_PDF_PAGES_DEFAULT,
    render_dpi: int = 200,
) -> tuple[list[OcrTextLine], int, str]:
    """Extract embedded text or rendered-page RapidOCR lines from PDF bytes."""
    try:
        import pymupdf
    except Exception as exc:
        raise OcrUnavailableError(
            f"PDF extraction runtime unavailable ({type(exc).__name__})."
        ) from exc

    try:
        doc = pymupdf.open(stream=data, filetype="pdf")
    except Exception as exc:
        raise OcrExtractionError("Unable to open PDF document for OCR extraction.") from exc

    try:
        if getattr(doc, "needs_pass", False):
            raise OcrExtractionError(
                "PDF is password-protected; upload an unencrypted copy for OCR."
            )

        total_pages = len(doc)
        if total_pages == 0:
            raise OcrExtractionError("Uploaded PDF contains no pages.")

        pages_to_scan = min(total_pages, max_pages)
        all_lines: list[OcrTextLine] = []
        used_native = False
        used_ocr = False

        for idx in range(pages_to_scan):
            page_num = idx + 1
            page = doc.load_page(idx)
            page_dict = page.get_text("dict") or {}
            native_lines: list[OcrTextLine] = []

            for block in page_dict.get("blocks", []):
                if block.get("type") != 0:
                    continue
                for line in block.get("lines", []):
                    spans = line.get("spans", [])
                    joined = " ".join(
                        str(span.get("text", "")).strip()
                        for span in spans
                        if str(span.get("text", "")).strip()
                    ).strip()
                    joined = re.sub(r"\s+", " ", joined)
                    if joined:
                        native_lines.append(
                            OcrTextLine(
                                page_number=page_num,
                                text=joined,
                                confidence=_NATIVE_PDF_CONFIDENCE,
                            )
                        )

            non_ws_count = sum(len(re.sub(r"\s+", "", item.text)) for item in native_lines)
            if non_ws_count >= _MIN_NATIVE_PDF_CHARS:
                all_lines.extend(native_lines)
                used_native = True
            else:
                pix = page.get_pixmap(dpi=render_dpi, alpha=False)
                pil_image = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
                ocr_lines = _run_rapidocr_on_image(pil_image, page_number=page_num)
                if ocr_lines:
                    all_lines.extend(ocr_lines)
                    used_ocr = True
                elif native_lines:
                    all_lines.extend(native_lines)
                    used_native = True

        if used_native and used_ocr:
            engine_name = "pymupdf_hybrid"
        elif used_ocr:
            engine_name = "rapidocr_onnxruntime"
        else:
            engine_name = "pymupdf_text"
        return all_lines, total_pages, engine_name
    finally:
        doc.close()


def _extract_image_lines(data: bytes) -> tuple[list[OcrTextLine], int, str]:
    """Decode PNG/JPEG/WEBP image bytes via Pillow and extract lines using RapidOCR."""
    try:
        with Image.open(io.BytesIO(data)) as img:
            lines = _run_rapidocr_on_image(img, page_number=1)
        return lines, 1, "rapidocr_onnxruntime"
    except OcrUnavailableError:
        raise
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise OcrExtractionError("Uploaded image could not be decoded for OCR.") from exc


# ---------------------------------------------------------------------------
# Structured Banking & KYC Field Extraction
# ---------------------------------------------------------------------------

_PAN_REGEX = re.compile(r"\b([A-Z]{5}[0-9]{4}[A-Z])\b")
_IFSC_REGEX = re.compile(r"\b([A-Z]{4}0[A-Z0-9]{6})\b")
_GSTIN_REGEX = re.compile(r"\b([0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z])\b")
_CIN_REGEX = re.compile(r"\b([LU][0-9]{5}[A-Z]{2}[0-9]{4}[A-Z]{3}[0-9]{6})\b")
_AADHAAR_DIGITS_REGEX = re.compile(r"\b(\d{4})[\s-]?(\d{4})[\s-]?(\d{4})\b")
_AADHAAR_MASKED_REGEX = re.compile(r"\b([Xx*]{4}[\s-]?[Xx*]{4}[\s-]?\d{4})\b")
_PINCODE_REGEX = re.compile(r"\b([1-9][0-9]{5})\b")
_DATE_REGEX = re.compile(
    r"\b(\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{4}[/-]\d{1,2}[/-]\d{1,2}|\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[\s,]+\d{2,4})\b",
    re.IGNORECASE,
)
_ASSESSMENT_YEAR_REGEX = re.compile(r"\b(20\d{2}\s*[-/]\s*(?:20)?\d{2})\b")
_AMOUNT_REGEX = re.compile(
    r"(?:INR|Rs\.?|₹)?\s*([0-9]{1,3}(?:,[0-9]{2,3})+(?:\.\d{1,2})?|[0-9]{3,9}(?:\.\d{1,2})?)",
    re.IGNORECASE,
)

_LABELED_FIELD_RULES: tuple[tuple[str, str, re.Pattern[str], set[DocumentCategory] | None], ...] = (
    (
        "full_name",
        "Applicant / Holder Name",
        re.compile(
            r"^(?:applicant\s+name|full\s+name|customer\s+name|account\s+holder(?:\s+name)?|employee\s+name|taxpayer\s+name|assessee\s+name|cardholder\s+name|name)\b",
            re.IGNORECASE,
        ),
        None,
    ),
    (
        "father_name",
        "Father's / Guardian Name",
        re.compile(r"^(?:father(?:'s)?\s+name|s/o|d/o|w/o|guardian\s+name)\b", re.IGNORECASE),
        {"identity_proof", "address_proof", "other_supporting_documents"},
    ),
    (
        "date_of_birth",
        "Date of Birth",
        re.compile(r"^(?:date\s+of\s+birth|d\.?o\.?b\.?|birth\s+date)\b", re.IGNORECASE),
        None,
    ),
    (
        "gender",
        "Gender",
        re.compile(r"^(?:gender|sex)\b", re.IGNORECASE),
        {"identity_proof", "address_proof"},
    ),
    (
        "address",
        "Address",
        re.compile(r"^(?:residential\s+address|permanent\s+address|correspondence\s+address|address)\b", re.IGNORECASE),
        None,
    ),
    (
        "employer_name",
        "Employer / Organization Name",
        re.compile(r"^(?:employer(?:\s+name)?|company(?:\s+name)?|organization|deductor(?:\s+name)?|establishment)\b", re.IGNORECASE),
        {"income_proof", "employment_proof", "other_supporting_documents"},
    ),
    (
        "employee_code",
        "Employee Code / ID",
        re.compile(r"^(?:employee\s+(?:id|code|no\.?|number)|emp\.?\s*(?:id|code)|staff\s+id)\b", re.IGNORECASE),
        {"income_proof", "employment_proof"},
    ),
    (
        "designation",
        "Designation / Role",
        re.compile(r"^(?:designation|job\s+title|role|department\s*/\s*designation)\b", re.IGNORECASE),
        {"income_proof", "employment_proof"},
    ),
    (
        "date_of_joining",
        "Date of Joining",
        re.compile(r"^(?:date\s+of\s+joining|d\.?o\.?j\.?|joining\s+date)\b", re.IGNORECASE),
        {"income_proof", "employment_proof"},
    ),
    (
        "gross_monthly_income_inr",
        "Gross Monthly Earnings (INR)",
        re.compile(r"^(?:gross\s+(?:salary|pay|earnings|monthly\s+income)|total\s+earnings)\b", re.IGNORECASE),
        {"income_proof", "employment_proof"},
    ),
    (
        "net_monthly_income_inr",
        "Net Monthly Pay (INR)",
        re.compile(r"^(?:net\s+(?:salary|pay|payable|take[\s-]*home)|take[\s-]*home\s+pay)\b", re.IGNORECASE),
        {"income_proof", "employment_proof"},
    ),
    (
        "annual_income_inr",
        "Annual / Gross Total Income (INR)",
        re.compile(r"^(?:gross\s+total\s+income|total\s+income|annual\s+(?:income|salary|ctc)|cost\s+to\s+company|ctc)\b", re.IGNORECASE),
        {"income_proof", "employment_proof"},
    ),
    (
        "total_deductions_inr",
        "Total Deductions (INR)",
        re.compile(r"^(?:total\s+deductions|deductions)\b", re.IGNORECASE),
        {"income_proof"},
    ),
    (
        "pay_period",
        "Pay Period / Salary Month",
        re.compile(r"^(?:pay\s+period|salary\s+(?:for|month)|month\s*/\s*year|wage\s+month)\b", re.IGNORECASE),
        {"income_proof"},
    ),
    (
        "assessment_year",
        "Assessment Year",
        re.compile(r"^(?:assessment\s+year|a\.?y\.?|financial\s+year|f\.?y\.?)\b", re.IGNORECASE),
        {"income_proof"},
    ),
    (
        "bank_name",
        "Bank / Institution Name",
        re.compile(r"^(?:bank\s+name|issuing\s+bank|institution\s+name)\b", re.IGNORECASE),
        {"bank_statement", "income_proof", "other_supporting_documents"},
    ),
    (
        "account_number_masked",
        "Bank Account Number",
        re.compile(r"^(?:account\s+(?:no\.?|number)|a/c\s*(?:no\.?|number))\b", re.IGNORECASE),
        {"bank_statement", "income_proof", "other_supporting_documents"},
    ),
    (
        "statement_period",
        "Statement Period",
        re.compile(r"^(?:statement\s+period|period\s+from|statement\s+from)\b", re.IGNORECASE),
        {"bank_statement"},
    ),
    (
        "opening_balance_inr",
        "Opening Balance (INR)",
        re.compile(r"^(?:opening\s+balance)\b", re.IGNORECASE),
        {"bank_statement"},
    ),
    (
        "closing_balance_inr",
        "Closing Balance (INR)",
        re.compile(r"^(?:closing\s+balance|available\s+balance|ending\s+balance)\b", re.IGNORECASE),
        {"bank_statement"},
    ),
    (
        "average_balance_inr",
        "Average Balance (INR)",
        re.compile(r"^(?:average\s+(?:monthly\s+|quarterly\s+)?balance|avg\.?\s+balance)\b", re.IGNORECASE),
        {"bank_statement"},
    ),
    (
        "total_credits_inr",
        "Total Credits (INR)",
        re.compile(r"^(?:total\s+credits?|total\s+deposits?)\b", re.IGNORECASE),
        {"bank_statement"},
    ),
    (
        "total_debits_inr",
        "Total Debits (INR)",
        re.compile(r"^(?:total\s+debits?|total\s+withdrawals?)\b", re.IGNORECASE),
        {"bank_statement"},
    ),
    (
        "document_number",
        "Document / Reference Number",
        re.compile(r"^(?:document\s+(?:no\.?|number)|passport\s+(?:no\.?|number)|license\s+(?:no\.?|number)|dl\s+no\.?|voter\s+id|consumer\s+(?:no\.?|id)|bill\s+(?:no\.?|number)|reference\s+(?:no\.?|id))\b", re.IGNORECASE),
        None,
    ),
    (
        "issue_date",
        "Issue Date",
        re.compile(r"^(?:date\s+of\s+issue|issue\s+date|issued\s+on)\b", re.IGNORECASE),
        None,
    ),
    (
        "expiry_date",
        "Expiry / Valid Until Date",
        re.compile(r"^(?:valid\s+till|valid\s+upto|expiry\s+date|date\s+of\s+expiry)\b", re.IGNORECASE),
        {"identity_proof", "other_supporting_documents"},
    ),
    (
        "valuation_or_amount_inr",
        "Declared Amount / Valuation (INR)",
        re.compile(r"^(?:sanction\s+amount|loan\s+amount|valuation\s+amount|market\s+value|bill\s+amount|amount\s+payable)\b", re.IGNORECASE),
        {"address_proof", "other_supporting_documents"},
    ),
)


def _split_inline_value(line_text: str, label_pattern: re.Pattern[str]) -> Optional[str]:
    """Strip matched label prefix and separator punctuation from an OCR line."""
    match = label_pattern.search(line_text.strip())
    if not match:
        return None
    remainder = line_text.strip()[match.end():].strip()
    remainder = re.sub(r"^[\s:\-–—/|]+", "", remainder).strip()
    return remainder or None


def _mask_account_digits(value: str) -> str:
    """Mask long numeric account numbers leaving only the trailing 4 digits visible."""
    compact = re.sub(r"\s+", "", value)
    if re.fullmatch(r"\d{8,20}", compact):
        return f"XXXX-XXXX-{compact[-4:]}"
    return value.strip()


def _normalize_amount_candidate(raw: str) -> Optional[str]:
    """Normalize INR currency value if a plausible monetary figure is present."""
    match = _AMOUNT_REGEX.search(raw)
    if not match:
        return None
    cleaned = match.group(1).replace(",", "").strip()
    try:
        numeric = float(cleaned)
    except ValueError:
        return None
    if numeric < 0:
        return None
    return f"{numeric:,.2f}" if "." in cleaned else f"{int(numeric):,}"


def _normalize_matched_value(field_key: str, raw_value: str) -> str:
    """Normalize extracted values according to banking field semantics."""
    cleaned = re.sub(r"\s+", " ", raw_value).strip(" :|-")
    if field_key == "account_number_masked":
        return _mask_account_digits(cleaned)
    if field_key.endswith("_inr"):
        normalized_amt = _normalize_amount_candidate(cleaned)
        return normalized_amt if normalized_amt is not None else cleaned
    return cleaned


def _add_candidate(
    candidates: dict[str, ExtractedOcrField],
    *,
    field_key: str,
    label: str,
    value: str,
    confidence: float,
    source_line: str,
    page_number: int,
) -> None:
    """Record highest-confidence structured extraction candidate per field_key."""
    cleaned_value = value.strip()
    if not cleaned_value or len(cleaned_value) > 280:
        return

    bounded_conf = round(max(0.0, min(1.0, confidence)), 4)
    existing = candidates.get(field_key)
    if existing is not None and existing.confidence >= bounded_conf:
        return

    candidates[field_key] = ExtractedOcrField(
        field_key=field_key,
        label=label,
        extracted_value=cleaned_value,
        edited_value=None,
        final_value=cleaned_value,
        confidence=bounded_conf,
        confidence_level=resolve_confidence_level(bounded_conf),
        source_line=source_line[:240],
        page_number=page_number,
        review_action="pending",
        was_edited=False,
    )


def extract_structured_fields(
    lines: list[OcrTextLine],
    *,
    category: DocumentCategory,
) -> list[ExtractedOcrField]:
    """Parse structured banking and KYC fields from genuine OCR lines with calibrated confidences."""
    candidates: dict[str, ExtractedOcrField] = {}

    for idx, line in enumerate(lines):
        text = line.text.strip()
        if not text:
            continue

        # 1. Explicit pattern recognizers across OCR lines
        upper_text = text.upper()
        for pan_match in _PAN_REGEX.finditer(upper_text):
            bonus = 1.0 if "PAN" in upper_text or "INCOME TAX" in upper_text else 0.92
            _add_candidate(
                candidates,
                field_key="pan_number",
                label="PAN Number",
                value=pan_match.group(1),
                confidence=line.confidence * bonus,
                source_line=text,
                page_number=line.page_number,
            )

        for ifsc_match in _IFSC_REGEX.finditer(upper_text):
            _add_candidate(
                candidates,
                field_key="ifsc_code",
                label="IFSC Code",
                value=ifsc_match.group(1),
                confidence=line.confidence * (1.0 if "IFSC" in upper_text else 0.94),
                source_line=text,
                page_number=line.page_number,
            )

        for gstin_match in _GSTIN_REGEX.finditer(upper_text):
            _add_candidate(
                candidates,
                field_key="gstin",
                label="GSTIN",
                value=gstin_match.group(1),
                confidence=line.confidence * 0.97,
                source_line=text,
                page_number=line.page_number,
            )

        for cin_match in _CIN_REGEX.finditer(upper_text):
            _add_candidate(
                candidates,
                field_key="cin",
                label="Corporate ID (CIN)",
                value=cin_match.group(1),
                confidence=line.confidence * 0.96,
                source_line=text,
                page_number=line.page_number,
            )

        if category in {"address_proof", "identity_proof", "other_supporting_documents"}:
            masked_aadhaar = _AADHAAR_MASKED_REGEX.search(text)
            if masked_aadhaar:
                digits = masked_aadhaar.group(1)[-4:]
                _add_candidate(
                    candidates,
                    field_key="aadhaar_masked",
                    label="Aadhaar Number (Masked)",
                    value=f"XXXX-XXXX-{digits}",
                    confidence=line.confidence * 0.98,
                    source_line=text,
                    page_number=line.page_number,
                )
            else:
                digits_match = _AADHAAR_DIGITS_REGEX.search(text)
                if digits_match and (
                    category == "address_proof"
                    or "AADHAAR" in upper_text
                    or "UIDAI" in upper_text
                ):
                    _add_candidate(
                        candidates,
                        field_key="aadhaar_masked",
                        label="Aadhaar Number (Masked)",
                        value=f"XXXX-XXXX-{digits_match.group(3)}",
                        confidence=line.confidence * (0.97 if "AADHAAR" in upper_text else 0.86),
                        source_line=text,
                        page_number=line.page_number,
                    )

        if category in {"address_proof", "identity_proof", "other_supporting_documents"}:
            pin_match = _PINCODE_REGEX.search(text)
            if pin_match and (
                "PIN" in upper_text
                or "ADDRESS" in upper_text
                or "," in text
                or category == "address_proof"
            ):
                _add_candidate(
                    candidates,
                    field_key="pincode",
                    label="PIN Code",
                    value=pin_match.group(1),
                    confidence=line.confidence * (0.96 if "PIN" in upper_text else 0.85),
                    source_line=text,
                    page_number=line.page_number,
                )

        # 2. Label-driven extraction (inline or immediate next line)
        for field_key, label, pattern, allowed_cats in _LABELED_FIELD_RULES:
            if allowed_cats is not None and category not in allowed_cats:
                continue
            inline_val = _split_inline_value(text, pattern)
            used_conf = line.confidence
            used_source = text
            if inline_val is None and pattern.match(text) and idx + 1 < len(lines):
                next_line = lines[idx + 1]
                next_clean = next_line.text.strip()
                if next_clean and ":" not in next_clean[:24]:
                    inline_val = next_clean
                    used_conf = min(line.confidence, next_line.confidence) * 0.94
                    used_source = f"{text} -> {next_clean}"
            if inline_val is None:
                continue

            if field_key in {"date_of_birth", "date_of_joining", "issue_date", "expiry_date"}:
                date_match = _DATE_REGEX.search(inline_val)
                normalized = date_match.group(1) if date_match else inline_val
            elif field_key == "assessment_year":
                ay_match = _ASSESSMENT_YEAR_REGEX.search(inline_val)
                normalized = ay_match.group(1).replace(" ", "") if ay_match else inline_val
            else:
                normalized = _normalize_matched_value(field_key, inline_val)

            # Skip label-only noise where the captured value is too short to be valid.
            if field_key.endswith("_inr") and not any(ch.isdigit() for ch in normalized):
                continue

            _add_candidate(
                candidates,
                field_key=field_key,
                label=label,
                value=normalized,
                confidence=used_conf,
                source_line=used_source,
                page_number=line.page_number,
            )

    # Order deterministically by page order then original discovery
    return list(candidates.values())[:25]


def extract_document_ocr(
    *,
    data: bytes,
    content_type: str,
    category: DocumentCategory,
    max_pdf_pages: int = _MAX_PDF_PAGES_DEFAULT,
    pdf_render_dpi: int = 200,
) -> DocumentOcrResult:
    """Execute real OCR/text extraction on validated PDF or image bytes."""
    started = time.perf_counter()
    try:
        if content_type == "application/pdf":
            lines, page_count, engine_name = _extract_pdf_lines(
                data,
                max_pages=max_pdf_pages,
                render_dpi=pdf_render_dpi,
            )
        elif content_type in {"image/png", "image/jpeg", "image/webp"}:
            lines, page_count, engine_name = _extract_image_lines(data)
        else:
            raise OcrExtractionError(f"Unsupported OCR content type '{content_type}'.")

        raw_joined = "\n".join(line.text for line in lines).strip()
        if len(raw_joined) > _MAX_STORED_TEXT_CHARS:
            raw_joined = raw_joined[:_MAX_STORED_TEXT_CHARS]

        fields = extract_structured_fields(lines, category=category)
        elapsed_ms = max(1, int((time.perf_counter() - started) * 1000))
        return DocumentOcrResult(
            processing_status="ocr_completed",
            ocr_engine=engine_name,
            page_count=page_count,
            raw_text=raw_joined or None,
            extracted_fields=fields,
            processing_ms=elapsed_ms,
            error_message=None,
        )
    except OcrUnavailableError as exc:
        elapsed_ms = max(1, int((time.perf_counter() - started) * 1000))
        logger.warning("OCR unavailable during document extraction (%s).", type(exc).__name__)
        return DocumentOcrResult(
            processing_status="ocr_unavailable",
            ocr_engine=None,
            page_count=None,
            raw_text=None,
            extracted_fields=[],
            processing_ms=elapsed_ms,
            error_message=str(exc),
        )
    except OcrExtractionError as exc:
        elapsed_ms = max(1, int((time.perf_counter() - started) * 1000))
        logger.warning("OCR extraction failed (%s).", exc)
        return DocumentOcrResult(
            processing_status="failed",
            ocr_engine=None,
            page_count=None,
            raw_text=None,
            extracted_fields=[],
            processing_ms=elapsed_ms,
            error_message=str(exc),
        )
    except Exception as exc:
        elapsed_ms = max(1, int((time.perf_counter() - started) * 1000))
        logger.warning("Unexpected OCR failure (%s).", type(exc).__name__)
        return DocumentOcrResult(
            processing_status="failed",
            ocr_engine=None,
            page_count=None,
            raw_text=None,
            extracted_fields=[],
            processing_ms=elapsed_ms,
            error_message=f"OCR processing failed ({type(exc).__name__}).",
        )
