import os
os.environ["DATABASE_URL"] = "sqlite:///./test_ticketing.db"
os.environ["JWT_SECRET"] = "test-secret"
import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.database import Base, engine

@pytest.fixture(autouse=True)
def reset_db():
    Base.metadata.drop_all(bind=engine); Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)
@pytest.fixture
def client():
    with TestClient(app) as c: yield c

def register_user(client, email="user@example.com"):
    r=client.post("/api/auth/register",json={"email":email,"full_name":"Test User","password":"password123"})
    assert r.status_code==201
    return r.json()["access_token"]
def headers(token): return {"Authorization":f"Bearer {token}"}
def create_admin(client):
    from app.database import SessionLocal
    from app.models import User, Role
    from app.security import hash_password
    with SessionLocal() as db:
        u=User(email="admin@example.com",full_name="Admin User",password_hash=hash_password("password123"),role=Role.ADMIN);db.add(u);db.commit()
    return client.post("/api/auth/login",json={"email":"admin@example.com","password":"password123"}).json()["access_token"]
def create_event(client, token, **overrides):
    from datetime import datetime, timedelta, timezone
    data={"event_code":"EVT-001","name":"Live Music","venue":"Bengaluru Arena","category":"concert","starts_at":(datetime.now(timezone.utc)+timedelta(days=10)).isoformat(),"ticket_price":500,"seats_available":10}
    data.update(overrides)
    return client.post("/api/events",json=data,headers=headers(token))
