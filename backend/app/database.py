from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, DeclarativeBase

from .config import DB_PATH

engine = create_engine(
    f"sqlite:///{DB_PATH}",
    connect_args={"check_same_thread": False},
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    from . import models  # noqa: F401

    _backup_before_new_tables()
    Base.metadata.create_all(bind=engine)
    _migrate()


def log_db_snapshot():
    """啟動時印出資料庫狀態，方便確認雲端資料有沒有被清空。"""
    from .models import Item, User

    exists = DB_PATH.exists()
    size = DB_PATH.stat().st_size if exists else 0
    users = -1
    items = -1
    db = SessionLocal()
    try:
        users = db.query(User).count()
        items = db.query(Item).count()
    except Exception as exc:  # 讀不到就只回報錯誤，不讓啟動失敗
        print(f"[startup] DB 讀取失敗：{exc}", flush=True)
    finally:
        db.close()
    print(
        f"[startup] DB={DB_PATH} exists={exists} size={size}B "
        f"users={users} items={items}",
        flush=True,
    )


def _backup_before_new_tables():
    """新增妝容資料表前先備份，避免既有資料受影響。"""
    import shutil
    import sqlite3
    from datetime import datetime

    if not DB_PATH.exists():
        return
    conn = sqlite3.connect(DB_PATH)
    try:
        makeup_exists = conn.execute(
            "SELECT name FROM sqlite_master WHERE type='table' "
            "AND name='makeup_recipes'"
        ).fetchone()
        item_cols = {
            row[1] for row in conn.execute("PRAGMA table_info(items)")
        }
    finally:
        conn.close()
    if makeup_exists and "opened_on" in item_cols:
        return
    backup = DB_PATH.with_name(
        f"{DB_PATH.stem}.backup-{datetime.now():%Y%m%d-%H%M%S}{DB_PATH.suffix}"
    )
    shutil.copy2(DB_PATH, backup)


def _migrate():
    """SQLite 簡易遷移：缺欄位就補上；舊單層使用者重建為三層分類樹。"""
    import json
    import shutil
    import sqlite3
    from datetime import datetime

    from .defaults import DEFAULT_TREE, ITEM_TYPE_OTHER_KEY, OLD_DEFAULT_KEYS
    from .taxonomy import (
        AUDIENCE_IDS,
        BODY_SHAPE_TO_BODY_TYPE,
        GROUP_IDS,
        LEGACY_OCCASION,
        LEGACY_STYLE,
        OCCASION_IDS,
        TAG_TO_OCCASION,
        TOPIC_IDS,
    )

    conn = sqlite3.connect(DB_PATH)
    try:
        cur = conn.cursor()
        cols = {row[1] for row in cur.execute("PRAGMA table_info(items)")}
        if "item_type" not in cols:
            cur.execute(
                "ALTER TABLE items ADD COLUMN item_type VARCHAR(20) DEFAULT 'clothes'"
            )
        if "expiry" not in cols:
            cur.execute(
                "ALTER TABLE items ADD COLUMN expiry VARCHAR(20) DEFAULT ''"
            )
        if "opened_on" not in cols:
            cur.execute(
                "ALTER TABLE items ADD COLUMN opened_on VARCHAR(10) DEFAULT ''"
            )
        if "brand" not in cols:
            cur.execute(
                "ALTER TABLE items ADD COLUMN brand VARCHAR(100) DEFAULT ''"
            )
        if "size" not in cols:
            cur.execute(
                "ALTER TABLE items ADD COLUMN size VARCHAR(50) DEFAULT ''"
            )
        if "shade" not in cols:
            cur.execute(
                "ALTER TABLE items ADD COLUMN shade VARCHAR(50) DEFAULT ''"
            )
        if "price" not in cols:
            cur.execute(
                "ALTER TABLE items ADD COLUMN price VARCHAR(50) DEFAULT ''"
            )
        if "efficacy" not in cols:
            cur.execute(
                "ALTER TABLE items ADD COLUMN efficacy VARCHAR(200) DEFAULT ''"
            )
        if "wear_count" not in cols:
            cur.execute(
                "ALTER TABLE items ADD COLUMN wear_count INTEGER DEFAULT 0"
            )
        if "color_family" not in cols:
            cur.execute(
                "ALTER TABLE items ADD COLUMN color_family VARCHAR(20) DEFAULT ''"
            )
        if "color_hex" not in cols:
            cur.execute(
                "ALTER TABLE items ADD COLUMN color_hex VARCHAR(7) DEFAULT ''"
            )
        if "length_cm" not in cols:
            cur.execute(
                "ALTER TABLE items ADD COLUMN length_cm FLOAT"
            )
        if "last_worn_on" not in cols:
            cur.execute(
                "ALTER TABLE items ADD COLUMN last_worn_on VARCHAR(10) DEFAULT ''"
            )

        ocols = {row[1] for row in cur.execute("PRAGMA table_info(outfits)")}
        needs_detail_migration = "audiences" not in ocols or "skin_types" not in ocols
        if needs_detail_migration:
            conn.commit()
            backup = DB_PATH.with_name(
                f"{DB_PATH.stem}.backup-{datetime.now():%Y%m%d-%H%M%S}{DB_PATH.suffix}"
            )
            try:
                shutil.copy2(DB_PATH, backup)
            except OSError:
                # 備份失敗時不要冒險改資料
                raise
        if "status" not in ocols:
            cur.execute(
                "ALTER TABLE outfits ADD COLUMN status VARCHAR(20) DEFAULT 'draft'"
            )
        if "occasion" not in ocols:
            cur.execute(
                "ALTER TABLE outfits ADD COLUMN occasion VARCHAR(50) DEFAULT ''"
            )
        if "audience" not in ocols:
            cur.execute(
                "ALTER TABLE outfits ADD COLUMN audience VARCHAR(20) DEFAULT 'unisex'"
            )
        cur.execute(
            "UPDATE outfits SET audience='unisex' "
            "WHERE audience IS NULL OR audience=''"
        )
        if "content_types" not in ocols:
            cur.execute(
                "ALTER TABLE outfits ADD COLUMN content_types JSON DEFAULT '[]'"
            )
            cur.execute("UPDATE outfits SET content_types='[]'")
            cur.execute(
                "UPDATE outfits SET content_types="
                "json_insert(content_types,'$[#]','outfit') "
                "WHERE id IN (SELECT DISTINCT outfit_id FROM outfit_items) "
                "OR (photo_path IS NOT NULL AND photo_path != '')"
            )
            cur.execute(
                "UPDATE outfits SET content_types="
                "json_insert(content_types,'$[#]','makeup') "
                "WHERE (makeup_photo_path IS NOT NULL AND makeup_photo_path != '') "
                "OR id IN (SELECT op.outfit_id FROM outfit_products op "
                "JOIN items i ON i.id=op.item_id WHERE i.item_type='makeup')"
            )
            cur.execute(
                "UPDATE outfits SET content_types="
                "json_insert(content_types,'$[#]','skincare') "
                "WHERE id IN (SELECT op.outfit_id FROM outfit_products op "
                "JOIN items i ON i.id=op.item_id WHERE i.item_type='skincare')"
            )
        cur.execute(
            "UPDATE outfits SET content_types=json_array('outfit') "
            "WHERE content_types IS NULL OR content_types='[]'"
        )
        new_outfit_columns = {
            "styles": "JSON DEFAULT '[]'",
            "level": "VARCHAR(20) DEFAULT 'beginner'",
            "body_types": "JSON DEFAULT '[]'",
            "makeup_looks": "JSON DEFAULT '[]'",
            "video_url": "VARCHAR(500)",
        }
        for column, definition in new_outfit_columns.items():
            if column not in ocols:
                cur.execute(
                    f"ALTER TABLE outfits ADD COLUMN {column} {definition}"
                )
        cur.execute(
            "UPDATE outfits SET styles='[]' WHERE styles IS NULL OR styles=''"
        )
        cur.execute(
            "UPDATE outfits SET body_types='[]' "
            "WHERE body_types IS NULL OR body_types=''"
        )
        cur.execute(
            "UPDATE outfits SET makeup_looks='[]' "
            "WHERE makeup_looks IS NULL OR makeup_looks=''"
        )
        cur.execute(
            "UPDATE outfits SET level='beginner' "
            "WHERE level IS NULL OR level=''"
        )
        if "weather" not in ocols:
            cur.execute(
                "ALTER TABLE outfits ADD COLUMN weather JSON DEFAULT '{}'"
            )
        if "layout_mode" not in ocols:
            cur.execute(
                "ALTER TABLE outfits ADD COLUMN layout_mode VARCHAR(20) DEFAULT 'list'"
            )
        if "published_at" not in ocols:
            cur.execute(
                "ALTER TABLE outfits ADD COLUMN published_at DATETIME"
            )
        if "photo_path" not in ocols:
            cur.execute(
                "ALTER TABLE outfits ADD COLUMN photo_path VARCHAR(500)"
            )
        if "makeup_photo_path" not in ocols:
            cur.execute(
                "ALTER TABLE outfits ADD COLUMN makeup_photo_path VARCHAR(500)"
            )
        if "makeup_visibility" not in ocols:
            cur.execute(
                "ALTER TABLE outfits ADD COLUMN makeup_visibility VARCHAR(20) DEFAULT 'public'"
            )
        cur.execute(
            "UPDATE outfits SET makeup_visibility='public' "
            "WHERE makeup_visibility IS NULL OR makeup_visibility=''"
        )
        cur.execute("UPDATE outfits SET weather='{}' WHERE weather IS NULL")

        new_post_columns = {
            "cover_path": "VARCHAR(500)",
            "topics": "JSON DEFAULT '[]'",
            "tags": "JSON DEFAULT '[]'",
            "layout_id": "VARCHAR(10) DEFAULT ''",
            "media": "JSON DEFAULT '[]'",
            "kind": "VARCHAR(20) DEFAULT 'post'",
            "source": "VARCHAR(20) DEFAULT 'post'",
            "season": "VARCHAR(20) DEFAULT ''",
            "weather_tag": "VARCHAR(20) DEFAULT ''",
            "is_hidden": "INTEGER DEFAULT 0",
            "post_id": "INTEGER",
        }
        post_migration = "media" not in ocols
        source_migration = "source" not in ocols
        for column, definition in new_post_columns.items():
            if column not in ocols:
                cur.execute(
                    f"ALTER TABLE outfits ADD COLUMN {column} {definition}"
                )
        cur.execute(
            "UPDATE outfits SET topics='[]' "
            "WHERE topics IS NULL OR topics=''"
        )
        cur.execute(
            "UPDATE outfits SET tags='[]' WHERE tags IS NULL OR tags=''"
        )
        cur.execute(
            "UPDATE outfits SET media='[]' WHERE media IS NULL OR media=''"
        )
        cur.execute(
            "UPDATE outfits SET kind='post' WHERE kind IS NULL OR kind=''"
        )
        cur.execute(
            "UPDATE outfits SET is_hidden=0 WHERE is_hidden IS NULL"
        )
        if source_migration:
            # 這個功能上線前的貼文都來自「記錄今天」，保留在日曆上
            cur.execute("UPDATE outfits SET source='record'")
        cur.execute(
            "UPDATE outfits SET source='post' "
            "WHERE source IS NULL OR source=''"
        )

        # 舊貼文轉換：content_types → topics / tags
        if post_migration:
            for topic in ("outfit", "makeup", "skincare"):
                cur.execute(
                    "UPDATE outfits SET topics=json_insert(topics,'$[#]',?) "
                    "WHERE json_array_length(topics)=0 AND EXISTS ("
                    "SELECT 1 FROM json_each(outfits.content_types) "
                    "WHERE json_each.value=?)",
                    (topic, topic),
                )
            cur.execute(
                "UPDATE outfits SET topics=(SELECT json_group_array(value) FROM ("
                "SELECT value FROM json_each(outfits.topics) LIMIT 2)) "
                "WHERE json_array_length(topics)>2"
            )
            cur.execute(
                "UPDATE outfits SET topics=json_array('outfit') "
                "WHERE json_array_length(topics)=0"
            )
            for tag in ("tutorial", "review", "unboxing", "vlog"):
                cur.execute(
                    "UPDATE outfits SET tags=json_insert(tags,'$[#]',?) "
                    "WHERE json_array_length(tags)=0 AND EXISTS ("
                    "SELECT 1 FROM json_each(outfits.content_types) "
                    "WHERE json_each.value=?)",
                    (tag, tag),
                )

            # photo_path / makeup_photo_path → media（依順序）
            cur.execute(
                "UPDATE outfits SET media=json_array(photo_path) "
                "WHERE json_array_length(media)=0 "
                "AND photo_path IS NOT NULL AND photo_path!=''"
            )
            cur.execute(
                "UPDATE outfits SET media=json_insert(media,'$[#]',makeup_photo_path) "
                "WHERE makeup_photo_path IS NOT NULL AND makeup_photo_path!='' "
                "AND NOT EXISTS (SELECT 1 FROM json_each(outfits.media) "
                "WHERE json_each.value=outfits.makeup_photo_path)"
            )
            for count, layout in (
                (1, "1A"),
                (2, "2A"),
                (3, "3A"),
                (4, "4A"),
                (5, "5A"),
                (6, "6A"),
                (7, "7A"),
                (8, "8A"),
                (9, "9A"),
            ):
                cur.execute(
                    "UPDATE outfits SET layout_id=? "
                    "WHERE (layout_id IS NULL OR layout_id='') "
                    "AND json_array_length(media)=?",
                    (layout, count),
                )
            cur.execute(
                "UPDATE outfits SET cover_path=photo_path "
                "WHERE (cover_path IS NULL OR cover_path='') "
                "AND video_url IS NOT NULL AND video_url!='' "
                "AND photo_path IS NOT NULL AND photo_path!=''"
            )

        ccols = {row[1] for row in cur.execute("PRAGMA table_info(categories)")}
        if "parent_id" not in ccols:
            cur.execute(
                "ALTER TABLE categories ADD COLUMN parent_id INTEGER"
            )

        # 我的分類：固定 key、系統內建天氣鎖定
        ccols = {
            row[1] for row in cur.execute("PRAGMA table_info(content_categories)")
        }
        if ccols:
            if "key" not in ccols:
                cur.execute(
                    "ALTER TABLE content_categories "
                    "ADD COLUMN key VARCHAR(80) DEFAULT ''"
                )
            if "is_system" not in ccols:
                cur.execute(
                    "ALTER TABLE content_categories "
                    "ADD COLUMN is_system INTEGER DEFAULT 0"
                )
            cur.execute(
                "UPDATE content_categories SET key=name "
                "WHERE key IS NULL OR key=''"
            )
            weather_keys = {
                "晴": "weather:clear",
                "陰": "weather:cloudy",
                "雨": "weather:rain",
                "冷": "weather:cold",
                "熱": "weather:hot",
                "風大": "weather:windy",
            }
            for name, key in weather_keys.items():
                cur.execute(
                    "UPDATE content_categories SET key=?, is_system=1 "
                    "WHERE kind='weather' AND name=?",
                    (key, name),
                )
            stable_keys = {
                ("style", "簡約"): "style:minimal",
                ("style", "日系"): "style:japanese",
                ("style", "韓系"): "style:korean",
                ("style", "歐美"): "style:western",
                ("style", "街頭"): "style:street",
                ("style", "個性"): "style:individual",
                ("style", "甜美"): "style:sweet",
                ("style", "運動"): "style:sport",
                ("style", "休閒"): "style:casual",
                ("style", "自然"): "style:natural",
                ("style", "正式"): "style:formal",
                ("occasion", "日常"): "occasion:daily",
                ("occasion", "上班"): "occasion:work",
                ("occasion", "約會"): "occasion:date",
                ("occasion", "旅行"): "occasion:travel",
                ("occasion", "面試"): "occasion:interview",
                ("occasion", "正式"): "occasion:formal",
                ("occasion", "派對"): "occasion:party",
                ("occasion", "運動"): "occasion:sport",
                ("occasion", "居家"): "occasion:home",
                ("occasion", "聚會"): "occasion:gathering",
                ("season", "春"): "season:spring",
                ("season", "夏"): "season:summer",
                ("season", "秋"): "season:autumn",
                ("season", "冬"): "season:winter",
                ("season", "四季"): "season:all",
            }
            rows = cur.execute(
                "SELECT id, kind, key, name FROM content_categories"
            ).fetchall()
            for cat_id, kind, key, name in rows:
                if key and key != name:
                    continue
                replacement = stable_keys.get((kind, name))
                if replacement is None:
                    replacement = f"c_{cat_id}"
                cur.execute(
                    "UPDATE content_categories SET key=? WHERE id=?",
                    (replacement, cat_id),
                )
            cur.execute(
                "CREATE UNIQUE INDEX IF NOT EXISTS uq_content_category_key "
                "ON content_categories(user_id, kind, key)"
            )
            # 舊版預設清單沒有「正式」風格，補給已存在的使用者
            cur.execute(
                "INSERT INTO content_categories "
                "(user_id, kind, key, name, is_system, position) "
                "SELECT u.id, 'style', 'style:formal', '正式', 0, 99 "
                "FROM users u WHERE NOT EXISTS ("
                "SELECT 1 FROM content_categories c WHERE c.user_id=u.id "
                "AND c.kind='style' AND c.name='正式')"
            )

        # 記錄今天的分類改成可複選；舊的單選值搬到陣列
        new_record_columns = {
            "occasions": "JSON DEFAULT '[]'",
            "seasons": "JSON DEFAULT '[]'",
            "weather_tags": "JSON DEFAULT '[]'",
            "temp_c": "FLOAT",
            "weather_confirmed": "INTEGER DEFAULT 0",
        }
        for column, definition in new_record_columns.items():
            if column not in ocols:
                cur.execute(
                    f"ALTER TABLE outfits ADD COLUMN {column} {definition}"
                )
        new_detail_columns = {
            "audiences": "JSON DEFAULT '[]'",
            "skin_types": "JSON DEFAULT '[]'",
            "hair_lengths": "JSON DEFAULT '[]'",
            "accessory_kinds": "JSON DEFAULT '[]'",
        }
        for column, definition in new_detail_columns.items():
            if column not in ocols:
                cur.execute(
                    f"ALTER TABLE outfits ADD COLUMN {column} {definition}"
                )
        cur.execute(
            "UPDATE outfits SET occasions=json_array(occasion) "
            "WHERE json_array_length(occasions)=0 AND occasion IS NOT NULL "
            "AND occasion!=''"
        )
        cur.execute(
            "UPDATE outfits SET seasons=json_array(season) "
            "WHERE json_array_length(seasons)=0 AND season IS NOT NULL "
            "AND season!=''"
        )
        cur.execute(
            "UPDATE outfits SET weather_tags=json_array(weather_tag) "
            "WHERE json_array_length(weather_tags)=0 AND weather_tag IS NOT NULL "
            "AND weather_tag!=''"
        )

        # 舊紀錄存分類名稱；轉成固定 key，之後改名也不會讓歷史紀錄失聯。
        for column, kind in (
            ("styles", "style"),
            ("occasions", "occasion"),
            ("seasons", "season"),
            ("weather_tags", "weather"),
        ):
            cur.execute(
                f"UPDATE outfits SET {column}=("
                "SELECT json_group_array(COALESCE((SELECT c.key "
                "FROM content_categories c WHERE c.user_id=outfits.user_id "
                f"AND c.kind='{kind}' AND c.name=je.value), je.value)) "
                f"FROM json_each(outfits.{column}) je) "
                f"WHERE json_array_length({column})>0"
            )

        ucols = {row[1] for row in cur.execute("PRAGMA table_info(users)")}
        if "categories_seeded" not in ucols:
            cur.execute(
                "ALTER TABLE users ADD COLUMN categories_seeded INTEGER DEFAULT 0"
            )
        if "notify_enabled" not in ucols:
            cur.execute(
                "ALTER TABLE users ADD COLUMN notify_enabled INTEGER DEFAULT 1"
            )
        if "notify_time" not in ucols:
            cur.execute(
                "ALTER TABLE users ADD COLUMN notify_time VARCHAR(5) DEFAULT '08:00'"
            )
        if "content_categories_seeded" not in ucols:
            cur.execute(
                "ALTER TABLE users ADD COLUMN content_categories_seeded INTEGER DEFAULT 0"
            )
        if "content_categories_seeded_v2" not in ucols:
            cur.execute(
                "ALTER TABLE users ADD COLUMN content_categories_seeded_v2 INTEGER DEFAULT 0"
            )
        cur.execute(
            "UPDATE users SET notify_enabled=1 WHERE notify_enabled IS NULL"
        )
        cur.execute(
            "UPDATE users SET notify_time='08:00' "
            "WHERE notify_time IS NULL OR notify_time=''"
        )
        new_user_columns = {
            "display_name": "VARCHAR(100) DEFAULT ''",
            "phone": "VARCHAR(30) DEFAULT ''",
            "email_verified": "BOOLEAN DEFAULT 0",
            "phone_verified": "BOOLEAN DEFAULT 0",
            "avatar_path": "VARCHAR(500)",
            "is_active": "BOOLEAN DEFAULT 1",
            "default_outfit_visibility": "VARCHAR(20) DEFAULT 'public'",
            "default_makeup_visibility": "VARCHAR(20) DEFAULT 'public'",
            "allow_search": "BOOLEAN DEFAULT 1",
            "allow_follow": "BOOLEAN DEFAULT 1",
            "is_guest": "BOOLEAN DEFAULT 0",
        }
        for column, definition in new_user_columns.items():
            if column not in ucols:
                cur.execute(
                    f"ALTER TABLE users ADD COLUMN {column} {definition}"
                )
        cur.execute(
            "UPDATE users SET display_name=username "
            "WHERE display_name IS NULL OR display_name=''"
        )
        cur.execute(
            "UPDATE users SET is_active=1 WHERE is_active IS NULL"
        )
        cur.execute(
            "UPDATE users SET default_outfit_visibility='public' "
            "WHERE default_outfit_visibility IS NULL "
            "OR default_outfit_visibility=''"
        )
        cur.execute(
            "UPDATE users SET default_makeup_visibility='public' "
            "WHERE default_makeup_visibility IS NULL "
            "OR default_makeup_visibility=''"
        )
        cur.execute(
            "UPDATE users SET allow_search=1 WHERE allow_search IS NULL"
        )
        cur.execute(
            "UPDATE users SET allow_follow=1 WHERE allow_follow IS NULL"
        )
        cur.execute(
            "UPDATE users SET is_guest=0 WHERE is_guest IS NULL"
        )

        bcols = {
            row[1] for row in cur.execute("PRAGMA table_info(body_profiles)")
        }
        if bcols:
            if "body_type" not in bcols:
                cur.execute(
                    "ALTER TABLE body_profiles "
                    "ADD COLUMN body_type VARCHAR(20) DEFAULT ''"
                )
            if "audiences" not in bcols:
                cur.execute(
                    "ALTER TABLE body_profiles "
                    "ADD COLUMN audiences JSON DEFAULT '[]'"
                )
            cur.execute(
                "UPDATE body_profiles SET audiences='[]' "
                "WHERE audiences IS NULL"
            )
            for shape, body_type in BODY_SHAPE_TO_BODY_TYPE.items():
                cur.execute(
                    "UPDATE body_profiles SET body_type=? "
                    "WHERE (body_type IS NULL OR body_type='') "
                    "AND body_shape=?",
                    (body_type, shape),
                )

        pcols = {
            row[1]
            for row in cur.execute("PRAGMA table_info(user_preferences)")
        }
        new_pref_columns = {
            "theme_mode": "VARCHAR(20) DEFAULT 'system'",
            "accent_color": "VARCHAR(20) DEFAULT 'black'",
            "notify_likes": "BOOLEAN DEFAULT 1",
            "notify_comments": "BOOLEAN DEFAULT 1",
            "notify_follows": "BOOLEAN DEFAULT 1",
            "quiet_start": "VARCHAR(5) DEFAULT '22:00'",
            "quiet_end": "VARCHAR(5) DEFAULT '08:00'",
            "reduce_motion": "BOOLEAN DEFAULT 0",
            "cold_max_c": "INTEGER DEFAULT 15",
            "hot_min_c": "INTEGER DEFAULT 28",
            "weather_city": "VARCHAR(100) DEFAULT ''",
            "weather_lat": "FLOAT",
            "weather_lon": "FLOAT",
        }
        for column, definition in new_pref_columns.items():
            if column not in pcols:
                cur.execute(
                    f"ALTER TABLE user_preferences "
                    f"ADD COLUMN {column} {definition}"
                )
        cur.execute(
            "UPDATE user_preferences SET theme_mode='system' "
            "WHERE theme_mode IS NULL OR theme_mode=''"
        )
        cur.execute(
            "UPDATE user_preferences SET accent_color='black' "
            "WHERE accent_color IS NULL OR accent_color=''"
        )
        cur.execute(
            "UPDATE user_preferences SET quiet_start='22:00' "
            "WHERE quiet_start IS NULL OR quiet_start=''"
        )
        cur.execute(
            "UPDATE user_preferences SET quiet_end='08:00' "
            "WHERE quiet_end IS NULL OR quiet_end=''"
        )

        pcols = {
            row[1]
            for row in cur.execute("PRAGMA table_info(user_preferences)")
        }
        if "color_palette" not in pcols:
            cur.execute(
                "ALTER TABLE user_preferences "
                "ADD COLUMN color_palette JSON DEFAULT '[]'"
            )
        cur.execute(
            "UPDATE user_preferences SET color_palette='[]' "
            "WHERE color_palette IS NULL"
        )

        cur.execute(
            "CREATE UNIQUE INDEX IF NOT EXISTS uq_likes_user_outfit "
            "ON likes(user_id, outfit_id)"
        )

        tcols = {
            row[1]
            for row in cur.execute("PRAGMA table_info(thermal_profiles)")
        }
        if tcols and "learn_from_history" not in tcols:
            cur.execute(
                "ALTER TABLE thermal_profiles "
                "ADD COLUMN learn_from_history BOOLEAN DEFAULT 1"
            )
            cur.execute(
                "UPDATE thermal_profiles SET learn_from_history=1 "
                "WHERE learn_from_history IS NULL"
            )

        # 舊資料搬移：衣服下的鞋子/包包/配件 → 配件大分類（重複執行無害）
        cur.execute(
            "UPDATE items SET item_type='accessories' "
            "WHERE item_type='clothes' AND category IN ('shoes','bag','accessory')"
        )

        # 舊單層使用者（categories_seeded=1）→ 重建三層預設樹
        users = cur.execute(
            "SELECT id FROM users WHERE categories_seeded=1"
        ).fetchall()
        placeholders = ",".join("?" * len(OLD_DEFAULT_KEYS))
        old_keys = tuple(OLD_DEFAULT_KEYS)
        for (uid,) in users:
            # 保留使用者自訂分類（key 不在舊預設清單內）
            customs = cur.execute(
                f"SELECT item_type, key, label FROM categories "
                f"WHERE user_id=? AND key NOT IN ({placeholders})",
                (uid, *old_keys),
            ).fetchall()
            cur.execute("DELETE FROM categories WHERE user_id=?", (uid,))

            for item_type, entries in DEFAULT_TREE.items():
                for pos, node in enumerate(entries):
                    cur.execute(
                        "INSERT INTO categories "
                        "(user_id, item_type, key, label, position, parent_id) "
                        "VALUES (?,?,?,?,?,NULL)",
                        (uid, item_type, node["key"], node["label"], pos),
                    )
                    parent_id = cur.lastrowid
                    for cpos, (ckey, clabel) in enumerate(node["children"]):
                        cur.execute(
                            "INSERT INTO categories "
                            "(user_id, item_type, key, label, position, parent_id) "
                            "VALUES (?,?,?,?,?,?)",
                            (uid, item_type, ckey, clabel, cpos, parent_id),
                        )

            # 自訂分類接在該大分類第二層尾端
            base_pos = {
                itype: len(entries) for itype, entries in DEFAULT_TREE.items()
            }
            for itype, key, label in customs:
                pos = base_pos.get(itype, 0)
                base_pos[itype] = pos + 1
                cur.execute(
                    "INSERT INTO categories "
                    "(user_id, item_type, key, label, position, parent_id) "
                    "VALUES (?,?,?,?,?,NULL)",
                    (uid, itype, key, label, pos),
                )

            # 物品的舊分類 key 搬到新樹對應節點
            cur.execute(
                "UPDATE items SET category='mascara' "
                "WHERE user_id=? AND category='lash'",
                (uid,),
            )
            for itype, ckey in ITEM_TYPE_OTHER_KEY.items():
                cur.execute(
                    "UPDATE items SET category=? "
                    "WHERE user_id=? AND item_type=? AND category='other'",
                    (ckey, uid, itype),
                )
            cur.execute(
                "UPDATE items SET category='clothes-other' "
                "WHERE user_id=? AND category='other'",
                (uid,),
            )
            cur.execute(
                "UPDATE users SET categories_seeded=2 WHERE id=?", (uid,)
            )

        # 所有使用者（含已完成遷移者）的舊分類 key → 新三層樹節點
        cur.execute(
            "UPDATE items SET category='mascara' WHERE category='lash'"
        )
        for itype, ckey in ITEM_TYPE_OTHER_KEY.items():
            cur.execute(
                "UPDATE items SET category=? WHERE item_type=? AND category='other'",
                (ckey, itype),
            )
        cur.execute(
            "UPDATE items SET category='clothes-other' "
            "WHERE category='other' AND item_type NOT IN (?,?,?,?)",
            ("clothes", "accessories", "makeup", "skincare"),
        )

        # 貼文細節：舊 id／中文名稱轉成新的穩定 id，並把舊標籤移到場合。
        def load_list(raw) -> list[str]:
            if raw is None or raw == "":
                return []
            try:
                value = json.loads(raw)
            except (TypeError, ValueError):
                return []
            return [str(item) for item in value] if isinstance(value, list) else []

        def clean(values, allowed, limit=None) -> list[str]:
            result: list[str] = []
            for item in values:
                key = str(item).strip()
                if key in allowed and key not in result:
                    result.append(key)
            return result[:limit] if limit else result

        rows = cur.execute(
            "SELECT id, topics, tags, content_types, styles, occasion, "
            "occasions, audience, audiences, level, body_types, skin_types, "
            "hair_lengths, accessory_kinds FROM outfits"
        ).fetchall()
        for (
            outfit_id,
            raw_topics,
            raw_tags,
            raw_content,
            raw_styles,
            legacy_occasion,
            raw_occasions,
            legacy_audience,
            raw_audiences,
            legacy_level,
            raw_body,
            raw_skin,
            raw_hair,
            raw_kind,
        ) in rows:
            topics = clean(load_list(raw_topics), TOPIC_IDS, 2)
            content = load_list(raw_content)
            if not topics:
                topics = [item for item in content if item in TOPIC_IDS][:2]
            tags = clean(load_list(raw_tags), GROUP_IDS["tag"])
            tags = [tag for tag in tags if tag not in TAG_TO_OCCASION]
            tags = clean(tags + [item for item in content if item in GROUP_IDS["tag"]], GROUP_IDS["tag"])
            tags = [tag for tag in tags if tag not in TAG_TO_OCCASION]

            occasions = [
                LEGACY_OCCASION.get(str(item).strip(), str(item).strip())
                for item in load_list(raw_occasions)
            ]
            if legacy_occasion:
                occasions.append(
                    LEGACY_OCCASION.get(
                        str(legacy_occasion).strip(), str(legacy_occasion).strip()
                    )
                )
            occasions += [TAG_TO_OCCASION[tag] for tag in load_list(raw_tags) if tag in TAG_TO_OCCASION]
            occasions = clean(occasions, OCCASION_IDS)

            styles = clean(
                [
                    LEGACY_STYLE.get(str(item).strip(), str(item).strip())
                    for item in load_list(raw_styles)
                ],
                GROUP_IDS["style"],
            )
            audiences = clean(
                [str(item).strip() for item in load_list(raw_audiences)]
                + ([str(legacy_audience).strip()] if legacy_audience else []),
                AUDIENCE_IDS,
            )

            cur.execute(
                "UPDATE outfits SET topics=?, tags=?, content_types=?, "
                "styles=?, occasion=?, occasions=?, audience=?, audiences=?, "
                "level=?, body_types=?, skin_types=?, hair_lengths=?, "
                "accessory_kinds=? WHERE id=?",
                (
                    json.dumps(topics, ensure_ascii=False),
                    json.dumps(tags, ensure_ascii=False),
                    json.dumps(
                        list(dict.fromkeys(topics + tags)), ensure_ascii=False
                    ),
                    json.dumps(styles, ensure_ascii=False),
                    occasions[0] if occasions else "",
                    json.dumps(occasions, ensure_ascii=False),
                    audiences[0] if audiences else "unisex",
                    json.dumps(audiences, ensure_ascii=False),
                    legacy_level if legacy_level in {"beginner", "advanced"} else "beginner",
                    json.dumps(
                        clean(load_list(raw_body), GROUP_IDS["body"]),
                        ensure_ascii=False,
                    ),
                    json.dumps(
                        clean(load_list(raw_skin), GROUP_IDS["skin"]),
                        ensure_ascii=False,
                    ),
                    json.dumps(
                        clean(load_list(raw_hair), GROUP_IDS["hair_length"]),
                        ensure_ascii=False,
                    ),
                    json.dumps(
                        clean(
                            load_list(raw_kind),
                            GROUP_IDS["accessory_kind"],
                        ),
                        ensure_ascii=False,
                    ),
                    outfit_id,
                ),
            )

        # 顏色文字 → 色系（只補空的，不覆蓋使用者後來的設定）
        cur.execute(
            "UPDATE items SET color_family = CASE "
            "WHEN color LIKE '%米%' OR color LIKE '%卡其%' OR color LIKE '%杏%' "
            "  OR color LIKE '%奶茶%' OR lower(color) LIKE '%beige%' THEN 'beige' "
            "WHEN color LIKE '%咖啡%' OR color LIKE '%棕%' "
            "  OR lower(color) LIKE '%brown%' THEN 'brown' "
            "WHEN color LIKE '%粉%' OR lower(color) LIKE '%pink%' THEN 'pink' "
            "WHEN color LIKE '%紅%' OR lower(color) LIKE '%red%' THEN 'red' "
            "WHEN color LIKE '%橘%' OR color LIKE '%橙%' "
            "  OR lower(color) LIKE '%orange%' THEN 'orange' "
            "WHEN color LIKE '%黃%' OR lower(color) LIKE '%yellow%' THEN 'yellow' "
            "WHEN color LIKE '%綠%' OR lower(color) LIKE '%green%' THEN 'green' "
            "WHEN color LIKE '%牛仔%' OR color LIKE '%藍%' "
            "  OR lower(color) LIKE '%blue%' THEN 'blue' "
            "WHEN color LIKE '%紫%' OR lower(color) LIKE '%purple%' THEN 'purple' "
            "WHEN color LIKE '%金%' OR color LIKE '%銀%' "
            "  OR lower(color) LIKE '%metal%' THEN 'metal' "
            "WHEN color LIKE '%灰%' OR lower(color) LIKE '%gray%' "
            "  OR lower(color) LIKE '%grey%' THEN 'gray' "
            "WHEN color LIKE '%白%' OR lower(color) LIKE '%white%' THEN 'white' "
            "WHEN color LIKE '%黑%' OR lower(color) LIKE '%black%' THEN 'black' "
            "ELSE '' END "
            "WHERE (color_family IS NULL OR color_family='') "
            "AND color IS NOT NULL AND color != ''"
        )
        conn.commit()
    finally:
        conn.close()


def seed_user_categories(db, user):
    """使用者首次取得分類時，灌入三層預設樹。"""
    from .defaults import DEFAULT_TREE
    from .models import Category

    if user.categories_seeded >= 2:
        return
    if user.categories_seeded == 1:
        # 理論上 _migrate 已重建；保險起見清掉重灌
        db.query(Category).filter(Category.user_id == user.id).delete()

    for item_type, entries in DEFAULT_TREE.items():
        for pos, node in enumerate(entries):
            cat = Category(
                user_id=user.id,
                item_type=item_type,
                key=node["key"],
                label=node["label"],
                position=pos,
                parent_id=None,
            )
            db.add(cat)
            db.flush()
            for cpos, (ckey, clabel) in enumerate(node["children"]):
                db.add(
                    Category(
                        user_id=user.id,
                        item_type=item_type,
                        key=ckey,
                        label=clabel,
                        position=cpos,
                        parent_id=cat.id,
                    )
                )
    user.categories_seeded = 2
    db.commit()
