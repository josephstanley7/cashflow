"""Extract pixel-aligned Cashflow emblem layers from the authoritative brand icon."""
from collections import deque
from pathlib import Path
from PIL import Image

from argparse import ArgumentParser

parser = ArgumentParser(description=__doc__)
parser.add_argument("source", type=Path, help="Path to the approved Cashflow source image")
SRC_PATH = parser.parse_args().source
OUT_DIR = Path(__file__).resolve().parents[2] / "assets" / "branding"
OUT_DIR.mkdir(parents=True, exist_ok=True)

src = Image.open(SRC_PATH).convert("RGBA")
w, h = src.size
px = src.load()

# Gold foreground mask (warm gold pixels, excluding dark emerald & squircle rim)
mask = [[(px[x, y][0] - px[x, y][2]) > 25 and px[x, y][0] > 55 for x in range(w)] for y in range(h)]
visited = [[False] * w for _ in range(h)]
comps: list[list[tuple[int, int]]] = []

for y in range(h):
    for x in range(w):
        if mask[y][x] and not visited[y][x]:
            q = deque([(x, y)])
            visited[y][x] = True
            pts: list[tuple[int, int]] = []
            while q:
                cx, cy = q.popleft()
                pts.append((cx, cy))
                for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                    if 0 <= nx < w and 0 <= ny < h and mask[ny][nx] and not visited[ny][nx]:
                        visited[ny][nx] = True
                        q.append((nx, ny))
            if len(pts) > 50:
                comps.append(pts)

comps.sort(key=len, reverse=True)
if len(comps) < 5:
    raise RuntimeError(f"Expected 5 emblem components, found {len(comps)}")

# Unified bounding box across all 5 components
all_pts = [p for c in comps[:5] for p in c]
min_x = min(p[0] for p in all_pts)
min_y = min(p[1] for p in all_pts)
max_x = max(p[0] for p in all_pts)
max_y = max(p[1] for p in all_pts)
bw, bh = max_x - min_x + 1, max_y - min_y + 1
side = max(bw, bh) + 24
ox = (side - bw) // 2 - min_x
oy = (side - bh) // 2 - min_y

def render_layer(indices: list[int], filename: str, target_size: int = 512) -> None:
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    cpx = canvas.load()
    for idx in indices:
        for x, y in comps[idx]:
            r, g, b, _ = px[x, y]
            cpx[x + ox, y + oy] = (r, g, b, 255)
    out = canvas.resize((target_size, target_size), Image.Resampling.LANCZOS)
    out.save(OUT_DIR / filename)

render_layer([0], "layer-crescent.png")
render_layer([2], "layer-flow-lower.png")
render_layer([1, 3], "layer-flow-banknote.png")
render_layer([4], "layer-seal.png")
render_layer([0, 1, 2, 3, 4], "splash-emblem.png")

print("Extracted 5 aligned branding layers to", OUT_DIR)
