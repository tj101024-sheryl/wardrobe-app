from datetime import datetime, timezone

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


def utcnow():
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    username: Mapped[str] = mapped_column(String(100), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    bio: Mapped[str] = mapped_column(Text, default="")
    display_name: Mapped[str] = mapped_column(String(100), default="")
    phone: Mapped[str] = mapped_column(String(30), default="")
    email_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    phone_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    avatar_path: Mapped[str | None] = mapped_column(
        String(500), nullable=True
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    default_outfit_visibility: Mapped[str] = mapped_column(
        String(20), default="public"
    )
    default_makeup_visibility: Mapped[str] = mapped_column(
        String(20), default="public"
    )
    allow_search: Mapped[bool] = mapped_column(Boolean, default=True)
    allow_follow: Mapped[bool] = mapped_column(Boolean, default=True)
    is_guest: Mapped[bool] = mapped_column(Boolean, default=False)
    categories_seeded: Mapped[int] = mapped_column(Integer, default=0)
    notify_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    notify_time: Mapped[str] = mapped_column(String(5), default="08:00")
    content_categories_seeded: Mapped[bool] = mapped_column(
        Boolean, default=False
    )
    content_categories_seeded_v2: Mapped[bool] = mapped_column(
        Boolean, default=False
    )
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    items: Mapped[list["Item"]] = relationship(back_populates="owner", cascade="all, delete-orphan")
    outfits: Mapped[list["Outfit"]] = relationship(back_populates="owner", cascade="all, delete-orphan")


class UserPreference(Base):
    __tablename__ = "user_preferences"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id"), unique=True, index=True
    )
    last_outfit_tab: Mapped[str] = mapped_column(String(20), default="outfit")
    last_subcategory: Mapped[dict] = mapped_column(JSON, default=dict)
    recent_subcategories: Mapped[dict] = mapped_column(JSON, default=dict)
    color_palette: Mapped[list] = mapped_column(JSON, default=list)
    theme_mode: Mapped[str] = mapped_column(String(20), default="system")
    accent_color: Mapped[str] = mapped_column(String(20), default="black")
    notify_likes: Mapped[bool] = mapped_column(Boolean, default=True)
    notify_comments: Mapped[bool] = mapped_column(Boolean, default=True)
    notify_follows: Mapped[bool] = mapped_column(Boolean, default=True)
    quiet_start: Mapped[str] = mapped_column(String(5), default="22:00")
    quiet_end: Mapped[str] = mapped_column(String(5), default="08:00")
    reduce_motion: Mapped[bool] = mapped_column(Boolean, default=False)
    cold_max_c: Mapped[int] = mapped_column(Integer, default=15)
    hot_min_c: Mapped[int] = mapped_column(Integer, default=28)
    weather_city: Mapped[str] = mapped_column(String(100), default="")
    weather_lat: Mapped[float | None] = mapped_column(Float, nullable=True)
    weather_lon: Mapped[float | None] = mapped_column(Float, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=utcnow, onupdate=utcnow
    )


class ThermalProfile(Base):
    __tablename__ = "thermal_profiles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id"), unique=True, index=True
    )
    offset_c: Mapped[float] = mapped_column(Float, default=0)
    preset: Mapped[str] = mapped_column(String(20), default="normal")
    enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    learn_from_history: Mapped[bool] = mapped_column(Boolean, default=True)
    calibration: Mapped[dict] = mapped_column(JSON, default=dict)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=utcnow, onupdate=utcnow
    )


class WeatherSnapshot(Base):
    __tablename__ = "weather_snapshots"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id"), unique=True, index=True
    )
    date: Mapped[str] = mapped_column(String(10), default="")
    lat: Mapped[float] = mapped_column(Float, default=0)
    lon: Mapped[float] = mapped_column(Float, default=0)
    city: Mapped[str] = mapped_column(String(100), default="")
    weather: Mapped[dict] = mapped_column(JSON, default=dict)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=utcnow, onupdate=utcnow
    )


