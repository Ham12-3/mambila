# Real map data (already downloaded for you)

Area: 11.00 to 11.12 E, 7.03 to 7.14 N. About 13.3 km x 12.2 km, centred on Ngel Nyaki Forest Reserve.
Grid: 1332 x 1223 pixels, 10 m per pixel, UTM zone 32N (EPSG:32632). North is up.
All files below line up pixel for pixel.

Look at `overview.jpg` first: elevation, land cover and satellite side by side, with the camera spots from `viewpoints.json` marked.

| File | What it is |
|---|---|
| `terrain/height.f32` | Height in metres for every pixel. float32, little-endian, row 0 = north. Load with `new Float32Array(await (await fetch(url)).arrayBuffer())` |
| `terrain/heightmap_16bit.png` | Same heights as a 16-bit PNG (for Blender or other tools). Convert with the rule in `terrain.json` |
| `terrain/terrain.json` | Size, metres per pixel, min and max height (about 874 m to 1,841 m) |
| `terrain/hillshade.png` | Shaded relief picture, just to look at |
| `landcover/classes.png` | 8-bit class id per pixel: 10 forest, 20 shrub, 30 grass, 40 farm, 50 built, 60 bare, 80 water, 90 wetland |
| `landcover/mask_*.png` | One black/white mask per class. Use these to place trees, grass and farms |
| `landcover/landcover.json` | Percent of the area per class (grass about 56%, forest about 41%, farm about 2%) |
| `satellite/satellite_rgb.jpg` | Real colour from space, Sentinel-2, 16 Dec 2026, 0% cloud. Dry season, so grass is brown |
| `terrain_far/height_far.f32` | The horizon ring: heights of a 160 km square round the area, 200 m pixels (800 x 800), same layout as `height.f32`. Copernicus DEM GLO-90. Where it sits: `terrain_far/far.json` (`offset_from_main_m`) |
| `terrain_far/classes_far.png` | WorldCover class per far pixel (from the map's coarse overview), to colour the far land |
| `satellite_wet/satellite_rgb.jpg` | Wet-season colour for `?season=wet`: a cloud-free median of 8 Sentinel-2 scenes from June to October 2023-2026 (each pixel from the looks the scene classification calls clear). Made by `fetch_geo.py --wet-season` |
| `roads/roads.json` | OpenStreetMap roads in and round the area as polylines in app metres (`fetch_geo.py --roads`), (c) OpenStreetMap contributors, ODbL |
| `satellite/nbr.png` | Burn ratio from the same scene (near-infrared vs short-wave infrared), value = (NBR + 1) x 127.5. Low = freshly burnt grass: the dark purple-brown patches in the colour image are burn scars |

## Three.js convention

- World x = metres east from the west edge. World z = metres south from the north edge.
- World y = real altitude minus `min_height_m`. So the lowest point in the area is y = 0.
- Heights are a surface model, so the tops of forest blocks are about 15 to 30 m "higher" than the ground under them. When placing trees on forest pixels, lower the ground there by a canopy offset (start with 20 m) and smooth the edges, or the trees will float.

## Refresh or make a bigger area

```
python3 scripts/fetch_geo.py                    # this area again
python3 scripts/fetch_geo.py --preset plateau   # the whole plateau, 30 m pixels
python3 scripts/fetch_geo.py --months 7 8 9 --max-cloud 40   # try for a wet-season (green) satellite image
python3 scripts/fetch_geo.py --far-only         # the horizon ring only (four GLO-90 tiles, about 21 MB)
python3 scripts/fetch_geo.py --wet-season       # the wet-season colour image only (data/satellite_wet/)
```

## Credits (must be shown in the app's credits screen)

- Copernicus DEM GLO-30, provided under COPERNICUS by the European Union and ESA
- Copernicus DEM GLO-90 (the far horizon), provided under COPERNICUS by the European Union and ESA
- (c) ESA WorldCover project / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium (CC BY 4.0)
- Contains modified Copernicus Sentinel data (2023-2026), via Element 84 Earth Search
- Roads: (c) OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright)
