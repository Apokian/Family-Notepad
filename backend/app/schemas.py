from pydantic import BaseModel


class BoardCreate(BaseModel):
    name: str = "Untitled board"


class BoardUpdate(BaseModel):
    name: str | None = None
    pinned: bool | None = None
    viewport: dict | None = None


class BoardReorder(BaseModel):
    order: list[str]


class LinkPreviewOut(BaseModel):
    url: str
    domain: str
    title: str
    description: str | None = None
    image: str | None = None
