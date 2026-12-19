#!/usr/bin/env python3
"""
Download real elevation, land cover and satellite colour for the Mambilla area,
and put them all on ONE shared metre grid that Three.js and Blender can use.

Outputs (all the same size, same grid, north up):
  data/terrain/height.f32           float32 little-endian, metres above sea level, row 0 = north
  data/terrain/heightmap_16bit.png  same heights scaled to 0..65535 (min..max in terrain.json)
  data/terrain/hillshade.png        shaded relief preview (for you and Claude to look at)
  data/terrain/terrain.json         grid size, metres per pixel, min/max height, bbox, CRS
  data/landcover/classes.png        WorldCover class id per pixel (10 tree, 20 shrub, 30 grass, ...)
  data/landcover/preview.png        coloured preview
  data/landcover/mask_<name>.png    0/255 masks: forest, shrub, grass, farm, built, bare, water, wetland
  data/satellite/satellite_rgb.jpg  Sentinel-2 true colour
  data/satellite/satellite.json     which scenes were used
  data/satellite/nbr.png            Normalised Burn Ratio from the same scenes: value = (NBR + 1) * 127.5
                                    (low = recently burnt grass; burn scars show as dark patches in the colour)

Install once:  python3 -m pip install rasterio pystac-client pillow numpy
Run:           python3 scripts/fetch_geo.py                     (Ngel Nyaki, 12 km x 12 km, 10 m pixels)
               python3 scripts/fetch_geo.py --preset plateau     (whole plateau, 30 m pixels)
               python3 scripts/fetch_geo.py --bbox 11.00 7.03 11.12 7.14 --res 5
               python3 scripts/fetch_geo.py --skip terrain landcover satellite   (burn ratio only)
               python3 scripts/fetch_geo.py --far-only                  (the far ring only, see below)
               python3 scripts/fetch_geo.py --wet-season                (a wet-season colour image, see below)
               python3 scripts/fetch_geo.py --roads                     (OpenStreetMap roads, see below)

Roads (--roads): every OpenStreetMap highway way in the area (Overpass API), as polylines on the app's grid, into
  data/roads/roads.json. (c) OpenStreetMap contributors, ODbL 1.0.

Wet season (--wet-season): a cloud-free mosaic of the least cloudy Sentinel-2 scenes from June to October (each pixel
  from the first scene whose scene classification calls it clear) into data/satellite_wet/ (satellite_rgb.jpg and
  satellite.json, same grid), for the app's ?season=wet. Nothing else is touched.

Far ring (--far-only, or every full run): coarse real terrain for the horizon, past the edge of the main grid:
  data/terrain_far/height_far.f32   float32, 200 m pixels, 160 km square centred on the main grid, same CRS
  data/terrain_far/classes_far.png  WorldCover class per pixel (from the map's coarse overview)
  data/terrain_far/hillshade_far.png, far.json (size, metres per pixel, offset from the main grid's top-left)
  From Copernicus DEM GLO-90 (four 1-degree tiles, about 5 MB each).
"""
import argparse
import json
import math
import os
import sys
import urllib.parse
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image

try:
    import rasterio
    from rasterio.merge import merge
    from rasterio.transform import from_origin
    from rasterio.warp import Resampling, reproject, transform_bounds
except ImportError:
    sys.exit("Missing rasterio. Run: python3 -m pip install rasterio pystac-client pillow numpy")

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"

PRESETS = {
    # lon_min, lat_min, lon_max, lat_max, metres per pixel
    "ngel-nyaki": (11.00, 7.03, 11.12, 7.14, 10.0),
    "plateau": (10.85, 6.55, 11.85, 7.40, 30.0),
}

WORLDCOVER = {
    10: ("forest", (0, 100, 0)),
    20: ("shrub", (255, 187, 34)),
    30: ("grass", (255, 255, 76)),
    40: ("farm", (240, 150, 255)),
    50: ("built", (250, 0, 0)),
    60: ("bare", (180, 180, 180)),
    70: ("snow", (240, 240, 240)),
    80: ("water", (0, 100, 200)),
    90: ("wetland", (0, 150, 160)),
    95: ("mangrove", (0, 207, 117)),
    100: ("moss", (250, 230, 160)),
}


