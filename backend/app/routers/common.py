"""What the entity routers share: list paging, lookup by id and error responses."""
import logging
from contextlib import asynccontextmanager
from typing import Annotated, TypeVar
from uuid import UUID

from fastapi import HTTPException, Query
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from ..institutions import Base

logger = logging.getLogger(__name__)

# The frontend's `requestAll` asks for pages of this size
MAX_PAGE_SIZE = 500

Skip = Annotated[int, Query(ge=0, le=2**31 - 1)]
Limit = Annotated[int, Query(ge=1, le=MAX_PAGE_SIZE)]

Row = TypeVar("Row", bound=Base)


async def get_or_404(db: AsyncSession, model: type[Row], row_id: UUID) -> Row:
    row = (await db.execute(select(model).where(model.id == row_id))).scalar_one_or_none()
    if row is None:
        raise HTTPException(status_code=404, detail=f"{model.__name__} not found")
    return row


@asynccontextmanager
async def error_responses(db: AsyncSession, action: str):
    """Roll back and answer 400 for a constraint violation, 500 for any other error.

    The response carries a fixed text; the details, which can contain SQL and
    parameters, only go to the log. `HTTPException`s pass unchanged.
    """
    try:
        yield
    except HTTPException:
        raise
    except IntegrityError as exc:
        await db.rollback()
        logger.warning("%s violated a constraint: %s", action, exc)
        raise HTTPException(status_code=400, detail="Constraint violation")
    except Exception:
        await db.rollback()
        logger.exception("%s failed", action)
        raise HTTPException(status_code=500, detail="Internal server error")
