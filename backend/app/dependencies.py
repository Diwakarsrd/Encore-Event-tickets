from fastapi import Depends, HTTPException
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session
from .database import get_db
from .models import User, Role
from .security import decode_token

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")
def get_current_user(token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)) -> User:
    subject = decode_token(token)
    user = db.get(User, int(subject))
    if not user: raise HTTPException(401, "User no longer exists")
    return user
def require_admin(user: User = Depends(get_current_user)) -> User:
    if user.role != Role.ADMIN: raise HTTPException(403, "Administrator access required")
    return user
