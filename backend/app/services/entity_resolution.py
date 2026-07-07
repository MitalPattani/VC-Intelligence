import json
import logging
import re
from typing import Any, Optional
from rapidfuzz import fuzz
from app import models

logger = logging.getLogger(__name__)


def _extract_searchable_text(item: models.IntakeItem) -> str:
    """Pull all text fields out of the item's raw_content JSON."""
    try:
        data = json.loads(item.raw_content or "{}")
        return " ".join(str(v) for v in data.values() if v).lower()
    except (json.JSONDecodeError, TypeError):
        return (item.raw_content or "").lower()


def _domain_slug(name: str) -> str:
    """Convert a company name to a domain-like slug for substring matching."""
    return re.sub(r"[^a-z0-9]", "", name.lower())


def find_candidates(item: models.IntakeItem, companies: list[models.Company]) -> list[dict[str, Any]]:
    """Return top-5 ranked company matches for an unmatched intake item."""
    if not companies:
        return []

    text = _extract_searchable_text(item)
    results = []

    for company in companies:
        name_lower = company.name.lower()

        # Fuzzy name match against the full searchable text
        score = fuzz.partial_ratio(name_lower, text) / 100.0

        # Boost for exact domain-slug substring hit (e.g. "helixrobotics" in email address)
        slug = _domain_slug(company.name)
        if slug and len(slug) > 3 and slug in re.sub(r"[^a-z0-9]", "", text):
            score = max(score, 0.88)

        if score >= 0.45:
            results.append(
                {
                    "id": str(company.id),
                    "name": company.name,
                    "sector": company.sector,
                    "score": round(score, 2),
                }
            )

    return sorted(results, key=lambda x: x["score"], reverse=True)[:5]


def _existing_sectors(db) -> set[str]:
    """Collect all sector labels currently in use."""
    sectors: set[str] = set()
    for (v,) in db.query(models.Field.value).filter(
        models.Field.field_key == "company.sector",
        models.Field.value.isnot(None),
    ).distinct().all():
        if v and v.strip():
            sectors.add(v.strip())
    for (v,) in db.query(models.Company.sector).filter(
        models.Company.sector.isnot(None)
    ).distinct().all():
        if v and v.strip():
            sectors.add(v.strip())
    return sectors


def normalize_sector(value: str, db) -> str:
    """
    Map an incoming sector label to an existing one.
    Fast-path: exact or high-fuzzy match (≥85%).
    Slow-path: ask the LLM when fuzzy is inconclusive — handles cases like
    'Compliance Automation / Legal Tech' vs 'Fintech / Compliance'.
    """
    if not value or not value.strip():
        return value

    incoming = value.strip()
    existing = _existing_sectors(db)

    # Exact match (case-insensitive)
    for e in existing:
        if e.lower() == incoming.lower():
            return e

    if not existing:
        return incoming

    # Fuzzy fast-path: clearly the same sector
    best_match = max(existing, key=lambda e: fuzz.token_set_ratio(incoming.lower(), e.lower()))
    best_score = fuzz.token_set_ratio(incoming.lower(), best_match.lower()) / 100.0

    if best_score >= 0.85:
        logger.info("Fuzzy-normalised sector '%s' → '%s' (%.0f%%)", incoming, best_match, best_score * 100)
        return best_match

    # LLM slow-path: let the model judge whether concepts overlap
    try:
        from app.services.extraction import _get_llm
        from langchain_core.messages import HumanMessage

        llm = _get_llm()
        if llm:
            sector_list = "\n".join(f'- "{s}"' for s in sorted(existing)[:12])
            prompt = (
                "You are helping a VC firm group companies by industry sector.\n"
                f"Existing sector categories:\n{sector_list}\n\n"
                f'New sector label to classify: "{incoming}"\n\n'
                "If the new label describes the same industry as one of the existing categories, "
                "reply with that existing category name exactly as written above.\n"
                "If it is a genuinely different sector, reply with just: none"
            )
            response = llm.invoke([HumanMessage(content=prompt)])
            suggestion = response.content.strip().strip("\"'")
            if suggestion.lower() != "none":
                for e in existing:
                    if e.lower() == suggestion.lower():
                        logger.info("LLM-normalised sector '%s' → '%s'", incoming, e)
                        return e
    except Exception:
        logger.exception("LLM sector normalisation failed for '%s'", incoming)

    return incoming


def cluster_existing_sectors(db) -> dict[str, str]:
    """
    Use LLM to produce a canonical mapping for all existing sector labels.
    Returns {original_label: canonical_label}. Used for retroactive normalization.
    """
    existing = sorted(_existing_sectors(db))
    if len(existing) <= 1:
        return {}

    try:
        from app.services.extraction import _get_llm
        from langchain_core.messages import HumanMessage
        import json as _json

        llm = _get_llm()
        if llm is None:
            return {}

        sector_list = "\n".join(f'- "{s}"' for s in existing)
        prompt = (
            "You are helping a VC firm normalise their sector taxonomy.\n"
            "Below is a list of sector labels. Some may describe the same sector with different wording.\n\n"
            f"Sector labels:\n{sector_list}\n\n"
            "Return a JSON object that maps every label to its canonical name. "
            "Group similar sectors under the most descriptive existing label. "
            "If a label is already unique, map it to itself.\n"
            "Return ONLY valid JSON, no explanation, no markdown."
        )
        response = llm.invoke([HumanMessage(content=prompt)])
        text = response.content.strip()
        if text.startswith("```"):
            text = "\n".join(text.split("\n")[1:-1])
        mapping = _json.loads(text)
        # Safety: only return mappings where the canonical also exists in our set
        canonical_set = set(mapping.values())
        return {k: v for k, v in mapping.items() if v in canonical_set}
    except Exception:
        logger.exception("cluster_existing_sectors failed")
        return {}


def suggest_company_name(item: models.IntakeItem) -> Optional[str]:
    """Use Bedrock LLM to extract the most likely company/startup name from an intake item."""
    try:
        from app.services.extraction import _get_llm
        from langchain_core.messages import HumanMessage

        raw = json.loads(item.raw_content or "{}")

        if item.source == models.SuggestionSource.gmail:
            context = "\n".join(filter(None, [
                f"Subject: {raw.get('subject', '')}",
                f"From: {raw.get('from', '')}",
                f"Snippet: {raw.get('snippet', '')}",
            ]))
        else:
            context = "\n".join(filter(None, [
                f"File name: {raw.get('name', '')}",
                f"Type: {raw.get('mime_type', '')}",
            ]))

        llm = _get_llm()
        if llm is None:
            return None

        prompt = (
            "You are helping a VC analyst. "
            "From the following intake item metadata, extract the startup or company name being pitched or introduced. "
            "Reply with only the company name — no explanation, no punctuation, no quotes. "
            "If no company name can be determined, reply with an empty string.\n\n"
            f"{context}"
        )

        response = llm.invoke([HumanMessage(content=prompt)])
        name = response.content.strip().strip("\"'")
        return name if name else None
    except Exception:
        logger.exception("suggest_company_name failed for item %s", item.id)
        return None
