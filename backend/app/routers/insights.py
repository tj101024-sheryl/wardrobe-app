from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from ..auth import get_current_user
from ..database import get_db
from ..models import User
from ..schemas import InsightItemOut, InsightsOut
from ..services.insights import build_insights
from .items import item_to_out

router = APIRouter(prefix="/insights", tags=["insights"])


def _parse_day(value: str, field: str) -> date:
    try:
        return date.fromisoformat(value)
    except (TypeError, ValueError):
        raise HTTPException(400, f"{field} 日期格式應為 YYYY-MM-DD")


def _label(start: date, end: date) -> str:
    if start.month == 1 and start.day == 1 and end.month == 12 and end.day == 31:
        return f"{start.year} 年度"
    if (
        start.year == end.year
        and start.month == end.month
        and start.day == 1
        and end.day >= 28
    ):
        return f"{start.year} {start.month} 月"
    quarter_start = {1: 1, 4: 4, 7: 7, 10: 10}
    if start.month in quarter_start and start.day == 1 and start.month == end.month - 2:
        if end.day >= 28:
            quarter = (start.month - 1) // 3 + 1
            return f"{start.year} Q{quarter}"
    seasons = {
        (3, 1): ((5, 31), "春季"),
        (6, 1): ((8, 31), "夏季"),
        (9, 1): ((11, 30), "秋季"),
    }
    key = (start.month, start.day)
    if key in seasons:
        end_key, name = seasons[key]
        if (end.month, end.day) == end_key:
            return f"{start.year} {name}"
    if start.month == 12 and start.day == 1 and end.month == 2:
        return f"{start.year}–{end.year} 冬季"
    return f"{start.isoformat()} – {end.isoformat()}"


@router.get("", response_model=InsightsOut)
def get_insights(
    from_date: str = Query(..., alias="from"),
    to_date: str = Query(..., alias="to"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    start = _parse_day(from_date, "from")
    end = _parse_day(to_date, "to")
    if end < start:
        raise HTTPException(400, "結束日期不可早於開始日期")
    if (end - start).days > 366 * 5:
        raise HTTPException(400, "統計區間最長為 5 年")

    data = build_insights(db, user, start, end)
    overview = dict(data["overview"])
    if overview.get("top_item"):
        top = dict(overview["top_item"])
        top["item"] = item_to_out(top["item"])
        overview["top_item"] = top

    top_items = [
        InsightItemOut(
            item=item_to_out(row["item"]),
            count=row["count"],
            last_worn_on=row.get("last_worn_on", ""),
        )
        for row in data["top_items"]
    ]
    never_worn = [item_to_out(item) for item in data["never_worn"]]

    makeup = dict(data["makeup"])
    makeup["top_products"] = [
        InsightItemOut(
            item=item_to_out(row["item"]),
            count=row["count"],
        )
        for row in makeup.get("top_products", [])
    ]

    return InsightsOut(
        period={
            "label": _label(start, end),
            "start": start.isoformat(),
            "end": end.isoformat(),
        },
        overview=overview,
        unfilled_brand_count=data["unfilled_brand_count"],
        added=data["added"],
        worn=data["worn"],
        top_items=top_items,
        never_worn=never_worn,
        never_worn_total=data["never_worn_total"],
        makeup=makeup,
        timeline=data["timeline"],
    )
