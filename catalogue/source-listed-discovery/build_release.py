#!/usr/bin/env python3
"""Build a public-safe, source-listed dataset from preserved local research artifacts.

This script deliberately emits only catalogue identity fields and public source
references. It never copies research notes, candidate rationale, private review
fields, blocked identities, or raw source archives into the release directory.
"""

from __future__ import annotations

import csv
import hashlib
import json
import re
from datetime import date
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[2]
INPUT = ROOT / "artifacts" / "global-catalogue-completion-20261217"
OUTPUT = Path(__file__).resolve().parent / "release-v1"
HEX_256 = re.compile(r"^[a-f0-9]{64}$")
ALLOWED_HOSTS = ("ugc.gov.bd", "ope.ed.gov", "you.ubc.ca", "cambridgetrust.org")


def load_csv(name: str) -> list[dict[str, str]]:
    with (INPUT / name).open(encoding="utf-8-sig", newline="") as handle:
        return list(csv.DictReader(handle))


def parse_json(value: str, fallback: object) -> object:
    try:
        return json.loads(value)
    except (TypeError, json.JSONDecodeError):
        return fallback


def allowed_public_url(value: str) -> bool:
    try:
        parsed = urlparse(value)
        host = (parsed.hostname or "").lower()
        return (
            parsed.scheme == "https"
            and not parsed.username
            and not parsed.password
            and any(host == suffix or host.endswith("." + suffix) for suffix in ALLOWED_HOSTS)
        )
    except ValueError:
        return False


def first_evidence(rows: list[dict[str, str]], entity_id: str, field: str, *, host: str | None = None) -> dict[str, str] | None:
    candidates = [
        row for row in rows
        if row.get("entity_id") == entity_id
        and row.get("field_name") == field
        and row.get("source_url")
        and HEX_256.fullmatch(row.get("source_body_sha256", ""))
        and allowed_public_url(row["source_url"])
    ]
    if host:
        candidates = [row for row in candidates if (urlparse(row["source_url"]).hostname or "").lower().endswith(host)]
    return sorted(candidates, key=lambda row: (row.get("retrieved_at", ""), row["source_url"]))[-1] if candidates else None


def record(record_type: str, record_key: str, name: str, country_code: str | None,
           institution_name: str | None, degree_level: str | None, subject: str | None,
           city: str | None, region: str | None, source: dict[str, str],
           related_university_key: str | None = None) -> dict[str, object]:
    return {
        "recordKey": record_key,
        "type": record_type,
        "name": name.strip(),
        "countryCode": country_code or None,
        "institutionName": institution_name or None,
        "degreeLevel": degree_level or None,
        "subject": subject or None,
        "city": city or None,
        "region": region or None,
        "sourceUrl": source["source_url"],
        "sourcePublisher": source["source_publisher"],
        "sourceRetrievedAt": source["retrieved_at"][:10],
        "sourceSha256": source["source_body_sha256"],
        "relatedUniversityKey": related_university_key,
        "sourceListed": True,
        "independentlyVerified": False,
    }


def write_csv(path: Path, records: list[dict[str, object]]) -> None:
    columns = [
        "recordKey", "type", "name", "countryCode", "institutionName", "degreeLevel",
        "subject", "city", "region", "sourceUrl", "sourcePublisher", "sourceRetrievedAt",
        "sourceSha256", "relatedUniversityKey", "sourceListed", "independentlyVerified",
    ]
    with path.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=columns, extrasaction="ignore", lineterminator="\n")
        writer.writeheader()
        for item in records:
            writer.writerow({**item, "sourceListed": "true", "independentlyVerified": "false"})


