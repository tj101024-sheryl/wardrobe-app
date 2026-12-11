from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class RegisterIn(BaseModel):
    email: EmailStr
    username: str = Field(min_length=2, max_length=50)
    password: str = Field(min_length=6, max_length=128)


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    username: str
    display_name: str = ""
    bio: str
    phone: str = ""
    email_verified: bool = False
    phone_verified: bool = False
    avatar_url: str | None = None
    is_active: bool = True
    is_guest: bool = False
    default_outfit_visibility: str = "public"
    default_makeup_visibility: str = "public"
    allow_search: bool = True
    allow_follow: bool = True
    notify_enabled: bool = True
    notify_time: str = "08:00"
    created_at: datetime


class UserBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    display_name: str = ""
    avatar_url: str | None = None


class NotificationSettingsIn(BaseModel):
    enabled: bool | None = None
    time: str | None = None


class NotificationSettingsOut(BaseModel):
    enabled: bool
    time: str


class ProfileUpdate(BaseModel):
    username: str | None = Field(default=None, min_length=2, max_length=50)
    display_name: str | None = Field(default=None, max_length=100)
    bio: str | None = Field(default=None, max_length=500)
    email: EmailStr | None = None
    phone: str | None = Field(default=None, max_length=30)
    default_outfit_visibility: str | None = None
    default_makeup_visibility: str | None = None
    allow_search: bool | None = None
    allow_follow: bool | None = None


class PasswordChangeIn(BaseModel):
    current_password: str
    new_password: str = Field(min_length=6, max_length=128)


class VerificationRequestOut(BaseModel):
    ok: bool
    channel: str
    target: str
    expires_in: int = 600
    dev_code: str | None = None


class VerificationConfirmIn(BaseModel):
    code: str = Field(min_length=4, max_length=8)


class SocialLinkIn(BaseModel):
    handle: str = Field(default="", max_length=100)
    url: str = Field(default="", max_length=500)


class SocialLinkOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    provider: str
    handle: str = ""
    url: str = ""
    linked_at: datetime


class PreferencesOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    last_outfit_tab: str = "outfit"
    last_subcategory: dict = Field(default_factory=dict)
    recent_subcategories: dict = Field(default_factory=dict)
    color_palette: list[dict] = Field(default_factory=list)
    theme_mode: str = "system"
    accent_color: str = "black"
    notify_likes: bool = True
    notify_comments: bool = True
    notify_follows: bool = True
    quiet_start: str = "22:00"
    quiet_end: str = "08:00"
    reduce_motion: bool = False
    cold_max_c: int = 15
    hot_min_c: int = 28
    weather_city: str = ""
    weather_lat: float | None = None
    weather_lon: float | None = None


class PreferencesUpdate(BaseModel):
    last_outfit_tab: str | None = None
    last_subcategory: dict | None = None
    recent_subcategories: dict | None = None
    color_palette: list[dict] | None = None
    theme_mode: str | None = None
    accent_color: str | None = None
    notify_likes: bool | None = None
    notify_comments: bool | None = None
    notify_follows: bool | None = None
    quiet_start: str | None = None
    quiet_end: str | None = None
    reduce_motion: bool | None = None
    cold_max_c: int | None = None
    hot_min_c: int | None = None
    weather_city: str | None = None
    weather_lat: float | None = None
    weather_lon: float | None = None


class ThermalSampleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    date: str
    temp_c: float
    feels_like_c: float
    rain_prob: int
    weather_text: str
    warmth_level: float
    implied_offset_c: float
    item_count: int
    created_at: datetime


class ThermalProfileIn(BaseModel):
    offset_c: float = 0
    preset: str = "normal"
    enabled: bool = True
    learn_from_history: bool = True
    calibration: dict = {}


class ThermalProfileOut(ThermalProfileIn):
    model_config = ConfigDict(from_attributes=True)

    learned_offset_c: float = 0
    effective_offset_c: float = 0
    sample_count: int = 0
    minimum_samples: int = 3
    samples: list[ThermalSampleOut] = Field(default_factory=list)
    updated_at: datetime | None = None


class SizePreferenceModel(BaseModel):
    mode: str = "auto"
    preferred_length_cm: float | None = None
    tolerance_cm: float = 3
    preferred_size_label: str = ""


