# Router for the natural-language search (mocked keyword scorer for now, see app/search.py)
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from ..database import get_async_session
from ..models import SearchRequest, SearchResponse, SearchResult
from ..search import search
from .common import error_responses

router = APIRouter()


@router.post("/", response_model=SearchResponse)
async def search_catalogue(
    request: SearchRequest,
    db: AsyncSession = Depends(get_async_session),
):
    """Offers for a free-text query, best first. Public."""
    async with error_responses(db, "Searching"):
        hits = await search(request.query, db)
        return SearchResponse(results=[SearchResult(**hit.__dict__) for hit in hits])
