# Router for offers
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..auth import Editor, get_editor
from ..database import get_async_session
from ..images import clear_image, remove_images, replace_image
from ..institutions import Agent, Offer, OfferLocation, OfferSdg, OfferTargetGroup
from ..models import OfferCreate, OfferOut, OfferUpdate
from .common import Limit, Skip, error_responses, get_or_404
from .owned import OWNED_FIELDS, set_owned_rows

router = APIRouter()

# Field of the API → (relationship, value column, model) of its join table
JOIN_TABLES = {
    "locations": ("location_rows", "location", OfferLocation),
    "target_groups": ("target_group_rows", "target_group", OfferTargetGroup),
    "sdgs": ("sdg_rows", "sdg", OfferSdg),
}
COLUMN_EXCLUDES = OWNED_FIELDS | JOIN_TABLES.keys()


def _set_join_rows(offer: Offer, data: OfferCreate | OfferUpdate) -> None:
    """Write the value lists of `data` into the offer's join tables; a missing list changes nothing.

    Existing rows are reused, so an unchanged composite key isn't deleted and re-inserted.
    """
    for field, (relationship, column, model) in JOIN_TABLES.items():
        values = getattr(data, field)
        if values is None:
            continue
        existing = {getattr(row, column): row for row in getattr(offer, relationship)}
        rows = [existing.get(value) or model(**{column: value}) for value in dict.fromkeys(values)]
        setattr(offer, relationship, rows)


async def _ensure_agent_of_institution(db: AsyncSession, agent_id: UUID | None, institution_id: UUID) -> None:
    """The contact agent of an offer must be an agent of the offer's institution."""
    if agent_id is None:
        return
    agent = await db.get(Agent, agent_id)
    if agent is None or agent.institution_id != institution_id:
        raise HTTPException(status_code=400, detail="Agent does not belong to the offer's institution")


async def _get_editable_offer(db: AsyncSession, offer_id: UUID, editor: Editor) -> Offer:
    """The offer, if it exists (404) and the editor may edit its institution (403)."""
    offer = await get_or_404(db, Offer, offer_id)
    editor.ensure_can_edit(offer.institution_id)
    return offer


@router.post("/", response_model=OfferOut, status_code=status.HTTP_201_CREATED)
async def create_offer(
    offer: OfferCreate,
    db: AsyncSession = Depends(get_async_session),
    editor: Editor = Depends(get_editor),
):
    editor.ensure_can_edit(offer.institution_id)
    async with error_responses(db, "Creating an offer"):
        await _ensure_agent_of_institution(db, offer.agent_id, offer.institution_id)
        db_offer = Offer(**offer.model_dump(exclude=COLUMN_EXCLUDES))
        _set_join_rows(db_offer, offer)
        set_owned_rows(db_offer, offer)
        db.add(db_offer)
        await db.commit()
        await db.refresh(db_offer)
        return db_offer


@router.get("/{offer_id}", response_model=OfferOut)
async def get_offer(
    offer_id: UUID,
    db: AsyncSession = Depends(get_async_session),
):
    async with error_responses(db, f"Reading offer {offer_id}"):
        return await get_or_404(db, Offer, offer_id)


@router.get("/", response_model=list[OfferOut])
async def get_offers(
    skip: Skip = 0,
    limit: Limit = 100,
    institution_id: Optional[UUID] = None,
    db: AsyncSession = Depends(get_async_session),
):
    async with error_responses(db, "Listing offers"):
        query = select(Offer).order_by(Offer.name, Offer.id)
        if institution_id is not None:
            query = query.where(Offer.institution_id == institution_id)
        return (await db.execute(query.offset(skip).limit(limit))).scalars().all()


@router.put("/{offer_id}", response_model=OfferOut)
async def update_offer(
    offer_id: UUID,
    offer_update: OfferUpdate,
    db: AsyncSession = Depends(get_async_session),
    editor: Editor = Depends(get_editor),
):
    async with error_responses(db, f"Updating offer {offer_id}"):
        db_offer = await _get_editable_offer(db, offer_id, editor)
        # Moving the offer needs the right to edit the target institution too
        if offer_update.institution_id is not None:
            editor.ensure_can_edit(offer_update.institution_id)

        changes = offer_update.model_dump(exclude_unset=True, exclude=COLUMN_EXCLUDES)
        if changes.keys() & {"agent_id", "institution_id"}:
            await _ensure_agent_of_institution(
                db,
                changes.get("agent_id", db_offer.agent_id),
                changes.get("institution_id", db_offer.institution_id),
            )
        for key, value in changes.items():
            setattr(db_offer, key, value)
        set_owned_rows(db_offer, offer_update)
        _set_join_rows(db_offer, offer_update)

        await db.commit()
        await db.refresh(db_offer)
        return db_offer


@router.delete("/{offer_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_offer(
    offer_id: UUID,
    db: AsyncSession = Depends(get_async_session),
    editor: Editor = Depends(get_editor),
):
    async with error_responses(db, f"Deleting offer {offer_id}"):
        offer = await _get_editable_offer(db, offer_id, editor)
        await db.delete(offer)
        await db.commit()
    await remove_images(offer.image_url)


@router.put("/{offer_id}/image", response_model=OfferOut)
async def upload_image(
    offer_id: UUID,
    file: UploadFile,
    db: AsyncSession = Depends(get_async_session),
    editor: Editor = Depends(get_editor),
):
    """PNG, JPEG or WebP up to 5 MB; replaces (and deletes) the previous image."""
    async with error_responses(db, f"Uploading the image of offer {offer_id}"):
        offer = await _get_editable_offer(db, offer_id, editor)
        await replace_image(db, offer, "image_url", file)
        await db.refresh(offer)
        return offer


@router.delete("/{offer_id}/image", status_code=status.HTTP_204_NO_CONTENT)
async def delete_image(
    offer_id: UUID,
    db: AsyncSession = Depends(get_async_session),
    editor: Editor = Depends(get_editor),
):
    async with error_responses(db, f"Deleting the image of offer {offer_id}"):
        await clear_image(db, await _get_editable_offer(db, offer_id, editor), "image_url")
