# Realism plan: what to improve, part by part

Written 18 Dec 2026, after phase 9 and the switch to the seven real tree species.
Based on the latest captures (`captures/latest/`, all 7 viewpoints) set next to the 32 reference photos in
`reference/photos/`, the notes in `captures/latest/NOTES.md`, and `reference/realism-brief.md`.

Every step below is sized as one task (CLAUDE.md rule 8): build it, capture, compare with the photos, write the
3 biggest differences, show you, and wait for your go-ahead before the next one.

---

## 1. The 10 biggest gaps today, worst first

| # | Gap | Where it shows | Part |
|---|---|---|---|
| 1 | **The sky is a flat grey sheet with no clouds.** Every reference photo, the dry-season ones included, has cumulus or broken cloud, and the sky is often 30-50% of the frame. | every view | A |
| 2 | **Placeholder understory**: black octahedron "shrubs", pale smooth logs, low-poly round bushes. The most obviously fake objects left. | forest-interior, stream-gully | I |
| 3 | **Open slopes look like smooth sand dunes** from more than about 60 m away: no tussock texture, no paths, no shrubs, no light-and-shadow speckle. | drone, high-ridge, east-edge, escarpment | D, E |
| 4 | **The forest edge is a row of trunks under a crown line.** Real edges are a dense wall of leaves down to the ground. | east-edge, drone | F |
| 5 | **The canopy from above reads as repeated pale-green blobs with white trunks poking through.** The real canopy is dark, lumpy, varied, with lighter crowns scattered in it. | drone | G |
| 6 | **Far hills fade to warm brown-grey.** In the photos far ridges go blue-green, then blue, and stay darker than the sky. | escarpment, high-ridge, drone | B |
| 7 | **Water is a flat grey ribbon, like a paved path**, with plain mud banks. | stream-gully | J |
| 8 | **Grass tussocks sit on a visible regular grid** and the ground between them shows through, so near grassland looks planted. | escarpment, high-ridge | E |
| 9 | **Trunks are almost white** in shade; under the canopy they glow. | forest-interior, stream-gully, drone | H |
| 10 | **The world ends at the data edge (13 x 12 km).** From the escarpment the real view runs 50+ km to the Cameroon mountains. | escarpment | C |

Not visible in stills but real gaps too: forest-interior runs at 43 fps (target 60); there is no wet season,
no mist, no people or cattle, and the walk mode passes through trees.

---

## 2. Rules every step follows

- **Budget** (CLAUDE.md rule 6): 60 fps target at 1440p, never under 30; under 300 draw calls, 3 M visible
  triangles, 1.5 GB of textures. forest-interior is already at 2.90 M triangles and 43 fps, so anything added
  inside the forest must pay for itself (see part Q).
- **Species** (rule 3): only the brief's list or `reference/species/`. Steps that need a new plant or animal
  say so under "Needs from you" and wait for your yes.
- **Outside assets** (rule 7): CC0 first (Poly Haven, ambientCG, Freesound CC0); each logged in
  `ASSET_LICENSES.md`. Every download is listed for your OK first.
- **Data** (rules 1-2): heights and land cover come from `data/` only; added detail stays under 2 m.
- **Map view stays matched to the satellite.** Every change is checked against `aerial-satellite-match`.

---

## 3. Part by part

Each part says what is there now, what is wrong (with the view that shows it), the steps, how to check, the
cost, and what I need from you. Effort: S = one short session, M = one session, L = two or more.

### A. Sky and clouds

**Now:** an air-and-dust sky model with a thin uniform "veil" that makes it bright grey (phase 8). No cloud shapes.

**Wrong:** blank grey in all landscape views. The photos show fair-weather cumulus with flat grey bases and
bright tops (escarpment photo, Sept), broken stratocumulus (high-ridge, east-edge photos) and, in the dry
season, a hazy pale-blue sky with scattered small cumulus (settlements-14, 5 Dec 2025).

**Steps**
1. **Cloud layer (M).** A procedural cloud field in TSL, drawn on the sky dome: cumulus shapes from layered
   noise, lit by the sun (bright tops, grey bases, silver edges near the sun), fading into the haze at the
   horizon. Cover and type set per season: dry season about 15-30% small cumulus, wet season 50-80% heavier
   cloud. One extra draw call; cost about 0.5 ms.
