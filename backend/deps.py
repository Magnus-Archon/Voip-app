
from fastapi import HTTPException, Depends
from jwt import PyJWTError
import jwt
import backend.config as config

def decode_invite(token: str = Depends()):
    try:
        payload = jwt.decode(token, config.JWT_SECRET, algorithms=[config.JWT_ALGORITHM])
        return payload
    except PyJWTError:
        raise HTTPException(403, "Invalid invite token")