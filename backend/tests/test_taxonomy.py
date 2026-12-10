from app.taxonomy import (
    GROUP_FIELD,
    GROUP_IDS,
    LEGACY_OCCASION,
    LEGACY_STYLE,
    TAG_TO_OCCASION,
    TOPIC_GROUPS,
    clean_ids,
)


def test_clean_ids_keeps_order_and_removes_duplicates():
    assert clean_ids(["minimal", "casual", "minimal", "nope"], GROUP_IDS["style"]) == [
        "minimal",
        "casual",
    ]


def test_clean_ids_limit():
    assert clean_ids(
        ["minimal", "casual", "street"], GROUP_IDS["style"], limit=2
    ) == ["minimal", "casual"]


def test_group_fields_cover_all_detail_groups():
    assert set(GROUP_FIELD) == set(GROUP_IDS)
    assert len(set(GROUP_FIELD.values())) == len(GROUP_FIELD)


def test_topic_groups_reference_valid_groups():
    for groups in TOPIC_GROUPS.values():
        for group in groups:
            assert group in GROUP_IDS


def test_legacy_mappings_point_to_new_ids():
    for value in LEGACY_STYLE.values():
        assert value in GROUP_IDS["style"]
    for value in LEGACY_OCCASION.values():
        assert value in GROUP_IDS["occasion"]
    for value in TAG_TO_OCCASION.values():
        assert value in GROUP_IDS["occasion"]
