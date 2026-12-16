"""Preparar los recorridos urbanos desde los GeoJSON de Buenos Aires Data."""

import json
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import substring


def features(file):
    return {f["properties"]["id"]: f for f in json.load(open(file))["features"]}


def xy(p):
    return ((p[0] + 58.38157) * 916, (-34.60374 - p[1]) * 1110)


stations = features("/tmp/stations.geojson")
tracks = features("/tmp/tracks.geojson")
city = Polygon(json.load(open("caba.json"))["border"]).buffer(0)
services = []


def save(name, line, calls, mode=5):
    points, stops = [], []
    for i, (label, d) in enumerate(calls):
        if i:
            segment = substring(line, calls[i - 1][1], d).simplify(0.035)
            points.extend(list(segment.coords)[1:])
        else:
            points.append(line.interpolate(d).coords[0])
        stops.append([label, len(points) - 1])
    assert city.covers(LineString(points)), name
    services.append(
        dict(
            name=name,
            mode=mode,
            points=[[round(x, 3), round(z, 3)] for x, z in points],
            calls=stops,
        )
    )


# Eje de ida aproximado, compartido en ambos sentidos.
roads = json.load(open("roads.json"))
path = []
for i in [
    -2243,
    -2245,
    -725,
    -727,
    -3273,
    829,
    -1991,
    -1989,
    -1988,
    2213,
    709,
    708,
    91,
    90,
    764,
    1109,
    1106,
    -1976,
    -1946,
    1097,
    1099,
    1101,
]:
    p = roads[abs(i)][3][:: 1 if i > 0 else -1]
    if i == -727:
        p = list(
            substring(
                LineString(p), 0, LineString(p).project(Point(-28.37, 41.27))
            ).coords
        )
    if i in [829, -1991, 2213, 764, -1976, 1097]:
        street = LineString(p)
        p = list(
            substring(
                street,
                street.project(Point(path[-1])),
                street.project(Point(-50.28, 16.16)) if i == 2213 else street.length,
            ).coords
        )
    if i == 90:
        p = [v for v in p if v[1] >= 1.6]
    path.extend(p)
path.extend(
    [
        [-28, -43],
        [-24, -41],
        [-21.61, -40.65],
        [-20.6, -43],
        [-23.76, -47.91],
        [-26.79, -51.31],
        [-29, -53],
        [-32, -54.1],
        [-36.25, -55.54],
    ]
)
line = LineString(path)
labels = [
    "Centro de Trasbordo Sáenz",
    "Perito Moreno",
    "Almafuerte",
    "Caseros",
    "Caseros y Sáenz",
    "Av. La Plata",
    "Inclán",
    "San Juan",
    "Independencia",
    "Rivadavia",
    "Acoyte",
    "Caballito",
    "Díaz Vélez",
    "Parque Centenario",
    "Honorio Pueyrredón",
    "Juan B. Justo",
    "Villa Crespo",
    "Corrientes",
    "Córdoba",
    "Honduras",
    "Paraguay",
    "Palermo",
    "Bullrich",
    "Libertador",
    "Dorrego",
    "Lugones",
    "Sarmiento",
    "Costanera Sur",
    "Rafael Obligado",
    "Costanera Norte",
    "Aeroparque",
]
distances = [
    0,
    7,
    13,
    19,
    22,
    29,
    34,
    41,
    47,
    57,
    65,
    69,
    76,
    80,
    85,
    98,
    103,
    108,
    116,
    121,
    127,
    133,
    137,
    141,
    149,
    153,
    165,
    171,
    177,
    183,
    line.length,
]
save("Trambús T1", line, list(zip(labels, distances)), 4)
for name, track, ids in [
    ("Belgrano Norte", None, [35, 37, 7]),
    ("Belgrano Sur", 25, [12, 43, 31, 41]),
    ("Mitre · Tigre", 5, [33, 14, 3, 28, 36]),
    ("Mitre · Bartolomé Mitre", 7, [33, 1, 27, 9, 4, 8, 26]),
    ("Mitre · José León Suárez", 9, [33, 1, 27, 9, 4, 25, 20, 32]),
    ("Roca", 17, [10, 21]),
    ("San Martín", 65, [34, 29, 39, 23, 40, 11]),
    ("Sarmiento", 1, [16, 6, 18, 19, 42, 24]),
    ("Urquiza", None, [17, 30, 22, 13, 15, 2]),
]:
    coords = [xy(stations[i]["geometry"]["coordinates"]) for i in ids]
    line = LineString(
        [xy(p) for p in tracks[track]["geometry"]["coordinates"]] if track else coords
    )
    if line.project(Point(coords[0])) > line.project(Point(coords[-1])):
        line = line.reverse()
    calls = [
        (stations[i]["properties"]["nombre"].split(" (")[0], line.project(Point(p)))
        for i, p in zip(ids, coords)
    ]
    assert calls == sorted(calls, key=lambda c: c[1]), calls
    save(name, line, calls)
json.dump(
    services, open("services.json", "w"), ensure_ascii=False, separators=(",", ":")
)
