from fastapi.testclient import TestClient

from app.main import app


def test_health_endpoint():
    client = TestClient(app)
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_complaint_coordinate_validation_rejects_out_of_range():
    client = TestClient(app)
    res = client.post(
        "/complaints/",
        json={
            "original_text": "Broken water pipe flooding street",
            "latitude": 120.0,
            "longitude": 77.2,
        },
    )
    assert res.status_code == 422
