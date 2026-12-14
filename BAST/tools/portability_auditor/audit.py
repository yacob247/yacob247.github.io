from __future__ import annotations

import hashlib
import json
import mimetypes
import os
import zipfile
from pathlib import Path

DRM_OR_RESTRICTED = {
    ".acsm": "Adobe Content Server fulfilment file; obtain an authorised export from the provider.",
    ".lcpl": "Readium LCP licence container; use the publisher's authorised export.",
    ".m4p": "Potentially protected audio; verify export rights with the provider.",
    ".kfx": "Kindle format that may be DRM-protected; use the publisher's supported export.",
    ".azw": "Kindle format that may be DRM-protected; use the publisher's supported export.",
    ".azw3": "Kindle format that may be DRM-protected; use the publisher's supported export.",
}
OPEN_OR_COMMON = {".txt",".md",".html",".htm",".pdf",".epub",".docx",".odt",".rtf",".csv",".json",".xml",".png",".jpg",".jpeg",".webp",".mp3",".mp4",".wav",".ogg",".flac",".zip",".tar",".gz"}

def _hash_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as file:
        for chunk in iter(lambda: file.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()

def inventory(root: str) -> dict:
    base = Path(root).expanduser().resolve(strict=True)
    if not base.is_dir():
        raise ValueError("Choose a directory to audit.")
    entries = []
    for current, dirs, names in os.walk(base, followlinks=False):
        dirs[:] = [name for name in dirs if not (Path(current) / name).is_symlink()]
        for name in names:
            path = Path(current) / name
            if path.is_symlink() or not path.is_file():
                continue
            relative = path.relative_to(base).as_posix()
            suffix = path.suffix.lower()
            if suffix in DRM_OR_RESTRICTED:
                status, note = "manual-authorised-export-required", DRM_OR_RESTRICTED[suffix]
            elif suffix in OPEN_OR_COMMON:
                status, note = "copyable-format", "File is inventoried as an ordinary format; access rights still apply."
            else:
                status, note = "format-review", "Format adapter not recognised; preserve original and verify portability."
            entries.append({
                "path": relative, "extension": suffix or "(none)",
                "mime_type": mimetypes.guess_type(path.name)[0],
                "bytes": path.stat().st_size, "sha256": _hash_file(path),
                "status": status, "note": note
            })
    return {
        "root": str(base), "files": len(entries),
        "copyable": sum(item["status"] == "copyable-format" for item in entries),
        "manual_export_required": sum(item["status"] == "manual-authorised-export-required" for item in entries),
        "format_review": sum(item["status"] == "format-review" for item in entries),
        "entries": entries
    }

def export_portable_bundle(root: str, destination: str) -> dict:
    report = inventory(root)
    base = Path(report["root"])
    target = Path(destination).expanduser()
    target.parent.mkdir(parents=True, exist_ok=True)
    copied, skipped = [], []
    with zipfile.ZipFile(target, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as archive:
        for item in report["entries"]:
            if item["status"] != "copyable-format":
                skipped.append({"path": item["path"], "reason": item["note"]})
                continue
            source = (base / item["path"]).resolve()
            if base not in source.parents:
                skipped.append({"path": item["path"], "reason": "Path escaped the selected root."})
                continue
            archive.write(source, arcname=(Path("files") / item["path"]).as_posix())
            copied.append(item)
        manifest = {
            "format": "BAST portable bundle v1",
            "source_root": str(base),
            "files_included": len(copied),
            "files_skipped": skipped,
            "included": copied,
            "notice": "Only ordinary readable files were copied. Potentially DRM-protected files were deliberately excluded; export them using the provider's authorised process."
        }
        archive.writestr("BAST-PORTABILITY-MANIFEST.json", json.dumps(manifest, indent=2, ensure_ascii=False))
        archive.writestr("README.txt", "BAST portable bundle. Originals are copied without conversion. Check each file's licence and integrity manifest before importing it elsewhere.\n")
    return {"bundle": str(target), "included": len(copied), "skipped": len(skipped), "manifest": manifest}
