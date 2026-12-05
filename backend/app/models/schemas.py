from datetime import date
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field, field_validator


LanguageCode = Literal["en", "te"]
UserRole = Literal["farmer", "buyer", "admin"]
BuyerType = Literal[
    "wholesaler", "retailer", "fpo", "processor", "exporter", "commission_agent"
]


class FarmerRegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    mobile_number: str = Field(..., min_length=10, max_length=15)
    email: str = Field(..., min_length=5, max_length=150)
    password: str = Field(..., min_length=8, max_length=128)
    state: str = Field(..., min_length=2, max_length=80)
    district: str = Field(..., min_length=2, max_length=80)
    village: str = Field(..., min_length=2, max_length=120)
    preferred_language: LanguageCode = "en"

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        if "@" not in v or "." not in v.split("@")[-1]:
            raise ValueError("Please enter a valid email address.")
        return v.strip().lower()

    @field_validator("mobile_number")
    @classmethod
    def validate_mobile(cls, v: str) -> str:
        digits = "".join(ch for ch in v if ch.isdigit())
        if len(digits) < 10:
            raise ValueError("Mobile number must contain at least 10 digits.")
        return v.strip()


class BuyerRegisterRequest(BaseModel):
    business_name: str = Field(..., min_length=2, max_length=150)
    mobile_number: str = Field(..., min_length=10, max_length=15)
    email: str = Field(..., min_length=5, max_length=150)
    password: str = Field(..., min_length=8, max_length=128)
    state: str = Field(..., min_length=2, max_length=80)
    district: str = Field(..., min_length=2, max_length=80)
    buyer_type: BuyerType
    preferred_language: LanguageCode = "en"

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        if "@" not in v or "." not in v.split("@")[-1]:
            raise ValueError("Please enter a valid email address.")
        return v.strip().lower()

    @field_validator("mobile_number")
    @classmethod
    def validate_mobile(cls, v: str) -> str:
        digits = "".join(ch for ch in v if ch.isdigit())
        if len(digits) < 10:
            raise ValueError("Mobile number must contain at least 10 digits.")
        return v.strip()


class LoginRequest(BaseModel):
    email: str
    password: str
    expected_role: Optional[UserRole] = None


class ProfileUpdateRequest(BaseModel):
    preferred_language: Optional[LanguageCode] = None
    mobile_number: Optional[str] = None
    full_name: Optional[str] = None
    business_name: Optional[str] = None
    state: Optional[str] = None
    district: Optional[str] = None
    village: Optional[str] = None
    buyer_type: Optional[BuyerType] = None


class CropListingCreate(BaseModel):
    crop_name: str = Field(..., min_length=2, max_length=100)
    crop_variety: str = Field(..., min_length=1, max_length=100)
    available_quantity_kg: float = Field(..., gt=0)
    expected_price_per_quintal: float = Field(..., gt=0)
    harvest_date: date
    description: Optional[str] = Field(default="", max_length=2000)
    image_urls: List[str] = Field(default_factory=list)
    pickup_state: Optional[str] = None
    pickup_district: Optional[str] = None
    pickup_village: Optional[str] = None
    pickup_location: str = Field(..., min_length=2, max_length=250)


class CropListingUpdate(BaseModel):
    crop_name: Optional[str] = None
    crop_variety: Optional[str] = None
    available_quantity_kg: Optional[float] = Field(default=None, gt=0)
    expected_price_per_quintal: Optional[float] = Field(default=None, gt=0)
    harvest_date: Optional[date] = None
    description: Optional[str] = None
    image_urls: Optional[List[str]] = None
    pickup_state: Optional[str] = None
    pickup_district: Optional[str] = None
    pickup_village: Optional[str] = None
    pickup_location: Optional[str] = None
    status: Optional[Literal["active", "reserved", "sold", "archived"]] = None


class PurchaseRequestCreate(BaseModel):
    listing_id: str
    required_quantity_kg: float = Field(..., gt=0)
    offered_price_per_quintal: float = Field(..., gt=0)
    buyer_note: Optional[str] = Field(default="", max_length=1000)


class PurchaseRequestDecision(BaseModel):
    status: Literal["accepted", "rejected", "cancelled", "completed"]
    farmer_response_note: Optional[str] = Field(default="", max_length=1000)


