from collections import Counter
from types import SimpleNamespace

from app.services.insights import _top, brand_of, color_of, group_of


def _item(**kwargs):
    base = {
        "item_type": "clothes",
        "category": "tee",
        "color": "",
        "color_family": "",
        "color_hex": "",
        "brand": "",
    }
    base.update(kwargs)
    return SimpleNamespace(**base)


def test_group_of_clothes_categories():
    assert group_of(_item(category="tee"))[1] == "上衣"
    assert group_of(_item(category="long-pants"))[1] == "褲子"
    assert group_of(_item(category="long-skirt"))[1] == "裙子"
    assert group_of(_item(category="dress"))[1] == "洋裝"
    assert group_of(_item(category="down-jacket"))[1] == "外套"


def test_group_of_accessories_and_makeup():
    assert group_of(_item(item_type="accessories", category="sneakers"))[1] == "鞋子"
    assert group_of(_item(item_type="accessories", category="backpack"))[1] == "包包"
    assert group_of(_item(item_type="makeup", category="eyeshadow"))[1] == "眼妝"
    assert group_of(_item(item_type="makeup", category="lipstick"))[1] == "唇妝"
    assert group_of(_item(item_type="skincare", category="toner"))[1] == "水乳霜"


def test_group_of_missing_category_is_uncategorized():
    assert group_of(_item(category="")) == ("uncategorized", "未分類")


def test_color_of_uses_family_and_hex():
    family, label, hex_value = color_of(
        _item(color_family="blue", color_hex="#123456")
    )
    assert family == "blue"
    assert label == "藍"
    assert hex_value == "#123456"


def test_color_of_falls_back_to_color_text():
    family, label, _ = color_of(_item(color="奶茶色"))
    assert family == "beige"
    assert label == "米"


def test_brand_of_trims_and_skips_blank():
    assert brand_of(_item(brand="  Nike  ")) == "Nike"
    assert brand_of(_item(brand="   ")) is None
    assert brand_of(_item(brand="")) is None


def test_top_includes_color_hex():
    row = _top(
        Counter({"blue": 3, "red": 1}),
        {"blue": "藍"},
        {"blue": "#5B7FB0"},
    )
    assert row == {
        "key": "blue",
        "label": "藍",
        "count": 3,
        "hex": "#5B7FB0",
    }