def main() -> None:
    universities = load_csv("universities_inventory.csv")
    programmes = load_csv("programmes_inventory.csv")
    scholarships = load_csv("scholarships_inventory.csv")
    evidence = load_csv("field_level_evidence.csv")
    duplicates = load_csv("duplicate_reconciliation.csv")
    status_conflicts = load_csv("university_status_conflicts.csv")
    field_conflicts = load_csv("university_field_conflicts.csv")
    identity_conflicts = load_csv("university_identity_conflicts.csv")
    ubc_source = json.loads((INPUT / "source_inputs/phase2-20261216/snapshots/ubc_directory_source_snapshot.json").read_text(encoding="utf-8"))

    duplicate_keys = {
        row[key]
        for row in duplicates
        if row["entity_type"] in {"university", "programme", "scholarship"}
        for key in ("left_candidate_key", "right_candidate_key")
    }
    university_duplicate_keys = {
        row[key] for row in duplicates if row["entity_type"] == "university"
        for key in ("left_candidate_key", "right_candidate_key")
    }
    programme_duplicate_keys = {
        row[key] for row in duplicates if row["entity_type"] == "programme"
        for key in ("left_candidate_key", "right_candidate_key")
    }
    scholarship_duplicate_keys = {
        row[key] for row in duplicates if row["entity_type"] == "scholarship"
        for key in ("left_candidate_key", "right_candidate_key")
    }
    conflicted_universities = (
        {row["entity_id"] for row in status_conflicts}
        | {row["candidate_key"] for row in field_conflicts}
        | {row["candidate_key"] for row in identity_conflicts}
        | university_duplicate_keys
    )

    university_records: list[dict[str, object]] = []
    for item in universities:
        key = item["candidate_key"]
        if item["source_scope"] == "existing UGC 30-row tranche":
            if item["identity_status"] == "name conflict quarantined":
                continue
            source = first_evidence(evidence, key, "official_name", host="ugc.gov.bd")
            if not source:
                continue
            university_records.append(record("university", key, item["official_name"], "BD", None, None, None, None, None, source))
            continue
        if item["source_scope"] not in {
            "NCES IPEDS HD2025 + DAPIP live record",
            "supplemental 2025 IPEDS + current DAPIP follow-up match",
        } or key in conflicted_universities:
            continue
        source = first_evidence(evidence, key, "official_name", host="ope.ed.gov")
        if not source:
            source = first_evidence(evidence, key, "recognition_status", host="ope.ed.gov")
        if not source:
            continue
        city_source = first_evidence(evidence, key, "city", host="ope.ed.gov")
        region_source = first_evidence(evidence, key, "region", host="ope.ed.gov")
        university_records.append(record(
            "university", key, item["official_name"], "US", None, None, None,
            city_source["field_value"] if city_source else None,
            region_source["field_value"] if region_source else None,
            source,
        ))

    # The current UBC programme directory itself provides the identity and
    # parent relationship needed for its listed programme entries. Its source
    # snapshot hash is reused; no university or programme research is performed.
    if allowed_public_url(ubc_source.get("source_url", "")) and HEX_256.fullmatch(ubc_source.get("source_sha256", "")):
        university_records.append(record(
            "university", "university-of-british-columbia", "University of British Columbia", "CA",
            None, None, None, None, None,
            {
                "source_url": ubc_source["source_url"],
                "source_publisher": ubc_source["publisher"],
                "retrieved_at": ubc_source["retrieved_at"],
                "source_body_sha256": ubc_source["source_sha256"],
            },
        ))

    programme_records: list[dict[str, object]] = []
    for item in programmes:
        key = item["candidate_key"]
        if item["current_availability"] != "listed_in_official_UBC_directory_2026-12-16" or key in programme_duplicate_keys:
            continue
        refs = parse_json(item["source_urls_json"], [])
        source_url = item["official_programme_url"]
        if not source_url or not allowed_public_url(source_url) or not isinstance(refs, list) or source_url not in refs:
            continue
        source = {
            # The source hash belongs to the captured official directory page,
            # not to each linked detail page. Link to the hashed directory so
            # the citation and body checksum refer to the same response.
            "source_url": ubc_source["source_url"],
            "source_publisher": ubc_source["publisher"],
            "retrieved_at": ubc_source["retrieved_at"],
            "source_body_sha256": ubc_source["source_sha256"],
        }
        programme_records.append(record(
            "programme", key, item["programme_title"], "CA", item["university_name"],
            "Bachelor's", None, None, None, source, item["university_candidate_key"],
        ))

    scholarship_records: list[dict[str, object]] = []
    for item in scholarships:
        key = item["candidate_key"]
        if item["source_hash_status"] != "official_detail_page_hashed" or key in scholarship_duplicate_keys:
            continue
        source = first_evidence(evidence, key, "scholarship_or_award_name", host="cambridgetrust.org")
        if not source:
            continue
        scholarship_records.append(record(
            "scholarship", key, item["scholarship_or_award_name"], None,
            item["provider"], None, None, None, None, source,
        ))

    all_records = sorted(
        university_records + programme_records + scholarship_records,
        key=lambda item: (str(item["type"]), str(item["name"]).casefold(), str(item["recordKey"])),
    )
    keys = [(item["type"], item["recordKey"]) for item in all_records]
    if len(keys) != len(set(keys)):
        raise SystemExit("Release contains duplicate entity keys.")
    university_keys = {str(item["recordKey"]) for item in university_records}
    for item in programme_records:
        if item["relatedUniversityKey"] not in university_keys:
            raise SystemExit(f"Programme parent missing from release: {item['recordKey']}")
    for item in all_records:
        if not item["name"] or not allowed_public_url(str(item["sourceUrl"])) or not HEX_256.fullmatch(str(item["sourceSha256"])):
            raise SystemExit(f"Unsupported identity/source metadata: {item['recordKey']}")

    OUTPUT.mkdir(parents=True, exist_ok=True)
    json_bytes = (json.dumps(all_records, ensure_ascii=False, sort_keys=True, indent=2) + "\n").encode("utf-8")
    (OUTPUT / "records.json").write_bytes(json_bytes)
    for record_type, filename in [
        ("university", "universities.csv"),
        ("programme", "programmes.csv"),
        ("scholarship", "scholarships.csv"),
    ]:
        write_csv(OUTPUT / filename, [item for item in all_records if item["type"] == record_type])

    counts = {
        "universities": len(university_records),
        "programmes": len(programme_records),
        "scholarships": len(scholarship_records),
        "total": len(all_records),
    }
    manifest = {
        "releaseKey": "proofpath-source-listed-discovery-2026-12-v1",
        "releaseState": "prepared_pending_owner_approval",
        "preparedAt": date.today().isoformat(),
        "sourcePackageDate": "2026-12-17",
        "contentSha256": hashlib.sha256(json_bytes).hexdigest(),
        "counts": counts,
        "labels": {
            "sourceListed": "Source-listed",
            "independentlyVerified": "Not independently verified",
            "verified": "Never assigned by this dataset; only shown in the separate reviewed Verified Catalogue.",
        },
        "fieldPolicy": "Only identity fields and public source references are included. Unsupported values are null and must display as Not available. No tuition, deadlines, requirements, accreditation, rankings, funding, private notes, or reviewer decisions are included.",
        "selectionPolicy": {
            "universities": "UGC directory-listed identities except the quarantined Jessore/Jashore conflict; DAPIP matched candidates only when no recorded status, field, identity, or duplicate reconciliation conflict remains; plus the UBC identity present in the current official programme-directory snapshot used for parent links.",
            "programmes": "Current official UBC programme-directory identity matches except the unresolved Creative Writing BA/BFA relationship; individual duration, subject, tuition, admission requirements, and current application availability are not represented.",
            "scholarships": "Cambridge Trust official award-page identities with captured source-body hashes, excluding every candidate participating in a recorded similarity/identity relationship. No award terms or current-cycle availability are included.",
        },
        "exclusions": {
            "universityConflictOrDuplicateParticipants": len(conflicted_universities),
            "quarantinedUgcIdentityConflict": 1,
            "programmeDuplicateParticipants": len(programme_duplicate_keys),
            "scholarshipSimilarityOrIdentityParticipants": len(scholarship_duplicate_keys),
            "historicalOrUnreopenedProgrammes": sum(row["current_availability"] != "listed_in_official_UBC_directory_2026-12-16" for row in programmes),
            "unhashedOrNonCambridgeScholarshipCandidates": sum(row["source_hash_status"] != "official_detail_page_hashed" for row in scholarships),
        },
        "sourcePublishers": sorted({str(item["sourcePublisher"]) for item in all_records}),
        "publication": "No record is publicly exposed until an authenticated Administrator approves this exact content SHA-256 through the guarded Source-Listed Release page.",
        "verifiedCatalogue": "No changes; this dataset does not write to, join, or feed verified catalogue or AI-evidence tables.",
    }
    manifest_bytes = (json.dumps(manifest, ensure_ascii=False, sort_keys=True, indent=2) + "\n").encode("utf-8")
    (OUTPUT / "manifest.json").write_bytes(manifest_bytes)
    checksums = []
    for filename in ("records.json", "universities.csv", "programmes.csv", "scholarships.csv", "manifest.json"):
        digest = hashlib.sha256((OUTPUT / filename).read_bytes()).hexdigest()
        checksums.append(f"{digest}  {filename}")
    (OUTPUT / "SHA256SUMS.txt").write_text("\n".join(checksums) + "\n", encoding="utf-8")
    print(json.dumps({"counts": counts, "contentSha256": manifest["contentSha256"], "manifestSha256": hashlib.sha256(manifest_bytes).hexdigest(), "exclusions": manifest["exclusions"]}, indent=2))


if __name__ == "__main__":
    main()