class MessageCreate(BaseModel):
    recipient_id: str
    listing_id: Optional[str] = None
    purchase_request_id: Optional[str] = None
    body: str = Field(..., min_length=1, max_length=2000)


class PriceAlertCreate(BaseModel):
    crop_name: str = Field(..., min_length=2, max_length=100)
    market_id: str
    target_price_per_quintal: float = Field(..., gt=0)
    condition: Literal["gte", "lte"] = "gte"


class TransportEstimateRequest(BaseModel):
    origin_location: str = Field(..., min_length=2, max_length=200)
    origin_state: Optional[str] = None
    origin_district: Optional[str] = None
    origin_latitude: Optional[float] = None
    origin_longitude: Optional[float] = None
    market_id: Optional[str] = None
    destination_market_name: Optional[str] = None
    quantity_kg: float = Field(..., gt=0)
    vehicle_type: Literal["auto_pickup", "tractor_trolley", "lcv_3ton", "medium_truck_10ton"]
    distance_km: Optional[float] = Field(default=None, ge=0)
    custom_rate_per_km: Optional[float] = Field(default=None, gt=0)
    loading_unloading_fee: Optional[float] = Field(default=None, ge=0)
    save_estimate: bool = True


class RecommendationRequest(BaseModel):
    crop_name: str = Field(..., min_length=2, max_length=100)
    quantity_kg: float = Field(..., gt=0)
    origin_state: str = Field(..., min_length=2, max_length=80)
    origin_district: str = Field(..., min_length=2, max_length=80)
    origin_latitude: Optional[float] = None
    origin_longitude: Optional[float] = None
    vehicle_type: Literal["auto_pickup", "tractor_trolley", "lcv_3ton", "medium_truck_10ton"] = "lcv_3ton"
    custom_rate_per_km: Optional[float] = Field(default=None, gt=0)
    other_expenses_per_quintal: float = Field(default=45.0, ge=0)
    max_distance_km: Optional[float] = Field(default=None, gt=0)
    include_unverified: bool = False


class MarketCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=160)
    name_te: Optional[str] = None
    market_type: Literal["APMC", "Rythu Bazar", "Wholesale Mandi", "Private Yard"] = "APMC"
    state: str = Field(..., min_length=2, max_length=80)
    district: str = Field(..., min_length=2, max_length=80)
    address: Optional[str] = ""
    latitude: float = Field(..., ge=-90, le=90)
    longitude: float = Field(..., ge=-180, le=180)
    supported_crops: List[str] = Field(default_factory=list)
    agmarknet_market_name: Optional[str] = None


class CropCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    name_te: Optional[str] = None
    category: str = Field(..., min_length=2, max_length=80)
    default_unit: str = "quintal"
    agmarknet_commodity: Optional[str] = None


class MarketPriceCreate(BaseModel):
    market_id: str
    crop_name: str = Field(..., min_length=2, max_length=100)
    variety: str = "FAQ"
    min_price_per_quintal: float = Field(..., ge=0)
    max_price_per_quintal: float = Field(..., ge=0)
    modal_price_per_quintal: float = Field(..., ge=0)
    price_date: date
    source_type: Literal["official_api", "admin_verified", "manual_unverified"] = "admin_verified"
    source_name: str = "Admin Verified Mandi Entry"
    notes: Optional[str] = ""

    @field_validator("max_price_per_quintal")
    @classmethod
    def check_max_ge_min(cls, v: float, info) -> float:
        min_p = info.data.get("min_price_per_quintal")
        if min_p is not None and v < min_p:
            raise ValueError("Maximum price must be greater than or equal to minimum price.")
        return v


class PriceVerificationAction(BaseModel):
    verification_status: Literal["verified", "rejected"]
    reason: Optional[str] = ""


class ReportComplaintCreate(BaseModel):
    category: Literal["price_discrepancy", "buyer_issue", "farmer_issue", "technical", "other"]
    subject: str = Field(..., min_length=3, max_length=150)
    description: str = Field(..., min_length=5, max_length=2000)


class ReportComplaintResolve(BaseModel):
    status: Literal["in_review", "resolved", "dismissed"]
    admin_notes: Optional[str] = ""
