"""Generate the illustrated Cashflow note and the emblem's illumination layer."""
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFilter

assets = Path(__file__).resolve().parents[2] / "assets" / "branding"
note = Image.new("RGBA", (320, 160))
draw = ImageDraw.Draw(note)
draw.rounded_rectangle((8, 8, 311, 151), radius=18, fill="#C38A25", outline="#F8DA76", width=4)
draw.rounded_rectangle((17, 17, 302, 142), radius=12, fill="#164738", outline="#6D4D18", width=3)
draw.rounded_rectangle((24, 24, 295, 135), radius=8, outline="#ECBD58", width=3)
for x, direction in ((28, 1), (291, -1)):
    for y, side in ((28, 1), (131, -1)):
        draw.polygon(((x, y), (x + 28 * direction, y), (x, y + 24 * side)), fill="#E2AD4E")
    for y in (71, 80, 89):
        draw.line((x + 15 * direction, y, x + 66 * direction, y), fill="#82A17D", width=2)
draw.ellipse((122, 40, 198, 120), fill="#092E25", outline="#EFC260", width=3)
draw.ellipse((140, 52, 181, 108), fill="#EAC062")
draw.ellipse((150, 55, 189, 100), fill="#092E25")
note.save(assets / "falling-note.png", optimize=True)

alpha = Image.open(assets / "splash-emblem.png").convert("RGBA").getchannel("A")
halo = Image.new("RGBA", alpha.size, "#F6B144")
width, height = alpha.size
edge_fade = Image.frombytes("L", alpha.size, bytes(
    min(255, 16 * min(x, y, width - 1 - x, height - 1 - y))
    for y in range(height) for x in range(width)
))
halo_alpha = alpha.filter(ImageFilter.GaussianBlur(12)).point(lambda level: round(level * 0.42))
halo.putalpha(ImageChops.multiply(halo_alpha, edge_fade))
light = Image.new("RGBA", alpha.size, "#FFF2B2")
light.putalpha(alpha.point(lambda level: round(level * 0.52)))
Image.alpha_composite(halo, light).save(assets / "emblem-light.png", optimize=True)
