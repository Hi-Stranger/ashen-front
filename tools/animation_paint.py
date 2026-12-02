"""Small cel-painting primitives shared by the enemy and scout artwork."""

from functools import lru_cache
from math import hypot

from PIL import Image, ImageColor, ImageDraw, ImageFilter

KEY = (253, 227, 201)
BOUNCE = (61, 82, 110)
INK = (33, 29, 33)


def blend(color, other, amount):
    return tuple(round(a + (b - a) * amount) for a, b in zip(color, other))


@lru_cache(maxsize=128)
def ramp(color):
    """Directional full-color paint with a broad key, core shadow and cool bounce."""
    sample = Image.new("RGB", (20, 20))
    pixels = []
    for row in range(20):
        for column in range(20):
            u, v = column / 19, row / 19
            falloff = .46 * u + .54 * v
            key = max(0, 1 - hypot((u - .24) * 1.28, (v - .18) * 1.07))
            bounce = max(0, u - .76) * .32 + max(0, v - .80) * .16
            shadow = blend(color, INK, .37 * falloff)
            lit = blend(shadow, KEY, .28 * key)
            pixels.append(blend(lit, BOUNCE, bounce))
    sample.putdata(pixels)
    return sample


def rounded(points, radius):
    result = []
    for index, (x, y) in enumerate(points):
        prev = points[index - 1]
        after = points[(index + 1) % len(points)]

        def near(other):
            dx, dy = other[0] - x, other[1] - y
            ratio = min(.24, radius / max(1, hypot(dx, dy)))
            return x + dx * ratio, y + dy * ratio

        a, b = near(prev), near(after)
        for t in (0, .25, .5, .75, 1):
            rest = 1 - t
            result.append(tuple(round(rest * rest * a[i] + 2 * rest * t * (x,y)[i] + t*t*b[i]) for i in (0,1)))
    return result


def paint(image, points, color, outline=None, width=1, radius=0, oval=False):
    """Paint a bounded surface. Details can still use the ordinary drawing API."""
    left = min(x for x, _ in points)
    top = min(y for _, y in points)
    right = max(x for x, _ in points)
    bottom = max(y for _, y in points)
    size = (right - left + 1, bottom - top + 1)
    local = [(x-left, y-top) for x,y in points]
    mask = Image.new("L", size)
    stencil = ImageDraw.Draw(mask)
    if oval:
        stencil.ellipse((*local[0], *local[1]), fill=255)
    else:
        if radius:
            local = rounded(local, radius)
        stencil.polygon(local, fill=255)
    rgb = ImageColor.getrgb(color) if isinstance(color, str) else color
    source = ramp(rgb).resize(size, Image.Resampling.BILINEAR).convert("RGBA")
    source.putalpha(mask)
    image.alpha_composite(source, (left, top))
    if outline:
        draw = ImageDraw.Draw(image)
        if oval:
            draw.ellipse((*points[0], *points[1]), outline=outline, width=width)
        else:
            path = [(left+x, top+y) for x,y in local]
            draw.line([*path, path[0]], fill=outline, width=width, joint="curve")


def silhouette(image, outline=INK):
    alpha = image.getchannel("A")
    edge = alpha.filter(ImageFilter.MaxFilter(5))
    edge = edge.point(lambda value: round(value * .75))
    background = Image.new("RGBA", image.size, outline)
    background.putalpha(edge)
    return Image.alpha_composite(background, image)