class BodyProfileIn(BaseModel):
    height_cm: int = 0
    weight_kg: float | None = None
    size_system: str = "unisex"
    fit_preference: str = "regular"
    body_shape: str = ""
    body_type: str = ""
    audiences: list[str] = Field(default_factory=list)
    measurements: dict = {}
    sizes: dict[str, SizePreferenceModel] = {}


class BodyProfileOut(BodyProfileIn):
    model_config = ConfigDict(from_attributes=True)

    updated_at: datetime | None = None


class ItemCreate(BaseModel):
    name: str = ""
    item_type: str = "clothes"
    category: str = "other"
    color: str = ""
    color_family: str = ""
    color_hex: str = ""
    season: str = ""
    occasion: str = ""
    weather: str = ""
    style: str = ""
    expiry: str = ""
    opened_on: str = ""
    brand: str = ""
    size: str = ""
    shade: str = ""
    price: str = ""
    length_cm: float | None = None
    efficacy: str = ""
    tags: list[str] = []
    source_url: str | None = None
    image_path: str | None = None


class ItemUpdate(BaseModel):
    name: str | None = None
    item_type: str | None = None
    category: str | None = None
    color: str | None = None
    color_family: str | None = None
    color_hex: str | None = None
    season: str | None = None
    occasion: str | None = None
    weather: str | None = None
    style: str | None = None
    expiry: str | None = None
    opened_on: str | None = None
    brand: str | None = None
    size: str | None = None
    shade: str | None = None
    price: str | None = None
    length_cm: float | None = None
    efficacy: str | None = None
    tags: list[str] | None = None


class ItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    item_type: str
    category: str
    color: str
    color_family: str = ""
    color_hex: str = ""
    season: str
    occasion: str
    weather: str
    style: str
    expiry: str
    opened_on: str = ""
    brand: str
    size: str
    shade: str = ""
    price: str
    length_cm: float | None = None
    efficacy: str = ""
    wear_count: int
    last_worn_on: str = ""
    tags: list
    image_path: str
    cutout_path: str | None
    source_url: str | None
    created_at: datetime


class ScrapeIn(BaseModel):
    url: str


class ScrapeImage(BaseModel):
    url: str
    width: int | None = None
    height: int | None = None
    kind: str = "image"


class ScrapeOut(BaseModel):
    url: str
    page_title: str = ""
    images: list[ScrapeImage]


class SaveScrapedImageIn(BaseModel):
    url: str
    name: str = ""
    item_type: str = "clothes"
    category: str = "other"
    color: str = ""
    color_family: str = ""
    color_hex: str = ""
    season: str = ""
    occasion: str = ""
    weather: str = ""
    style: str = ""
    expiry: str = ""
    brand: str = ""
    efficacy: str = ""
    tags: list[str] = []
    source_page: str | None = None


class CutoutIn(BaseModel):
    item_id: int
    model: str = "u2net"


class OutfitItemIn(BaseModel):
    item_id: int
    role: str = ""
    x: float = 0
    y: float = 0
    scale: float = 1
    rotation: float = 0
    z_index: int = 0


class OutfitItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    item_id: int
    role: str
    x: float
    y: float
    scale: float
    rotation: float
    z_index: int
    item: ItemOut


class OutfitProductOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    item_id: int
    item: ItemOut


class OutfitCreate(BaseModel):
    title: str = ""
    date: str = ""
    notes: str = ""
    occasion: str = ""
    occasions: list[str] = Field(default_factory=list)
    audience: str = "unisex"
    audiences: list[str] = Field(default_factory=list)
    content_types: list[str] = Field(default_factory=list)
    styles: list[str] = Field(default_factory=list)
    level: str = "beginner"
    body_types: list[str] = Field(default_factory=list)
    makeup_looks: list[str] = Field(default_factory=list)
    skin_types: list[str] = Field(default_factory=list)
    hair_lengths: list[str] = Field(default_factory=list)
    accessory_kinds: list[str] = Field(default_factory=list)
    video_url: str | None = None
    visibility: str = "public"
    makeup_visibility: str = "public"
    photo_path: str | None = None
    makeup_photo_path: str | None = None
    layout_mode: str = "list"
    topics: list[str] = Field(default_factory=list)
    tags: list[str] = Field(default_factory=list)
    layout_id: str = ""
    media: list[str] = Field(default_factory=list)
    cover_url: str | None = None
    kind: str = "post"
    source: str = "post"
    is_hidden: bool = False
    weather: dict = Field(default_factory=dict)
    canvas_data: dict = Field(default_factory=dict)
    items: list[OutfitItemIn] = Field(default_factory=list)
    product_ids: list[int] = Field(default_factory=list)


