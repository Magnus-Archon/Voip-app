from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Depends, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
import uvicorn

from backend.auth import verify_token
from backend.signaling import connection_manager
from backend.admin import router as admin_router
# from backend.whisper_service import transcribe_audio

app = FastAPI()
app.add_middleware(CORSMiddleware, allow_origins=[""], allow_methods=[""], allow_headers=["*"])
app.include_router(admin_router, prefix="/admin")

@app.websocket("/ws/{room_id}")
async def websocket_endpoint(websocket: WebSocket, room_id: str, token: dict = Depends(verify_token)):
    user_id = token["user_id"]
    await connection_manager.connect(websocket, room_id, user_id)
    try:
        while True:
            msg = await websocket.receive_text()
            await connection_manager.handle_message(websocket, room_id, user_id, msg)
    except WebSocketDisconnect:
        await connection_manager.disconnect(websocket, room_id, user_id)

# @app.post("/transcribe")
# async def api_transcribe(file: UploadFile = File(...), token: dict = Depends(verify_token)):
#     text = await transcribe_audio(file)
#     return {"text": text}

if __name__ == "__main__":
    uvicorn.run("backend.main:app", host="0.0.0.0", port=8000, reload=True)


