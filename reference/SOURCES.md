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

## 5. Species photos fetched by Claude

| File | Source | Licence | Credit |
|---|---|---|---|
| species/pouteria-altissima/herbarium-ngel-nyaki-LUH9591.jpg | Lagos University Herbarium specimen LUH 9591, via GBIF occurrence 3999609362 (https://www.gbif.org/occurrence/3999609362) | CC BY-NC-SA 4.0 (reference only, never ship) | G. Nodza, Lagos University Herbarium |
| species/pouteria-altissima/herbarium-guinea-WAG1829396.jpg | Naturalis Biodiversity Center, WAG.1829396 (https://medialib.naturalis.nl/file/id/WAG.1829396/format/large) | CC0 | Naturalis Biodiversity Center |
| species/pouteria-altissima/herbarium-cameroon-BR0000020184872.jpg | Meise Botanic Garden, BR0000020184872 (https://oxalis.br.fgov.be/images/BR0/000/020/184/872/BR0000020184872.jpg) | CC BY 4.0 | Meise Botanic Garden |
| species/polyscias-fulva/crown-below-lowveld-garden-ZA.jpg | Wikimedia Commons, File:Polyscias fulva, Laeveld NBT.jpg (https://commons.wikimedia.org/wiki/File:Polyscias_fulva,_Laeveld_NBT.jpg) | CC BY-SA 3.0 | Karen Wiebe |
| species/polyscias-fulva/young-tree-leaves-kabarole-UG.jpg | iNaturalist observation 198409991 (https://www.inaturalist.org/observations/198409991) | CC0 | erwinsieben |
| species/polyscias-fulva/crown-candelabra-buikwe-UG.jpg | iNaturalist observation 201367088 (https://www.inaturalist.org/observations/201367088) | CC0 | erwinsieben |
| species/polyscias-fulva/whole-tree-above-forest-ndorwa-UG.jpg | iNaturalist observation 240900790 (https://www.inaturalist.org/observations/240900790) | CC BY 4.0 | Elliot Greiner |
| species/polyscias-fulva/whole-tree-mist-mulanje-MW.jpg | iNaturalist observation 242554642, photo 1 (https://www.inaturalist.org/observations/242554642) | CC BY-SA 4.0 | Tony Rebelo |
| species/polyscias-fulva/emergent-over-scrub-mulanje-MW.jpg | iNaturalist observation 242554642, photo 2 (https://www.inaturalist.org/observations/242554642) | CC BY-SA 4.0 | Tony Rebelo |
| species/polyscias-fulva/sapling-leaves-mulanje-MW.jpg | iNaturalist observation 242561370 (https://www.inaturalist.org/observations/242561370) | CC BY-SA 4.0 | Tony Rebelo |
| species/polyscias-fulva/crown-from-above-mulanje-MW.jpg | iNaturalist observation 242697322, photo 1 (https://www.inaturalist.org/observations/242697322) | CC BY-SA 4.0 | Tony Rebelo |
| species/polyscias-fulva/trunk-and-branches-nyamasheke-RW.jpg | iNaturalist observation 341695147 (https://www.inaturalist.org/observations/341695147) | CC BY 4.0 | Jean Jacques Godon |
| species/carapa-grandiflora/trunk-crown-fruit-oku-CM-NC.jpg | iNaturalist observation 45073925, photo 1 (https://www.inaturalist.org/observations/45073925) | CC BY-NC 4.0 (reference only, never ship) | Berit Gehrke |
| species/carapa-grandiflora/crown-fruit-oku-CM-NC.jpg | iNaturalist observation 45073925, photo 2 (https://www.inaturalist.org/observations/45073925) | CC BY-NC 4.0 (reference only, never ship) | Berit Gehrke |
| species/carapa-grandiflora/young-trees-butare-RW-NC.jpg | iNaturalist observation 260792449 (https://www.inaturalist.org/observations/260792449) | CC BY-NC 4.0 (reference only, never ship) | Yves Shema |
| species/carapa-grandiflora/sapling-leaves-cyamudongo-RW-NC.jpg | iNaturalist observation 180304929, photo 1 (https://www.inaturalist.org/observations/180304929) | CC BY-NC 4.0 (reference only, never ship) | Samuel Nshutiyayesu |
| species/carapa-grandiflora/leaves-flowers-cyamudongo-RW-NC.jpg | iNaturalist observation 180304929, photo 2 (https://www.inaturalist.org/observations/180304929) | CC BY-NC 4.0 (reference only, never ship) | Samuel Nshutiyayesu |
| species/carapa-grandiflora/branches-leaflets-below-cyamudongo-RW-NC.jpg | iNaturalist observation 180304929, photo 3 (https://www.inaturalist.org/observations/180304929) | CC BY-NC 4.0 (reference only, never ship) | Samuel Nshutiyayesu |
| species/carapa-grandiflora/flowers-closeup-cyamudongo-RW-NC.jpg | iNaturalist observation 180304929, photo 4 (https://www.inaturalist.org/observations/180304929) | CC BY-NC 4.0 (reference only, never ship) | Samuel Nshutiyayesu |
| species/carapa-grandiflora/crown-below-flowers-cyamudongo-RW-NC.jpg | iNaturalist observation 180304929, photo 5 (https://www.inaturalist.org/observations/180304929) | CC BY-NC 4.0 (reference only, never ship) | Samuel Nshutiyayesu |
| species/carapa-grandiflora/trunk-into-crown-cyamudongo-RW-NC.jpg | iNaturalist observation 180304929, photo 6 (https://www.inaturalist.org/observations/180304929) | CC BY-NC 4.0 (reference only, never ship) | Samuel Nshutiyayesu |
| species/carapa-grandiflora/red-new-leaves-musanze-RW-NC.jpg | iNaturalist observation 144658570, photo 1 (https://www.inaturalist.org/observations/144658570) | CC BY-NC 4.0 (reference only, never ship) | Mugabo Emile |
| species/carapa-grandiflora/red-new-leaves-2-musanze-RW-NC.jpg | iNaturalist observation 144658570, photo 2 (https://www.inaturalist.org/observations/144658570) | CC BY-NC 4.0 (reference only, never ship) | Mugabo Emile |
| species/carapa-grandiflora/herbarium-leaf-rugege-RW-WAG1096270.jpg | Naturalis Biodiversity Center, WAG.1096270, via GBIF occurrence 2515864708 (https://www.gbif.org/occurrence/2515864708) | CC0 | Naturalis Biodiversity Center |
| species/carapa-grandiflora/herbarium-leaf-mt-kupe-CM-WAG1953715.jpg | Naturalis Biodiversity Center, WAG.1953715, via GBIF occurrence 2517721890 (https://www.gbif.org/occurrence/2517721890) | CC0 | Naturalis Biodiversity Center |
| species/carapa-grandiflora/herbarium-fruit-moungo-CM-BR0000013976385.jpg | Meise Botanic Garden, BR0000013976385, via GBIF occurrence 1839908575 (https://www.gbif.org/occurrence/1839908575) | CC BY 4.0 | Meise Botanic Garden |
| species/entandrophragma-angolense/whole-tree-taraba-NG-NC.jpg | iNaturalist observation 182527556, photo 1 (https://www.inaturalist.org/observations/182527556) | CC BY-NC 4.0 (reference only, never ship) | Umar Musa |
| species/entandrophragma-angolense/trunk-into-crown-taraba-NG-NC.jpg | iNaturalist observation 182527556, photo 2 (https://www.inaturalist.org/observations/182527556) | CC BY-NC 4.0 (reference only, never ship) | Umar Musa |
| species/entandrophragma-angolense/leaf-taraba-NG-NC.jpg | iNaturalist observation 182527556, photo 3 (https://www.inaturalist.org/observations/182527556) | CC BY-NC 4.0 (reference only, never ship) | Umar Musa |
| species/entandrophragma-angolense/leaf-2-taraba-NG-NC.jpg | iNaturalist observation 182527556, photo 4 (https://www.inaturalist.org/observations/182527556) | CC BY-NC 4.0 (reference only, never ship) | Umar Musa |
| species/entandrophragma-angolense/big-tree-buttress-liberia-NC.jpg | iNaturalist observation 54818894, photo 1 (https://www.inaturalist.org/observations/54818894) | CC BY-NC 4.0 (reference only, never ship) | Carel Jongkind |
| species/entandrophragma-angolense/leaf-underside-liberia-NC.jpg | iNaturalist observation 54818894, photo 2 (https://www.inaturalist.org/observations/54818894) | CC BY-NC 4.0 (reference only, never ship) | Carel Jongkind |
| species/entandrophragma-angolense/trunk-bark-ghana-NC.jpg | iNaturalist observation 203698982, photo 1 (https://www.inaturalist.org/observations/203698982) | CC BY-NC 4.0 (reference only, never ship) | Peter Zika |
| species/entandrophragma-angolense/leaves-benin-NC.jpg | iNaturalist observation 115904566, photo 1 (https://www.inaturalist.org/observations/115904566) | CC BY-NC 4.0 (reference only, never ship) | peterneuenschwander |
| species/entandrophragma-angolense/leaves-2-benin-NC.jpg | iNaturalist observation 115904566, photo 2 (https://www.inaturalist.org/observations/115904566) | CC BY-NC 4.0 (reference only, never ship) | peterneuenschwander |
| species/entandrophragma-angolense/leaves-3-benin-NC.jpg | iNaturalist observation 115904566, photo 3 (https://www.inaturalist.org/observations/115904566) | CC BY-NC 4.0 (reference only, never ship) | peterneuenschwander |
| species/entandrophragma-angolense/tree-in-forest-montagnes-CI.jpg | iNaturalist observation 216336626, photo 1 (https://www.inaturalist.org/observations/216336626) | CC BY 4.0 | Lisa Hester |
| species/entandrophragma-angolense/trunk-up-tonkpi-CI.jpg | iNaturalist observation 238207865, photo 1 (https://www.inaturalist.org/observations/238207865) | CC BY 4.0 | Lisa Hester |
| species/entandrophragma-angolense/trunk-in-forest-gontougo-CI.jpg | iNaturalist observation 254205358, photo 1 (https://www.inaturalist.org/observations/254205358) | CC BY 4.0 | Lisa Hester |
| species/entandrophragma-angolense/herbarium-flowers-ibadan-NG-WAG1096863.jpg | Naturalis Biodiversity Center, WAG.1096863, via GBIF occurrence 2515815724 (https://www.gbif.org/occurrence/2515815724) | CC0 | Naturalis Biodiversity Center |
| species/entandrophragma-angolense/herbarium-leaves-banco-CI-WAG1096849.jpg | Naturalis Biodiversity Center, WAG.1096849, via GBIF occurrence 2517648293 (https://www.gbif.org/occurrence/2517648293) | CC0 | Naturalis Biodiversity Center |
| species/dombeya-ledermannii/herbarium-ngel-nyaki-NG-WAG1247417.jpg | Naturalis Biodiversity Center, WAG.1247417, via GBIF occurrence 2517476707 (https://www.gbif.org/occurrence/2517476707) | CC0 | Naturalis Biodiversity Center |
| species/dombeya-ledermannii/herbarium-serti-mambilla-NG-WAG1247419.jpg | Naturalis Biodiversity Center, WAG.1247419, via GBIF occurrence 2515943685 (https://www.gbif.org/occurrence/2515943685) | CC0 | Naturalis Biodiversity Center |
| species/dombeya-ledermannii/leaves-buds-sardauna-NG-NC.jpg | iNaturalist observation 195296260, photo 1 (https://www.inaturalist.org/observations/195296260) | CC BY-NC 4.0 (reference only, never ship) | Umar Musa |
| species/dombeya-ledermannii/flower-buds-sardauna-NG-NC.jpg | iNaturalist observation 195296260, photo 2 (https://www.inaturalist.org/observations/195296260) | CC BY-NC 4.0 (reference only, never ship) | Umar Musa |
| species/dombeya-ledermannii/whole-tree-edge-sardauna-NG-NC.jpg | iNaturalist observation 195296260, photo 3 (https://www.inaturalist.org/observations/195296260) | CC BY-NC 4.0 (reference only, never ship) | Umar Musa |
| species/dombeya-ledermannii/crown-leaves-sardauna-NG-NC.jpg | iNaturalist observation 195296260, photo 4 (https://www.inaturalist.org/observations/195296260) | CC BY-NC 4.0 (reference only, never ship) | Umar Musa |
| species/dombeya-ledermannii/leaves-sardauna-NG-NC.jpg | iNaturalist observation 195296260, photo 5 (https://www.inaturalist.org/observations/195296260) | CC BY-NC 4.0 (reference only, never ship) | Umar Musa |
| species/dombeya-ledermannii/whole-tree-grassland-sardauna-NG-NC.jpg | iNaturalist observation 195296260, photo 6 (https://www.inaturalist.org/observations/195296260) | CC BY-NC 4.0 (reference only, never ship) | Umar Musa |
| species/dombeya-ledermannii/crown-sardauna-NG-NC.jpg | iNaturalist observation 195296260, photo 7 (https://www.inaturalist.org/observations/195296260) | CC BY-NC 4.0 (reference only, never ship) | Umar Musa |
| species/dombeya-ledermannii/leaf-taraba-NG-NC.jpg | iNaturalist observation 190005238, photo 1 (https://www.inaturalist.org/observations/190005238) | CC BY-NC 4.0 (reference only, never ship) | Umar Musa |
| species/dombeya-ledermannii/tree-taraba-NG-NC.jpg | iNaturalist observation 190005238, photo 2 (https://www.inaturalist.org/observations/190005238) | CC BY-NC 4.0 (reference only, never ship) | Umar Musa |
| species/dombeya-ledermannii/crown-flowering-rocks-mayo-banyo-CM-NC.jpg | iNaturalist observation 10043908, photo 1 (https://www.inaturalist.org/observations/10043908) | CC BY-NC 4.0 (reference only, never ship) | irida73ceae |
| species/dombeya-ledermannii/trees-flowering-rocks-mayo-banyo-CM-NC.jpg | iNaturalist observation 10043909, photo 1 (https://www.inaturalist.org/observations/10043909) | CC BY-NC 4.0 (reference only, never ship) | irida73ceae |
| species/dombeya-ledermannii/small-tree-flowering-mayo-banyo-CM-NC.jpg | iNaturalist observation 67144146, photo 2 (https://www.inaturalist.org/observations/67144146) | CC BY-NC 4.0 (reference only, never ship) | irida73ceae |
| species/dombeya-ledermannii/flowers-mayo-banyo-CM-NC.jpg | iNaturalist observation 67144270, photo 1 (https://www.inaturalist.org/observations/67144270) | CC BY-NC 4.0 (reference only, never ship) | irida73ceae |
| species/dombeya-ledermannii/leaves-fruit-mayo-banyo-CM-NC.jpg | iNaturalist observation 10675295, photo 1 (https://www.inaturalist.org/observations/10675295) | CC BY-NC 4.0 (reference only, never ship) | irida73ceae |
| species/dombeya-ledermannii/trunks-mayo-banyo-CM-NC.jpg | iNaturalist observation 10675295, photo 2 (https://www.inaturalist.org/observations/10675295) | CC BY-NC 4.0 (reference only, never ship) | irida73ceae |
| species/dombeya-ledermannii/bark-mayo-banyo-CM-NC.jpg | iNaturalist observation 10675343, photo 2 (https://www.inaturalist.org/observations/10675343) | CC BY-NC 4.0 (reference only, never ship) | irida73ceae |
| species/celtis-gomphophylla/herbarium-metet-CM-WAG1856023.jpg | Naturalis Biodiversity Center, WAG.1856023, via GBIF occurrence 2516053590 (https://www.gbif.org/occurrence/2516053590) | CC0 | Naturalis Biodiversity Center |
| species/celtis-gomphophylla/herbarium-mringa-TZ-WAG1582717.jpg | Naturalis Biodiversity Center, WAG.1582717, via GBIF occurrence 2517632035 (https://www.gbif.org/occurrence/2517632035) | CC0 | Naturalis Biodiversity Center |
| species/celtis-gomphophylla/whole-tree-tall-ZA-NC.jpg | iNaturalist observation 252474284, photo 2 (https://www.inaturalist.org/observations/252474284) | CC BY-NC 4.0 (reference only, never ship) | graham_g |
| species/celtis-gomphophylla/crown-spreading-ZA-NC.jpg | iNaturalist observation 252474284, photo 3 (https://www.inaturalist.org/observations/252474284) | CC BY-NC 4.0 (reference only, never ship) | graham_g |
| species/celtis-gomphophylla/whole-tree-pale-trunk-ZA-NC.jpg | iNaturalist observation 47261935, photo 1 (https://www.inaturalist.org/observations/47261935) | CC BY-NC 4.0 (reference only, never ship) | Geoff Nichols |
| species/celtis-gomphophylla/leaves-fruit-ZA-NC.jpg | iNaturalist observation 47261935, photo 2 (https://www.inaturalist.org/observations/47261935) | CC BY-NC 4.0 (reference only, never ship) | Geoff Nichols |
| species/celtis-gomphophylla/crown-in-forest-ZA-NC.jpg | iNaturalist observation 47261935, photo 3 (https://www.inaturalist.org/observations/47261935) | CC BY-NC 4.0 (reference only, never ship) | Geoff Nichols |
| species/celtis-gomphophylla/trunk-buttress-ZA-NC.jpg | iNaturalist observation 47261935, photo 5 (https://www.inaturalist.org/observations/47261935) | CC BY-NC 4.0 (reference only, never ship) | Geoff Nichols |
| species/celtis-gomphophylla/surface-roots-ZA-NC.jpg | iNaturalist observation 341965442, photo 1 (https://www.inaturalist.org/observations/341965442) | CC BY-NC 4.0 (reference only, never ship) | Sharon Louw |
| species/celtis-gomphophylla/trunk-fluted-ZA-NC.jpg | iNaturalist observation 341965442, photo 3 (https://www.inaturalist.org/observations/341965442) | CC BY-NC 4.0 (reference only, never ship) | Sharon Louw |
| species/celtis-gomphophylla/leaves-ZA-NC.jpg | iNaturalist observation 341965442, photo 4 (https://www.inaturalist.org/observations/341965442) | CC BY-NC 4.0 (reference only, never ship) | Sharon Louw |
| species/celtis-gomphophylla/trunk-buttress-umtamvuna-ZA-CCBYSA.jpg | iNaturalist observation 35205534, photo 1 (https://www.inaturalist.org/observations/35205534) | CC BY-SA 4.0 | Chris Vynbos |
| species/celtis-gomphophylla/bark-label-umtamvuna-ZA-CCBYSA.jpg | iNaturalist observation 35205534, photo 3 (https://www.inaturalist.org/observations/35205534) | CC BY-SA 4.0 | Chris Vynbos |
| species/celtis-gomphophylla/trunk-pale-ZA-NC.jpg | iNaturalist observation 196098549, photo 2 (https://www.inaturalist.org/observations/196098549) | CC BY-NC 4.0 (reference only, never ship) | Allister Starke |
| species/celtis-gomphophylla/tree-in-forest-mpumalanga-ZA-CCBY.jpg | iNaturalist observation 109039833, photo 1 (https://www.inaturalist.org/observations/109039833) | CC BY 4.0 | Shaun Swanepoel |
| species/celtis-gomphophylla/bark-label-mpumalanga-ZA-CCBY.jpg | iNaturalist observation 109039833, photo 2 (https://www.inaturalist.org/observations/109039833) | CC BY 4.0 | Shaun Swanepoel |
| species/celtis-gomphophylla/crown-from-below-mpumalanga-ZA-CCBY.jpg | iNaturalist observation 109039833, photo 3 (https://www.inaturalist.org/observations/109039833) | CC BY 4.0 | Shaun Swanepoel |
| species/celtis-gomphophylla/twig-fruit-ZA-NC.jpg | iNaturalist observation 79641967, photo 2 (https://www.inaturalist.org/observations/79641967) | CC BY-NC 4.0 (reference only, never ship) | graham_g |
| species/croton-macrostachyus/herbarium-mambilla-NG-WAG1798561.jpg | Naturalis Biodiversity Center, WAG.1798561, via GBIF occurrence 2517553824 (https://www.gbif.org/occurrence/2517553824) | CC0 | Naturalis Biodiversity Center |
| species/croton-macrostachyus/herbarium-mambilla-NG-WAG1798559.jpg | Naturalis Biodiversity Center, WAG.1798559, via GBIF occurrence 2515902044 (https://www.gbif.org/occurrence/2515902044) | CC0 | Naturalis Biodiversity Center |
| species/croton-macrostachyus/whole-tree-gaamo-ET-NC.jpg | iNaturalist observation 191169959, photo 2 (https://www.inaturalist.org/observations/191169959) | CC BY-NC 4.0 (reference only, never ship) | Odile Weber |
| species/croton-macrostachyus/crown-from-below-gaamo-ET-NC.jpg | iNaturalist observation 191169959, photo 1 (https://www.inaturalist.org/observations/191169959) | CC BY-NC 4.0 (reference only, never ship) | Odile Weber |
| species/croton-macrostachyus/small-tree-grassland-dirashe-ET-NC.jpg | iNaturalist observation 191661659, photo 2 (https://www.inaturalist.org/observations/191661659) | CC BY-NC 4.0 (reference only, never ship) | Odile Weber |
| species/croton-macrostachyus/tall-tree-gaamo-ET-NC.jpg | iNaturalist observation 191673012, photo 2 (https://www.inaturalist.org/observations/191673012) | CC BY-NC 4.0 (reference only, never ship) | Odile Weber |
| species/croton-macrostachyus/branches-dirashe-ET-NC.jpg | iNaturalist observation 191666646, photo 3 (https://www.inaturalist.org/observations/191666646) | CC BY-NC 4.0 (reference only, never ship) | Odile Weber |
| species/croton-macrostachyus/crown-dirashe-ET-NC.jpg | iNaturalist observation 191666646, photo 5 (https://www.inaturalist.org/observations/191666646) | CC BY-NC 4.0 (reference only, never ship) | Odile Weber |
| species/croton-macrostachyus/sapling-leaves-dirashe-ET-NC.jpg | iNaturalist observation 191668467, photo 1 (https://www.inaturalist.org/observations/191668467) | CC BY-NC 4.0 (reference only, never ship) | Odile Weber |
| species/croton-macrostachyus/young-tree-hagere-selam-ET-NC.jpg | iNaturalist observation 204299674, photo 1 (https://www.inaturalist.org/observations/204299674) | CC BY-NC 4.0 (reference only, never ship) | T.H.Haileselasie |
| species/croton-macrostachyus/trunk-woodland-ludewa-TZ-NC.jpg | iNaturalist observation 142340693, photo 2 (https://www.inaturalist.org/observations/142340693) | CC BY-NC 4.0 (reference only, never ship) | Morten Christensen |
| species/croton-macrostachyus/leaves-aberdare-KE-NC.jpg | iNaturalist observation 67331392, photo 1 (https://www.inaturalist.org/observations/67331392) | CC BY-NC 4.0 (reference only, never ship) | pgkaestner |
| species/croton-macrostachyus/leaves-jimma-ET-CC0.jpg | iNaturalist observation 204246285, photo 1 (https://www.inaturalist.org/observations/204246285) | CC0 | (no rights reserved) |
| species/croton-macrostachyus/leaf-kapchorwa-UG-CCBY.jpg | iNaturalist observation 217333073, photo 1 (https://www.inaturalist.org/observations/217333073) | CC BY 4.0 | Anders Hastings |
| species/croton-macrostachyus/young-tree-edge-kapchorwa-UG-CCBY.jpg | iNaturalist observation 218709425, photo 1 (https://www.inaturalist.org/observations/218709425) | CC BY 4.0 | Anders Hastings |
| species/croton-macrostachyus/tall-tree-bwindi-UG-CCBY.jpg | iNaturalist observation 230736918, photo 1 (https://www.inaturalist.org/observations/230736918) | CC BY 4.0 | Elliot Greiner |
| species/croton-macrostachyus/fruit-spike-nguroje-NG-NC.jpg | iNaturalist observation 196665123, photo 1 (https://www.inaturalist.org/observations/196665123) | CC BY-NC 4.0 (reference only, never ship) | Umar Musa |
| species/croton-macrostachyus/twig-nguroje-NG-NC.jpg | iNaturalist observation 196665123, photo 3 (https://www.inaturalist.org/observations/196665123) | CC BY-NC 4.0 (reference only, never ship) | Umar Musa |

Files resized to at most 2400 px. Looked for but not usable: Kew sheets of the same species from Chappal Waddi
on the plateau (CC BY 4.0, but Kew's image server blocks automated download: open them in a browser from
https://www.gbif.org/occurrence/5836648433 and /5836636834), and field photos at West African Plants
(Senckenberg, all rights reserved).

Polyscias fulva: observation 242697322 had a second photo (a landscape on Mt Mulanje) that does not show the
tree identifiably, so it was left out.

Carapa grandiflora: no openly licensed photo of a living tree exists on iNaturalist or Wikimedia Commons. The field
photos above are CC BY-NC, kept for looking at only; most are not yet confirmed to species ("needs ID"). GBIF treats
the name as a synonym of the lowland C. procera; only material labelled C. grandiflora from highland sites was used.

Entandrophragma angolense: Liberia observation 54818894 had two more photos (leaflet close-ups) that add nothing to
the leaf photo kept, so they were left out. A New York Botanical Garden sheet (GBIF 4129415337) did not download.

Dombeya ledermannii: 32 images were downloaded and looked at; 18 kept. Left out: near-duplicate flower close-ups
from Mayo Banyo, two Plateau State sapling photos, and two more herbarium sheets (Cameroon) that add nothing.

Celtis gomphophylla: the brief says only "Celtis"; the user chose C. gomphophylla, collected at Ngel Nyaki in 1976
(GBIF 2250606780, 5183538855, 5183551846). 81 images were downloaded and looked at; 18 kept (the clearest of the whole
tree, trunk, bark and leaves). The two Kew sheets from Ngel Nyaki were not fetched (Kew blocks automated downloads).

Croton macrostachyus: 38 images were downloaded and looked at; 18 kept. Left out: near-duplicate leaf close-ups
from Kapchorwa, the Ibadan (FHI) sheets (no licence given), the Kew sheets (blocked) and West African Plants photos
(all rights reserved).


### Forest undergrowth (approved 2026-12-18)

| File | Source | Licence | Author |
|---|---|---|---|
| species/marattia-fraxinea/fronds-forest-floor-garden-route-ZA-CCBY.jpg | iNaturalist observation 357600633 (https://www.inaturalist.org/observations/357600633) | CC BY 4.0 | christiaan_viljoen |
| species/marattia-fraxinea/plant-forest-everton-ZA-CCBY.jpg | iNaturalist observation 190791985 (https://www.inaturalist.org/observations/190791985) | CC BY 4.0 | m_d |
| species/marattia-fraxinea/fronds-everton-ZA-CCBY.jpg | iNaturalist observation 190791985 (https://www.inaturalist.org/observations/190791985) | CC BY 4.0 | m_d |
| species/marattia-fraxinea/plant-dark-forest-sava-MG-CC0.jpg | iNaturalist observation 6647381 (https://www.inaturalist.org/observations/6647381) | CC0 | romer |
| species/marattia-fraxinea/pinnae-ambanja-MG-CCBY.jpg | iNaturalist observation 253916589 (https://www.inaturalist.org/observations/253916589) | CC BY 4.0 | louis_aureglia |
| species/marattia-fraxinea/stipes-base-cumberland-ZA-CCBY.jpg | iNaturalist observation 174465484 (https://www.inaturalist.org/observations/174465484) | CC BY 4.0 | suncana |
| species/dracaena-fragrans/understory-stand-chirinda-ZW-CCBYSA.jpg | iNaturalist observation 278149554 (https://www.inaturalist.org/observations/278149554) | CC BY-SA 4.0 | tonyrebelo |
| species/dracaena-fragrans/understory-chirinda-ZW-CCBYSA.jpg | iNaturalist observation 278096785 (https://www.inaturalist.org/observations/278096785) | CC BY-SA 4.0 | tonyrebelo |
| species/dracaena-fragrans/single-stem-forest-chirinda-ZW-CCBYSA.jpg | iNaturalist observation 278181659 (https://www.inaturalist.org/observations/278181659) | CC BY-SA 4.0 | tonyrebelo |
| species/dracaena-fragrans/shrubby-clump-bushara-UG-CCBY.jpg | iNaturalist observation 240903691 (https://www.inaturalist.org/observations/240903691) | CC BY 4.0 | elliotgreiner |
| species/dracaena-fragrans/leaf-tuft-westlands-KE-CCBY.jpg | iNaturalist observation 122295571 (https://www.inaturalist.org/observations/122295571) | CC BY 4.0 | elliotgreiner |
| species/dracaena-arborea/branched-trees-menoua-CM-CCBY.jpg | iNaturalist observation 143062751 (https://www.inaturalist.org/observations/143062751) | CC BY 4.0 | lucykeith-diagne |
| species/dracaena-arborea/crowns-ouest-CM-CCBY.jpg | iNaturalist observation 109350278 (https://www.inaturalist.org/observations/109350278) | CC BY 4.0 | dominik_ramik |
| species/dracaena-arborea/rosette-young-ojo-emo-NG-CCBY.jpg | iNaturalist observation 37081786 (https://www.inaturalist.org/observations/37081786) | CC BY 4.0 | elliot45 |
| species/dracaena-arborea/leaves-tonkpi-CI-CCBY.jpg | iNaturalist observation 238215182 (https://www.inaturalist.org/observations/238215182) | CC BY 4.0 | lisahester |
| species/dracaena-arborea/stem-gabon-GA-CCBYSA.jpg | Wikimedia Commons, File:Dracaena arborea (Willd.) Link stem.jpg (https://commons.wikimedia.org/wiki/File:Dracaena_arborea_(Willd.)_Link_stem.jpg) | CC BY-SA 4.0 | Dracaenaworldwide |
| species/dracaena-arborea/crown-flowering-gabon-GA-CCBYSA.jpg | Wikimedia Commons, File:Dracaena arborea (Willd.) Link.jpg (https://commons.wikimedia.org/wiki/File:Dracaena_arborea_(Willd.)_Link.jpg) | CC BY-SA 4.0 | Dracaenaworldwide |
| species/psychotria-peduncularis/shrub-leaves-uvinza-TZ-CCBY.jpg | iNaturalist observation 108639762 (https://www.inaturalist.org/observations/108639762) | CC BY 4.0 | avocat |
| species/psychotria-peduncularis/flower-bracts-martinique-MQ-CCBY.jpg | iNaturalist observation 344045492 (https://www.inaturalist.org/observations/344045492) | CC BY 4.0 | matteobellu239 |
| species/psychotria-peduncularis/leaf-martinique-MQ-CCBY.jpg | iNaturalist observation 344045492 (https://www.inaturalist.org/observations/344045492) | CC BY 4.0 | matteobellu239 |
| species/psychotria-peduncularis/illustration-paradisus-londinensis-PD.jpg | Wikimedia Commons, File:The paradisus londinensis (8318681952).jpg (https://commons.wikimedia.org/wiki/File:The_paradisus_londinensis_(8318681952).jpg) | Public domain | Hooker, William; Salisbury, R. A.; Shury |
| species/cyathea-dregei/tree-fern-forest-edge-assagay-ZA-CCBY.jpg | iNaturalist observation 43464875 (https://www.inaturalist.org/observations/43464875) | CC BY 4.0 | presha |
| species/cyathea-dregei/tree-ferns-ehlanzeni-ZA-CC0.jpg | iNaturalist observation 193691932 (https://www.inaturalist.org/observations/193691932) | CC0 | andrewdeacon |
| species/cyathea-dregei/trunk-crown-gert-sibande-ZA-CCBY.jpg | iNaturalist observation 272389555 (https://www.inaturalist.org/observations/272389555) | CC BY 4.0 | justin_p |
| species/cyathea-dregei/tall-trunk-ehlanzeni-ZA-CCBY.jpg | iNaturalist observation 172029280 (https://www.inaturalist.org/observations/172029280) | CC BY 4.0 | katuchka |
| species/cyathea-dregei/crown-from-above-gauteng-ZA-CCBYSA.jpg | iNaturalist observation 9438634 (https://www.inaturalist.org/observations/9438634) | CC BY-SA 4.0 | andrew_hankey |
| species/cyathea-dregei/crozier-witsieshoe-ZA-CCBYSA.jpg | iNaturalist observation 20179817 (https://www.inaturalist.org/observations/20179817) | CC BY-SA 4.0 | ronald_flipphi |
| species/piper-capense/shrub-forest-edge-woodville-ZA-CCBYSA.jpg | iNaturalist observation 255174914 (https://www.inaturalist.org/observations/255174914) | CC BY-SA 4.0 | nicky |
| species/piper-capense/patch-woodville-ZA-CCBYSA.jpg | iNaturalist observation 255174914 (https://www.inaturalist.org/observations/255174914) | CC BY-SA 4.0 | nicky |
| species/piper-capense/leaves-spikes-south-cape-ZA-CCBY.jpg | iNaturalist observation 26318009 (https://www.inaturalist.org/observations/26318009) | CC BY 4.0 | kareneichholz |
| species/piper-capense/stem-nodes-eden-ZA-CCBY.jpg | iNaturalist observation 258824306 (https://www.inaturalist.org/observations/258824306) | CC BY 4.0 | adele84 |
| species/piper-capense/leaves-kibale-UG-CCBY.jpg | iNaturalist observation 31142598 (https://www.inaturalist.org/observations/31142598) | CC BY 4.0 | annikaml |
| species/piper-capense/leaves-garden-route-ZA-CCBYSA.jpg | iNaturalist observation 263458448 (https://www.inaturalist.org/observations/263458448) | CC BY-SA 4.0 | nannajoubert |
| species/aframomum-angustifolium/shoots-grassland-kalumbila-ZM-CCBY.jpg | iNaturalist observation 166807591 (https://www.inaturalist.org/observations/166807591) | CC BY 4.0 | m_d |
| species/aframomum-angustifolium/shoot-bases-sofia-MG-CC0.jpg | iNaturalist observation 6678372 (https://www.inaturalist.org/observations/6678372) | CC0 | romer |
| species/aframomum-angustifolium/fruits-kalumbila-ZM-CCBY.jpg | iNaturalist observation 166807591 (https://www.inaturalist.org/observations/166807591) | CC BY 4.0 | m_d |
| species/aframomum-angustifolium/thicket-anivorano-MG-CC0.jpg | Wikimedia Commons, File:Longoza Anivorano-Nord Madagascar 01.jpg (https://commons.wikimedia.org/wiki/File:Longoza_Anivorano-Nord_Madagascar_01.jpg) | CC0 | Chirocca77 |
| species/aframomum-angustifolium/thicket-2-anivorano-MG-CC0.jpg | Wikimedia Commons, File:Longoza Anivorano-Nord Madagascar 02.jpg (https://commons.wikimedia.org/wiki/File:Longoza_Anivorano-Nord_Madagascar_02.jpg) | CC0 | Chirocca77 |
| species/aframomum-angustifolium/thicket-3-anivorano-MG-CC0.jpg | Wikimedia Commons, File:Longoza Anivorano-Nord Madagascar 03.jpg (https://commons.wikimedia.org/wiki/File:Longoza_Anivorano-Nord_Madagascar_03.jpg) | CC0 | Chirocca77 |
| species/aframomum-angustifolium/fruiting-bandundu-CD-PD.jpg | Wikimedia Commons, File:Aframomum angustifolium fruit.jpg (https://commons.wikimedia.org/wiki/File:Aframomum_angustifolium_fruit.jpg) | Public domain | User:Jawleyford |


### Waterfall reference (2026-12-18)

| File | Source | Licence | Author |
|---|---|---|---|
| photos/05-streams-gullies/commons-leme-waterfall-BYSA.jpg | Wikimedia Commons, File:Leme Waterfall.jpg (https://commons.wikimedia.org/wiki/File:Leme_Waterfall.jpg), Leme Tela, Mambilla Plateau, 6.7602 N 11.1907 E, 22 May 2019 | CC BY-SA 4.0 | Dotun55 |


### Grassland plants (approved 2026-12-18)

| File | Source | Licence | Author |
|---|---|---|---|
| species/sporobolus-pyramidalis/tussocks-kzn-ZA-CCBY.jpg | iNaturalist observation 112493564 (https://www.inaturalist.org/observations/112493564) | CC BY 4.0 | daverichardson |
| species/sporobolus-pyramidalis/seed-head-hazelmere-ZA-CC0.jpg | iNaturalist observation 274075341 (https://www.inaturalist.org/observations/274075341) | CC0 | erwinsieben |
| species/sporobolus-pyramidalis/grassland-forest-edge-mpila-ZA-CCBYSA.jpg | iNaturalist observation 361514735 (https://www.inaturalist.org/observations/361514735) | CC BY-SA 4.0 | tonyrebelo |
| species/sporobolus-pyramidalis/grassland-hills-mpila-ZA-CCBYSA.jpg | iNaturalist observation 361518019 (https://www.inaturalist.org/observations/361518019) | CC BY-SA 4.0 | tonyrebelo |
| species/sporobolus-pyramidalis/tufts-rufiji-TZ-CCBYSA.jpg | iNaturalist observation 169973125 (https://www.inaturalist.org/observations/169973125) | CC BY-SA 4.0 | andreameucci |
| species/sporobolus-pyramidalis/grassland-trees-mpila-ZA-CCBYSA.jpg | iNaturalist observation 361518030 (https://www.inaturalist.org/observations/361518030) | CC BY-SA 4.0 | tonyrebelo |
| species/sporobolus-pyramidalis/grassland-shrubs-nyalazi-ZA-CCBYSA.jpg | iNaturalist observation 368117539 (https://www.inaturalist.org/observations/368117539) | CC BY-SA 4.0 | tonyrebelo |
| species/hyparrhenia-rufa/flower-heads-betafo-MG-CCBY.jpg | iNaturalist observation 151726593 (https://www.inaturalist.org/observations/151726593) | CC BY 4.0 | samanthabazan |
| species/hyparrhenia-rufa/tall-stems-sky-ihorombe-MG-CC0.jpg | iNaturalist observation 66481435 (https://www.inaturalist.org/observations/66481435) | CC0 | vorontsovams |
| species/hyparrhenia-rufa/dry-stand-sainte-anne-RE-CCBY.jpg | iNaturalist observation 171737050 (https://www.inaturalist.org/observations/171737050) | CC BY 4.0 | augustinsoulard |
| species/hyparrhenia-rufa/tussocks-gladstone-AU-CCBY.jpg | iNaturalist observation 51325692 (https://www.inaturalist.org/observations/51325692) | CC BY 4.0 | elawrey |
| species/hyparrhenia-rufa/tall-stand-hawaii-US-CCBY.jpg | iNaturalist observation 196256275 (https://www.inaturalist.org/observations/196256275) | CC BY 4.0 | kevinfaccenda |
| species/hyparrhenia-rufa/clump-hawaii-US-CCBY.jpg | iNaturalist observation 229164618 (https://www.inaturalist.org/observations/229164618) | CC BY 4.0 | kevinfaccenda |
| species/pteridium-aquilinum/fronds-watsonia-ZA-CCBYSA.jpg | iNaturalist observation 179563304 (https://www.inaturalist.org/observations/179563304) | CC BY-SA 4.0 | tonyrebelo |
| species/pteridium-aquilinum/patch-grahamstown-ZA-CCBY.jpg | iNaturalist observation 69303157 (https://www.inaturalist.org/observations/69303157) | CC BY 4.0 | shauns |
| species/pteridium-aquilinum/slope-grahamstown-ZA-CCBY.jpg | iNaturalist observation 69303157 (https://www.inaturalist.org/observations/69303157) | CC BY 4.0 | shauns |
| species/pteridium-aquilinum/forest-edge-rock-pigeon-ZA-CCBYSA.jpg | iNaturalist observation 103195327 (https://www.inaturalist.org/observations/103195327) | CC BY-SA 4.0 | tonyrebelo |
| species/pteridium-aquilinum/fronds-grootbos-ZA-CCBY.jpg | iNaturalist observation 182597727 (https://www.inaturalist.org/observations/182597727) | CC BY 4.0 | yusra_joubert |
| species/pteridium-aquilinum/dry-bracken-mechroha-DZ-CCBY.jpg | iNaturalist observation 98789354 (https://www.inaturalist.org/observations/98789354) | CC BY 4.0 | karimhaddad |
| species/protea-madiensis/small-tree-grassland-kakamega-KE-CCBY.jpg | iNaturalist observation 4922308 (https://www.inaturalist.org/observations/4922308) | CC BY 4.0 | mothmaniac |
| species/protea-madiensis/flower-laminga-NG-CCBY.jpg | iNaturalist observation 45169494 (https://www.inaturalist.org/observations/45169494) | CC BY 4.0 | fabio_olmos |
| species/protea-madiensis/shrub-laminga-NG-CCBY.jpg | iNaturalist observation 45169494 (https://www.inaturalist.org/observations/45169494) | CC BY 4.0 | fabio_olmos |
| species/protea-madiensis/flower-leaves-ngara-TZ-CCBY.jpg | iNaturalist observation 346554009 (https://www.inaturalist.org/observations/346554009) | CC BY 4.0 | lisahester |
| species/protea-madiensis/leaves-mbala-ZM-CCBY.jpg | iNaturalist observation 35602222 (https://www.inaturalist.org/observations/35602222) | CC BY 4.0 | mikemusgrave |
| species/protea-madiensis/flower-kakamega-KE-CCBY.jpg | iNaturalist observation 4922308 (https://www.inaturalist.org/observations/4922308) | CC BY 4.0 | mothmaniac |
| species/maesa-lanceolata/shrub-everton-ZA-CCBYSA.jpg | iNaturalist observation 76870363 (https://www.inaturalist.org/observations/76870363) | CC BY-SA 4.0 | horses27- |
| species/maesa-lanceolata/leaves-flowers-ehlanzeni-ZA-CCBY.jpg | iNaturalist observation 194742965 (https://www.inaturalist.org/observations/194742965) | CC BY 4.0 | katuchka |
| species/maesa-lanceolata/shrub-rocky-slope-makhelwane-SZ-CCBYSA.jpg | iNaturalist observation 189768722 (https://www.inaturalist.org/observations/189768722) | CC BY-SA 4.0 | tonyrebelo |
| species/maesa-lanceolata/shrub-cele-ZA-CCBYSA.jpg | iNaturalist observation 327354578 (https://www.inaturalist.org/observations/327354578) | CC BY-SA 4.0 | andrew_hankey |
| species/maesa-lanceolata/small-tree-chambe-MW-CCBYSA.jpg | iNaturalist observation 242817264 (https://www.inaturalist.org/observations/242817264) | CC BY-SA 4.0 | tonyrebelo |
| species/maesa-lanceolata/shrub-queen-elizabeth-ZA-CCBYSA.jpg | iNaturalist observation 301019291 (https://www.inaturalist.org/observations/301019291) | CC BY-SA 4.0 | tonyrebelo |
| species/nuxia-congesta/tree-makhelwane-SZ-CCBYSA.jpg | iNaturalist observation 189768834 (https://www.inaturalist.org/observations/189768834) | CC BY-SA 4.0 | tonyrebelo |
| species/nuxia-congesta/flowers-faerie-glen-ZA-CCBY.jpg | iNaturalist observation 50394449 (https://www.inaturalist.org/observations/50394449) | CC BY 4.0 | mattf1996 |
| species/nuxia-congesta/shrub-rock-mountain-sanctuary-ZA-CCBYSA.jpg | iNaturalist observation 37302077 (https://www.inaturalist.org/observations/37302077) | CC BY-SA 4.0 | tonyrebelo |
| species/nuxia-congesta/crown-ezemvelo-ZA-CCBY.jpg | iNaturalist observation 48792670 (https://www.inaturalist.org/observations/48792670) | CC BY 4.0 | mattf1996 |
| species/nuxia-congesta/shrub-ezemvelo-ZA-CCBY.jpg | iNaturalist observation 48792670 (https://www.inaturalist.org/observations/48792670) | CC BY 4.0 | mattf1996 |
| species/nuxia-congesta/trunk-ehlanzeni-ZA-CC0.jpg | iNaturalist observation 63565399 (https://www.inaturalist.org/observations/63565399) | CC0 | jimmy_whatmore |
| species/harungana-madagascariensis/shrubs-central-GH-CC0.jpg | iNaturalist observation 104399930 (https://www.inaturalist.org/observations/104399930) | CC0 | jeanpaulboerekamps |
| species/harungana-madagascariensis/flowers-central-GH-CC0.jpg | iNaturalist observation 104399930 (https://www.inaturalist.org/observations/104399930) | CC0 | jeanpaulboerekamps |
| species/harungana-madagascariensis/shrubs-ihorombe-MG-CCBY.jpg | iNaturalist observation 142728523 (https://www.inaturalist.org/observations/142728523) | CC BY 4.0 | avocat |
| species/harungana-madagascariensis/leaves-ihorombe-MG-CCBY.jpg | iNaturalist observation 142728523 (https://www.inaturalist.org/observations/142728523) | CC BY 4.0 | avocat |
| species/harungana-madagascariensis/small-tree-mufulira-ZM-CCBY.jpg | iNaturalist observation 71077853 (https://www.inaturalist.org/observations/71077853) | CC BY 4.0 | m_d |
| species/harungana-madagascariensis/small-tree-grass-mufulira-ZM-CCBY.jpg | iNaturalist observation 71077853 (https://www.inaturalist.org/observations/71077853) | CC BY 4.0 | m_d |

## Place photos fetched by Claude (looking only, never shipped)

Wikimedia Commons, category Mambilla Plateau, fetched 2026-12-17 with the user's approval. Resized to at most 2400 px.
Wikimedia rate-limited the first download after 28 files; 10 more came in a second try (phase 8, round 2). Still missing: Settlements 06 and 12, Zuba Area rock 01.

| File | Source | Author | Licence |
|---|---|---|---|
| reference/photos/02-canopy-from-above/commons-the-mambilla-plateau-nigeria-09-BYSA.jpg | https://commons.wikimedia.org/wiki/File:The_Mambilla_Plateau,_Nigeria_09.jpg | Ebere Jude | CC BY-SA 4.0 |
| reference/photos/03-forest-edge-grassland/commons-gembu-landscape-BYSA.jpg | https://commons.wikimedia.org/wiki/File:Gembu_Landscape.jpg | Big Daddy Osh | CC BY-SA 4.0 |
| reference/photos/03-forest-edge-grassland/commons-gembu-greenland-BYSA.jpg | https://commons.wikimedia.org/wiki/File:Gembu_Greenland.jpg | Big Daddy Osh | CC BY-SA 4.0 |
| reference/photos/03-forest-edge-grassland/commons-the-mambilla-plateau-nigeria-07-BYSA.jpg | https://commons.wikimedia.org/wiki/File:The_Mambilla_Plateau,_Nigeria_07.jpg | Ebere Jude | CC BY-SA 4.0 |
| reference/photos/03-forest-edge-grassland/commons-the-mambilla-plateau-nigeria-08-BYSA.jpg | https://commons.wikimedia.org/wiki/File:The_Mambilla_Plateau,_Nigeria_08.jpg | Ebere Jude | CC BY-SA 4.0 |
| reference/photos/04-grassland-ridges/commons-gembu-beautiful-landscape-BYSA.jpg | https://commons.wikimedia.org/wiki/File:Gembu_Beautiful_Landscape.jpg | Big Daddy Osh | CC BY-SA 4.0 |
| reference/photos/04-grassland-ridges/commons-the-mambilla-plateau-nigeria-02-BYSA.jpg | https://commons.wikimedia.org/wiki/File:The_Mambilla_Plateau,_Nigeria_02.jpg | Ebere Jude | CC BY-SA 4.0 |
| reference/photos/04-grassland-ridges/commons-the-mambilla-plateau-nigeria-03-BYSA.jpg | https://commons.wikimedia.org/wiki/File:The_Mambilla_Plateau,_Nigeria_03.jpg | Ebere Jude | CC BY-SA 4.0 |
| reference/photos/04-grassland-ridges/commons-the-mambilla-plateau-nigeria-04-BYSA.jpg | https://commons.wikimedia.org/wiki/File:The_Mambilla_Plateau,_Nigeria_04.jpg | Ebere Jude | CC BY-SA 4.0 |
| reference/photos/04-grassland-ridges/commons-the-mambilla-plateau-nigeria-10-BYSA.jpg | https://commons.wikimedia.org/wiki/File:The_Mambilla_Plateau,_Nigeria_10.jpg | Ebere Jude | CC BY-SA 4.0 |
| reference/photos/04-grassland-ridges/commons-grass-in-mambilla-plateau-08-CC0.jpg | https://commons.wikimedia.org/wiki/File:Grass_in_Mambilla_Plateau_08.jpg | Gwanki | CC0 |
| reference/photos/05-streams-gullies/commons-donga-river-taraba-state-BYSA.jpg | https://commons.wikimedia.org/wiki/File:Donga_River,_Taraba_state.jpg | Big Daddy Osh | CC BY-SA 4.0 |
| reference/photos/06-escarpment-views/commons-chappal-wadi-highest-point-in-sub-saharan-west-africa-BYSA.jpg | https://commons.wikimedia.org/wiki/File:Chappal_Wadi,_highest_point_in_sub-saharan,_West_Africa.jpg | Dotun55 | CC BY-SA 4.0 |
| reference/photos/06-escarpment-views/commons-mambilla-environment-BYSA.jpg | https://commons.wikimedia.org/wiki/File:Mambilla_Environment.jpg | Icey  | CC BY-SA 4.0 |
| reference/photos/06-escarpment-views/commons-the-mambilla-plateau-nigeria-01-BYSA.jpg | https://commons.wikimedia.org/wiki/File:The_Mambilla_Plateau,_Nigeria_01.jpg | Ebere Jude | CC BY-SA 4.0 |
| reference/photos/06-escarpment-views/commons-the-mambilla-plateau-nigeria-13-BYSA.jpg | https://commons.wikimedia.org/wiki/File:The_Mambilla_Plateau,_Nigeria_13.jpg | Ebere Jude | CC BY-SA 4.0 |
| reference/photos/07-sky-mist-light/commons-gembu-beautiful-mountain-BYSA.jpg | https://commons.wikimedia.org/wiki/File:Gembu_Beautiful_Mountain.jpg | Big Daddy Osh | CC BY-SA 4.0 |
| reference/photos/08-farms-cattle-villages/commons-gembu-mountain-BYSA.jpg | https://commons.wikimedia.org/wiki/File:Gembu_Mountain.jpg | Big Daddy Osh | CC BY-SA 4.0 |
| reference/photos/08-farms-cattle-villages/commons-settlements-in-mambilla-plateau-14-CC0.jpg | https://commons.wikimedia.org/wiki/File:Settlements_in_Mambilla_Plateau_14.jpg | Gwanki | CC0 |
| reference/photos/08-farms-cattle-villages/commons-the-mambilla-plateau-nigeria-06-BYSA.jpg | https://commons.wikimedia.org/wiki/File:The_Mambilla_Plateau,_Nigeria_06.jpg | Ebere Jude | CC BY-SA 4.0 |
| reference/photos/08-farms-cattle-villages/commons-the-mambilla-plateau-nigeria-11-BYSA.jpg | https://commons.wikimedia.org/wiki/File:The_Mambilla_Plateau,_Nigeria_11.jpg | Ebere Jude | CC BY-SA 4.0 |
| reference/photos/08-farms-cattle-villages/commons-the-mambilla-plateau-nigeria-12-BYSA.jpg | https://commons.wikimedia.org/wiki/File:The_Mambilla_Plateau,_Nigeria_12.jpg | Ebere Jude | CC BY-SA 4.0 |
| reference/photos/03-forest-edge-grassland/commons-nigeria-taraba-state-mambilla-plateau-ngel-nyaki-forest-reserve-2012-BYSA.jpg | https://commons.wikimedia.org/wiki/File:Nigeria,_Taraba_State,_Mambilla_Plateau,_Ngel_Nyaki_Forest_Reserve,_2012.jpg | Matt | CC BY-SA 4.0 |
| reference/photos/04-grassland-ridges/commons-grass-in-mambilla-plateau-09-CC0.jpg | https://commons.wikimedia.org/wiki/File:Grass_in_Mambilla_Plateau_09.jpg | Gwanki | CC0 |
| reference/photos/04-grassland-ridges/commons-grass-in-mambilla-plateau-10-CC0.jpg | https://commons.wikimedia.org/wiki/File:Grass_in_Mambilla_Plateau_10.jpg | Gwanki | CC0 |
| reference/photos/04-grassland-ridges/commons-grass-in-mambilla-plateau-13-CC0.jpg | https://commons.wikimedia.org/wiki/File:Grass_in_Mambilla_Plateau_13.jpg | Gwanki | CC0 |
| reference/photos/04-grassland-ridges/commons-grass-in-mambilla-plateau-15-CC0.jpg | https://commons.wikimedia.org/wiki/File:Grass_in_Mambilla_Plateau_15.jpg | Gwanki | CC0 |
| reference/photos/04-grassland-ridges/commons-grass-in-mambilla-plateau-16-CC0.jpg | https://commons.wikimedia.org/wiki/File:Grass_in_Mambilla_Plateau_16.jpg | Gwanki | CC0 |
| reference/photos/04-grassland-ridges/commons-grass-in-mambilla-plateau-17-CC0.jpg | https://commons.wikimedia.org/wiki/File:Grass_in_Mambilla_Plateau_17.jpg | Gwanki | CC0 |
| reference/photos/07-sky-mist-light/commons-settlements-in-mambilla-plateau-01-CC0.jpg | https://commons.wikimedia.org/wiki/File:Settlements_in_Mambilla_Plateau_01.jpg | Gwanki | CC0 |
| reference/photos/08-farms-cattle-villages/commons-notable-trees-in-mambilla-plateau-CC0.jpg | https://commons.wikimedia.org/wiki/File:Notable_trees_in_Mambilla_Plateau.jpg | Gwanki | CC0 |
| reference/photos/08-farms-cattle-villages/commons-tree-in-mambilla-plateau-21-CC0.jpg | https://commons.wikimedia.org/wiki/File:Tree_in_Mambilla_Plateau_21.jpg | Gwanki | CC0 |

### Climbers (approved 2026-12-19)

Species in brackets where the photo shows a related stand-in, not the approved species.

| File | Source | Licence | Author |
|---|---|---|---|
| species/gouania-longispicata/liana-flower-spikes-kasese-UG-CC0.jpg | iNaturalist observation 198492596 (https://www.inaturalist.org/observations/198492596) | CC0 | erwinsieben |
| species/gouania-longispicata/draped-foliage-nyakinama-RW-CCBY.jpg | iNaturalist observation 341246364 (https://www.inaturalist.org/observations/341246364) | CC BY 4.0 | jeanjacquesgodon |
| species/gouania-longispicata/spikes-over-thicket-volta-GH-CC0.jpg (Gouania longipetala) | iNaturalist observation 103941305 (https://www.inaturalist.org/observations/103941305) | CC0 | jeanpaulboerekamps |
| species/gouania-longispicata/tendril-hook-belalitra-MG-CCBY.jpg (Gouania) | iNaturalist observation 346345162 (https://www.inaturalist.org/observations/346345162) | CC BY 4.0 | stucable |
| species/gouania-longispicata/leafy-stems-alaotra-MG-CC0.jpg (Gouania phillipsonii) | iNaturalist observation 2606291 (https://www.inaturalist.org/observations/2606291) | CC0 | romer |
| species/gouania-longispicata/woody-stems-tendrils-alaotra-MG-CC0.jpg (Gouania phillipsonii) | iNaturalist observation 2606291 (https://www.inaturalist.org/observations/2606291) | CC0 | romer |
| species/landolphia-buchananii/liana-in-forest-umkhanyakude-ZA-CCBYSA.jpg (Landolphia kirkii) | iNaturalist observation 200718714 (https://www.inaturalist.org/observations/200718714) | CC BY-SA 4.0 | suvarna |
| species/landolphia-buchananii/stems-through-canopy-umkhanyakude-ZA-CCBYSA.jpg (Landolphia kirkii) | iNaturalist observation 200718714 (https://www.inaturalist.org/observations/200718714) | CC BY-SA 4.0 | suvarna |
| species/landolphia-buchananii/thicket-enseleni-ZA-CCBYSA.jpg (Landolphia kirkii) | iNaturalist observation 29932029 (https://www.inaturalist.org/observations/29932029) | CC BY-SA 4.0 | tonyrebelo |
| species/landolphia-buchananii/leaves-enseleni-ZA-CCBYSA.jpg (Landolphia kirkii) | iNaturalist observation 29932029 (https://www.inaturalist.org/observations/29932029) | CC BY-SA 4.0 | tonyrebelo |
| species/landolphia-buchananii/stem-up-tree-mezochi-ST-CC0.jpg (Landolphia landolphioides) | iNaturalist observation 141964333 (https://www.inaturalist.org/observations/141964333) | CC0 | ricardofdelima |
| species/landolphia-buchananii/stem-bark-moss-mezochi-ST-CC0.jpg (Landolphia landolphioides) | iNaturalist observation 141964333 (https://www.inaturalist.org/observations/141964333) | CC0 | ricardofdelima |
| species/landolphia-buchananii/arching-stem-mezochi-ST-CC0.jpg (Landolphia landolphioides) | iNaturalist observation 141964331 (https://www.inaturalist.org/observations/141964331) | CC0 | ricardofdelima |
| species/jasminum-dichotomum/flowers-buds-miamidade-US-CC0.jpg | iNaturalist observation 25036511 (https://www.inaturalist.org/observations/25036511) | CC0 | huntingbon |
| species/jasminum-dichotomum/stem-flowers-miami-US-CCBY.jpg | iNaturalist observation 154291856 (https://www.inaturalist.org/observations/154291856) | CC BY 4.0 | bennypoo |
| species/jasminum-dichotomum/scrambling-foliage-miami-US-CCBY.jpg | iNaturalist observation 154291856 (https://www.inaturalist.org/observations/154291856) | CC BY 4.0 | bennypoo |
| species/jasminum-dichotomum/twining-stem-coconutcreek-US-CCBY.jpg | iNaturalist observation 330486323 (https://www.inaturalist.org/observations/330486323) | CC BY 4.0 | gatorhawk |
| species/jasminum-dichotomum/sprawling-coralgables-US-CCBY.jpg | iNaturalist observation 69605680 (https://www.inaturalist.org/observations/69605680) | CC BY 4.0 | bennypoo |
| species/clematis-hirsuta/flower-mezochi-ST-CCBY.jpg | iNaturalist observation 125199063 (https://www.inaturalist.org/observations/125199063) | CC BY 4.0 | duarte |
| species/clematis-hirsuta/stem-buds-leaves-mezochi-ST-CCBY.jpg | iNaturalist observation 125199063 (https://www.inaturalist.org/observations/125199063) | CC BY 4.0 | duarte |
| species/clematis-hirsuta/leaves-injisuthi-ZA-CCBYSA.jpg | iNaturalist observation 26986673 (https://www.inaturalist.org/observations/26986673) | CC BY-SA 4.0 | tonyrebelo |
| species/clematis-hirsuta/scrambling-injisuthi-ZA-CCBYSA.jpg | iNaturalist observation 26986673 (https://www.inaturalist.org/observations/26986673) | CC BY-SA 4.0 | tonyrebelo |
| species/clematis-hirsuta/draped-over-tree-pretoria-ZA-CC0.jpg (Clematis brachiata) | iNaturalist observation 11295014 (https://www.inaturalist.org/observations/11295014) | CC0 | beetledude |
| species/clematis-hirsuta/seed-heads-on-foliage-chrishani-ZA-CCBYSA.jpg (Clematis brachiata) | iNaturalist observation 154398881 (https://www.inaturalist.org/observations/154398881) | CC BY-SA 4.0 | andrewgillespie |
| species/clematis-hirsuta/seed-head-mass-pretoria-ZA-CCBYSA.jpg (Clematis brachiata) | iNaturalist observation 355164777 (https://www.inaturalist.org/observations/355164777) | CC BY-SA 4.0 | alanbedfordshaw |
| species/clematis-hirsuta/seed-heads-close-chrishani-ZA-CCBYSA.jpg (Clematis brachiata) | iNaturalist observation 154398881 (https://www.inaturalist.org/observations/154398881) | CC BY-SA 4.0 | andrewgillespie |

### Eucalyptus, planted (approved 2026-12-19)

| File | Source | Licence | Author |
|---|---|---|---|
| species/eucalyptus/trees-on-slope-tokai-ZA-CCBYSA.jpg | https://www.inaturalist.org/observations/283482637 | CC BY-SA 4.0 | Tony Rebelo |
| species/eucalyptus/tall-stand-by-road-overberg-ZA-CCBY.jpg | https://www.inaturalist.org/observations/193059700 | CC BY 4.0 | Shaun Swanepoel |
| species/eucalyptus/row-eden-ZA-CCBY.jpg | https://www.inaturalist.org/observations/77227121 | CC BY 4.0 | Shaun Swanepoel |
| species/eucalyptus/pale-trunks-bot-river-ZA-CCBYSA.jpg | https://www.inaturalist.org/observations/215926631 | CC BY-SA 4.0 | Tony Rebelo |
| species/eucalyptus/hanging-leaves-overberg-ZA-CCBY.jpg | https://www.inaturalist.org/observations/193059700 | CC BY 4.0 | Shaun Swanepoel |
| species/eucalyptus/leaves-buds-stellenbosch-ZA-CCBY.jpg | https://www.inaturalist.org/observations/69008059 | CC BY 4.0 | Dave Richardson |

### Butterflies (approved 2026-12-19)

| File | Source | Licence | Author |
|---|---|---|---|
| species/papilio-demodocus/papilio-demodocus-02-CCBY.jpg | https://www.inaturalist.org/observations/106556937 | CC BY 4.0 | Jacek Pietruszewski |
| species/papilio-demodocus/papilio-demodocus-04-CCBY.jpg | https://www.inaturalist.org/observations/106547435 | CC BY 4.0 | Jacek Pietruszewski |
| species/papilio-demodocus/papilio-demodocus-07-CC0.jpg | https://www.inaturalist.org/observations/197006550 | CC0 1.0 | Klaus Wehrlin |
| species/papilio-demodocus/papilio-demodocus-01-CCBYSA.jpg | https://www.inaturalist.org/observations/19658391 | CC BY-SA 4.0 | magriet b |
| species/hypolimnas-salmacis/hypolimnas-salmacis-10-CCBY.jpg | https://www.inaturalist.org/observations/351450243 | CC BY 4.0 | Philippe Hornus |
| species/hypolimnas-salmacis/hypolimnas-salmacis-13-CC0.jpg | https://www.inaturalist.org/observations/338329559 | CC0 1.0 | Peter Alfrey |
| species/hypolimnas-salmacis/hypolimnas-salmacis-11-CCBY.jpg | https://www.inaturalist.org/observations/358586543 | CC BY 4.0 | Philippe Hornus |
| species/hypolimnas-salmacis/hypolimnas-salmacis-15-CCBY.jpg | https://www.inaturalist.org/observations/251219758 | CC BY 4.0 | Erwann André |
| species/precis-pelarga/precis-pelarga-23-CCBY.jpg | https://www.inaturalist.org/observations/66351640 | CC BY 4.0 | Lucky Atabo |
| species/precis-pelarga/precis-pelarga-19-CCBY.jpg | https://www.inaturalist.org/observations/163670 | CC BY 4.0 | Matt Muir |
| species/precis-pelarga/precis-pelarga-16-CC0.jpg | https://www.inaturalist.org/observations/37964550 | CC0 1.0 | Isaac Caswell |
| species/precis-pelarga/precis-pelarga-18-CC0.jpg | https://www.inaturalist.org/observations/36366549 | CC0 1.0 | Vijay Barve |
| species/zizeeria-knysna/zizeeria-knysna-24-CC0.jpg | https://www.inaturalist.org/observations/331287210 | CC0 1.0 | brianvds |
| species/zizeeria-knysna/zizeeria-knysna-27-CCBY.jpg | https://www.inaturalist.org/observations/190784604 | CC BY 4.0 | Sunčana Bradley |
| species/zizeeria-knysna/zizeeria-knysna-30-CCBYSA.jpg | https://www.inaturalist.org/observations/389366739 | CC BY-SA 4.0 | Debbie |
| species/zizeeria-knysna/zizeeria-knysna-28-CCBY.jpg | https://www.inaturalist.org/observations/167151847 | CC BY 4.0 | Charly |

### White Fulani cattle (approved 2026-12-19)

| File | Source | Licence | Author |
|---|---|---|---|
| species/white-fulani-cattle/commons-cow-standing-CC0.jpg | https://commons.wikimedia.org/wiki/File:A_cow_standing.jpg | CC0 | Fulani215 |
| species/white-fulani-cattle/commons-grazing-cow-CC0.jpg | https://commons.wikimedia.org/wiki/File:A_grazing_cow_in_Nigeria.jpg | CC0 | Jonywikis |
| species/white-fulani-cattle/commons-herd-to-grazing-BYSA.jpg | https://commons.wikimedia.org/wiki/File:A_boy_taking_his_cows_for_grazing.jpg | CC BY-SA 4.0 | Fulani215 |
| species/white-fulani-cattle/commons-bull-head-BYSA.jpg | https://commons.wikimedia.org/wiki/File:A_photo_of_a_bull.jpg | CC BY-SA 4.0 | 4toscenethesis |
| species/white-fulani-cattle/commons-herd-by-huts-CC0.jpg | https://commons.wikimedia.org/wiki/File:A_long_distance_cows.jpg | CC0 | Fulani215 |
| species/white-fulani-cattle/commons-group-grazing-BYSA.jpg | https://commons.wikimedia.org/wiki/File:Another_group_of_cows.jpg | CC BY-SA 4.0 | Fulani215 |
| species/white-fulani-cattle/commons-cow-and-calf-BYSA.jpg | https://commons.wikimedia.org/wiki/File:Animals_love_too.jpg | CC BY-SA 4.0 | Oluwalogo |
| species/white-fulani-cattle/commons-herd-with-herder-BYSA.jpg | https://commons.wikimedia.org/wiki/File:A_Young_Boy_and_His_Herd_of_Cattle.jpg | CC BY-SA 4.0 | Ikani |
