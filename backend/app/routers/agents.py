# Router for agents: the contact persons of an institution (one login = one agent)
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, UploadFile, status
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from ..auth import Editor, get_editor, get_optional_editor, require_redaktion
from ..database import get_async_session
from ..images import clear_image, remove_images, replace_image
from ..institutions import Agent, Offer
from ..models import AgentCreate, AgentOut, AgentPublicOut, AgentUpdate
from .common import Limit, Skip, error_responses, get_or_404
from .owned import OWNED_FIELDS, set_owned_rows

router = APIRouter()


def _public_or_editor_view(model) -> dict:
    """OpenAPI entry: the endpoints return `AgentPublicOut` or `AgentOut` per agent, see `_out`."""
    return {200: {
        "model": model,
        "description": "`AgentPublicOut`; editors of the agent's institution get `AgentOut` (with `phone`).",
    }}


def _out(agent: Agent, editor: Editor | None) -> AgentPublicOut:
    """The phone number only goes to editors of the agent's institution."""
    if editor is not None and editor.can_edit(agent.institution_id):
        return AgentOut.model_validate(agent)
    return AgentPublicOut.model_validate(agent)


async def _get_editable_agent(db: AsyncSession, agent_id: UUID, editor: Editor) -> Agent:
    """The agent, if they exist (404) and the editor may edit them (403)."""
    agent = await get_or_404(db, Agent, agent_id)
    editor.ensure_can_edit_agent(agent.id)
    return agent


async def _ensure_email_free(db: AsyncSession, email: str, agent_id: UUID | None = None) -> None:
    query = select(Agent.id).where(Agent.email == email)
    if agent_id is not None:
        query = query.where(Agent.id != agent_id)
    if (await db.execute(query)).first() is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already used by another agent")


@router.get("/", response_model=None, responses=_public_or_editor_view(list[AgentPublicOut]))
async def get_agents(
    skip: Skip = 0,
    limit: Limit = 100,
    institution_id: Optional[UUID] = None,
    db: AsyncSession = Depends(get_async_session),
    editor: Editor | None = Depends(get_optional_editor),
) -> list[AgentPublicOut]:
    async with error_responses(db, "Listing agents"):
        query = select(Agent).order_by(Agent.last_name, Agent.first_name, Agent.id)
        if institution_id is not None:
            query = query.where(Agent.institution_id == institution_id)
        result = await db.execute(query.offset(skip).limit(limit))
        return [_out(agent, editor) for agent in result.scalars().all()]


@router.get("/{agent_id}", response_model=None, responses=_public_or_editor_view(AgentPublicOut))
async def get_agent(
    agent_id: UUID,
    db: AsyncSession = Depends(get_async_session),
    editor: Editor | None = Depends(get_optional_editor),
) -> AgentPublicOut:
    async with error_responses(db, f"Reading agent {agent_id}"):
        return _out(await get_or_404(db, Agent, agent_id), editor)


@router.post(
    "/",
    response_model=AgentOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_redaktion)],
)
async def create_agent(
    agent: AgentCreate,
    db: AsyncSession = Depends(get_async_session),
):
    async with error_responses(db, "Creating an agent"):
        await _ensure_email_free(db, agent.email)
        db_agent = Agent(**agent.model_dump(exclude=OWNED_FIELDS))
        set_owned_rows(db_agent, agent)
        db.add(db_agent)
        await db.commit()
        await db.refresh(db_agent)
        return db_agent


@router.put("/{agent_id}", response_model=AgentOut)
async def update_agent(
    agent_id: UUID,
    agent_update: AgentUpdate,
    db: AsyncSession = Depends(get_async_session),
    editor: Editor = Depends(get_editor),
):
    """Redaktion, or the agent themself; only the redaktion changes email and institution."""
    async with error_responses(db, f"Updating agent {agent_id}"):
        db_agent = await _get_editable_agent(db, agent_id, editor)

        changes = {
            key: value
            for key, value in agent_update.model_dump(exclude_unset=True, exclude=OWNED_FIELDS).items()
            if value != getattr(db_agent, key)
        }
        if not editor.is_redaktion and changes.keys() & {"email", "institution_id"}:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only the redaktion may change an agent's email or institution",
            )
        if "email" in changes:
            await _ensure_email_free(db, changes["email"], db_agent.id)
        if "institution_id" in changes:
            # The agent can't stay the contact of their old institution's offers
            await db.execute(update(Offer).where(Offer.agent_id == db_agent.id).values(agent_id=None))

        for key, value in changes.items():
            setattr(db_agent, key, value)
        set_owned_rows(db_agent, agent_update)

        await db.commit()
        await db.refresh(db_agent)
        return db_agent


@router.delete(
    "/{agent_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_redaktion)],
)
async def delete_agent(
    agent_id: UUID,
    db: AsyncSession = Depends(get_async_session),
):
    """Offers the agent was the contact of stay, without a contact (`Agent.offers` backref, FK `SET NULL`)."""
    async with error_responses(db, f"Deleting agent {agent_id}"):
        db_agent = await get_or_404(db, Agent, agent_id)
        await db.delete(db_agent)
        await db.commit()
    await remove_images(db_agent.image_url)


@router.put("/{agent_id}/image", response_model=AgentOut)
async def upload_image(
    agent_id: UUID,
    file: UploadFile,
    db: AsyncSession = Depends(get_async_session),
    editor: Editor = Depends(get_editor),
):
    """The agent's photo: PNG, JPEG or WebP up to 5 MB; replaces (and deletes) the previous one."""
    async with error_responses(db, f"Uploading the photo of agent {agent_id}"):
        agent = await _get_editable_agent(db, agent_id, editor)
        await replace_image(db, agent, "image_url", file)
        await db.refresh(agent)
        return agent


@router.delete("/{agent_id}/image", status_code=status.HTTP_204_NO_CONTENT)
async def delete_image(
    agent_id: UUID,
    db: AsyncSession = Depends(get_async_session),
    editor: Editor = Depends(get_editor),
):
    async with error_responses(db, f"Deleting the photo of agent {agent_id}"):
        await clear_image(db, await _get_editable_agent(db, agent_id, editor), "image_url")
