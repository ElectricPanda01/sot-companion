/** Themes only swap the colours in src/tokens.css; `swatch` is sea, panel and accent for the picker. */
export const THEMES = [
  { id: "dusk", name: "Dusk", swatch: ["#1a2c36", "#14232b", "#e6ca8b"] },
  { id: "day", name: "Day Chart", swatch: ["#e9ecdf", "#f7f8f0", "#7a4b12"] },
  { id: "obsidian", name: "Obsidian", swatch: ["#17181b", "#101113", "#d9dce1"] },
  { id: "reaper", name: "Reaper's Mark", swatch: ["#271a1c", "#1c1214", "#f0a493"] },
  { id: "athena", name: "Athena's Fortune", swatch: ["#12302c", "#0c2421", "#8fe8c0"] },
  { id: "ashen", name: "Ashen Winds", swatch: ["#2b2622", "#1f1b18", "#f2b26b"] },
  { id: "ocean", name: "Deep Ocean", swatch: ["#10254a", "#0b1b38", "#8fd0ff"] },
] as const;
