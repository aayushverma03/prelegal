"""MNDA section builder endpoint. Ports buildMndaSections from the frontend."""
import json
from datetime import date
from typing import Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from .models import User
from .sessions import current_user

router = APIRouter(prefix="/api/mnda", tags=["mnda"])


class Party(BaseModel):
    company: str = ""
    signatoryName: str = ""
    title: str = ""
    address: str = ""


class MndaInput(BaseModel):
    party1: Party
    party2: Party
    purpose: str = ""
    effectiveDate: str = ""
    mndaTermYears: int = Field(default=1, ge=1, le=50)
    confidentialityTermYears: int = Field(default=1, ge=1, le=50)
    governingLawState: str = ""
    jurisdiction: str = ""


_PARTY_FIELDS = ("company", "signatoryName", "title", "address")


def completion_count(inp: MndaInput) -> tuple[int, int]:
    """Return (filled, total) count of the fields required for a downloadable MNDA."""
    values: list[str] = []
    for party in (inp.party1, inp.party2):
        for field in _PARTY_FIELDS:
            values.append(getattr(party, field))
    values.append(inp.purpose)
    return sum(1 for v in values if v), len(values)


def is_complete(inp: MndaInput) -> bool:
    filled, total = completion_count(inp)
    return filled == total


def pending_fields(inp: MndaInput) -> list[str]:
    """Human-readable list of the required fields that are still empty."""
    labels = {
        "party1.company": "Party 1 company",
        "party1.signatoryName": "Party 1 signatory name",
        "party1.title": "Party 1 signatory title",
        "party1.address": "Party 1 notice address",
        "party2.company": "Party 2 company",
        "party2.signatoryName": "Party 2 signatory name",
        "party2.title": "Party 2 signatory title",
        "party2.address": "Party 2 notice address",
        "purpose": "Purpose",
    }
    missing: list[str] = []
    for idx, party in (("party1", inp.party1), ("party2", inp.party2)):
        for field in _PARTY_FIELDS:
            if not getattr(party, field):
                missing.append(labels[f"{idx}.{field}"])
    if not inp.purpose:
        missing.append(labels["purpose"])
    return missing


def apply_tool_args(draft: MndaInput, raw_json: str) -> MndaInput:
    """Merge an `update_mnda_fields` tool-call payload into a draft and return the new input."""
    args: dict[str, Any] = json.loads(raw_json or "{}")
    data = draft.model_dump()
    for key, value in args.items():
        if value is None:
            continue
        if key.startswith(("party1_", "party2_")):
            which, _, field = key.partition("_")
            if field in _PARTY_FIELDS:
                data[which][field] = value
        else:
            data[key] = value
    return MndaInput.model_validate(data)


class MndaSection(BaseModel):
    heading: str
    body: list[str]


class MndaBuildResponse(BaseModel):
    sections: list[MndaSection]


def _format_long_date(iso: str) -> str:
    if not iso:
        return "[Effective Date]"
    try:
        return date.fromisoformat(iso).strftime("%B %-d, %Y")
    except ValueError:
        return iso


def _year_word(n: int) -> str:
    return f"{n} year" if n == 1 else f"{n} years"


