import io
import zipfile
from pathlib import Path

from fastapi import APIRouter
from fastapi.responses import Response

from app.services.extension_bundle import EXTENSION_FILES

router = APIRouter(prefix="/extension", tags=["Extension"])


def _load_extension_files() -> dict[str, str]:
    candidates = [
        Path("/app/chrome-extension"),
        Path(__file__).resolve().parents[4] / "chrome-extension",
    ]
    for folder in candidates:
        if folder.is_dir():
            loaded = {
                item.name: item.read_text(encoding="utf-8")
                for item in sorted(folder.iterdir())
                if item.is_file() and not item.name.startswith(".")
            }
            if loaded:
                return loaded
    return EXTENSION_FILES


@router.get("/download")
async def download_clipper_extension() -> Response:
    files = _load_extension_files()
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, mode="w", compression=zipfile.ZIP_STORED) as zf:
        for filename, content in sorted(files.items()):
            zf.writestr(filename, content.encode("utf-8"))

    return Response(
        content=buf.getvalue(),
        media_type="application/zip",
        headers={
            "Content-Disposition": 'attachment; filename="globalhire-job-clipper.zip"',
            "Cache-Control": "no-store",
        },
    )
