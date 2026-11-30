from types import SimpleNamespace

from app.services.thermal import (
    apply_thermal,
    base_temp,
    combined_offset,
    effective_temp,
    expected_warmth,
    implied_offset,
    outfit_warmth,
)


def _weather(temp=19, feels=17):
    return {
        "current": {
            "temp_c": temp,
            "feels_like_c": feels,
            "rain_prob": 0,
        }
    }


def _item(category, season="", weather=""):
    return SimpleNamespace(
        item_type="clothes", category=category, season=season, weather=weather
    )


def test_apply_thermal_cold_sensitive():
    result = apply_thermal(_weather(), -3)
    assert result["current"]["thermal_base_c"] == 17
    assert result["current"]["thermal_offset_c"] == -3
    assert result["current"]["effective_temp_c"] == 14


def test_apply_thermal_disabled_keeps_base():
    result = apply_thermal(_weather(), -3, enabled=False)
    assert result["current"]["thermal_offset_c"] == 0
    assert result["current"]["effective_temp_c"] == 17


def test_apply_thermal_does_not_mutate_input():
    weather = _weather()
    apply_thermal(weather, 4)
    assert "effective_temp_c" not in weather["current"]


def test_effective_temp_prefers_effective_value():
    assert effective_temp(_weather()) == 17
    assert base_temp(_weather()) == 17
    weather = apply_thermal(_weather(), 2)
    assert effective_temp(weather) == 19


def test_outfit_warmth_summer_vs_winter():
    summer = outfit_warmth([_item("tee"), _item("shorts"), _item("sandals")])
    winter = outfit_warmth(
        [
            _item("tee"),
            _item("long-pants"),
            _item("hoodie"),
            _item("down-jacket", season="冬", weather="冷"),
        ]
    )
    assert summer is not None and winter is not None
    assert summer < winter
    assert summer >= 1 and winter <= 5


def test_outfit_warmth_without_clothes():
    assert outfit_warmth([]) is None


def test_implied_offset_sign():
    # 19 度穿厚外套，系統會判斷這個人偏怕冷（負偏移）。
    assert implied_offset(19, 4.5) < 0
    # 19 度只穿短袖短褲，系統會判斷這個人偏怕熱（正偏移）。
    assert implied_offset(19, 1.0) > 0


def test_expected_warmth_decreases_with_heat():
    assert expected_warmth(30) < expected_warmth(20)
    assert expected_warmth(20) < expected_warmth(5)


def test_combined_offset_requires_enough_samples():
    assert combined_offset(-3, -2, True, 1) == -3
    assert combined_offset(-3, -2, True, 3) == -2.4
    assert combined_offset(0, -2.4, True, 3) == -2.4
