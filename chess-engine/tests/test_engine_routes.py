"""The engine endpoints the web app calls (ADR 0009): shared/engine-routes.json is the contract.

The web app builds its engine URLs from its copy (frontend/lib/server/engineRoutes.data.json);
this side checks that the FastAPI app really serves each one, so a renamed route fails here
instead of showing "Not Found" to players.
"""

import json
import os

from fastapi.testclient import TestClient

import main

ENGINE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REPO_ROOT = os.path.dirname(ENGINE_DIR)


def load(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


NOT_SERVED = {404, 405}


def answer(method, path):
    """The status of an unauthenticated, empty request: 401/422/503 still prove the route exists."""
    return TestClient(main.app).request(method, path, json={}).status_code


def test_the_engine_copy_is_identical_to_shared():
    with open(os.path.join(ENGINE_DIR, "engine_routes.json"), encoding="utf-8") as copy:
        with open(os.path.join(REPO_ROOT, "shared", "engine-routes.json"), encoding="utf-8") as source:
            assert copy.read() == source.read()


def test_every_route_the_web_app_calls_is_served_with_its_method():
    routes = load(os.path.join(ENGINE_DIR, "engine_routes.json"))
    assert routes, "the contract lists no route"
    for name, route in routes.items():
        status = answer(route["method"], route["path"])
        assert status not in NOT_SERVED, f"{name}: {route['method']} {route['path']} answered {status}"


def test_a_route_outside_the_contract_is_not_served():
    """The check itself can fail: an unknown path answers 404."""
    assert answer("POST", "/computer-moves") in NOT_SERVED
