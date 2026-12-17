# Pydantic models for all database tables
from typing import Annotated, Optional, List
from uuid import UUID
from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StringConstraints, field_validator


def _not_null(value):
    """For update fields that may be omitted but not set to null."""
    if value is None:
        raise ValueError("may be omitted, but not null")
    return value


# A value of a lookup table (type, unit, ...). The columns are VARCHAR(32): longer values would be a MariaDB data
# error (500) instead of a constraint violation, and SQLite doesn't check lengths at all.
LookupValue = Annotated[str, StringConstraints(max_length=32)]

# The same for TEXT and INTEGER columns
MAX_TEXT_BYTES = 65_535


def _fits_text_column(value: str) -> str:
    if len(value.encode()) > MAX_TEXT_BYTES:
        raise ValueError(f"must not be longer than {MAX_TEXT_BYTES} bytes")
    return value


Text = Annotated[str, AfterValidator(_fits_text_column)]
Integer = Annotated[int, Field(ge=-2**31, le=2**31 - 1)]
Amount = Annotated[float, Field(allow_inf_nan=False)]

# Address and link rows belong to exactly one institution, agent or offer: they
# are written nested in their owner and deleted with it.

# Address models
class AddressBase(BaseModel):
    address_recipient: Optional[Text] = None
    address_recipient_addition: Optional[Text] = None
    address_street: Text
    address_city: Text
    address_zip_code: Text
    address_accessible: bool

class AddressCreate(AddressBase):
    pass

class AddressOut(AddressBase):
    id: UUID

    model_config = ConfigDict(from_attributes=True)

# Link models
class LinkBase(BaseModel):
    link_type: LookupValue
    value: Text

class LinkCreate(LinkBase):
    # Only web addresses: the value becomes an href, where `javascript:` would run in our origin
    value: Annotated[Text, StringConstraints(strip_whitespace=True, pattern=r"^(?i:https?)://\S+$")]

class LinkOut(LinkBase):
    id: UUID

    model_config = ConfigDict(from_attributes=True)

# Institution models. `logo_url` only changes through the logo upload.
class InstitutionBase(BaseModel):
    institution_type: LookupValue
    name: Text
    description: Text

class InstitutionCreate(InstitutionBase):
    address: AddressCreate
    link: Optional[LinkCreate] = None

class InstitutionUpdate(BaseModel):
    institution_type: Optional[LookupValue] = None
    name: Optional[Text] = None
    description: Optional[Text] = None
    address: Optional[AddressCreate] = None
    # null removes the link, an omitted field keeps it
    link: Optional[LinkCreate] = None

    reject_null = field_validator("institution_type", "name", "description", "address")(_not_null)

class InstitutionOut(InstitutionBase):
    id: UUID
    address_id: UUID
    logo_url: Optional[str] = None
    link_id: Optional[UUID] = None
    address: AddressOut
    link: Optional[LinkOut] = None

    model_config = ConfigDict(from_attributes=True)

# Agent models. One login = one agent: the token email finds the row, so emails
# are stored trimmed and lower-cased. `image_url` only changes through the upload.
Email = Annotated[
    str, StringConstraints(strip_whitespace=True, to_lower=True, max_length=255, pattern=r"^[^\s@]+@[^\s@]+$")
]

class AgentBase(BaseModel):
    first_name: Text
    last_name: Text

class AgentCreate(AgentBase):
    institution_id: UUID
    email: Email
    phone: Optional[Text] = None
    link: Optional[LinkCreate] = None

class AgentUpdate(BaseModel):
    institution_id: Optional[UUID] = None
    first_name: Optional[Text] = None
    last_name: Optional[Text] = None
    email: Optional[Email] = None
    phone: Optional[Text] = None
    # null removes the link, an omitted field keeps it
    link: Optional[LinkCreate] = None

    reject_null = field_validator("institution_id", "first_name", "last_name", "email")(_not_null)

class AgentPublicOut(AgentBase):
    """What everybody may see of an agent."""
    id: UUID
    institution_id: UUID
    email: str
    image_url: Optional[str] = None
    link_id: Optional[UUID] = None
    link: Optional[LinkOut] = None

    model_config = ConfigDict(from_attributes=True)

class AgentOut(AgentPublicOut):
    """For editors of the agent's institution: adds the phone number."""
    phone: Optional[str] = None

# Offer models: the offer columns flat, plus the values of its join tables.
# The length is the VARCHAR size in database/30_institutions-init.sql; SQLite doesn't enforce it.
# `image_url` only changes through the image upload.
TargetGroup = Annotated[str, StringConstraints(max_length=64)]

class OfferBase(BaseModel):
    institution_id: UUID
    offer_type: LookupValue
    name: Text
    agent_id: Optional[UUID] = None
    description: Text
    timeframe_duration_minutes: Integer
    timeframe_recurrence_interval: Optional[Integer] = None
    timeframe_recurrence_unit: Optional[LookupValue] = None
    timeframe_note: Optional[Text] = None
    cost_type: LookupValue
    cost_amount: Optional[Amount] = None
    cost_currency: LookupValue = "EUR"
    cost_unit: Optional[Text] = None
    cost_note: Optional[Text] = None
    min_participants: Integer
    max_participants: Integer
    locations: List[LookupValue] = []
    target_groups: List[TargetGroup] = []
    sdgs: List[Integer] = []

class OfferCreate(OfferBase):
    address: Optional[AddressCreate] = None
    link: Optional[LinkCreate] = None

class OfferUpdate(BaseModel):
    institution_id: Optional[UUID] = None
    offer_type: Optional[LookupValue] = None
    name: Optional[Text] = None
    agent_id: Optional[UUID] = None
    description: Optional[Text] = None
    timeframe_duration_minutes: Optional[Integer] = None
    timeframe_recurrence_interval: Optional[Integer] = None
    timeframe_recurrence_unit: Optional[LookupValue] = None
    timeframe_note: Optional[Text] = None
    cost_type: Optional[LookupValue] = None
    cost_amount: Optional[Amount] = None
    cost_currency: Optional[LookupValue] = None
    cost_unit: Optional[Text] = None
    cost_note: Optional[Text] = None
    min_participants: Optional[Integer] = None
    max_participants: Optional[Integer] = None
    locations: Optional[List[LookupValue]] = None
    target_groups: Optional[List[TargetGroup]] = None
    sdgs: Optional[List[Integer]] = None
    # null removes the address or link, an omitted field keeps it
    address: Optional[AddressCreate] = None
    link: Optional[LinkCreate] = None

    reject_null = field_validator(
        "institution_id", "offer_type", "name", "description", "timeframe_duration_minutes", "cost_type",
        "cost_currency", "min_participants", "max_participants",
    )(_not_null)

class OfferOut(OfferBase):
    id: UUID
    image_url: Optional[str] = None
    address_id: Optional[UUID] = None
    link_id: Optional[UUID] = None
    address: Optional[AddressOut] = None
    link: Optional[LinkOut] = None

    model_config = ConfigDict(from_attributes=True)

# Search: a free-text query, offers ranked by how well they match
class SearchRequest(BaseModel):
    query: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)]

class SearchResult(BaseModel):
    offer_id: UUID
    # Share of the query's terms the offer (or its institution) matches, 0..1
    score: float
    # Why it matches, shown to the user
    reason: str

class SearchResponse(BaseModel):
    results: List[SearchResult]
