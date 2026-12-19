// The season shown (?season=wet|dry, params.ts), read once at start for the modules that build their shaders from
// it. Version 1 is the dry season; the wet season (realism plan O1) swaps in the wet-season satellite image
// (data/satellite_wet/, fetch_geo.py --wet-season), green grass with few seed heads, no burn scars, wetter soil.
export const WET = typeof location !== "undefined" && new URLSearchParams(location.search).get("season") === "wet";
