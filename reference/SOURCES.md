# Where to get every resource

## 1. Real map data (done for you by `scripts/fetch_geo.py`)

| Data | Source | Licence |
|---|---|---|
| Elevation, 30 m | Copernicus DEM GLO-30 on AWS (`copernicus-dem-30m`) | Free, attribution |
| Land cover, 10 m (forest, grass, shrub, water, farm...) | ESA WorldCover 2021 v200 on AWS (`esa-worldcover`) | CC BY 4.0 |
| Satellite colour, 10 m | Sentinel-2 L2A via Element 84 Earth Search | Free, attribution |

Note: Copernicus DEM is a surface model, so the forest canopy shows up as slightly higher ground. That is useful: it tells you where the tall trees are.

## 2. Photos of the place (you collect these)

Put them in `reference/photos/<topic>/` and write one line per photo in that folder's `captions.md`.

- **Wikimedia Commons:** search "Mambilla Plateau", "Ngel Nyaki", "Gembu", "Taraba". Free licences, can even be used in the app with credit.
- **iNaturalist:** search each species name, filter by place "Nigeria" or "Cameroon". Great for bark, leaves, flowers.
- **Flickr:** search "Mambilla", filter by Creative Commons licence.
- **Google Earth / Google Maps 3D and Street View:** take screenshots of ridges, forest patches and escarpments for **looking at only**. Do not ship them.
- **Research PDFs** (in `realism-brief.md`): the Chapman and Chapman book has forest profile drawings. Screenshot those pages into `reference/photos/01-forest-interior/`.
- **Your own contacts:** if anyone you know is in Taraba, ask for phone photos and 10-second videos. These are the best references you can get.

## 3. Video clips

- YouTube travel videos of Mambilla, Gembu and the Mambilla road are very useful for mood, light and mist.
- Use them for **reference only**: screen-record a few short bits (QuickTime: File > New Screen Recording), save to `reference/clips/`, then run `bash scripts/clips_to_frames.sh`.
- Claude Code cannot watch video. It can read the still frames and contact sheets the script makes.

## 4. Textures, sky and sound (safe to ship)

- **Poly Haven** (CC0): HDRI skies, ground, bark, rock textures. https://polyhaven.com
- **ambientCG** (CC0): more ground and bark textures. https://ambientcg.com
- **xeno-canto:** real bird calls by species. Licences vary (many are non-commercial), so record each one in `ASSET_LICENSES.md`.
- **Freesound:** wind, rain, stream sounds. Check each licence.