class WearSample(Base):
    __tablename__ = "wear_samples"
    __table_args__ = (
        UniqueConstraint("outfit_id", name="uq_wear_sample_outfit"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    outfit_id: Mapped[int] = mapped_column(
        ForeignKey("outfits.id"), index=True
    )
    date: Mapped[str] = mapped_column(String(10), default="")
    temp_c: Mapped[float] = mapped_column(Float, default=0)
    feels_like_c: Mapped[float] = mapped_column(Float, default=0)
    rain_prob: Mapped[int] = mapped_column(Integer, default=0)
    weather_text: Mapped[str] = mapped_column(String(50), default="")
    warmth_level: Mapped[float] = mapped_column(Float, default=0)
    implied_offset_c: Mapped[float] = mapped_column(Float, default=0)
    item_count: Mapped[int] = mapped_column(Integer, default=0)
    weather: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class BodyProfile(Base):
    __tablename__ = "body_profiles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id"), unique=True, index=True
    )
    height_cm: Mapped[int] = mapped_column(Integer, default=0)
    weight_kg: Mapped[float | None] = mapped_column(Float, nullable=True)
    size_system: Mapped[str] = mapped_column(String(20), default="unisex")
    fit_preference: Mapped[str] = mapped_column(
        String(20), default="regular"
    )
    body_shape: Mapped[str] = mapped_column(String(20), default="")
    body_type: Mapped[str] = mapped_column(String(20), default="")
    audiences: Mapped[list] = mapped_column(JSON, default=list)
    measurements: Mapped[dict] = mapped_column(JSON, default=dict)
    sizes: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=utcnow, onupdate=utcnow
    )


class Item(Base):
    __tablename__ = "items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    name: Mapped[str] = mapped_column(String(255), default="")
    item_type: Mapped[str] = mapped_column(String(20), default="clothes")
    category: Mapped[str] = mapped_column(String(50), default="other")
    color: Mapped[str] = mapped_column(String(50), default="")
    color_family: Mapped[str] = mapped_column(String(20), default="")
    color_hex: Mapped[str] = mapped_column(String(7), default="")
    season: Mapped[str] = mapped_column(String(50), default="")
    occasion: Mapped[str] = mapped_column(String(50), default="")
    weather: Mapped[str] = mapped_column(String(50), default="")
    style: Mapped[str] = mapped_column(String(50), default="")
    expiry: Mapped[str] = mapped_column(String(20), default="")
    opened_on: Mapped[str] = mapped_column(String(10), default="")
    brand: Mapped[str] = mapped_column(String(100), default="")
    size: Mapped[str] = mapped_column(String(50), default="")
    shade: Mapped[str] = mapped_column(String(50), default="")
    price: Mapped[str] = mapped_column(String(50), default="")
    length_cm: Mapped[float | None] = mapped_column(Float, nullable=True)
    efficacy: Mapped[str] = mapped_column(String(200), default="")
    wear_count: Mapped[int] = mapped_column(Integer, default=0)
    last_worn_on: Mapped[str] = mapped_column(String(10), default="")
    tags: Mapped[list] = mapped_column(JSON, default=list)
    image_path: Mapped[str] = mapped_column(String(500))
    cutout_path: Mapped[str | None] = mapped_column(String(500), nullable=True)
    source_url: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    owner: Mapped["User"] = relationship(back_populates="items")


class Category(Base):
    __tablename__ = "categories"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    item_type: Mapped[str] = mapped_column(String(20), index=True)
    key: Mapped[str] = mapped_column(String(50))
    label: Mapped[str] = mapped_column(String(100))
    position: Mapped[int] = mapped_column(Integer, default=0)
    # 三層分類：parent_id 為 NULL＝第二層小分類；有值＝第三層分類
    parent_id: Mapped[int | None] = mapped_column(
        ForeignKey("categories.id"), nullable=True, index=True
    )


