from fastapi import WebSocket
import json, datetime
import backend.config as config

class ConnectionManager:
    def __init__(self):
        self.active_rooms = {}
        self.waiting_room = {}

    async def connect(self, ws: WebSocket, room_id: str, user_id: str):
        await ws.accept()
        if room_id not in self.active_rooms:
            self.active_rooms[room_id] = {}
        if len(self.active_rooms[room_id]) >= config.MAX_CONN_PER_ROOM:
            await ws.close()
            return
        self.active_rooms[room_id][user_id] = ws
        await self.broadcast(room_id, {"type": "new-peer", "peerId": user_id}, exclude=user_id)

    async def disconnect(self, ws: WebSocket, room_id: str, user_id: str):
        room = self.active_rooms.get(room_id, {})
        if user_id in room:
            del room[user_id]
            await self.broadcast(room_id, {"type": "peer-left", "peerId": user_id})

    async def handle_message(self, ws: WebSocket, room_id: str, user_id: str, raw: str):
        msg = json.loads(raw); msg["from"] = user_id
        if msg.get("type") == "join-request":
            self.waiting_room.setdefault(room_id, []).append({"user_id": user_id, "name": msg.get("name"), "websocket": ws})
        elif msg.get("type") == "approve":
            await self._approve(room_id, msg["user_id"])
        else:
            await self.broadcast(room_id, msg, exclude=user_id)

    async def broadcast(self, room_id, msg, exclude=None):
        for uid, peer in self.active_rooms.get(room_id, {}).items():
            if uid != exclude:
                await peer.send_text(json.dumps(msg))

    async def _approve(self, room_id, user_id):
        waiters = self.waiting_room.get(room_id, [])
        for idx, user in enumerate(waiters):
            if user["user_id"] == user_id:
                ws = user["websocket"]
                await self.connect(ws, room_id, user_id)
                waiters.pop(idx)
                break

connection_manager = ConnectionManager()



