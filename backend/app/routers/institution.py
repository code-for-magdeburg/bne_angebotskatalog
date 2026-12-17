# Router for institution
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..auth import Editor, get_editor, require_redaktion
from ..database import get_async_session
from ..images import clear_image, remove_images, replace_image
from ..institutions import Agent, Institution, Offer
from ..models import InstitutionCreate, InstitutionOut, InstitutionUpdate
from .common import Limit, Skip, error_responses, get_or_404
from .owned import OWNED_FIELDS, set_owned_rows

router = APIRouter()


@router.post(
    "/",
    response_model=InstitutionOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_redaktion)],
)
async def create_institution(
    institution: InstitutionCreate,
    db: AsyncSession = Depends(get_async_session),
):
    async with error_responses(db, "Creating an institution"):
        db_institution = Institution(**institution.model_dump(exclude=OWNED_FIELDS))
        set_owned_rows(db_institution, institution)
        db.add(db_institution)
        await db.commit()
        await db.refresh(db_institution)
        return db_institution


@router.get("/{institution_id}", response_model=InstitutionOut)
async def get_institution(
    institution_id: UUID,
    db: AsyncSession = Depends(get_async_session),
):
    async with error_responses(db, f"Reading institution {institution_id}"):
        return await get_or_404(db, Institution, institution_id)


@router.get("/", response_model=list[InstitutionOut])
async def get_institutions(
    skip: Skip = 0,
    limit: Limit = 100,
    db: AsyncSession = Depends(get_async_session),
):
    async with error_responses(db, "Listing institutions"):
        query = select(Institution).order_by(Institution.name, Institution.id)
        return (await db.execute(query.offset(skip).limit(limit))).scalars().all()


@router.put("/{institution_id}", response_model=InstitutionOut)
async def update_institution(
    institution_id: UUID,
    institution_update: InstitutionUpdate,
    db: AsyncSession = Depends(get_async_session),
    editor: Editor = Depends(get_editor),
):
    editor.ensure_can_edit(institution_id)
    async with error_responses(db, f"Updating institution {institution_id}"):
        db_institution = await get_or_404(db, Institution, institution_id)

        changes = institution_update.model_dump(exclude_unset=True, exclude=OWNED_FIELDS)
        if (
            not editor.is_redaktion
            and changes.get("institution_type", db_institution.institution_type) != db_institution.institution_type
        ):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only the redaktion may change the institution type",
            )
        for key, value in changes.items():
            setattr(db_institution, key, value)
        set_owned_rows(db_institution, institution_update)

        await db.commit()
        await db.refresh(db_institution)
        return db_institution


@router.delete(
    "/{institution_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_redaktion)],
)
async def delete_institution(
    institution_id: UUID,
    db: AsyncSession = Depends(get_async_session),
):
    """Delete the institution with its offers and agents, and all their images.

    MariaDB would cascade to offers and agents by itself, but not to their
    address and link rows: deleting them through the ORM removes those too.
    """
    async with error_responses(db, f"Deleting institution {institution_id}"):
        institution = await get_or_404(db, Institution, institution_id)
        image_urls = [institution.logo_url]
        for model in (Offer, Agent):
            rows = await db.execute(select(model).where(model.institution_id == institution_id))
            for row in rows.scalars().all():
                image_urls.append(row.image_url)
                await db.delete(row)
        await db.delete(institution)
        await db.commit()
    await remove_images(*image_urls)


@router.put(
    "/{institution_id}/logo",
    response_model=InstitutionOut,
    dependencies=[Depends(require_redaktion)],
)
async def upload_logo(
    institution_id: UUID,
    file: UploadFile,
    db: AsyncSession = Depends(get_async_session),
):
    """PNG, JPEG or WebP up to 5 MB; replaces (and deletes) the previous logo."""
    async with error_responses(db, f"Uploading the logo of institution {institution_id}"):
        institution = await get_or_404(db, Institution, institution_id)
        await replace_image(db, institution, "logo_url", file)
        await db.refresh(institution)
        return institution


@router.delete(
    "/{institution_id}/logo",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_redaktion)],
)
async def delete_logo(
    institution_id: UUID,
    db: AsyncSession = Depends(get_async_session),
):
    async with error_responses(db, f"Deleting the logo of institution {institution_id}"):
        await clear_image(db, await get_or_404(db, Institution, institution_id), "logo_url")