class ContentCategory(Base):
    __tablename__ = "content_categories"
    __table_args__ = (
        UniqueConstraint(
            "user_id", "kind", "name", name="uq_content_category"
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    kind: Mapped[str] = mapped_column(String(20), index=True)
    key: Mapped[str] = mapped_column(String(80), default="")
    name: Mapped[str] = mapped_column(String(50))
    is_system: Mapped[bool] = mapped_column(Boolean, default=False)
    position: Mapped[int] = mapped_column(Integer, default=0)


class MakeupRecipe(Base):
    __tablename__ = "makeup_recipes"
    __table_args__ = (
        UniqueConstraint("user_id", "name", name="uq_makeup_recipe_name"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    name: Mapped[str] = mapped_column(String(80), default="")
    cover_path: Mapped[str | None] = mapped_column(String(500), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=utcnow, onupdate=utcnow
    )

    items: Mapped[list["MakeupRecipeItem"]] = relationship(
        back_populates="recipe",
        cascade="all, delete-orphan",
        order_by="MakeupRecipeItem.position",
    )


class MakeupRecipeItem(Base):
    __tablename__ = "makeup_recipe_items"
    __table_args__ = (
        UniqueConstraint("recipe_id", "item_id", name="uq_makeup_recipe_item"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    recipe_id: Mapped[int] = mapped_column(
        ForeignKey("makeup_recipes.id"), index=True
    )
    item_id: Mapped[int] = mapped_column(ForeignKey("items.id"), index=True)
    position: Mapped[int] = mapped_column(Integer, default=0)

    recipe: Mapped["MakeupRecipe"] = relationship(back_populates="items")
    item: Mapped["Item"] = relationship()


class MakeupCrop(Base):
    __tablename__ = "makeup_crops"
    __table_args__ = (
        UniqueConstraint("outfit_id", "part", name="uq_makeup_crop_part"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    outfit_id: Mapped[int] = mapped_column(
        ForeignKey("outfits.id"), index=True
    )
    part: Mapped[str] = mapped_column(String(20), default="")
    x: Mapped[float] = mapped_column(Float, default=0)
    y: Mapped[float] = mapped_column(Float, default=0)
    w: Mapped[float] = mapped_column(Float, default=0)
    h: Mapped[float] = mapped_column(Float, default=0)
    color_family: Mapped[str] = mapped_column(String(20), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    outfit: Mapped["Outfit"] = relationship(back_populates="crops")


class Outfit(Base):
    __tablename__ = "outfits"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    title: Mapped[str] = mapped_column(String(255), default="")
    date: Mapped[str] = mapped_column(String(20), default="")
    notes: Mapped[str] = mapped_column(Text, default="")
    cover_path: Mapped[str | None] = mapped_column(String(500), nullable=True)
    photo_path: Mapped[str | None] = mapped_column(String(500), nullable=True)
    makeup_photo_path: Mapped[str | None] = mapped_column(
        String(500), nullable=True
    )
    canvas_data: Mapped[dict] = mapped_column(JSON, default=dict)
    visibility: Mapped[str] = mapped_column(String(20), default="public")
    makeup_visibility: Mapped[str] = mapped_column(
        String(20), default="public"
    )
    status: Mapped[str] = mapped_column(String(20), default="draft")
    occasion: Mapped[str] = mapped_column(String(50), default="")
    audience: Mapped[str] = mapped_column(String(20), default="unisex")
    content_types: Mapped[list] = mapped_column(JSON, default=list)
    styles: Mapped[list] = mapped_column(JSON, default=list)
    level: Mapped[str] = mapped_column(String(20), default="beginner")
    body_types: Mapped[list] = mapped_column(JSON, default=list)
    makeup_looks: Mapped[list] = mapped_column(JSON, default=list)
    video_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    weather: Mapped[dict] = mapped_column(JSON, default=dict)
    layout_mode: Mapped[str] = mapped_column(String(20), default="list")
    topics: Mapped[list] = mapped_column(JSON, default=list)
    tags: Mapped[list] = mapped_column(JSON, default=list)
    layout_id: Mapped[str] = mapped_column(String(10), default="")
    media: Mapped[list] = mapped_column(JSON, default=list)
    kind: Mapped[str] = mapped_column(String(20), default="post")
    source: Mapped[str] = mapped_column(String(20), default="post")
    season: Mapped[str] = mapped_column(String(20), default="")
    weather_tag: Mapped[str] = mapped_column(String(20), default="")
    # 記錄今天的分類可複選，存分類的固定 key（改名不影響歷史紀錄）
    occasions: Mapped[list] = mapped_column(JSON, default=list)
    seasons: Mapped[list] = mapped_column(JSON, default=list)
    weather_tags: Mapped[list] = mapped_column(JSON, default=list)
    audiences: Mapped[list] = mapped_column(JSON, default=list)
    skin_types: Mapped[list] = mapped_column(JSON, default=list)
    hair_lengths: Mapped[list] = mapped_column(JSON, default=list)
    accessory_kinds: Mapped[list] = mapped_column(JSON, default=list)
    temp_c: Mapped[float | None] = mapped_column(Float, nullable=True)
    weather_confirmed: Mapped[bool] = mapped_column(Boolean, default=False)
    is_hidden: Mapped[bool] = mapped_column(Boolean, default=False)
    post_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    published_at: Mapped[datetime | None] = mapped_column(
        DateTime, nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    owner: Mapped["User"] = relationship(back_populates="outfits")
    items: Mapped[list["OutfitItem"]] = relationship(
        back_populates="outfit", cascade="all, delete-orphan"
    )
    products: Mapped[list["OutfitProduct"]] = relationship(
        back_populates="outfit", cascade="all, delete-orphan"
    )
    crops: Mapped[list["MakeupCrop"]] = relationship(
        back_populates="outfit", cascade="all, delete-orphan"
    )
    likes: Mapped[list["Like"]] = relationship(back_populates="outfit", cascade="all, delete-orphan")
    comments: Mapped[list["Comment"]] = relationship(back_populates="outfit", cascade="all, delete-orphan")


class OutfitItem(Base):
    __tablename__ = "outfit_items"
    __table_args__ = (
        UniqueConstraint("outfit_id", "item_id", name="uq_outfit_item"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    outfit_id: Mapped[int] = mapped_column(
        ForeignKey("outfits.id"), index=True
    )
    item_id: Mapped[int] = mapped_column(ForeignKey("items.id"), index=True)
    role: Mapped[str] = mapped_column(String(20), default="")
    x: Mapped[float] = mapped_column(Float, default=0)
    y: Mapped[float] = mapped_column(Float, default=0)
    scale: Mapped[float] = mapped_column(Float, default=1)
    rotation: Mapped[float] = mapped_column(Float, default=0)
    z_index: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    outfit: Mapped["Outfit"] = relationship(back_populates="items")
    item: Mapped["Item"] = relationship()


class OutfitProduct(Base):
    __tablename__ = "outfit_products"
    __table_args__ = (
        UniqueConstraint("outfit_id", "item_id", name="uq_outfit_product"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    outfit_id: Mapped[int] = mapped_column(
        ForeignKey("outfits.id"), index=True
    )
    item_id: Mapped[int] = mapped_column(ForeignKey("items.id"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    outfit: Mapped["Outfit"] = relationship(back_populates="products")
    item: Mapped["Item"] = relationship()


class InspirationItem(Base):
    __tablename__ = "inspiration_items"
    __table_args__ = (
        UniqueConstraint("user_id", "source_url", name="uq_inspiration_url"),
        UniqueConstraint(
            "user_id", "feed_post_id", name="uq_inspiration_feed"
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    source_type: Mapped[str] = mapped_column(String(20), default="upload")
    source_url: Mapped[str | None] = mapped_column(
        String(1000), nullable=True
    )
    feed_post_id: Mapped[int | None] = mapped_column(
        ForeignKey("outfits.id"), nullable=True, index=True
    )
    creator_name: Mapped[str] = mapped_column(String(100), default="")
    title: Mapped[str] = mapped_column(String(500), default="")
    cover_path: Mapped[str | None] = mapped_column(String(500), nullable=True)
    cover_url: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    content_type: Mapped[str] = mapped_column(
        String(20), default="image_text"
    )
    note: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(20), default="saved")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=utcnow, onupdate=utcnow
    )

    tags: Mapped[list["InspirationItemTag"]] = relationship(
        back_populates="item", cascade="all, delete-orphan"
    )


class InspirationItemTag(Base):
    __tablename__ = "inspiration_item_tags"
    __table_args__ = (
        UniqueConstraint("item_id", "kind", name="uq_inspiration_tag_kind"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    item_id: Mapped[int] = mapped_column(
        ForeignKey("inspiration_items.id"), index=True
    )
    kind: Mapped[str] = mapped_column(String(20), default="outfit")
    subcategory: Mapped[str | None] = mapped_column(
        String(50), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    item: Mapped["InspirationItem"] = relationship(back_populates="tags")


class WearLog(Base):
    __tablename__ = "wear_logs"
    __table_args__ = (
        UniqueConstraint(
            "user_id", "item_id", "worn_on", name="uq_wear_log_day"
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    outfit_id: Mapped[int | None] = mapped_column(
        ForeignKey("outfits.id"), nullable=True, index=True
    )
    item_id: Mapped[int] = mapped_column(ForeignKey("items.id"), index=True)
    worn_on: Mapped[str] = mapped_column(String(10), index=True)
    source: Mapped[str] = mapped_column(String(20), default="outfit")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class Like(Base):
    __tablename__ = "likes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    outfit_id: Mapped[int] = mapped_column(ForeignKey("outfits.id"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    outfit: Mapped["Outfit"] = relationship(back_populates="likes")


class Comment(Base):
    __tablename__ = "comments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    outfit_id: Mapped[int] = mapped_column(ForeignKey("outfits.id"), index=True)
    body: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    outfit: Mapped["Outfit"] = relationship(back_populates="comments")
    user: Mapped["User"] = relationship()


class Follow(Base):
    __tablename__ = "follows"

    follower_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    following_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)


class UserSocialAccount(Base):
    __tablename__ = "user_social_accounts"
    __table_args__ = (
        UniqueConstraint("user_id", "provider", name="uq_user_social"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    provider: Mapped[str] = mapped_column(String(20))
    handle: Mapped[str] = mapped_column(String(100), default="")
    url: Mapped[str] = mapped_column(String(500), default="")
    provider_user_id: Mapped[str | None] = mapped_column(
        String(100), nullable=True
    )
    linked_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class VerificationCode(Base):
    __tablename__ = "verification_codes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    channel: Mapped[str] = mapped_column(String(10), index=True)
    target: Mapped[str] = mapped_column(String(255), default="")
    code_hash: Mapped[str] = mapped_column(String(128))
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    expires_at: Mapped[datetime] = mapped_column(DateTime)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