def log(msg):
    print(f"[fetch_geo] {msg}", flush=True)


def download(url, dest: Path):
    if dest.exists() and dest.stat().st_size > 0:
        log(f"cached  {dest.name}")
        return dest
    dest.parent.mkdir(parents=True, exist_ok=True)
    log(f"download {url}")
    tmp = dest.with_suffix(dest.suffix + ".part")
    with urllib.request.urlopen(url, timeout=120) as r, open(tmp, "wb") as f:
        while True:
            chunk = r.read(1 << 20)
            if not chunk:
                break
            f.write(chunk)
    tmp.rename(dest)
    return dest


def utm_epsg(lon, lat):
    zone = int((lon + 180) // 6) + 1
    return (32600 if lat >= 0 else 32700) + zone


def build_grid(bbox, res):
    """Square-pixel UTM grid covering the lon/lat bbox."""
    lon0, lat0, lon1, lat1 = bbox
    epsg = utm_epsg((lon0 + lon1) / 2, (lat0 + lat1) / 2)
    crs = f"EPSG:{epsg}"
    x0, y0, x1, y1 = transform_bounds("EPSG:4326", crs, lon0, lat0, lon1, lat1)
    width = int(math.ceil((x1 - x0) / res))
    height = int(math.ceil((y1 - y0) / res))
    transform = from_origin(x0, y1, res, res)
    return {"crs": crs, "epsg": epsg, "transform": transform, "width": width, "height": height,
            "x0": x0, "y1": y1, "res": res}


def warp_to_grid(src_paths, grid, resampling, dtype, nodata=None):
    out = np.zeros((grid["height"], grid["width"]), dtype=dtype)
    if nodata is not None:
        out[:] = nodata
    srcs = [rasterio.open(p) for p in src_paths]
    try:
        if len(srcs) > 1:
            mosaic, mtrans = merge(srcs)
            src_arr, src_trans, src_crs = mosaic[0], mtrans, srcs[0].crs
        else:
            src_arr, src_trans, src_crs = srcs[0].read(1), srcs[0].transform, srcs[0].crs
        reproject(src_arr, out, src_transform=src_trans, src_crs=src_crs,
                  dst_transform=grid["transform"], dst_crs=grid["crs"],
                  resampling=resampling, dst_nodata=nodata)
    finally:
        for s in srcs:
            s.close()
    return out


# ---------- terrain ----------

def padded(bbox, pad=0.02):
    # the metre grid sticks out slightly past the lon/lat box, so fetch a little extra
    lon0, lat0, lon1, lat1 = bbox
    return lon0 - pad, lat0 - pad, lon1 + pad, lat1 + pad


def dem_tiles(bbox):
    lon0, lat0, lon1, lat1 = padded(bbox)
    names = []
    for lat in range(math.floor(lat0), math.floor(lat1 - 1e-9) + 1):
        for lon in range(math.floor(lon0), math.floor(lon1 - 1e-9) + 1):
            ns = f"N{lat:02d}" if lat >= 0 else f"S{-lat:02d}"
            ew = f"E{lon:03d}" if lon >= 0 else f"W{-lon:03d}"
            names.append(f"Copernicus_DSM_COG_10_{ns}_00_{ew}_00_DEM")
    return names


def hillshade(h, res, azimuth=315, altitude=45):
    gy, gx = np.gradient(h, res)
    slope = np.pi / 2 - np.arctan(np.hypot(gx, gy))
    aspect = np.arctan2(-gx, gy)
    az, alt = np.radians(azimuth), np.radians(altitude)
    shaded = np.sin(alt) * np.sin(slope) + np.cos(alt) * np.cos(slope) * np.cos(az - aspect)
    return np.clip(shaded * 255, 0, 255).astype(np.uint8)


def do_terrain(bbox, grid, out, dem_file=None):
    if dem_file:
        paths = [Path(dem_file)]
    else:
        paths = []
        for name in dem_tiles(bbox):
            url = f"https://copernicus-dem-30m.s3.amazonaws.com/{name}/{name}.tif"
            paths.append(download(url, RAW / "dem" / f"{name}.tif"))
    h = warp_to_grid(paths, grid, Resampling.cubic, np.float32, nodata=np.float32(-9999))
    bad = h <= -9000
    if bad.any():
        log(f"warning: {bad.mean():.1%} of pixels had no elevation; filled with the median")
        h[bad] = np.median(h[~bad]) if (~bad).any() else 0
    d = out / "terrain"
    d.mkdir(parents=True, exist_ok=True)
    h.astype("<f4").tofile(d / "height.f32")
    hmin, hmax = float(h.min()), float(h.max())
    span = max(hmax - hmin, 1e-6)
    Image.fromarray(np.round((h - hmin) / span * 65535).astype(np.uint16)).save(d / "heightmap_16bit.png")
    Image.fromarray(hillshade(h, grid["res"])).save(d / "hillshade.png")
    meta = {
        "description": "Real elevation from Copernicus DEM GLO-30 (surface model, includes canopy).",
        "width_px": grid["width"], "height_px": grid["height"],
        "metres_per_pixel": grid["res"],
        "width_m": grid["width"] * grid["res"], "height_m": grid["height"] * grid["res"],
        "min_height_m": hmin, "max_height_m": hmax,
        "heightmap_16bit_rule": "metres = min_height_m + (value / 65535) * (max_height_m - min_height_m)",
        "height_f32_layout": "row-major float32 little-endian, row 0 = north edge, column 0 = west edge",
        "bbox_lonlat": list(bbox), "crs": grid["crs"],
        "utm_origin_top_left": [grid["x0"], grid["y1"]],
        "attribution": "Copernicus DEM GLO-30, produced using Copernicus WorldDEM-30 (c) DLR e.V. 2010-2014 and (c) Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA",
    }
    (d / "terrain.json").write_text(json.dumps(meta, indent=2))
    log(f"terrain: {grid['width']}x{grid['height']} px, {hmin:.0f} to {hmax:.0f} m")
    return meta


# ---------- far ring ----------

def do_far(grid, out, half_m=80_000.0, res=200.0):
    """Coarse real terrain and land cover round the main grid, for the horizon (the app draws it past the main grid)."""
    cx = grid["x0"] + grid["width"] * grid["res"] / 2
    cy = grid["y1"] - grid["height"] * grid["res"] / 2
    n = int(round(2 * half_m / res))
    fx0, fy1 = cx - half_m, cy + half_m
    far = {"crs": grid["crs"], "transform": from_origin(fx0, fy1, res, res), "width": n, "height": n,
           "x0": fx0, "y1": fy1, "res": res}
    lon0, lat0, lon1, lat1 = transform_bounds(grid["crs"], "EPSG:4326", fx0, fy1 - n * res, fx0 + n * res, fy1)
    paths = []
    for lat in range(math.floor(lat0), math.floor(lat1) + 1):
        for lon in range(math.floor(lon0), math.floor(lon1) + 1):
            ns = f"N{lat:02d}" if lat >= 0 else f"S{-lat:02d}"
            ew = f"E{lon:03d}" if lon >= 0 else f"W{-lon:03d}"
            name = f"Copernicus_DSM_COG_30_{ns}_00_{ew}_00_DEM"
            paths.append(download(f"https://copernicus-dem-90m.s3.amazonaws.com/{name}/{name}.tif", RAW / "dem90" / f"{name}.tif"))
    h = warp_to_grid(paths, far, Resampling.average, np.float32, nodata=np.float32(-9999))
    bad = h <= -9000
    if bad.any():
        log(f"far: {bad.mean():.1%} of pixels had no elevation; filled with the median")
        h[bad] = np.median(h[~bad])
    d = out / "terrain_far"
    d.mkdir(parents=True, exist_ok=True)
    h.astype("<f4").tofile(d / "height_far.f32")
    Image.fromarray(hillshade(h, res)).save(d / "hillshade_far.png")

    # Land cover from WorldCover's coarse overview (16x: about 160 m), so only a few MB are read.
    cls = np.zeros((n, n), dtype=np.uint8)
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif"):
        for name in worldcover_tiles((lon0, lat0, lon1, lat1)):
            url = f"/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/{name}.tif"
            log(f"far: land cover tile {name} (coarse overview, streamed)")
            with rasterio.open(url, overview_level=3) as src:
                part = np.zeros_like(cls)
                reproject(rasterio.band(src, 1), part, dst_transform=far["transform"], dst_crs=far["crs"],
                          resampling=Resampling.mode, dst_nodata=0)
                cls = np.where(part > 0, part, cls)
    Image.fromarray(cls).save(d / "classes_far.png")
    meta = {
        "description": "Coarse real elevation for the horizon ring, past the main grid. Copernicus DEM GLO-90.",
        "width_px": n, "height_px": n, "metres_per_pixel": res,
        "offset_from_main_m": [fx0 - grid["x0"], grid["y1"] - fy1],
        "offset_rule": "app x = offset[0] + column * metres_per_pixel (east), app z = offset[1] + row * metres_per_pixel (south)",
        "height_f32_layout": "row-major float32 little-endian, row 0 = north edge, column 0 = west edge",
        "min_height_m": float(h.min()), "max_height_m": float(h.max()),
        "crs": grid["crs"], "bbox_lonlat": [lon0, lat0, lon1, lat1],
        "attribution": "Copernicus DEM GLO-90, produced using Copernicus WorldDEM-90 (c) DLR e.V. 2010-2014 and (c) Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA; (c) ESA WorldCover project / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium. CC BY 4.0",
    }
    (d / "far.json").write_text(json.dumps(meta, indent=2))
    log(f"far: {n}x{n} px at {res:.0f} m, {h.min():.0f} to {h.max():.0f} m")


# ---------- roads ----------

def do_roads(bbox, grid, out):
    """OpenStreetMap roads (highway=*) as polylines in app metres (x east of the grid's west edge, z south of its north edge)."""
    from rasterio.warp import transform as warp_xy
    lon0, lat0, lon1, lat1 = padded(bbox)
    q = f"""[out:json][timeout:90];(way["highway"]({lat0},{lon0},{lat1},{lon1}););out tags geom;"""
    data = None
    for url in ("https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"):
        try:
            req = urllib.request.Request(url, data=urllib.parse.urlencode({"data": q}).encode(), headers={"User-Agent": "mambilla-3d-fetch-geo/0.1"})
            with urllib.request.urlopen(req, timeout=180) as r:
                data = json.load(r)
            break
        except Exception as e:
            log(f"roads: {url} failed ({e})")
    if data is None:
        sys.exit("roads: no Overpass server answered; try again later")
    roads = []
    for e in data["elements"]:
        g = e.get("geometry") or []
        if len(g) < 2:
            continue
        xs, ys = warp_xy("EPSG:4326", grid["crs"], [p["lon"] for p in g], [p["lat"] for p in g])
        pts = [[round(x - grid["x0"], 1), round(grid["y1"] - y, 1)] for x, y in zip(xs, ys)]
        t = e.get("tags", {})
        roads.append({"id": e["id"], "highway": t.get("highway"), "surface": t.get("surface"), "name": t.get("name"), "points": pts})
    d = out / "roads"
    d.mkdir(parents=True, exist_ok=True)
    (d / "roads.json").write_text(json.dumps({
        "attribution": "(c) OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright)",
        "note": "x east and z south in metres from the top-left of data/terrain (the app's coordinates)",
        "roads": roads,
    }))
    log(f"roads: {len(roads)} ways, " + ", ".join(f"{k} {v}" for k, v in sorted({r['highway']: sum(1 for x in roads if x['highway'] == r['highway']) for r in roads}.items())))


# ---------- land cover ----------

def worldcover_tiles(bbox):
    lon0, lat0, lon1, lat1 = padded(bbox)
    names = set()
    for lat in range(math.floor(lat0 / 3) * 3, math.floor((lat1 - 1e-9) / 3) * 3 + 1, 3):
        for lon in range(math.floor(lon0 / 3) * 3, math.floor((lon1 - 1e-9) / 3) * 3 + 1, 3):
            ns = f"N{lat:02d}" if lat >= 0 else f"S{-lat:02d}"
            ew = f"E{lon:03d}" if lon >= 0 else f"W{-lon:03d}"
            names.add(f"ESA_WorldCover_10m_2021_v200_{ns}{ew}_Map")
    return sorted(names)


def do_landcover(bbox, grid, out, lc_file=None):
    if lc_file:
        paths = [Path(lc_file)]
    else:
        paths = []
        for name in worldcover_tiles(bbox):
            # Tiles are about 100-300 MB; we read only the window we need over HTTP.
            paths.append(f"/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/{name}.tif")
            log(f"land cover tile {name} (streamed, only our area is read)")
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif"):
        cls = np.zeros((grid["height"], grid["width"]), dtype=np.uint8)
        for p in paths:
            with rasterio.open(p) as src:
                part = np.zeros_like(cls)
                reproject(rasterio.band(src, 1), part, dst_transform=grid["transform"],
                          dst_crs=grid["crs"], resampling=Resampling.nearest, dst_nodata=0)
                cls = np.where(part > 0, part, cls)
    d = out / "landcover"
    d.mkdir(parents=True, exist_ok=True)
    Image.fromarray(cls).save(d / "classes.png")
    rgb = np.zeros(cls.shape + (3,), dtype=np.uint8)
    counts = {}
    for cid, (name, col) in WORLDCOVER.items():
        m = cls == cid
        rgb[m] = col
        if m.any():
            counts[name] = round(float(m.mean()) * 100, 2)
            Image.fromarray((m * 255).astype(np.uint8)).save(d / f"mask_{name}.png")
    Image.fromarray(rgb).save(d / "preview.png")
    (d / "landcover.json").write_text(json.dumps({
        "classes": {str(k): v[0] for k, v in WORLDCOVER.items()},
        "percent_of_area": counts,
        "attribution": "(c) ESA WorldCover project / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium. CC BY 4.0",
    }, indent=2))
    log("land cover %: " + ", ".join(f"{k} {v}" for k, v in sorted(counts.items(), key=lambda x: -x[1])))


# ---------- satellite ----------

def s3_to_https(href):
    if href.startswith("s3://"):
        bucket, key = href[5:].split("/", 1)
        return f"https://{bucket}.s3.us-west-2.amazonaws.com/{key}"
    return href


def do_satellite(bbox, grid, out, dates, max_cloud, months, folder="satellite", clear_only=False):
    try:
        from pystac_client import Client
    except ImportError:
        log("skipping satellite: pip install pystac-client")
        return
    client = Client.open("https://earth-search.aws.element84.com/v1")
    items = []
    for coll in ("sentinel-2-l2a", "sentinel-2-c1-l2a"):
        try:
            search = client.search(collections=[coll], bbox=list(bbox), datetime=dates,
                                   query={"eo:cloud_cover": {"lt": max_cloud}}, max_items=200)
            items = list(search.items())
        except Exception as e:
            log(f"{coll}: search failed ({e})")
            items = []
        if items:
            log(f"{coll}: {len(items)} scenes under {max_cloud}% cloud")
            break
    if months:
        items = [i for i in items if i.datetime and i.datetime.month in months]
    if not items:
        log("no satellite scenes found; try --max-cloud 40 or a wider --dates range")
        return
    items.sort(key=lambda i: i.properties.get("eo:cloud_cover", 100))
    rgb = np.zeros((3, grid["height"], grid["width"]), dtype=np.uint8)
    used = []
    stack, used_first, first = [], [], None
    with rasterio.Env(AWS_NO_SIGN_REQUEST="YES", GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR"):
        for it in items[:(14 if clear_only else 8)]:
            asset = it.assets.get("visual")
            if asset is None:
                continue
            href = "/vsicurl/" + s3_to_https(asset.href)
            try:
                with rasterio.open(href) as src:
                    part = np.zeros_like(rgb)
                    for b in range(3):
                        reproject(rasterio.band(src, b + 1), part[b], dst_transform=grid["transform"],
                                  dst_crs=grid["crs"], resampling=Resampling.bilinear, dst_nodata=0)
                ok = part.sum(axis=0) > 0
                if clear_only:
                    # Only pixels the scene classification calls clear (vegetation, bare, water), with the cloud and
                    # shadow mask grown by about 60 m, as cloud edges and thin shadows are often missed.
                    scl_asset = it.assets.get("scl")
                    if scl_asset is None:
                        continue
                    with rasterio.open("/vsicurl/" + s3_to_https(scl_asset.href)) as src:
                        scl = np.zeros((grid["height"], grid["width"]), dtype=np.uint8)
                        reproject(rasterio.band(src, 1), scl, dst_transform=grid["transform"], dst_crs=grid["crs"],
                                  resampling=Resampling.nearest, dst_nodata=0)
                    bad = ~np.isin(scl, (4, 5, 6))
                    for _ in range(6):
                        bad = bad | np.roll(bad, 1, 0) | np.roll(bad, -1, 0) | np.roll(bad, 1, 1) | np.roll(bad, -1, 1)
                    ok &= ~bad
            except Exception as e:
                log(f"skip {it.id}: {e}")
                continue
            if clear_only:
                # Keep every clear look at each pixel; the median of them is taken below (drops leftover cloud wisps
                # and shadows that the classification missed in one scene but not in the others).
                lum = part.astype(np.float32).mean(axis=0)
                ok &= (lum > 12) & (lum < 165)
                look = part.astype(np.float32)
                look[:, ~ok] = np.nan
                stack.append(look)
                if not used_first:
                    first = part.copy(); used_first.append(1)
                used.append({"id": it.id, "date": str(it.datetime), "cloud_cover": it.properties.get("eo:cloud_cover")})
                seen = np.isfinite(np.stack([l[0] for l in stack])).sum(axis=0)
                log(f"used {it.id} ({it.properties.get('eo:cloud_cover')}% cloud), pixels seen clear at least twice {np.mean(seen >= 2):.1%}")
                if len(stack) >= 10 or (len(stack) >= 4 and np.mean(seen >= 3) > 0.99):
                    break
                continue
            empty = rgb.sum(axis=0) == 0
            fill = empty & ok
            rgb[:, fill] = part[:, fill]
            used.append({"id": it.id, "date": str(it.datetime), "cloud_cover": it.properties.get("eo:cloud_cover")})
            coverage = 1 - (rgb.sum(axis=0) == 0).mean()
            log(f"used {it.id} ({it.properties.get('eo:cloud_cover')}% cloud), coverage {coverage:.1%}")
            if coverage > 0.995:
                break
    if clear_only and stack:
        import warnings
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", RuntimeWarning)
            med = np.nanmedian(np.stack(stack), axis=0)
        never = ~np.isfinite(med[0])
        med[:, never] = first[:, never]
        log(f"median of {len(stack)} scenes; {never.mean():.2%} of pixels never seen clear (first scene used there)")
        rgb = np.clip(np.round(med), 0, 255).astype(np.uint8)
    d = out / folder
    d.mkdir(parents=True, exist_ok=True)
    Image.fromarray(np.moveaxis(rgb, 0, -1)).save(d / "satellite_rgb.jpg", quality=92)
    (d / "satellite.json").write_text(json.dumps({
        "scenes": used,
        "note": "Least cloudy scenes first. Cloud shadows may remain; use this for large-scale colour only.",
        "attribution": "Contains modified Copernicus Sentinel data, processed via Element 84 Earth Search",
    }, indent=2))


def do_burn(grid, out):
    """Normalised Burn Ratio (NIR - SWIR2) / (NIR + SWIR2) from the scenes in satellite.json, so it lines
    up with satellite_rgb.jpg. Fresh burn scars are below about -0.05; unburnt dry grass is near 0.15."""
    from pystac_client import Client
    d = out / "satellite"
    meta_path = d / "satellite.json"
    if not meta_path.exists():
        log("burn ratio needs satellite.json: run the satellite step first")
        return
    meta = json.loads(meta_path.read_text())
    ids = [s["id"] for s in meta["scenes"]]
    client = Client.open("https://earth-search.aws.element84.com/v1")
    items = {i.id: i for coll in ("sentinel-2-l2a", "sentinel-2-c1-l2a")
             for i in client.search(collections=[coll], ids=ids).items()}
    nbr = np.full((grid["height"], grid["width"]), np.nan, dtype=np.float32)
    with rasterio.Env(AWS_NO_SIGN_REQUEST="YES", GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR"):
        for sid in ids:  # same order as the colour image: first scene wins
            it = items.get(sid)
            if it is None:
                log(f"burn ratio: scene {sid} not found")
                continue
            bands = {}
            for b in ("nir08", "swir22"):
                a = np.zeros((grid["height"], grid["width"]), dtype=np.float32)
                with rasterio.open("/vsicurl/" + s3_to_https(it.assets[b].href)) as src:
                    reproject(rasterio.band(src, 1), a, dst_transform=grid["transform"], dst_crs=grid["crs"],
                              resampling=Resampling.bilinear, dst_nodata=0)
                bands[b] = a
            valid = (bands["nir08"] > 0) & (bands["swir22"] > 0) & np.isnan(nbr)
            part = (bands["nir08"] - bands["swir22"]) / np.maximum(bands["nir08"] + bands["swir22"], 1)
            nbr[valid] = part[valid]
            log(f"burn ratio from {sid}, coverage {np.mean(~np.isnan(nbr)):.1%}")
    nbr = np.nan_to_num(nbr, nan=1.0)  # no data: treat as not burnt
    Image.fromarray(np.round((np.clip(nbr, -1, 1) + 1) * 127.5).astype(np.uint8)).save(d / "nbr.png")
    meta["nbr"] = {"file": "nbr.png", "encoding": "value = (NBR + 1) * 127.5",
                   "bands": "Sentinel-2 B8A (nir08) and B12 (swir22)"}
    meta_path.write_text(json.dumps(meta, indent=2))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--preset", choices=PRESETS, default="ngel-nyaki")
    ap.add_argument("--bbox", nargs=4, type=float, metavar=("LON_MIN", "LAT_MIN", "LON_MAX", "LAT_MAX"))
    ap.add_argument("--res", type=float, help="metres per pixel (default from preset)")
    ap.add_argument("--out", default=str(ROOT / "data"))
    ap.add_argument("--skip", nargs="*", default=[], choices=["terrain", "landcover", "satellite", "burn"])
    ap.add_argument("--dates", default="2022-01-01/2026-12-31")
    ap.add_argument("--months", nargs="*", type=int, help="only use scenes from these months, e.g. --months 11 12 1")
    ap.add_argument("--max-cloud", type=float, default=15)
    ap.add_argument("--dem-file", help="use a local DEM GeoTIFF instead of downloading")
    ap.add_argument("--landcover-file", help="use a local WorldCover GeoTIFF instead of streaming")
    ap.add_argument("--far-only", action="store_true", help="make only the far ring (data/terrain_far/)")
    ap.add_argument("--wet-season", action="store_true", help="make only a wet-season colour image (data/satellite_wet/)")
    ap.add_argument("--roads", action="store_true", help="fetch only the OpenStreetMap roads (data/roads/)")
    a = ap.parse_args()

    p = PRESETS[a.preset]
    bbox = tuple(a.bbox) if a.bbox else p[:4]
    res = a.res or p[4]
    grid = build_grid(bbox, res)
    out = Path(a.out)
    log(f"area {bbox}, {res} m/px, grid {grid['width']}x{grid['height']} in {grid['crs']}")
    if grid["width"] * grid["height"] > 64_000_000:
        sys.exit("Grid is too big. Use a larger --res or a smaller --bbox.")

    if a.far_only:
        do_far(grid, out)
        return
    if a.roads:
        do_roads(bbox, grid, out)
        return
    if a.wet_season:
        do_satellite(bbox, grid, out, a.dates, max(a.max_cloud, 40), {6, 7, 8, 9, 10}, folder="satellite_wet", clear_only=True)
        return
    if "terrain" not in a.skip:
        do_terrain(bbox, grid, out, a.dem_file)
    if "landcover" not in a.skip:
        do_landcover(bbox, grid, out, a.landcover_file)
    if "satellite" not in a.skip:
        do_satellite(bbox, grid, out, a.dates, a.max_cloud, set(a.months) if a.months else None)
    if "burn" not in a.skip:
        do_burn(grid, out)
    if "terrain" not in a.skip and a.preset == "ngel-nyaki" and not a.bbox:
        do_far(grid, out)
    log(f"done. Files are in {out}")


if __name__ == "__main__":
    main()
