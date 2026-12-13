"""一次性：建立報告用示範資料（文字 + 純色佔位圖片）。

不會被啟動流程或 seed 呼叫，只是一支手動執行的工具。

用法：
    python seed_report_demo.py <你的 Email>
或
    DEMO_EMAIL=you@example.com python seed_report_demo.py
"""

import os
import sys
import uuid
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path.cwd()))

from PIL import Image, ImageDraw, ImageFont

from app.config import UPLOAD_DIR
from app.database import SessionLocal, seed_user_categories
from app.models import (
    InspirationItem,
    InspirationItemTag,
    Item,
    MakeupRecipe,
    MakeupRecipeItem,
    Outfit,
    OutfitItem,
    User,
    WearLog,
)
from app.services import data_transfer

EMAIL = (os.getenv("DEMO_EMAIL") or (sys.argv[1] if len(sys.argv) > 1 else "")).strip()
if not EMAIL:
    raise SystemExit("請提供 Email：python seed_report_demo.py you@example.com")
FONT = r"C:\Windows\Fonts\msjh.ttc"

FAMILY_BG = {
    "white": (245, 244, 241),
    "black": (58, 58, 62),
    "gray": (206, 208, 212),
    "beige": (228, 217, 200),
    "brown": (176, 143, 112),
    "blue": (150, 175, 205),
    "pink": (232, 200, 205),
    "red": (200, 120, 120),
}

ITEMS = [
    ("白色棉T", "clothes", "tee", "UNIQLO", "白", "white", "四季", "daily", ["basic", "casual"]),
    ("黑色帽T", "clothes", "hoodie", "NET", "黑", "black", "秋冬", "daily", ["casual"]),
    ("米色針織外套", "clothes", "light-outer", "GU", "米", "beige", "秋冬", "work", ["minimal"]),
    ("深藍直筒牛仔褲", "clothes", "long-pants", "LEVI'S", "深藍", "blue", "四季", "daily", ["casual"]),
    ("黑色西裝褲", "clothes", "long-pants", "ZARA", "黑", "black", "四季", "work", ["minimal"]),
    ("灰色棉質長裙", "clothes", "long-skirt", "UNIQLO", "灰", "gray", "四季", "daily", ["casual"]),
    ("卡其短裙", "clothes", "mini-skirt", "GU", "卡其", "beige", "春夏", "date", ["sweet"]),
    ("碎花洋裝", "clothes", "dress", "GRL", "白", "white", "春夏", "date", ["sweet"]),
    ("米色風衣", "clothes", "windbreaker", "MUJI", "米", "beige", "春秋", "work", ["minimal"]),
    ("駝色大衣", "clothes", "outerwear", "ZARA", "駝", "brown", "秋冬", "formal", ["minimal"]),
    ("白色運動鞋", "accessories", "sneakers", "NIKE", "白", "white", "四季", "daily", ["sport"]),
    ("黑色手提包", "accessories", "handbag", "CHARLES & KEITH", "黑", "black", "四季", "work", ["minimal"]),
    ("保濕粉底液", "makeup", "foundation", "ESTEE LAUDER", "自然", "beige", "", "daily", []),
    ("玫瑰眼影盤", "makeup", "eyeshadow", "NARS", "粉", "pink", "", "date", []),
    ("保濕精華", "skincare", "serum", "LANCOME", "白", "white", "", "daily", []),
]

OUTFITS = [
    (12, "通勤簡約", [0, 4, 11], "work", ["minimal"], "西裝褲配白T，外搭針織外套。", []),
    (11, "約會碎花", [7, 10], "date", ["sweet"], "碎花洋裝配白鞋。", ["natural"]),
    (10, "假日休閒", [1, 5, 10], "daily", ["casual"], "帽T配長裙，輕鬆出門。", []),
    (9, "正式場合", [9, 4, 11], "formal", ["minimal"], "駝色大衣配西裝褲。", ["refined"]),
    (8, "上班日", [0, 3, 11], "work", ["casual"], "牛仔褲＋白T。", []),
    (7, "微正式", [2, 4, 11], "work", ["minimal"], "針織外套＋西裝褲。", ["refined"]),
    (6, "週末外出", [1, 3, 10], "daily", ["street"], "帽T＋牛仔褲。", []),
    (5, "風衣日", [8, 0, 4], "work", ["minimal"], "風衣＋白T＋西裝褲。", []),
    (4, "小約會", [6, 0, 10], "date", ["sweet"], "短裙＋白T。", ["natural"]),
    (3, "輕鬆上課", [0, 5, 10], "daily", ["casual"], "長裙＋白T。", []),
    (2, "正式外出", [9, 5, 11], "formal", ["minimal"], "大衣＋長裙。", ["refined"]),
    (1, "日常通勤", [2, 3, 11], "work", ["casual"], "針織外套＋牛仔褲。", []),
]

POSTS = [
    ("冬日通勤三套", "這週的三套上班穿搭，最常穿的是米色針織外套。", 8),
    ("約會穿搭紀錄", "碎花洋裝配白鞋，簡單但好看。", 11),
]

INSPIRATION = [
    ("xhs", "秋冬米色系穿搭", "米色＋白色的搭配，適合通勤。", "beige"),
    ("instagram", "簡約首飾靈感", "細緻的金屬飾品可以讓基本款變得精緻。", "gray"),
    ("threads", "小包推薦", "外出只帶手機錢包，小包就很夠用。", "black"),
]