2. **Clouds drift with the wind (S)**, slowly, frozen in `?view` captures. `?clouds=0` to turn off.
3. **Cloud shadows on the land (M).** The same cloud field projected down the sun direction darkens the ground,
   the grass and the trees. Moving cloud shadows on the far hills are one of the most "real" cues in open
   country. Read in the terrain and tree shaders; no extra shadow map.
4. **Blue sky between clouds (S).** Thin the veil where there is no cloud, so gaps show the pale blue of the
   photos instead of uniform grey.

**Check:** sky brightness overhead stays 214-235 (photo range); cloud cover measured in captures against the
photos; map view unchanged (clouds are not drawn in the orthographic view).
**Needs from you:** nothing.

### B. Light, atmosphere and colour

**Now:** one air + harmattan-dust model (`atmosphere.ts`) for sky, haze, sun colour and sky light; AgX tone
mapping; slight bloom; hill shadows at any distance.

**Wrong:** far ridges turn warm brown-grey (escarpment, high-ridge); in every photo they turn blue-green then
blue and stay darker than the horizon sky. The overall picture is low-contrast and greyish compared with the
photos; shade has no blue in it.

**Steps**
1. **Aerial perspective toward blue (S).** Split the haze into two parts: blue air scattering (Rayleigh) that
   grows with distance, and the thinner dust term. Match the far-ridge colour to the photos (real far hills
   about 131,172,172; ours 164,162,160).
2. **Sky light in shade (S).** Shade and the forest floor take some blue from the sky, as in photos taken under
   cloud, instead of plain darker colour.
3. **Colour grading pass (S).** One small grading step after tone mapping (contrast, saturation per hue),
   tuned so the mean colour and contrast of each capture match its reference photo region by region. Written as
   numbers in NOTES.md.
4. **Time-of-day presets (S).** Check and tune 7:00, 10:00, 13:00, 16:00 and 18:00 against the light in the
   photos (there are only midday-ish photos, so dawn and dusk stay marked as guesses).
5. **Light shafts through the canopy (M, later).** Skipped in phase 6 for speed. Only after part Q frees time.

**Check:** colour of far ridges, sky at horizon and shaded ground measured against 4 photos; map view unchanged.
**Needs from you:** nothing.

### C. Terrain shape and the far landscape

**Now:** real 10 m heights, a GPU terrain in one draw call, detail noise under 2 m, satellite colour. The data
covers 13.3 x 12.2 km.

**Wrong:** past the data edge there is nothing but haze, so the escarpment view loses the long layered ranges of
the photos. Steep slopes are as smooth as gentle ones: no rock outcrops, no erosion gullies, no cattle terracettes.

**Steps**
1. **Wider horizon ring (M).** A low-detail ring of real terrain out to about 60 km (Copernicus GLO-30 or SRTM,
   30 m, both free to use) around the current area, drawn only past the data edge and coloured by the haze plus
   a coarse land-cover colour. `scripts/fetch_geo.py` gets a new option to fetch it; `data/` stays script-made.
   Brings Chappal Waddi and the Cameroon highlands into the escarpment view.
2. **Rock outcrops on steep ground (M).** Where the slope is over about 35 degrees and not forest, the ground
   shows grey-brown rock and a few instanced boulders. The photos show bare rock faces on the plateau edge
   (escarpment and Chappal Waddi photos).
3. **Erosion gullies and red soil cuts (S).** Thin dark lines down steep grassy slopes, and bare red laterite
   where the slope is steep and the land cover is bare or farm (the road-cut photos show this red soil).
4. **Cattle terracettes (S).** The narrow, level "steps" that grazing cattle wear along steep grass slopes, as a
   detail normal and colour pattern under 2 m. **(check against photos first: if none show them, skip.)**

**Check:** escarpment view against `the-mambilla-plateau-nigeria-13` and `chappal-wadi`; draw calls +1 or +2.
**Needs from you:** OK to download the wider elevation data (about 50-150 MB raw, cut down to a few MB).

### D. Ground surface (what the land looks like between plants)

