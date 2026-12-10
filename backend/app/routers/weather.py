from fastapi import APIRouter, HTTPException, Query

from ..schemas import WeatherCityOut, WeatherDayOut, WeatherOut
from ..services.weather import fetch_weather, fetch_weather_day, search_city

router = APIRouter(prefix="/weather", tags=["weather"])


@router.get("", response_model=WeatherOut)
async def get_weather(
    lat: float = Query(..., ge=-90, le=90),
    lon: float = Query(..., ge=-180, le=180),
    city: str | None = None,
):
    return await fetch_weather(lat, lon, city)


@router.get("/day", response_model=WeatherDayOut)
async def get_weather_day(
    date: str = Query(..., min_length=10, max_length=10),
    lat: float = Query(..., ge=-90, le=90),
    lon: float = Query(..., ge=-180, le=180),
    city: str | None = None,
):
    row = await fetch_weather_day(lat, lon, date, city)
    if row is None:
        raise HTTPException(404, "取不到這天的天氣")
    return row


@router.get("/search", response_model=list[WeatherCityOut])
async def search_weather_city(
    q: str = Query(..., min_length=1, max_length=50),
):
    return await search_city(q)