class OutfitUpdate(BaseModel):
    title: str | None = None
    date: str | None = None
    notes: str | None = None
    occasion: str | None = None
    occasions: list[str] | None = None
    audience: str | None = None
    audiences: list[str] | None = None
    content_types: list[str] | None = None
    styles: list[str] | None = None
    level: str | None = None
    body_types: list[str] | None = None
    makeup_looks: list[str] | None = None
    skin_types: list[str] | None = None
    hair_lengths: list[str] | None = None
    accessory_kinds: list[str] | None = None
    video_url: str | None = None
    visibility: str | None = None
    makeup_visibility: str | None = None
    photo_path: str | None = None
    makeup_photo_path: str | None = None
    layout_mode: str | None = None
    topics: list[str] | None = None
    tags: list[str] | None = None
    layout_id: str | None = None
    media: list[str] | None = None
    cover_url: str | None = None
    kind: str | None = None
    source: str | None = None
    is_hidden: bool | None = None
    weather: dict | None = None
    canvas_data: dict | None = None
    items: list[OutfitItemIn] | None = None
    product_ids: list[int] | None = None


class OutfitOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    date: str
    status: str
    notes: str
    occasion: str
    audience: str = "unisex"
    audiences: list[str] = Field(default_factory=list)
    content_types: list[str] = Field(default_factory=list)
    styles: list[str] = Field(default_factory=list)
    level: str = "beginner"
    body_types: list[str] = Field(default_factory=list)
    makeup_looks: list[str] = Field(default_factory=list)
    skin_types: list[str] = Field(default_factory=list)
    hair_lengths: list[str] = Field(default_factory=list)
    accessory_kinds: list[str] = Field(default_factory=list)
    video_url: str | None = None
    weather: dict | None = None
    layout_mode: str
    topics: list[str] = Field(default_factory=list)
    tags: list[str] = Field(default_factory=list)
    layout_id: str = ""
    media: list[str] = Field(default_factory=list)
    cover_url: str | None = None
    kind: str = "post"
    source: str = "post"
    season: str = ""
    weather_tag: str = ""
    occasions: list[str] = Field(default_factory=list)
    seasons: list[str] = Field(default_factory=list)
    weather_tags: list[str] = Field(default_factory=list)
    temp_c: float | None = None
    weather_confirmed: bool = False
    is_hidden: bool = False
    post_id: int | None = None
    canvas_data: dict = Field(default_factory=dict)
    visibility: str
    makeup_visibility: str = "public"
    photo_url: str | None = None
    makeup_photo_url: str | None = None
    published_at: datetime | None = None
    created_at: datetime
    items: list[OutfitItemOut]
    products: list[OutfitProductOut] = Field(default_factory=list)
    owner: UserBrief
    liked_by_me: bool = False
    is_owner: bool = False
    makeup_hidden: bool = False
    saved_by_me: bool = False
    like_count: int = 0
    comment_count: int = 0


class OutfitWearIn(BaseModel):
    worn_on: str | None = None


class OutfitWearOut(BaseModel):
    outfit: OutfitOut
    counted_items: list[int]
    skipped_already_counted: list[int]


class OutfitCalendarDay(BaseModel):
    date: str
    count: int
    outfit_ids: list[int] = Field(default_factory=list)
    statuses: list[str] = Field(default_factory=list)


class RecordSaveIn(BaseModel):
    photo_path: str | None = None
    makeup_photo_path: str | None = None
    items: list[OutfitItemIn] = Field(default_factory=list)
    product_ids: list[int] = Field(default_factory=list)
    styles: list[str] = Field(default_factory=list)
    occasion: str = ""
    season: str = ""
    weather_tag: str = ""
    occasions: list[str] = Field(default_factory=list)
    seasons: list[str] = Field(default_factory=list)
    weather_tags: list[str] = Field(default_factory=list)
    temp_c: float | None = None
    weather_confirmed: bool = False
    topics: list[str] = Field(default_factory=list)
    tags: list[str] = Field(default_factory=list)
    is_hidden: bool = False
    visibility: str = "public"
    makeup_visibility: str = "public"
    publish: bool = False