**Now:** close-up textures by land cover (grass ground, forest litter, red laterite, farm, burnt), tinted to the
satellite, out to about 250 m; past that, the satellite colour alone.

**Wrong:** from 60 m to 2 km open slopes are smooth and even: the satellite pixel is 10 m, so all small-scale
variety disappears (drone, high-ridge). The photos show tussock speckle, darker patches, paths, and single shrubs
at every distance.

**Steps**
1. **Mid-distance ground detail (M).** A second, larger-scale detail layer from 60 m to 2 km: patches of
   darker and lighter grass a few metres to 50 m across, tussock speckle with its own shading, and slight shadow
   on the side away from the sun. Brightness-neutral on average, so the map view still matches.
2. **Footpaths and cattle tracks (M).** Thin bare-earth lines following the land: along ridges, between farm
   patches and settlements, down to stream crossings. Generated from the heights (least-effort paths) with a
   fixed seed. Paths show clearly in several photos.
3. **Burn scars (S).** Check the look against a real photo of a burnt Mambilla slope (none yet; I'd search
   Commons). Fresh burns are black with grey ash and a sharp front; older burns go green-black.
4. **KTX2 ground textures (S)** if you install the Khronos `ktx` tool: frees memory and download for more detail.

**Check:** drone and high-ridge views; mean colour of the open slopes against the 2012 Ngel Nyaki photo.
**Needs from you:** nothing (KTX2 needs the `ktx` tool installed, which needs your password).

### E. Grassland plants

**Now:** GPU tussocks to 60 m (two draw calls), straw-gold with green patches and seed heads (round 2b),
single edge-species trees scattered on the grass.

**Wrong:** tussocks stand on a regular grid with ground showing between (escarpment, high-ridge). Every tussock
is the same kind and similar height. From 60 m out the grass vanishes into the flat ground. No shrubs, no forbs.
The dry-season close-ups (`grass-in-mambilla-plateau-15`, `-16`) show tall feathery seed heads to about 1 m and
mixed green and straw blades.

**Steps**
1. **Break the grid (S).** Clumped placement: tussocks gather in patches with gaps, jittered per cell, with size
   following the patch. Denser cover, so the ground shows only in gaps.
2. **Two or three grass forms (M).** Short grazed sward (10-20 cm) near paths and settlements; the main tussock;
   tall seed-head grass (0.8-1.5 m) in ungrazed patches and along forest edges. **(Species names need checking,
   see below.)**
3. **Grass far field (M).** Cheap camera-facing grass cards from 60 m to about 400 m, coloured like the
   tussocks, so the grass keeps its texture and its sway into the middle distance. Fades into part D's detail.
4. **Shrubs and bracken in the grassland (M).** Low shrubs on the "shrub" land cover and scattered near forest
   edges and gullies, made in Blender like the trees.
5. **Small flowering plants (S, later).** A few yellow and white flowers in the wet season only
   (`grass-in-mambilla-plateau-17` shows yellow flowers).

**Check:** escarpment and high-ridge foregrounds against the grass close-ups; triangles stay under 3 M in the
open views (they are at 2.2-2.3 M now).
**Needs from you:** approval of the grassland plant species. The realism brief lists no grasses or shrubs. I'd
look up which grasses and shrubs are recorded on the Mambilla grasslands (I expect genera such as *Sporobolus*,
*Hyparrhenia*, *Loudetia* and bracken fern *Pteridium*, but that needs checking against the sources) and bring
you a short list before modelling any of them.

### F. Forest edge

**Now:** trees placed from the forest mask with a sharp edge; edge species (Croton, Polyscias, Dombeya) take
more of the edge places.

**Wrong:** the east-edge view shows thin trunks and gaps under a line of crowns; the 2012 Ngel Nyaki photo and
the east-edge photo show a dense, rounded wall of leaves from the ground to the canopy top, with shrubs and
small trees in front of it.

**Steps**
1. **Edge wall (M).** At the outer edge (the first 10-15 m inside the mask): trees branch lower and lean out
   toward the light, crowns are fuller on the outside, and a dense band of shrubs and saplings fills the space
   under them. Uses the shrubs from part E-4 and I-1.
2. **Ragged edge line (S).** Small bays and spurs of shrubs and single trees in front of the edge, so the line
   is not a clean cut, but still follows the mask (rule 2).
