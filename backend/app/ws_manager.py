from collections import defaultdict

from fastapi import WebSocket


class ConnectionManager:
    def __init__(self):
        self.rooms: dict[str, set[WebSocket]] = defaultdict(set)

    async def connect(self, board_id: str, ws: WebSocket):
        await ws.accept()
        self.rooms[board_id].add(ws)

    def disconnect(self, board_id: str, ws: WebSocket):
        self.rooms[board_id].discard(ws)
        if not self.rooms[board_id]:
            del self.rooms[board_id]

    async def broadcast(self, board_id: str, message: dict, exclude: WebSocket | None = None):
        dead = []
        for conn in list(self.rooms.get(board_id, ())):
            if conn is exclude:
                continue
            try:
                await conn.send_json(message)
            except Exception:
                dead.append(conn)
        for d in dead:
            self.rooms[board_id].discard(d)


manager = ConnectionManager()
