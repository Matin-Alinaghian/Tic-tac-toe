"""Cosmetic catalogue and XP pricing.

The ids must match the web app: `apps/web/src/ui/themes.ts` for themes and
`apps/web/src/ui/pieces.tsx` for piece sets. Items with price 0 are free from the
start.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

Kind = Literal["theme", "piece"]


@dataclass(frozen=True)
class CatalogItem:
    kind: Kind
    id: str
    name: str
    hint: str
    price: int


THEMES: tuple[CatalogItem, ...] = (
    CatalogItem("theme", "cyberpunk", "Cyberpunk", "Neon grid, hard light", 0),
    CatalogItem("theme", "galaxy", "Galaxy", "Deep space, quiet stars", 250),
    CatalogItem("theme", "minimal", "Minimal", "Paper, ink, nothing extra", 0),
    CatalogItem("theme", "classic", "Classic", "Warm paper and ink", 0),
    CatalogItem("theme", "neon", "Neon", "Pure voltage", 320),
    CatalogItem("theme", "nature", "Nature", "Moss, light, calm", 300),
    CatalogItem("theme", "retro", "Retro Pixel", "8-bit arcade cabinet", 400),
    CatalogItem("theme", "fantasy", "Fantasy", "Gilded runes", 450),
)

PIECES: tuple[CatalogItem, ...] = (
    CatalogItem("piece", "classic", "Classic", "Clean X and O", 0),
    CatalogItem("piece", "neon", "Neon", "Glowing strokes", 0),
    CatalogItem("piece", "metallic", "Metallic", "Brushed chrome", 120),
    CatalogItem("piece", "cartoon", "Cartoon", "Rounded and playful", 200),
    CatalogItem("piece", "pixel", "Pixel", "Blocky 8-bit marks", 260),
    CatalogItem("piece", "geometric", "Geometric", "Sharp triangles", 300),
    CatalogItem("piece", "fantasy", "Fantasy", "Gilded runes", 350),
    CatalogItem("piece", "animal", "Animal", "Paw and fish", 420),
    CatalogItem("piece", "custom", "Custom", "Your own symbols", 0),
)

CATALOG: dict[tuple[str, str], CatalogItem] = {
    (item.kind, item.id): item for item in (*THEMES, *PIECES)
}


def get(kind: str, item_id: str) -> CatalogItem | None:
    return CATALOG.get((kind, item_id))


def items() -> tuple[CatalogItem, ...]:
    return (*THEMES, *PIECES)


def is_free(kind: str, item_id: str) -> bool:
    item = get(kind, item_id)
    return item is not None and item.price == 0
