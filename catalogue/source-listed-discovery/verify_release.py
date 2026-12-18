#!/usr/bin/env python3
"""Verify the curated Source-Listed Discovery release and its boundaries."""

import csv
import hashlib
import json
import re
from pathlib import Path
from urllib.parse import urlparse

HERE = Path(__file__).resolve().parent / "release-v1"
ALLOWED_HOSTS = ("ugc.gov.bd", "ope.ed.gov", "you.ubc.ca", "cambridgetrust.org")
ALLOWED_RECORD_FIELDS = {
    "recordKey", "type", "name", "countryCode", "institutionName", "degreeLevel", "subject",
    "city", "region", "sourceUrl", "sourcePublisher", "sourceRetrievedAt", "sourceSha256",
    "relatedUniversityKey", "sourceListed", "independentlyVerified",
}


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main() -> None:
    checksums = {}
    for line in (HERE / "SHA256SUMS.txt").read_text(encoding="utf-8").splitlines():
        digest, name = line.split("  ", 1)
        checksums[name] = digest
        if sha256(HERE / name) != digest:
            raise SystemExit(f"checksum mismatch: {name}")

    manifest = json.loads((HERE / "manifest.json").read_text(encoding="utf-8"))
    approval_path = HERE / "owner-approval.json"
    approval = json.loads(approval_path.read_text(encoding="utf-8")) if approval_path.exists() else None
    records_bytes = (HERE / "records.json").read_bytes()
    records = json.loads(records_bytes)
    if hashlib.sha256(records_bytes).hexdigest() != manifest["contentSha256"]:
        raise SystemExit("record content hash does not match manifest")
    if manifest["releaseState"] != "prepared_pending_owner_approval":
        raise SystemExit("release must remain private pending owner approval")
    if manifest["publication"] == "":
        raise SystemExit("publication gate statement is missing")
    if sum(manifest["counts"][key] for key in ("universities", "programmes", "scholarships")) != len(records):
        raise SystemExit("manifest totals do not match records")
    if manifest["counts"]["total"] != len(records):
        raise SystemExit("manifest total does not match records")
    owner_approval = "pending"
    if approval is not None:
        if approval.get("approvalState") != "owner_approved_for_staging_release":
            raise SystemExit("owner approval record has an unsupported state")
        if approval.get("releaseKey") != manifest["releaseKey"]:
            raise SystemExit("owner approval release key does not match the package")
        if approval.get("approvedRecordsSha256") != manifest["contentSha256"]:
            raise SystemExit("owner approval records hash does not match the package")
        if approval.get("approvedManifestSha256") != checksums.get("manifest.json"):
            raise SystemExit("owner approval manifest hash does not match the package")
        if approval.get("approvedCounts") != manifest["counts"]:
            raise SystemExit("owner approval counts do not match the package")
        owner_approval = "approved_for_staging_release"

    seen = set()
    university_keys = {item["recordKey"] for item in records if item["type"] == "university"}
    for item in records:
        if set(item) != ALLOWED_RECORD_FIELDS:
            raise SystemExit(f"unexpected or missing fields: {item.get('recordKey')}")
        if item["sourceListed"] is not True or item["independentlyVerified"] is not False:
            raise SystemExit(f"unsafe verification status: {item['recordKey']}")
        if item["type"] not in {"university", "programme", "scholarship"}:
            raise SystemExit(f"invalid entity type: {item['recordKey']}")
        key = (item["type"], item["recordKey"])
        if key in seen:
            raise SystemExit(f"duplicate identity key: {item['recordKey']}")
        seen.add(key)
        parsed = urlparse(item["sourceUrl"])
        if parsed.scheme != "https" or parsed.username or parsed.password or not any(
            parsed.hostname == host or (parsed.hostname or "").endswith("." + host) for host in ALLOWED_HOSTS
        ):
            raise SystemExit(f"source host is outside the official-source allowlist: {item['recordKey']}")
        if not re.fullmatch(r"[a-f0-9]{64}", item["sourceSha256"]):
            raise SystemExit(f"invalid source hash: {item['recordKey']}")
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", item["sourceRetrievedAt"]):
            raise SystemExit(f"invalid source date: {item['recordKey']}")
        if (item["type"] == "programme") != (item["relatedUniversityKey"] is not None):
            raise SystemExit(f"invalid programme relationship: {item['recordKey']}")
        if item["relatedUniversityKey"] and item["relatedUniversityKey"] not in university_keys:
            raise SystemExit(f"programme parent is not in this release: {item['recordKey']}")

    expected_types = {"university": "universities.csv", "programme": "programmes.csv", "scholarship": "scholarships.csv"}
    for kind, filename in expected_types.items():
        with (HERE / filename).open(encoding="utf-8", newline="") as handle:
            csv_rows = list(csv.DictReader(handle))
        json_rows = [row for row in records if row["type"] == kind]
        if len(csv_rows) != len(json_rows):
            raise SystemExit(f"{filename} count does not match records.json")
        if len(csv_rows) != manifest["counts"][{"university": "universities", "programme": "programmes", "scholarship": "scholarships"}[kind]]:
            raise SystemExit(f"{filename} count does not match manifest")

    actual = {kind: sum(row["type"] == kind for row in records) for kind in ("university", "programme", "scholarship")}
    print(json.dumps({"result": "PASS", "releaseKey": manifest["releaseKey"], "counts": {"universities": actual['university'], "programmes": actual['programme'], "scholarships": actual['scholarship'], "total": len(records)}, "contentSha256": manifest["contentSha256"], "manifestSha256": checksums["manifest.json"], "ownerApproval": owner_approval}, indent=2))


if __name__ == "__main__":
    main()
