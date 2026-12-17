"""Input the schemas in `app/models.py` and the list parameters reject with 422.

MariaDB would answer most of it with a data error (500); SQLite, which the
tests use, would store it.
"""
import pytest

from app.models import MAX_TEXT_BYTES
from app.routers.common import MAX_PAGE_SIZE
from app.routers.tests.helpers import agent_payload, seed_address, seed_institution, seed_offer, uid

OFFER = f"/api/offers/{uid(1)}"


@pytest.fixture
async def offer(api_session_factory, as_redaktion):
    await seed_address(api_session_factory)
    await seed_institution(api_session_factory)
    await seed_offer(api_session_factory)


def link(value: str) -> dict:
    return {"link": {"link_type": "website", "value": value}}


@pytest.mark.usefixtures("offer")
class TestLinks:
    @pytest.mark.parametrize("value", [
        "javascript:alert(1)", "data:text/html,x", "//example.org", "example.org", "https://", "https://a b", "",
    ])
    async def test_only_web_addresses(self, client, value):
        assert (await client.put(OFFER, json=link(value))).status_code == 422

    async def test_surrounding_space_is_removed(self, client):
        response = await client.put(OFFER, json=link(" HTTPS://example.org/x "))

        assert response.status_code == 200, response.text
        assert response.json()["link"]["value"] == "HTTPS://example.org/x"


@pytest.mark.usefixtures("offer")
class TestColumnLimits:
    @pytest.mark.parametrize("body", [
        {"max_participants": 2**31},
        {"sdgs": [2**31]},
        {"description": "ä" * (MAX_TEXT_BYTES // 2 + 1)},
    ], ids=["integer", "integer in a list", "text in bytes"])
    async def test_value_that_does_not_fit_returns_422(self, client, body):
        assert (await client.put(OFFER, json=body)).status_code == 422

    async def test_text_that_just_fits(self, client):
        assert (await client.put(OFFER, json={"description": "x" * MAX_TEXT_BYTES})).status_code == 200

    @pytest.mark.parametrize("field", [
        "institution_id", "offer_type", "name", "description", "timeframe_duration_minutes", "cost_type",
        "cost_currency", "min_participants", "max_participants",
    ])
    async def test_null_for_a_required_field_returns_422(self, client, field):
        assert (await client.put(OFFER, json={field: None})).status_code == 422


@pytest.mark.usefixtures("as_redaktion")
@pytest.mark.parametrize("email", ["", "nomail", "a b@example.org", "a@b@example.org"])
async def test_malformed_email_returns_422(client, email):
    assert (await client.post("/api/agents/", json=agent_payload(email=email))).status_code == 422


@pytest.mark.usefixtures("offer")
@pytest.mark.parametrize("method, path, body", [
    ("PUT", OFFER, '{"cost_amount": NaN}'),
    ("PUT", OFFER, '{"cost_amount": Infinity}'),
    ("POST", "/api/search/", '{"query": "\\ud800"}'),
], ids=["nan", "infinity", "lone surrogate"])
async def test_input_that_json_cannot_echo_returns_422(client, method, path, body):
    response = await client.request(method, path, content=body, headers={"Content-Type": "application/json"})

    assert response.status_code == 422
    assert [set(error) for error in response.json()["detail"]] == [{"type", "loc", "msg"}]


@pytest.mark.parametrize("path", ["/api/institutions/", "/api/offers/", "/api/agents/"])
@pytest.mark.parametrize("params, status", [
    ({"limit": MAX_PAGE_SIZE}, 200),
    ({"limit": MAX_PAGE_SIZE + 1}, 422),
    ({"limit": 0}, 422),
    ({"limit": -1}, 422),
    ({"skip": -1}, 422),
])
async def test_page_bounds(client, path, params, status):
    assert (await client.get(path, params=params)).status_code == status
