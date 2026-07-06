import uuid


def new_id() -> str:
    return uuid.uuid4().hex


def card_to_dict(card) -> dict:
    return {
        "id": card.id,
        "type": card.type,
        "x": card.x,
        "y": card.y,
        "w": card.w,
        "h": card.h,
        **(card.data or {}),
    }
