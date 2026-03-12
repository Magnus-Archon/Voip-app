
from dotenv import load_dotenv
import uvicorn

load_dotenv()

from fastapi import HTTPException
from jwt import PyJWTError
import jwt
import config as config


def verify_token(token: str | None = None):
    """
    Verify a JWT if provided.

    For now we want the app to work without requiring authentication,
    so when no token is given we return a default anonymous user payload.
    """
    if not token:
        return {"user_id": "anon", "role": "user"}
    try:
        payload = jwt.decode(token, config.JWT_SECRET, algorithms=[config.JWT_ALGORITHM])
        return payload
    except PyJWTError:
        raise HTTPException(403, "Invalid token")


# if __name__ == "__main__":
#     uvicorn.run("auth:app", host="0.0.0.0", port=8000, reload=True)

