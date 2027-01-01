#!/usr/bin/env python3
"""Composes the wordpress.org icon and banner from mascot.png and scales them by whole numbers. Needs Pillow."""
import pathlib

from PIL import Image, ImageDraw

HERE = pathlib.Path(__file__).resolve().parent
OUT = HERE.parent / ".wordpress-org"
BG, DOT, FLOOR, LAND, TEAL = (15, 74, 76), (22, 88, 90), (10, 54, 56), (24, 98, 98), (69, 205, 178)
CORAL, CREAM, GOLD, SHADE = (255, 107, 107), (247, 232, 196), (255, 190, 60), (214, 130, 20)

mascot = Image.open(HERE / "mascot.png").convert("RGBA")


def save(image, name, scale):
    size = (image.width * scale, image.height * scale)
    image.resize(size, Image.Resampling.NEAREST).save(OUT / name, optimize=True)


icon = Image.new("RGB", (128, 128), BG)
icon.paste(mascot, ((128 - mascot.width) // 2, (128 - mascot.height) // 2), mascot)
save(icon, "icon-128x128.png", 1)
save(icon, "icon-256x256.png", 2)

banner = Image.new("RGB", (386, 125), BG)
draw = ImageDraw.Draw(banner)
for y in range(5, 125, 12):
    for x in range(5, 386, 12):
        banner.putpixel((x, y), DOT)
draw.rectangle((0, 109, 385, 124), fill=FLOOR)
banner.paste(mascot, (34, 112 - mascot.height), mascot)


def handles(points):
    for x, y in points:
        draw.rectangle((x - 2, y - 2, x + 2, y + 2), fill=BG)
        draw.rectangle((x - 1, y - 1, x + 1, y + 1), fill=CREAM)


# The five shapes of the field: polygon, rectangle, circle, route and marker.
polygon = [(150, 34), (184, 18), (214, 36), (202, 65), (162, 65)]
draw.polygon(polygon, fill=LAND)
draw.line(polygon + polygon[:1], fill=CREAM, width=2)
handles(polygon)
draw.rectangle((232, 20, 282, 50), fill=LAND, outline=TEAL, width=2)
draw.ellipse((296, 24, 360, 88), fill=LAND, outline=CORAL, width=2)
handles([(328, 25), (328, 87), (297, 56), (359, 56)])

route = [(156, 92), (196, 84), (226, 94), (258, 72), (292, 96), (328, 64)]
for (x1, y1), (x2, y2) in zip(route, route[1:]):
    steps = round(max(abs(x2 - x1), abs(y2 - y1)) / 6)
    for step in range(steps):
        x, y = round(x1 + (x2 - x1) * step / steps), round(y1 + (y2 - y1) * step / steps)
        draw.rectangle((x - 1, y - 1, x + 1, y + 1), fill=GOLD)
draw.rectangle((153, 89, 159, 95), fill=GOLD)
draw.rectangle((155, 91, 157, 93), fill=BG)

# Marker, its tip ends at the route.
PIN = ["..#####..", ".#######.", "###...###", "###...###", "###...###", ".#######.", ".#######.", "..#####..", "..#####..", "...###...", "...###...", "....#....", "....#...."]
for row, line in enumerate(PIN):
    for column, char in enumerate(line):
        if char == "#":
            right = column >= 6 or (row >= 7 and column >= 5)
            x, y = 328 - 9 + column * 2, 64 - 25 + row * 2
            draw.rectangle((x, y, x + 1, y + 1), fill=SHADE if right else GOLD)
save(banner, "banner-772x250.png", 2)
save(banner, "banner-1544x500.png", 4)