3. **Edge colour (S).** Edge crowns a little lighter and yellower than the deep forest, as in the photos.

**Check:** east-edge against `gembu-landscape`; drone against the 2012 Ngel Nyaki photo.
**Needs from you:** nothing beyond part E-4 and I-1 species.

### G. Canopy from above and from afar

**Now:** seven species with LOD0-2 and impostors; crown colour tinted toward the satellite.

**Wrong:** from the drone the canopy is pale, even and repeated, with white trunks and branches showing. The
real canopy is darker overall, lumpy, with deep shadowed gaps between crowns and a few much lighter crowns
(probably new leaves, or species with pale foliage).

**Steps**
1. **Crown self-shadowing (M).** Bake ambient occlusion into the crowns in Blender (darker inside and
   underneath), and darken the impostors the same way. The single biggest change for the canopy look.
2. **Per-tree colour variety (S).** Wider hue and brightness spread between trees, plus a few light-green and
   yellow-green crowns, matched to the colour spread measured in the 2012 photo.
3. **Hide trunks from above (S).** Trunks and branches darker at distance and hidden in impostors.
4. **Canopy surface bumps far away (S).** Past the tree band, a crown-scale bump pattern on the forest ground
   so the far forest is not smooth.

**Check:** drone view against the 2012 Ngel Nyaki photo (colour spread, brightness, gap darkness); map view
mean unchanged.
**Needs from you:** nothing.

### H. Trees (the seven species)

**Now:** seven Blender species with documented guesses; Carapa about 58% of the drone view.

**Wrong:** trunks near-white in shade; crowns a little thin from below; every big limb moves together in wind;
species shares are guesses that make the canopy uniform.

**Steps**
1. **Bark brightness (S).** Bring trunk albedo down to measured bark values and let the canopy shade reach all
   detail levels (forest-interior trunks glow now).
2. **Fuller crowns with fewer cards (M).** Rebuild Carapa and Celtis with bigger leaf clusters and fewer cards:
   denser look and faster (also part Q).
3. **Species shares from real data (S).** Look for plot counts for Ngel Nyaki (the ForestGEO plot and the
   Chapman and Chapman book are listed in the brief) and reset the mix from them.
4. **Per-branch wind (M, later).** Store a branch id in the Blender meshes so each limb sways on its own.
5. **Buttresses, epiphytes and mosses (M, later).** Moss and epiphytes on the big trunks; buttresses already
   on Entandrophragma.

