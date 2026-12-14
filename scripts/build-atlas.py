"""Rebuild the bundled US reference map. pip install pyshp==3.1.14 shapely==2.2.0"""
import csv
import io
import json
import re
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import urlretrieve
from zipfile import ZipFile

import shapefile
from shapely.geometry import shape, box, mapping

CENSUS = 'https://www2.census.gov/'
SOURCES = {
    'tl_2024_us_primaryroads.zip': CENSUS + 'geo/tiger/TIGER2024/PRIMARYROADS/',
    'cb_2024_us_state_5m.zip': CENSUS + 'geo/tiger/GENZ2024/shp/',
    '2024_Gaz_place_national.zip': CENSUS + 'geo/docs/maps-data/data/gazetteer/2024_Gazetteer/',
    'sub-est2024.csv': CENSUS + 'programs-surveys/popest/datasets/2020-2024/cities/totals/',
}
OUTPUT = Path(__file__).resolve().parents[1] / 'data'


def write(name, value):
    path = OUTPUT / (name + '.json')
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(name, len(value), path.stat().st_size)


def places(folder):
    with (folder / 'sub-est2024.csv').open(encoding='latin1') as f:
        population = {r['STATE']+r['PLACE']: int(r['POPESTIMATE2024'])
                      for r in csv.DictReader(f) if r['SUMLEV'] == '162'}
    rows = []
    with ZipFile(folder / '2024_Gaz_place_national.zip') as z:
        source = io.TextIOWrapper(z.open(z.namelist()[0]), encoding='latin1')
        for line in list(source)[1:]:
            fields = line.strip().split('\t')
            code, key, _, name = fields[:4]
            name = re.sub(r' (?:CDP|city|municipality|borough|town|village|urban county|unified government|metropolitan government|municipio|consolidated government|city and borough)(?: \(balance\))?$', '', name)
            if name == 'Boise City' and code == 'ID':
                name = 'Boise'
            if name.startswith('Louisville/Jefferson'):
                name = 'Louisville'
            if name == 'Nashville-Davidson':
                name = 'Nashville'
            if code == 'AK':
                name = name.removesuffix(' Municipality')
            lat, lon = map(float, fields[-2:])
            rows.append([name, code, round(lat, 5), round(lon, 5), population.get(key, 0)])
    write('places', sorted(rows, key=lambda r: -r[4]))


def roads(folder):
    # Delta encode in 1/10000 degree units. This is an overview, never lane-level geometry.
    out = []
    with shapefile.Reader(str(folder / 'tl_2024_us_primaryroads.zip')) as source:
        for record in source.iterShapeRecords():
            kind, name = record.record.RTTYP, record.record.FULLNAME
            if kind not in 'IUS' or not name:
                continue
            match = re.search(r'I-\s*(\d+[A-Z]?)', name)
            if match:
                name = 'I-' + match[1]
            line = shape(record.shape.__geo_interface__).simplify(.0008, preserve_topology=False)
            for part in getattr(line, 'geoms', [line]):
                if part.length < .004:
                    continue
                x = y = 0
                deltas = []
                for lon, lat in part.coords:
                    a, b = round(lon*10000), round(lat*10000)
                    deltas.extend([a-x, b-y])
                    x, y = a, b
                out.append([name, kind, deltas])
    write('highways', out)


def rounded(coords):
    if isinstance(coords[0], (tuple, list)):
        return [rounded(p) for p in coords]
    return [round(x, 4) for x in coords]


def geography(folder):
    features = []
    with shapefile.Reader(str(folder / 'cb_2024_us_state_5m.zip')) as source:
        for record in source.iterShapeRecords():
            if int(record.record.STATEFP) > 56 or record.record.STUSPS == 'DC':
                continue
            geom = shape(record.shape.__geo_interface__).simplify(.007)
            data = mapping(geom)
            data['coordinates'] = rounded(data['coordinates'])
            features.append(dict(type='Feature', properties=dict(name=record.record.NAME, center=rounded(geom.representative_point().coords[0])), geometry=data))
    write('states', dict(type='FeatureCollection', features=features))
    region = box(-180, 15, -51, 73)
    water = {}
    for layer in ('land', 'lakes', 'rivers_lake_centerlines'):
        paths = []
        with shapefile.Reader(str(folder / (layer+'.zip'))) as source:
            for s in source.iterShapes():
                if not hasattr(s, 'bbox') or not region.intersects(box(*s.bbox)):
                    continue
                geom = shape(s.__geo_interface__).intersection(region).simplify(.017)
                for part in getattr(geom, 'geoms', [geom]):
                    if part.is_empty or part.length < .35:
                        continue
                    paths.append(rounded(list(getattr(part, 'exterior', part).coords)))
        water[layer] = paths
    # Supplement the national overview with generalized connecting roads.
    paths = []
    with shapefile.Reader(str(folder / 'roads.zip')) as source:
        for row in source.iterShapeRecords():
            if row.record.sov_a3 != 'USA' or row.record.type != 'Secondary Highway':
                continue
            geom = shape(row.shape.__geo_interface__).simplify(.008)
            for part in getattr(geom, 'geoms', [geom]):
                if part.length >= .08:
                    paths.append(rounded(list(part.coords)))
    water['secondary'] = paths
    write('terrain', water)


if __name__ == '__main__':
    with TemporaryDirectory() as tmp:
        for file, base in SOURCES.items():
            urlretrieve(base + file, Path(tmp) / file)
        for layer in ('land', 'lakes', 'rivers_lake_centerlines'):
            urlretrieve('https://naturalearth.s3.amazonaws.com/50m_physical/ne_50m_' + layer + '.zip', Path(tmp) / (layer+'.zip'))
        urlretrieve('https://naturalearth.s3.amazonaws.com/10m_cultural/ne_10m_roads.zip', Path(tmp) / 'roads.zip')
        places(Path(tmp))
        geography(Path(tmp))
        roads(Path(tmp))