class RecordSaveOut(BaseModel):
    record: OutfitOut
    post: OutfitOut | None = None


class RecordCalendarDay(BaseModel):
    date: str
    record_id: int
    is_hidden: bool = False
    post_id: int | None = None
    photo_url: str | None = None
    makeup_photo_url: str | None = None
    title: str = ""
    styles: list[str] = Field(default_factory=list)
    occasion: str = ""
    season: str = ""
    weather_tag: str = ""
    occasions: list[str] = Field(default_factory=list)
    seasons: list[str] = Field(default_factory=list)
    weather_tags: list[str] = Field(default_factory=list)
    temp_c: float | None = None
    weather_confirmed: bool = False


class OutfitTodayOut(BaseModel):
    date: str
    outfit: OutfitOut | None = None
    pending: list[OutfitOut] = Field(default_factory=list)


class ColorExploreOut(BaseModel):
    color_family: str
    matched_family: str
    match: str
    items: list[ItemOut]
    outfits: list[OutfitOut]


class WeatherLocationOut(BaseModel):
    name: str
    lat: float
    lon: float


class WeatherCurrentOut(BaseModel):
    temp_c: float
    feels_like_c: float
    effective_temp_c: float | None = None
    thermal_offset_c: float | None = None
    thermal_base_c: float | None = None
    rain_mm: float
    rain_prob: int
    wind_kph: float
    humidity: int
    code: int
    text: str


class WeatherDayOut(BaseModel):
    date: str
    max_c: float
    min_c: float
    rain_prob: int
    code: int
    text: str


class WeatherOut(BaseModel):
    location: WeatherLocationOut
    current: WeatherCurrentOut
    daily: list[WeatherDayOut]
    updated_at: str
    source: str = "open-meteo"


class WeatherCityOut(BaseModel):
    id: int | None = None
    name: str
    country: str = ""
    admin1: str = ""
    lat: float
    lon: float


class WeatherDayOut(BaseModel):
    date: str
    temp_c: int
    keys: list[str] = Field(default_factory=list)
    text: str = ""
    available: bool = True


class RecommendationGroupsOut(BaseModel):
    tops: list[ItemOut] = Field(default_factory=list)
    bottoms: list[ItemOut] = Field(default_factory=list)
    dresses: list[ItemOut] = Field(default_factory=list)
    outers: list[ItemOut] = Field(default_factory=list)
    shoes: list[ItemOut] = Field(default_factory=list)
    accessories: list[ItemOut] = Field(default_factory=list)


class WeatherRecommendOut(BaseModel):
    weather: WeatherOut
    groups: RecommendationGroupsOut


class AutoComposeIn(BaseModel):
    date: str = ""
    lat: float = 0
    lon: float = 0
    city: str | None = None
    locked_item_ids: list[int] = Field(default_factory=list)
    seed: int | None = None
    manual: bool = False
    temp_c: float | None = None
    rain_prob: int | None = None
    weather_text: str | None = None


class AutoOutfitOut(BaseModel):
    occasion: str
    items: list[ItemOut]
    reasons: list[str] = Field(default_factory=list)


class AutoComposeOut(BaseModel):
    weather: WeatherOut
    outfits: list[AutoOutfitOut]


class InsightItemOut(BaseModel):
    item: ItemOut
    count: int
    last_worn_on: str = ""


class InsightsOut(BaseModel):
    period: dict
    overview: dict
    unfilled_brand_count: int = 0
    added: dict
    worn: dict
    top_items: list[InsightItemOut] = Field(default_factory=list)
    never_worn: list[ItemOut] = Field(default_factory=list)
    never_worn_total: int = 0
    makeup: dict
    timeline: list[dict] = Field(default_factory=list)


class LikeOut(BaseModel):
    liked: bool
    like_count: int


class CommentIn(BaseModel):
    body: str = Field(min_length=1, max_length=500)


class CommentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    body: str
    created_at: datetime
    user: UserBrief


class FollowOut(BaseModel):
    following: bool
    follower_count: int


class FeedOut(BaseModel):
    items: list[OutfitOut]
    next_cursor: int | None = None


