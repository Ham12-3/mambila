# Mambilla 3D starter kit: START HERE

This folder gives Claude Code everything it needs to build a realistic 3D Mambilla forest:
real map data, a place for your photos and clips, project rules, and prompts in the right order.

Real data for Ngel Nyaki is **already in `data/`**. Open `data/overview.jpg` to see it.

---

## Step 1. Set up the Mac mini (once, about 10 minutes)

```
cd ~/path/to/mambilla-kit
bash scripts/setup_mac.sh
```

This installs ffmpeg, uv and the Python map tools, checks Blender, and connects Blender to Claude Code.
Then follow `blender/README.md` to switch Blender to the Metal GPU and add the Blender add-on.

## Step 2. Collect references (the part that makes it look real)

Drop files into these folders. Name them so the name says what they show.

| Folder | Put in it | Aim for |
|---|---|---|
| `reference/photos/01-forest-interior/` | Inside the forest: trunks, light, undergrowth | 10+ |
| `reference/photos/02-canopy-from-above/` | Drone or hilltop views of the canopy | 5+ |
| `reference/photos/03-forest-edge-grassland/` | Where forest meets grass | 10+ (most important) |
| `reference/photos/04-grassland-ridges/` | Open rolling grassland | 10+ |
| `reference/photos/05-streams-gullies/` | Streams and the thin forests along them | 5+ |
| `reference/photos/06-escarpment-views/` | Views off the plateau edge | 5+ |
| `reference/photos/07-sky-mist-light/` | Sky, haze, mist, sunrise, sunset | 10+ |
| `reference/photos/08-farms-cattle-villages/` | Later phases only | 5+ |
| `reference/species/<species>/` | Each tree species (see `reference/species/README.md`) | 4 to 8 each |
| `reference/clips/` | Short video clips (.mp4 or .mov) | 3 to 10 clips |

Where to find them: `reference/SOURCES.md`.

For every photo, add one line to the `captions.md` in its folder. A caption tells Claude **what to copy** from the photo, which matters more than the photo itself.

Then run:

```
bash scripts/clips_to_frames.sh        # turns each clip into stills + a contact sheet
python3 scripts/index_references.py    # shrinks big photos, makes contact sheets, writes reference/INDEX.md
```

Finally, for each camera spot in `viewpoints.json`, pick the real photo that best matches that spot and put its path in `reference_photo`. This is how Claude compares its work to reality.

## Step 3. Run Claude Code, one phase at a time

```
cd ~/path/to/mambilla-kit
claude
```

Claude Code reads `CLAUDE.md` by itself every time. Then type:

```
Do prompts/00-kickoff.md
```

When it finishes and you are happy, type `/clear`, then `Do prompts/00b-install-tools.md`, then `Do prompts/01-project-setup.md`, and so on in file order (`03b-dry-grass.md` comes between 03 and 04).
Run `prompts/08-realism-review.md` again after every few phases.

---

## How to give Claude Code images, clips and files

| You want to give it | Do this |
|---|---|
| A file in this folder | Type `@` and the path, e.g. `look at @reference/photos/03-forest-edge-grassland/edge-01.jpg`. Tab completes the path. |
| A whole folder of photos | Point it at the contact sheet: `@reference/photos/04-grassland-ridges/contact_sheet.jpg`. One image, many photos. |
| A screenshot you just took | Take it with Cmd+Ctrl+Shift+4 (copies to clipboard), then press **Ctrl+V** (not Cmd+V) in Claude Code. |
| A file from Finder | Drag it into the Claude Code window. It pastes the path. Better: move it into `reference/` first so it stays with the project. |
| A video clip | Claude Code cannot watch video. Put it in `reference/clips/`, run `bash scripts/clips_to_frames.sh`, then point at `reference/frames/<clip>/contact_sheet.jpg`. |
| A web page or PDF | Paste the link and say "read this". For a PDF, save it in `reference/` and use `@`. |
| What you mean by "more real" | Pick one real photo and one capture and say what is wrong: "the grass in @a.jpg is redder and shorter than in @b.png". Specific beats general. |

### Tips that save a lot of time

- **Fewer, better images per message.** 3 to 6 strong photos beat 40 random ones. Contact sheets let Claude scan many, then open the few that matter.
- **One phase per session.** Type `/clear` between phases. `CLAUDE.md` carries the rules over, so nothing is lost.
- **Always compare.** `npm run capture` makes side-by-side images (real photo left, your scene right). Ask Claude to look at them after every visual change.
- **Lock the season.** Version 1 is dry season, because the satellite image in `data/` is from December. Do wet season later.

---

## Build and share the app

```bash
npm run build
```

This makes `dist/`: one folder of plain files (about 25 MB) that runs from any static web server, at the
top of the site or in a subfolder. To try it on this Mac:

```bash
python3 -m http.server 8000 --directory dist
```

then open http://localhost:8000 in Chrome or Safari. It needs a browser with WebGPU for full quality;
it falls back to WebGL2 by itself (tree shadows on the ground are left out there).

In the app: click to look, then hold the left mouse button to move forward (right to move back); WASD or the arrow keys move too; Q/E down and up, Shift to go faster, F walk or fly, M sound,
N map, C credits. Bird calls load on the first click.

Before putting it on a public site: the reference photos in `reference/` are not in `dist/` and must not
be shipped (some are non-commercial or for looking at only). Everything in `dist/` is listed in
`ASSET_LICENSES.md` and on the app's credits screen.

---

## What is in this kit

```
CLAUDE.md                 rules and facts Claude Code reads every time
viewpoints.json           7 real camera spots, worked out from the data
data/                     real elevation, land cover and satellite for Ngel Nyaki (see data/README.md)
reference/                your photos, clips, species, plus realism-brief.md and SOURCES.md
prompts/                  phases 00 to 09 (plus 00b and 03b), in file order
scripts/fetch_geo.py      re-download or enlarge the map data
scripts/clips_to_frames.sh   video -> stills + contact sheets
scripts/index_references.py  photos -> contact sheets + INDEX.md
scripts/capture_views.mjs    app screenshots side by side with real photos
scripts/setup_mac.sh      one-time setup
blender/README.md         Blender + Metal GPU + MCP setup
ASSET_LICENSES.md         log of every outside asset
```
