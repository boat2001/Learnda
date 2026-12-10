"""Read-only PDF audit. Requires PyMuPDF; keeps extracted text in ignored tmp/."""
import hashlib
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
import pymupdf

BACKEND = Path(__file__).resolve().parents[2]
ROOT = BACKEND / "resource-library"
TEMP = BACKEND / "tmp" / "resource-audit"


def main():
    manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
    grouped = {}
    for item in manifest["items"]:
        if item["status"] in ("available", "quarantined"):
            grouped.setdefault(item["sha256"], []).append(item)
    TEMP.mkdir(parents=True, exist_ok=True)
    previous_path = ROOT / "audit-report.json"
    previous = json.loads(previous_path.read_text(encoding="utf-8")) if previous_path.exists() else {"files": []}
    previous_checks = {item["sha256"]: item for item in previous["files"]}
    cover_path = TEMP / "cover-text.json"
    checks = []
    evidence = json.loads(cover_path.read_text(encoding="utf-8")) if cover_path.exists() else {}
    newly_checked = 0
    for index, (digest, entries) in enumerate(grouped.items(), 1):
        item = entries[0]
        filename = (ROOT / item["local_path"]).resolve()
        filename.relative_to(ROOT.resolve())
        result = {"sha256": digest, "local_path": item["local_path"], "resource_ids": [entry["id"] for entry in entries]}
        prior = previous_checks.get(digest)
        if "--new-only" in sys.argv and prior and filename.exists() and filename.stat().st_size == prior.get("bytes") and digest in evidence:
            checks.append({**prior, **result, "reused_previous_audit": True})
            continue
        newly_checked += 1
        try:
            with filename.open("rb") as source:
                actual = hashlib.file_digest(source, "sha256").hexdigest()
            if actual != digest:
                raise ValueError("Checksum does not match the download manifest")
            result["bytes"] = filename.stat().st_size
            if any(entry["bytes"] != result["bytes"] for entry in entries):
                raise ValueError("File size does not match the download manifest")
            with pymupdf.open(filename) as document:
                if document.needs_pass:
                    raise ValueError("PDF requires a password")
                if document.page_count < 1:
                    raise ValueError("PDF has no pages")
                result["pages"] = document.page_count
                result["repaired_on_open"] = document.is_repaired
                cover = "\n".join(document[page].get_text() for page in range(min(2, document.page_count)))
                result["cover_text_chars"] = len(cover.strip())
                result["needs_visual_review"] = len(cover.strip()) < 80 or document.is_repaired
                result["status"] = "valid"
                evidence[digest] = cover[:16000]
        except Exception as error:
            result.update(status="invalid", error=str(error))
        checks.append(result)
        if index % 100 == 0:
            print(f"Audited {index}/{len(grouped)} PDFs", flush=True)
    report = {
        "audited_at": datetime.now(timezone.utc).isoformat(),
        "method": "SHA-256, byte count, PDF parser, page count and first two pages of text; no PDF bytes modified",
        "unique_pdfs": len(checks),
        "newly_checked": newly_checked,
        "valid": sum(item["status"] == "valid" for item in checks),
        "invalid": sum(item["status"] == "invalid" for item in checks),
        "needs_visual_review": sum(item.get("needs_visual_review", False) for item in checks),
        "files": checks,
    }
    (ROOT / "audit-report.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    (TEMP / "cover-text.json").write_text(json.dumps(evidence), encoding="utf-8")
    print(json.dumps({key: value for key, value in report.items() if key != "files"}), flush=True)


if __name__ == "__main__":
    main()