class UserProfileOut(BaseModel):
    id: int
    username: str
    display_name: str = ""
    bio: str
    avatar_url: str | None = None
    is_active: bool = True
    created_at: datetime
    outfit_count: int
    follower_count: int
    following_count: int
    is_following: bool
    is_me: bool
    social_links: list[SocialLinkOut] = Field(default_factory=list)
    outfits: list[OutfitOut] = Field(default_factory=list)


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    item_type: str
    key: str
    label: str
    position: int
    parent_id: int | None = None


class CategoryCreate(BaseModel):
    item_type: str
    label: str = Field(min_length=1, max_length=50)
    parent_id: int | None = None


class CategoryUpdate(BaseModel):
    label: str = Field(min_length=1, max_length=50)


class CategoryMergeIn(BaseModel):
    target_id: int


class CategoryReorderIn(BaseModel):
    item_type: str
    ids: list[int] = Field(min_length=1)
    parent_id: int | None = None


class ContentCategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    kind: str
    key: str = ""
    name: str
    is_system: bool = False
    position: int
    used_days: int = 0


class MakeupRecipeIn(BaseModel):
    name: str = ""
    product_ids: list[int] = Field(default_factory=list)
    cover_path: str | None = None


class MakeupRecipeUpdate(BaseModel):
    name: str | None = None
    product_ids: list[int] | None = None
    cover_path: str | None = None


class MakeupRecipeOut(BaseModel):
    id: int
    name: str
    cover_url: str | None = None
    created_at: datetime
    updated_at: datetime
    items: list[ItemOut] = Field(default_factory=list)


class MakeupCropIn(BaseModel):
    part: str
    x: float
    y: float
    w: float
    h: float
    color_family: str = ""


class MakeupCropOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    part: str
    x: float
    y: float
    w: float
    h: float
    color_family: str = ""


class MakeupCropsIn(BaseModel):
    crops: list[MakeupCropIn] = Field(default_factory=list)


class MakeupPartOut(BaseModel):
    outfit_id: int
    date: str
    photo_url: str | None = None
    part: str
    color_family: str = ""
    crop: MakeupCropOut
    products: list[ItemOut] = Field(default_factory=list)


class ProductMergeIn(BaseModel):
    product_ids: list[int] = Field(default_factory=list)


class ContentCategoryReorderIn(BaseModel):
    kind: str = Field(pattern="^(style|occasion|season|weather)$")
    ids: list[int]


class ContentCategoryIn(BaseModel):
    kind: str = Field(pattern="^(style|occasion|season|weather|custom)$")
    name: str = Field(min_length=1, max_length=50)


class ContentCategoryUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=50)
    position: int | None = None


class InspirationTagIn(BaseModel):
    kind: str
    subcategory: str | None = None


class InspirationTagOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    kind: str
    subcategory: str | None = None


class InspirationCreate(BaseModel):
    source_type: str = "upload"
    source_url: str | None = None
    feed_post_id: int | None = None
    title: str = ""
    cover_url: str | None = None
    cover_token: str | None = None
    content_type: str = "image_text"
    note: str = ""
    status: str = "saved"
    tags: list[InspirationTagIn] = Field(default_factory=list)


class InspirationUpdate(BaseModel):
    title: str | None = None
    note: str | None = None
    tags: list[InspirationTagIn] | None = None
    status: str | None = None
    remove_kind: str | None = None


class InspirationItemOut(BaseModel):
    id: int
    source_type: str
    source_url: str | None = None
    feed_post_id: int | None = None
    creator_name: str = ""
    title: str
    cover_url: str | None = None
    content_type: str
    note: str
    status: str
    tags: list[InspirationTagOut] = Field(default_factory=list)
    outfit_match_count: int = 0
    makeup_match_count: int = 0
    created_at: datetime
    updated_at: datetime


class InspirationSaveOut(BaseModel):
    item: InspirationItemOut
    created: bool


class InspirationPreviewIn(BaseModel):
    url: str = Field(min_length=1, max_length=2000)


class InspirationPreviewOut(BaseModel):
    url: str
    resolved_url: str
    source_type: str
    title: str = ""
    cover_url: str = ""
    content_type: str = "image_text"
    detected_kind: str | None = None
    detected_subcategory: str | None = None
    also_kind: bool = False
    fetched: bool = False


class InspirationUploadOut(BaseModel):
    cover_token: str
