import os

JWT_SECRET = os.getenv("JWT_SECRET", "super-secret-key")
JWT_ALGORITHM = "HS256"
MAX_CONN_PER_ROOM = int(os.getenv("MAX_CONN_PER_ROOM", 6))
TURN_USERNAME = os.getenv("TURN_USERNAME", "webrtcuser")
TURN_PASSWORD = os.getenv("TURN_PASSWORD", "securepassword")
