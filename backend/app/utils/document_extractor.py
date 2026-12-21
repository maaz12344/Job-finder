import io
from pathlib import Path

import docx
import fitz  # PyMuPDF
from PIL import Image
import pytesseract
import structlog

logger = structlog.get_logger(__name__)


def extract_text_from_file(file_path: Path, extension: str) -> tuple[str, str]:
    """
    Extract text from PDF or DOCX resume.
    Returns (extracted_text, extraction_method).
    """
    ext = extension.lower().lstrip(".")
    if ext == "pdf":
        return _extract_from_pdf(file_path)
    if ext == "docx":
        return _extract_from_docx(file_path), "python_docx"
    raise ValueError(f"Unsupported file extension: {extension}")


def _extract_from_pdf(file_path: Path) -> tuple[str, str]:
    doc = fitz.open(str(file_path))
    try:
        pages_text = [page.get_text("text").strip() for page in doc]
        combined = "\n\n".join(p for p in pages_text if p)
        if len(combined.strip()) >= 40:
            return combined, "pymupdf"

        # OCR fallback for scanned/image-only PDFs
        ocr_pages: list[str] = []
        for page in doc:
            pix = page.get_pixmap(dpi=200)
            img = Image.open(io.BytesIO(pix.tobytes("png")))
            try:
                text = pytesseract.image_to_string(img).strip()
                if text:
                    ocr_pages.append(text)
            except Exception as exc:
                logger.warning("ocr.page_failed", error=str(exc))
                break

        ocr_combined = "\n\n".join(ocr_pages).strip()
        if ocr_combined:
            return ocr_combined, "tesseract_ocr"
        return combined, "pymupdf_empty"
    finally:
        doc.close()


def _extract_from_docx(file_path: Path) -> str:
    document = docx.Document(str(file_path))
    parts: list[str] = []
    for para in document.paragraphs:
        text = para.text.strip()
        if text:
            parts.append(text)
    for table in document.tables:
        for row in table.rows:
            row_text = " | ".join(cell.text.strip() for cell in row.cells if cell.text.strip())
            if row_text:
                parts.append(row_text)
    return "\n".join(parts)
