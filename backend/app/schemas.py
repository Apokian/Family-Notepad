from pydantic import BaseModel


class BoardCreate(BaseModel):
    name: str = "Untitled board"


class BoardUpdate(BaseModel):
    name: str | None = None
    viewport: dict | None = None


class LinkPreviewOut(BaseModel):
    url: str
    domain: str
    title: str
    description: str | None = None
    image: str | None = None
