// Credits screen (phase 9). Built from the project's own records, so it can never drift from them:
// the "Credits" section of data/README.md (the map data) and every entry of ASSET_LICENSES.md (textures,
// tree models, sounds), read as text when the screen is first opened. C or the Credits button opens it,
// C or Esc closes it.
import dataReadme from "../data/README.md?raw";
import assetLicences from "../ASSET_LICENSES.md?raw";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** A line of markdown as safe HTML: *italic*, `code`, [text](url) and bare https links. */
function inline(md: string): string {
  let s = esc(md.trim());
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  s = s.replace(/(^|[\s(])(https?:\/\/[^\s<)|]+)/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
  s = s.replace(/\*([^*]+)\*/g, "<i>$1</i>").replace(/`([^`]+)`/g, "<code>$1</code>");
  return s;
}

/** The bullets under "## Credits" in data/README.md. */
function dataCredits(): string[] {
  const part = dataReadme.split(/^## Credits.*$/m)[1] ?? "";
  return part.split("\n").filter((l) => l.startsWith("- ")).map((l) => l.slice(2));
}

/**
 * ASSET_LICENSES.md as sections: each "## " heading (the first part is "Textures and models"), with its
 * table rows as entries and any other text as notes. Every row and every line of text is kept.
 */
function assetSections(): { title: string; notes: string[]; rows: string[][]; header: string[] }[] {
  const out: { title: string; notes: string[]; rows: string[][]; header: string[] }[] = [];
  let cur = { title: "Textures and tree models", notes: [] as string[], rows: [] as string[][], header: [] as string[] };
  out.push(cur);
  let joinNext = false; // lines of one paragraph are joined
  for (const raw of assetLicences.split("\n")) {
    const line = raw.trim();
    if (!line) { joinNext = false; continue; }
    if (line.startsWith("# ")) continue;
    if (line.startsWith("|")) joinNext = false;
    if (line.startsWith("## ")) {
      cur = { title: line.slice(3), notes: [], rows: [], header: [] };
      out.push(cur);
      continue;
    }
    if (line.startsWith("|")) {
      const cells = line.slice(1, line.endsWith("|") ? -1 : undefined).split("|").map((c) => c.trim());
      if (cells.every((c) => /^:?-+:?$/.test(c))) continue; // the |---| line
      if (cur.header.length === 0 && cur.rows.length === 0 && /^file/i.test(cells[0])) { cur.header = cells; continue; }
      cur.rows.push(cells);
      continue;
    }
    // The file's instruction to whoever adds assets is not a credit.
    if (/^Every texture, HDRI, model and sound/.test(line)) continue;
    if (joinNext) cur.notes[cur.notes.length - 1] += ` ${line}`;
    else cur.notes.push(line);
    joinNext = true;
  }
  return out;
}

function build(): HTMLElement {
  const box = document.createElement("div");
  box.id = "credits";
  box.hidden = true;
  const sections = assetSections();
  const rowsHtml = (s: (typeof sections)[number]) => s.rows.map((r) => {
    const [file, source, author, licence, notes] = r;
    return `<li><b>${inline(file)}</b> · ${inline(author ?? "")} · ${inline(licence ?? "")} · ${inline(source ?? "")}` +
      (notes ? `<div class="note">${inline(notes)}</div>` : "") + "</li>";
  }).join("");
  box.innerHTML = `
    <div class="panel" role="dialog" aria-label="Credits">
      <button class="close" aria-label="Close">×</button>
      <h2>Credits</h2>
      <p>Mambilla 3D: the forest and grassland of Ngel Nyaki Forest Reserve, Mambilla Plateau, Taraba State, Nigeria,
      built from real elevation, land-cover and satellite data.</p>
      <h3>Map data</h3>
      <ul>${dataCredits().map((c) => `<li>${inline(c)}</li>`).join("")}</ul>
      ${sections.map((s) => `
        <h3>${inline(s.title)}</h3>
        ${s.notes.map((n) => `<p>${inline(n)}</p>`).join("")}
        ${s.rows.length ? `<ul>${rowsHtml(s)}</ul>` : ""}`).join("")}
      <p class="foot">C or Esc closes this.</p>
    </div>`;
  document.body.appendChild(box);
  box.querySelector(".close")!.addEventListener("click", () => { box.hidden = true; });
  box.addEventListener("click", (ev) => { if (ev.target === box) box.hidden = true; });
  return box;
}

let box: HTMLElement | null = null;

/** Open or close the credits screen. */
export function toggleCredits(open?: boolean): void {
  box ??= build();
  box.hidden = open === undefined ? !box.hidden : !open;
  if (!box.hidden && document.pointerLockElement) document.exitPointerLock();
}