def build_sections(inp: MndaInput) -> list[MndaSection]:
    p1 = inp.party1.company or "[Party 1]"
    p2 = inp.party2.company or "[Party 2]"
    date_str = _format_long_date(inp.effectiveDate)
    gov = inp.governingLawState or "[Governing Law]"
    jur = inp.jurisdiction or "[Jurisdiction]"
    mnda_term = _year_word(inp.mndaTermYears)
    conf_term = _year_word(inp.confidentialityTermYears)

    return [
        MndaSection(
            heading="Mutual Non-Disclosure Agreement",
            body=[
                f'This Mutual Non-Disclosure Agreement (the "MNDA") is entered into as of {date_str} '
                f'(the "Effective Date") by and between {p1} and {p2} (each a "Party" and together '
                f'the "Parties"). This MNDA consists of this Cover Page and the Common Paper Mutual '
                f'NDA Standard Terms Version 1.0 (the "Standard Terms").'
            ],
        ),
        MndaSection(
            heading="Cover Page",
            body=[
                f"Purpose: {inp.purpose or '[Purpose]'}",
                f"Effective Date: {date_str}",
                f"MNDA Term: Expires {mnda_term} from the Effective Date.",
                f"Term of Confidentiality: {conf_term} from the Effective Date, but in the case of "
                "trade secrets until the Confidential Information is no longer considered a trade "
                "secret under applicable laws.",
                f"Governing Law: State of {gov}.",
                f"Jurisdiction: Courts located in {jur}.",
            ],
        ),
        MndaSection(
            heading="1. Introduction",
            body=[
                'This MNDA allows each party ("Disclosing Party") to disclose or make available '
                "information in connection with the Purpose which (1) the Disclosing Party "
                'identifies to the receiving party ("Receiving Party") as "confidential", '
                '"proprietary", or the like or (2) should be reasonably understood as confidential '
                "or proprietary due to its nature and the circumstances of its disclosure "
                '("Confidential Information"). Each party\'s Confidential Information also includes '
                "the existence and status of the parties' discussions and information on the Cover "
                "Page. Confidential Information includes technical or business information, product "
                "designs or roadmaps, requirements, pricing, security and compliance documentation, "
                "technology, inventions and know-how."
            ],
        ),
        MndaSection(
            heading="2. Use and Protection of Confidential Information",
            body=[
                "The Receiving Party shall: (a) use Confidential Information solely for the Purpose; "
                "(b) not disclose Confidential Information to third parties without the Disclosing "
                "Party's prior written approval, except that the Receiving Party may disclose "
                "Confidential Information to its employees, agents, advisors, contractors and other "
                "representatives having a reasonable need to know for the Purpose, provided these "
                "representatives are bound by confidentiality obligations no less protective of the "
                "Disclosing Party than the applicable terms in this MNDA and the Receiving Party "
                "remains responsible for their compliance with this MNDA; and (c) protect "
                "Confidential Information using at least the same protections the Receiving Party "
                "uses for its own similar information but no less than a reasonable standard of care."
            ],
        ),
        MndaSection(
            heading="3. Exceptions",
            body=[
                "The Receiving Party's obligations in this MNDA do not apply to information that it "
                "can demonstrate: (a) is or becomes publicly available through no fault of the "
                "Receiving Party; (b) it rightfully knew or possessed prior to receipt from the "
                "Disclosing Party without confidentiality restrictions; (c) it rightfully obtained "
                "from a third party without confidentiality restrictions; or (d) it independently "
                "developed without using or referencing the Confidential Information."
            ],
        ),
        MndaSection(
            heading="4. Disclosures Required by Law",
            body=[
                "The Receiving Party may disclose Confidential Information to the extent required "
                "by law, regulation or regulatory authority, subpoena or court order, provided (to "
                "the extent legally permitted) it provides the Disclosing Party reasonable advance "
                "notice of the required disclosure and reasonably cooperates, at the Disclosing "
                "Party's expense, with the Disclosing Party's efforts to obtain confidential "
                "treatment for the Confidential Information."
            ],
        ),
        MndaSection(
            heading="5. Term and Termination",
            body=[
                f"This MNDA commences on the Effective Date and expires {mnda_term} after the "
                "Effective Date. Either party may terminate this MNDA for any or no reason upon "
                "written notice to the other party. The Receiving Party's obligations relating to "
                f"Confidential Information will survive for {conf_term} from the Effective Date, "
                "despite any expiration or termination of this MNDA."
            ],
        ),
        MndaSection(
            heading="6. Return or Destruction of Confidential Information",
            body=[
                "Upon expiration or termination of this MNDA or upon the Disclosing Party's earlier "
                "request, the Receiving Party will: (a) cease using Confidential Information; (b) "
                "promptly after the Disclosing Party's written request, destroy all Confidential "
                "Information in the Receiving Party's possession or control or return it to the "
                "Disclosing Party; and (c) if requested by the Disclosing Party, confirm its "
                "compliance with these obligations in writing. The Receiving Party may retain "
                "Confidential Information in accordance with its standard backup or record "
                "retention policies or as required by law, but the terms of this MNDA will continue "
                "to apply to the retained Confidential Information."
            ],
        ),
        MndaSection(
            heading="7. Proprietary Rights",
            body=[
                "The Disclosing Party retains all of its intellectual property and other rights in "
                "its Confidential Information and its disclosure to the Receiving Party grants no "
                "license under such rights."
            ],
        ),
        MndaSection(
            heading="8. Disclaimer",
            body=[
                'ALL CONFIDENTIAL INFORMATION IS PROVIDED "AS IS", WITH ALL FAULTS, AND WITHOUT '
                "WARRANTIES, INCLUDING THE IMPLIED WARRANTIES OF TITLE, MERCHANTABILITY AND FITNESS "
                "FOR A PARTICULAR PURPOSE."
            ],
        ),
        MndaSection(
            heading="9. Governing Law and Jurisdiction",
            body=[
                "This MNDA and all matters relating hereto are governed by, and construed in "
                f"accordance with, the laws of the State of {gov}, without regard to the conflict "
                "of laws provisions of such state. Any legal suit, action, or proceeding relating "
                f"to this MNDA must be instituted in the courts located in {jur}. Each party "
                "irrevocably submits to the exclusive jurisdiction of such courts in any such suit, "
                "action, or proceeding."
            ],
        ),
        MndaSection(
            heading="10. Equitable Relief",
            body=[
                "A breach of this MNDA may cause irreparable harm for which monetary damages are "
                "an insufficient remedy. Upon a breach of this MNDA, the Disclosing Party is "
                "entitled to seek appropriate equitable relief, including an injunction, in "
                "addition to its other remedies."
            ],
        ),
        MndaSection(
            heading="11. General",
            body=[
                "Neither party has an obligation under this MNDA to disclose Confidential "
                "Information to the other or proceed with any proposed transaction. Neither party "
                "may assign this MNDA without the prior written consent of the other party, except "
                "that either party may assign this MNDA in connection with a merger, "
                "reorganization, acquisition or other transfer of all or substantially all its "
                "assets or voting securities. This MNDA (including the Cover Page) constitutes the "
                "entire agreement of the parties with respect to its subject matter, and supersedes "
                "all prior and contemporaneous understandings, agreements, representations, and "
                "warranties, whether written or oral, regarding such subject matter. This MNDA may "
                "only be amended, modified, waived, or supplemented by an agreement in writing "
                "signed by both parties. This MNDA may be executed in counterparts, including "
                "electronic copies, each of which is deemed an original and which together form "
                "the same agreement."
            ],
        ),
        MndaSection(
            heading="Signatures",
            body=[
                "By signing below, each party agrees to enter into this MNDA as of the Effective Date.",
                p1,
                "Signature: ______________________________",
                f"Name: {inp.party1.signatoryName or '[Name]'}",
                f"Title: {inp.party1.title or '[Title]'}",
                f"Notice Address: {inp.party1.address or '[Address]'}",
                "Date: ______________________________",
                p2,
                "Signature: ______________________________",
                f"Name: {inp.party2.signatoryName or '[Name]'}",
                f"Title: {inp.party2.title or '[Title]'}",
                f"Notice Address: {inp.party2.address or '[Address]'}",
                "Date: ______________________________",
            ],
        ),
        MndaSection(
            heading="Attribution",
            body=[
                "Based on the Common Paper Mutual NDA Version 1.0 "
                "(https://commonpaper.com/standards/mutual-nda/1.0), licensed under CC BY 4.0. "
                "Modified by Prelegal."
            ],
        ),
    ]


@router.post("/build", response_model=MndaBuildResponse)
def build(inp: MndaInput, _: User = Depends(current_user)) -> MndaBuildResponse:
    return MndaBuildResponse(sections=build_sections(inp))