**Check:** forest-interior and stream-gully trunk brightness; species shares written in NOTES.md with sources.
**Needs from you:** nothing (epiphytes are generic, but I'd name any species first).

### I. Forest interior and understory

**Now:** phase 4 placeholder understory: angular "shrubs", "ferns", smooth logs; leaf-litter ground texture.

**Wrong:** black octahedra and pale tubes are the least real things in the app (forest-interior, stream-gully).
The floor is plain litter: no saplings, no roots, no fallen branches. No climbers.

**Steps**
1. **Real understory set (L).** Built in Blender like the trees, each with LODs: saplings of the seven species,
   a broad-leaved shrub, ferns, fallen logs with bark and moss, dead branches, and roots at the base of big
   trees. Replaces the placeholders completely.
2. **Lianas (M).** Woody climbers hanging between crowns and trunks: a few curved tubes per big tree.
3. **Floor detail (S).** Patches of bare soil, roots and litter density varying under the canopy; wetter and
   darker near streams.
4. **Light under the canopy (S).** Sun flecks are already there; add brighter gaps where a big tree has fallen.

**Check:** forest-interior and stream-gully against forest-interior photos. There are **no** forest-interior photos
in `reference/photos/01-forest-interior/` yet; I'd search Commons and iNaturalist for open-licence photos taken
inside Ngel Nyaki or similar Cameroon highland forest first (for your OK).
**Needs from you:** approval of the understory plants. The brief lists none; I'd bring a short list from the
Nigerian Montane Forest Project checklist (for example a tree fern, if one is recorded at Ngel Nyaki).

### J. Streams and water

**Now:** 235 streams traced from the heights; water ribbons, a few bank rocks, wet banks, sound.

**Wrong:** the water is a flat grey surface like a road (stream-gully). No reflections, no ripples, no rocks in
the bed, no small falls. Banks are plain mud with a smooth U-shaped channel.

**Steps**
1. **Water shader (M).** Reflection of the sky and the canopy (Fresnel), see-through to a darker bed in the
   shallows, flowing ripple normals moving downstream at the traced speed, white water where the slope is steep.
2. **Rocky bed and banks (M).** Stones in the channel and on the banks, more where the stream is steep; roots
   and ferns on forest banks; banks undercut and darker.
3. **Small falls and pools (S).** Where the traced slope jumps, a short drop with foam and a pool below.
4. **Fix the 10% of points where water sinks under the ground (S).**

**Check:** stream-gully against the one stream photo (`donga-river-taraba-state`) plus any new forest-stream
photos found for part I.
**Needs from you:** nothing (crayfish are in the brief, but too small to matter).

### K. People and land use (version 2 in the brief)

**Now:** farm and built land cover show only as ground colour. No houses, roads, fences or planted trees.

**Wrong:** the photos show red-soil roads, thatched round huts and zinc-roofed houses, lines of planted
trees (likely eucalyptus windbreaks), and fields. The land-cover data has farms (2.4%) and built-up areas (0.2%)
in the area.

**Steps**
1. **Roads and tracks (M):** the main road through the area from OpenStreetMap (ODbL licence, credited), as
   red-earth roads cut into the slope.
2. **Houses (M):** round thatched huts and rectangular zinc-roofed houses placed on the built-up land cover,
   modelled in Blender from the photos.
3. **Farm plots (S):** ridged soil, maize or cassava rows on the farm land cover.
4. **Planted tree lines (S):** windbreak rows along farm and house edges.

**Check:** high-ridge and drone against `gembu-beautiful-landscape` and the 08-farms-cattle-villages photos.
**Needs from you:** go-ahead for version 2 content (the brief says people and land use come only in v2);
approval of eucalyptus (or another planted tree) as a species; OK to download OpenStreetMap data.

### L. Animals

**Now:** dove-sized birds crossing the sky; bird calls.

**Steps (all need your OK, rule 3):**
1. **Cattle (M):** small herds of white Fulani cattle grazing on the grass and walking the tracks (the plateau's
   best-known sight; the brief lists cattle grazing as a main land use).
2. **Birds in the trees (S):** occasional birds flying between crowns near the camera, matched to the calls.
3. **Butterflies and insects (S):** a few butterflies over the grass and at the forest edge on sunny days.
4. **Chimpanzees (L, optional):** listed in the brief; a rare, distant sighting at most.

### M. Wind and motion

**Now:** one shared wind with travelling gusts; grass, trees and impostors sway.

**Steps:** per-branch tree motion (H-4); grass seed heads swinging more than blades (S); leaves and dry grass
bits blowing across in strong gusts (S); dust devils on burnt ground in the dry season (S, optional).

### N. Sound

**Now:** generated wind, water and insects; 16 real bird clips of 12 species chosen by habitat and time.

**Wrong:** the generated insects are the least convincing; there is no change in sound between open grass and
under the canopy except the mix; no footsteps.

**Steps**
1. **Recorded ambiences (M):** CC0 or CC BY field recordings for daytime insects, night crickets and frogs, and
   stream water, replacing the generated ones (list for your OK before downloading).
2. **Space under the canopy (S):** a short reverb and high-frequency damping inside the forest.
3. **Footsteps (S):** walk mode plays steps that differ on dry grass, leaf litter and wet banks.
4. **Wind in the trees (S):** leaf rustle that rises with each gust as it reaches the trees.

### O. Seasons and weather

**Now:** dry season only; `?season=wet` changes only the sun position.

**Steps (version 2 in the brief):**
1. **Wet season colours (M):** green grass and greener forest, wetter ground, more cloud (A), less dust.
   Checked against the many wet-season photos (Sept 2016, June 2019).
2. **Valley mist (M):** low mist lying in the stream valleys in the early morning, from the heights.
3. **Rain and passing showers (M, later):** rain curtains under dark clouds in the distance, wet sheen nearby.

### P. Rendering quality

**Now:** MSAA, two shadow cascades to 150 m, AgX, bloom.

**Steps**
1. **Leaf and grass shimmer (S):** alpha-to-coverage or a temporal filter so leaf cards and grass blades do
   not flicker when the camera moves.
2. **Contact shadows and ambient occlusion (M):** small dark contact where trunks, rocks and tussocks meet the
   ground; screen-space AO only if it fits the budget.
3. **Shadow reach (S):** cheap far tree shadows past 150 m (blob or impostor shadows), as the drone view shows
   none on the far forest.

### Q. Speed headroom (needed before the heavier steps)

**Now:** forest-interior 43 fps, 2.90 M triangles; the open views 59-106 fps.

**Steps**
1. **Leaf-card budget (M):** fewer, bigger leaf clusters in Carapa and Celtis (H-2).
2. **Shadow cost (S):** cache the far shadow cascade between frames when the sun and wind are steady.
3. **KTX2 textures (S):** needs the `ktx` tool.
4. **Understory LODs (with I-1):** the new understory must come in under the old placeholders' cost.

**Check:** forest-interior back to 60 fps before part I lands; every step reports fps and triangles.

### R. Checking against reality

**Steps**
1. **Match the 2012 Ngel Nyaki photo exactly (M):** find where it was taken from the heights (the skyline and the
   forest edges give the position) and add a viewpoint with the same camera, so the comparison is like for like.
2. **Same for 2-3 more photos (M)** with a recognisable skyline, such as the gembu landscapes.
3. **Measured comparison (S):** a script that reports mean colour, contrast and sky brightness per region for
   each pair, written to NOTES.md, so "closer to real" is a number and not only a judgement.
4. **More reference photos (S):** forest interior, streams inside the forest, dry-season grassland, burnt
   slopes. Searched and listed for your OK.

### S. Walking and exploring

**Steps:** no walking through trunks and boulders (S); a gentle step rhythm when walking (S, can be turned off);
a time-of-day and season control in the free camera (S); a photo mode that hides the UI (S).

---

## 4. Suggested order

**Stage 1: the biggest visible wins (about 6 sessions)**
1. A1-A4 Clouds, drifting, cloud shadows, blue gaps
2. B1-B3 Blue aerial perspective, sky light in shade, colour grading
3. E1 + E3 Break the grass grid, grass far field
4. D1 Mid-distance ground detail
5. G1-G3 Canopy self-shadowing, colour variety, hidden trunks; H1 bark brightness
6. R1 Exact viewpoint for the 2012 Ngel Nyaki photo (so stages 2-4 are judged like for like)

**Stage 2: forest and water (about 7 sessions), needs species approvals first**
7. Q1-Q2 Speed headroom (forest-interior back to 60 fps)
8. I1 Real understory (replaces the placeholders)
9. F1-F3 Forest edge wall
10. J1-J4 Water and banks
11. E2 + E4 Grass forms, grassland shrubs
12. I2-I3 Lianas, floor detail

**Stage 3: landscape and sound (about 5 sessions)**
13. C1 Wider horizon ring (needs the data download)
14. C2-C3 Rock outcrops, gullies, red soil cuts
15. D2 Paths and cattle tracks
16. N1-N4 Sound upgrades
17. P1-P3 Rendering quality

**Stage 4: version 2 content (needs your go-ahead)**
18. O1-O2 Wet season, valley mist
19. K1-K4 Roads, houses, farms, tree lines
20. L1-L3 Cattle, birds in trees, butterflies

---

## 5. Decisions I need from you

1. **Where to start.** My suggestion: Stage 1, step 1 (clouds), because the sky is up to half of every landscape
   view and has no detail at all.
2. **Species lists** for grassland plants (E), understory (I) and planted trees (K). I'd research and bring
   short lists with sources; nothing gets modelled until you say yes.
3. **Downloads:** wider elevation data (C1), OpenStreetMap roads (K1), recorded ambiences (N1), more reference
   photos (R4). Each listed with size and licence for your OK.
4. **Version 2 content** (people, cattle, wet season): now, or after Stages 1-3?
5. **The Khronos `ktx` tool** for KTX2 textures: install it (needs your password), or leave textures as they are?
