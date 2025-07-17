from fastapi import APIRouter, Depends, HTTPException
from backend.auth import verify_token
from backend.signaling import connection_manager
import backend.config as config

router = APIRouter()

def require_admin(token: dict = Depends(verify_token)):
    if token.get("role") != "admin":
        raise HTTPException(403, "Admin access required")
    return token

@router.get("/rooms")
async def get_rooms(token: dict = Depends(require_admin)):
    rooms = [
        {"room_id": rid, "participants": list(peers.keys()), "count": len(peers)}
        for rid, peers in connection_manager.active_rooms.items()
    ]
    return {"rooms": rooms}

@router.get("/waiting/{room_id}")
async def get_waiting(room_id: str, token: dict = Depends(require_admin)):
    users = [{"user_id": u["user_id"], "name": u["name"]} for u in connection_manager.waiting_room.get(room_id, [])]
    return {"users": users}

@router.post("/approve")
async def approve_member(payload: dict, token: dict = Depends(require_admin)):
    await connection_manager._approve(payload["room_id"], payload["user_id"])
    return {"status": "approved"}
