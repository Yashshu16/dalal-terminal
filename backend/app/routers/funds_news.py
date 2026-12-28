from __future__ import annotations

from fastapi import APIRouter, Query, Request

router = APIRouter(prefix="/api", tags=["funds-news"])


@router.get("/mf/search")
def mf_search(request: Request, q: str = Query(default="")) -> dict[str, object]:
    return request.app.state.mf.search(q)


@router.get("/mf/{scheme_code}")
def mf_scheme(scheme_code: int, request: Request) -> dict[str, object]:
    return request.app.state.mf.get_scheme(scheme_code)


@router.get("/news")
def news(
    request: Request,
    source: str = Query(default="All"),
    limit: int = Query(default=30, ge=1, le=60),
) -> dict[str, object]:
    return request.app.state.news.get_news(source_filter=source, limit=limit)