def card(name: str, family: str, label: str = "") -> str:
    bg = FAMILY_BG.get(family, (230, 230, 230))
    image = Image.new("RGB", (600, 800), bg)
    draw = ImageDraw.Draw(image)
    dark = sum(bg) / 3 < 120
    color = (245, 245, 245) if dark else (40, 40, 40)
    try:
        font = ImageFont.truetype(FONT, 40)
        small = ImageFont.truetype(FONT, 24)
    except OSError:
        font = small = ImageFont.load_default()
    text = name[:10]
    width = draw.textlength(text, font=font)
    draw.text(((600 - width) / 2, 350), text, font=font, fill=color)
    if label:
        lw = draw.textlength(label, font=small)
        draw.text(((600 - lw) / 2, 430), label, font=small, fill=color)
    filename = f"demo_{uuid.uuid4().hex[:10]}.png"
    image.save(UPLOAD_DIR / filename, "PNG")
    return filename


def main() -> None:
    db = SessionLocal()
    user = db.query(User).filter(User.email == EMAIL).first()
    if user is None:
        raise SystemExit("找不到帳號")

    seed_user_categories(db, user)

    # --- 單品
    items: list[Item] = []
    for name, item_type, category, brand, color, family, season, occasion, tags in ITEMS:
        image_path = card(name, family)
        item = Item(
            user_id=user.id,
            name=name,
            item_type=item_type,
            category=category,
            brand=brand,
            color=color,
            color_family=family,
            season=season,
            occasion=occasion,
            tags=tags,
            image_path=image_path,
            cutout_path=None,
            wear_count=0,
        )
        db.add(item)
        items.append(item)
    db.flush()
    print(f"items: {len(items)}")

    # --- 穿搭紀錄
    today = date.today()
    outfits: list[Outfit] = []
    for days_ago, title, picks, occasion, styles, notes, looks in OUTFITS:
        day = today - timedelta(days=days_ago)
        outfit = Outfit(
            user_id=user.id,
            title=title,
            date=day.isoformat(),
            notes=notes,
            occasion=occasion,
            occasions=[occasion],
            styles=styles,
            audience="unisex",
            audiences=["unisex"],
            visibility="public",
            makeup_visibility="public",
            makeup_looks=looks,
            status="worn",
            kind="record",
            source="record",
            layout_mode="list",
            weather={"temp_c": 20, "text": "多雲"},
        )
        db.add(outfit)
        db.flush()
        for index in picks:
            item = items[index]
            db.add(OutfitItem(outfit_id=outfit.id, item_id=item.id, z_index=index))
            db.add(
                WearLog(
                    user_id=user.id,
                    outfit_id=outfit.id,
                    item_id=item.id,
                    worn_on=day.isoformat(),
                    source="outfit",
                )
            )
            item.wear_count = (item.wear_count or 0) + 1
            if not item.last_worn_on or item.last_worn_on < day.isoformat():
                item.last_worn_on = day.isoformat()
        outfits.append(outfit)
    db.flush()
    print(f"outfits: {len(outfits)}")

    # --- 貼文
    for title, notes, days_ago in POSTS:
        day = today - timedelta(days=days_ago)
        cover = card(title, "beige")
        post = Outfit(
            user_id=user.id,
            title=title,
            date=day.isoformat(),
            notes=notes,
            visibility="public",
            status="worn",
            kind="post",
            source="record",
            cover_path=cover,
            media=[],
            topics=["穿搭", "日常"],
            tags=["穿搭"],
        )
        db.add(post)
    print(f"posts: {len(POSTS)}")

    # --- 妝容配方
    recipe = MakeupRecipe(
        user_id=user.id, name="日常通勤妝", cover_path=card("日常通勤妝", "pink")
    )
    db.add(recipe)
    db.flush()
    for position, index in enumerate((12, 13)):
        db.add(
            MakeupRecipeItem(
                recipe_id=recipe.id, item_id=items[index].id, position=position
            )
        )
    print("makeup recipes: 1")

    # --- 靈感庫
    inspiration_subs = ["commute", "item", "other"]
    for index, (source_type, title, note, family) in enumerate(INSPIRATION):
        row = InspirationItem(
            user_id=user.id,
            source_type=source_type,
            title=title,
            note=note,
            cover_path=card(title[:10], family),
            content_type="image_text",
            status="saved",
        )
        db.add(row)
        db.flush()
        db.add(
            InspirationItemTag(
                item_id=row.id,
                kind="outfit",
                subcategory=inspiration_subs[index % len(inspiration_subs)],
            )
        )
    print(f"inspiration: {len(INSPIRATION)}")

    db.commit()

    # --- 匯出備份
    blob = data_transfer.export_zip(db, user)
    out_dir = Path.home() / "Downloads"
    out_dir.mkdir(parents=True, exist_ok=True)
    out_file = out_dir / f"ootd-box-demo-{today.isoformat()}.zip"
    out_file.write_bytes(blob)
    print(f"\nbackup -> {out_file}  ({len(blob)} bytes)")

    # --- 驗證
    print("\n--- 驗證 ---")
    print("items      =", db.query(Item).filter(Item.user_id == user.id).count())
    print("outfits    =", db.query(Outfit).filter(Outfit.user_id == user.id).count())
    print("wear logs  =", db.query(WearLog).filter(WearLog.user_id == user.id).count())
    print("recipes    =", db.query(MakeupRecipe).filter(MakeupRecipe.user_id == user.id).count())
    print("inspiration=", db.query(InspirationItem).filter(InspirationItem.user_id == user.id).count())
    db.close()


if __name__ == "__main__":
    main()
