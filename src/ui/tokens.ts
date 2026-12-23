/** Degrees clockwise from up. An optional middle stop uses a fraction from 0 to 1. */
export interface TileGradient {
  readonly from: string;
  readonly to: string;
  readonly angle: number;
  readonly via?: { readonly color: string; readonly offset: number };
}

/** Lunaria. Lengths are CSS pixels and durations are milliseconds. */
const lunaria = {
  color: {
    base: "#101925",
    ink: "#faf0d9",
    sub: "#c5c5bd",
    accent: "#f6ca81",
    rule: "#85745c",
    veil: "#cfb58012",
    grid: "#293340",
    open: "#152231",
    cover: { from: "#314963", to: "#263a50", angle: 155 },
    hover: "#48637d",
    point: "#91a6b478",
    flag: { from: "#494842", to: "#393844", angle: 145 },
    cursor: { from: "#8a673d", to: "#534534", angle: 145 },
    focus: "#fff4c5",
    hint: "#204548",
    safe: "#9cf2d2",
    life: "#ff9986",
    spent: "#dcc6b9",
    burst: "#6c302f",
    hit: "#ffc2a6",
    danger: "#ff806e",
    wash: "#ef6d5920",
    numbers: {
      1: "#97ccf8",
      2: "#85dec3",
      3: "#ffab8e",
      4: "#dfbafa",
      5: "#ffd57e",
      6: "#7be6f2",
      7: "#ff9dbb",
      8: "#f9efd5",
    },
  },
  font: {
    display: '"Fraunces", serif',
    ui: '"Space Grotesk", sans-serif',
  },
  size: {
    label: 12, key: 13, legend: 14, body: 15, multiplier: 22,
    number: 28, score: 32, heading: 34, brand: 38,
  },
  weight: { display: 450, body: 500, key: 550, label: 650, number: 700 },
  space: { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 7: 28, 8: 32 },
  tileSize: 62.4,
  tileInset: 1,
  tileGap: 0,
  controlSize: 44,
  radius: { tile: 4, key: 5, button: 6, panel: 14, pill: 999 },
  shadow: {
    tile: "inset 0 1px #ffffff25, inset 0 0 0 1px #8498aa30, inset 0 -3px #182738",
    focus: "inset 0 0 0 2px #101925, 0 0 13px #ffe69c70",
    panel: "0 18px 100px #0007",
  },
  beatMs: 500,
  duration: { hover: 80, reveal: 120, control: 180, impact: 240 },
  ease: {
    out: "cubic-bezier(0, 0, 0.58, 1)",
    control: "cubic-bezier(0.25, 0.1, 0.25, 1)",
  },
  shakeDistance: 5,
  meterScale: 0.59,
  reducedMotion: { shakeDistance: 0, meterScale: 1, impact: 0, reveal: 0 },
} as const;

/** RGB values for the renderer. The number inks stay fixed. */
export const warmAccents = {
  ochre: 0xc3a45e,
  sage: 0x9db39a,
  clay: 0xd98c6a,
  dustyBlue: 0x8fb0c0,
  bone: 0xece5d6,
} as const;

export type WarmAccent = keyof typeof warmAccents;

function flat(ink: string): TileGradient {
  return { from: ink, to: ink, angle: 0 };
}

export function warmAccentColor(accentName: WarmAccent): string {
  return "#" + warmAccents[accentName].toString(16).padStart(6, "0");
}

/** Keep hex colour roles compatible with the other three themes. */
export function warmTheme(accentName: WarmAccent = "ochre") {
  const accent = warmAccentColor(accentName);
  return {
    ...lunaria,
    accents: warmAccents,
    color: {
      base: "#161514",
      surface: "#1e1c1a",
      ink: "#ece5d6",
      sub: "#9a9183",
      accent,
      rule: "#38332d",
      veil: "#ece5d609",
      grid: "#161514",
      open: "#1c1a18",
      cover: flat("#2b2825"),
      hover: "#35312c",
      point: "#9a9183",
      flag: flat("#2b2825"),
      cursor: flat("#3a352f"),
      focus: "#ece5d6",
      hint: "#201e1b",
      safe: accent,
      life: accent,
      spent: "#625b50",
      burst: "#c0654a",
      hit: "#161514",
      danger: "#c0654a",
      wash: "#c0654a12",
      numbers: {
        1: "#d9cfb9", 2: "#c3a45e", 3: "#d17c60", 4: "#b1c6a8",
        5: "#83a2b4", 6: "#dba7ca", 7: "#f4de86", 8: "#f2ece0",
      },
    },
    font: { display: '"Space Grotesk", sans-serif', ui: '"Inter", sans-serif' },
    size: {
      label: 12, key: 13, legend: 14, body: 16, multiplier: 22,
      number: 22, score: 26, heading: 36, brand: 44,
    },
    weight: { display: 600, body: 400, key: 500, label: 600, number: 700 },
    tileSize: 40,
    tileInset: 0,
    tileGap: 3,
    radius: { tile: 8, key: 6, button: 999, panel: 18, pill: 999 },
    shadow: { tile: "none", focus: "none", panel: "none" },
  } as const;
}

export const tokens = warmTheme();

export interface PaletteColors {
  base: string;
  surface: string;
  ink: string;
  sub: string;
  accent: string;
  rule: string;
  veil: string;
  grid: string;
  open: string;
  cover: TileGradient;
  hover: string;
  point: string;
  flag: TileGradient;
  cursor: TileGradient;
  focus: string;
  hint: string;
  safe: string;
  life: string;
  spent: string;
  burst: string;
  hit: string;
  danger: string;
  wash: string;
  numbers: Record<1 | 2 | 3 | 4 | 5 | 6 | 7 | 8, string>;
}

export type GameTheme = Omit<ReturnType<typeof gameTheme>, "color"> & {
  readonly color: PaletteColors;
};

const numberNames = ["one", "two", "three", "four", "five", "six", "seven", "eight"] as const;
const colorRoles = ["base", "surface", "ink", "sub", "accent", "rule", "veil", "grid", "open",
  "cover", "hover", "point", "flag", "cursor", "focus", "hint", "safe", "life", "spent", "burst",
  "hit", "danger", "wash"] as const;

export function paletteTheme(palette: PaletteColors): GameTheme {
  return { ...tokens, color: palette };
}

function cssFill(value: string | TileGradient) {
  if (typeof value === "string") return value;
  const middle = value.via ? `${value.via.color} ${value.via.offset * 100}%, ` : "";
  return `linear-gradient(${value.angle}deg, ${value.from}, ${middle}${value.to})`;
}

/** Apply a biome palette inline so it overrides the selected theme until cleared. */
export function applyPalette(root: HTMLElement, palette: PaletteColors | null) {
  if (!palette) {
    for (const role of colorRoles) root.style.removeProperty("--" + role);
    for (const name of numberNames) root.style.removeProperty("--" + name);
    return;
  }
  for (const role of colorRoles) {
    // --cover is also used as a border colour, which cannot accept a gradient.
    root.style.setProperty("--" + role, role === "cover" ? palette.cover.from : cssFill(palette[role]));
  }
  Object.values(palette.numbers).forEach((value, index) => {
    root.style.setProperty("--" + numberNames[index], value);
  });
}

/** All themes share input timings and a reduced motion policy. */
export const themes = {
  warm: tokens,
  lunaria,
  sounding: {
    ...lunaria,
    color: {
      base: "#062831",
      ink: "#e1fff3",
      sub: "#aad1c7",
      accent: "#c9f881",
      rule: "#4c807d",
      veil: "#8bd9cc12",
      grid: "#0f414c",
      open: "#082f39",
      cover: { from: "#12606a", to: "#0e4854", angle: 165 },
      hover: "#26818a",
      point: "#6baea9",
      flag: { from: "#12606a", to: "#0e4854", angle: 165 },
      cursor: { from: "#425f42", to: "#425f42", angle: 0 },
      focus: "#ecffa4",
      hint: "#0e4854",
      safe: "#83f7ff",
      life: "#fe9477",
      spent: "#c6d8c3",
      burst: "#74362a",
      hit: "#ffddbc",
      danger: "#ff936e",
      wash: "#fa84522b",
      numbers: {
        1: "#90eafa",
        2: "#9af6bd",
        3: "#ffae88",
        4: "#e1c3ff",
        5: "#f7dc81",
        6: "#68fff0",
        7: "#fdb5df",
        8: "#eefff8",
      },
    },
    font: { ...lunaria.font, display: lunaria.font.ui },
    weight: { ...lunaria.weight, display: 700 },
    tileInset: 1.8,
    radius: { ...lunaria.radius, tile: 6 },
    shadow: {
      ...lunaria.shadow,
      tile: "inset 0 1px #86ded24a, inset 0 0 0 1px #34727d, inset 0 -3px #0a3b47",
      focus: "inset 0 0 0 2px #062831",
    },
  },
  opaline: {
    ...lunaria,
    color: {
      base: "#e4eee9",
      ink: "#162c39",
      sub: "#3d5862",
      accent: "#ae3713",
      rule: "#51686b60",
      veil: "#ffffff66",
      grid: "#98afad7a",
      open: "#f4f8ed",
      cover: {
        from: "#fcffffaa", to: "#eefffdaa", angle: 150,
        via: { color: "#c1e2de40", offset: 0.52 },
      },
      hover: "#fff",
      point: "#49748399",
      flag: { from: "#fff5dc", to: "#ffbd94", angle: 150 },
      cursor: { from: "#ff9464", to: "#ff9464", angle: 0 },
      focus: "#172f40",
      hint: "#90dfc9",
      safe: "#065755",
      life: "#c84420",
      spent: "#335368",
      burst: "#ae341b",
      hit: "#ffffff",
      danger: "#b83613",
      wash: "#df4e1724",
      numbers: {
        1: "#115388",
        2: "#04604f",
        3: "#ab320f",
        4: "#703970",
        5: "#81490a",
        6: "#14606c",
        7: "#912955",
        8: "#182430",
      },
    },
    font: { ...lunaria.font, display: lunaria.font.ui },
    weight: { ...lunaria.weight, display: 700 },
    tileInset: 2,
    radius: { ...lunaria.radius, tile: 12 },
    shadow: {
      ...lunaria.shadow,
      tile: "inset 1px 2px 1px #ffffffdc, inset -1px -2px 2px #648b9652, inset 0 -5px 9px #fcffffa6, 0 2px 4px #486b793b",
      focus: "inset 0 0 0 2px #e4eee9",
    },
  },
} as const satisfies Record<string, {
  readonly color: Record<"cover" | "flag" | "cursor", TileGradient> & Record<string, unknown>;
} & Record<string, unknown>>;

export type ThemeName = keyof typeof themes;

export const appearanceNames = ["warm", "paper", "contrast"] as const;
export type Appearance = typeof appearanceNames[number];

const alternateColors = {
  paper: {
    base: "#f7f2e7", surface: "#fffaf0", ink: "#29231d", sub: "#574f45",
    rule: "#b3a997", veil: "#33261909", grid: "#f7f2e7", open: "#fffaf0",
    cover: flat("#ded4c1"), hover: "#d6cab7", point: "#635748",
    flag: flat("#ded4c1"), cursor: flat("#ccbda5"), focus: "#302414",
    hint: "#eee5d5", spent: "#827663", burst: "#9b3321", hit: "#fffaf0",
    danger: "#902914", wash: "#90291412",
    numbers: {
      1: "#51432b", 2: "#77510b", 3: "#a0331d", 4: "#33552c",
      5: "#28536e", 6: "#82345c", 7: "#705100", 8: "#241e18",
    },
  },
  contrast: {
    base: "#000000", surface: "#080808", ink: "#ffffff", sub: "#eeeeee",
    rule: "#ababab", veil: "#ffffff12", grid: "#000000", open: "#101010",
    cover: flat("#434343"), hover: "#515151", point: "#ffffff",
    flag: flat("#434343"), cursor: flat("#555555"), focus: "#ffffff",
    hint: "#292929", spent: "#bcbcbc", burst: "#ff826b", hit: "#000000",
    danger: "#ff947e", wash: "#ff826b18",
    numbers: {
      1: "#ffffff", 2: "#ffdf63", 3: "#ff9583", 4: "#94ff9c",
      5: "#85eaff", 6: "#ffaaff", 7: "#ffff93", 8: "#dfcaff",
    },
  },
};

export const accentSets = {
  warm: warmAccents,
  paper: { ochre: 0x644100, sage: 0x304e2d, clay: 0x852f13, dustyBlue: 0x204765, bone: 0x413a31 },
  contrast: { ochre: 0xffdb62, sage: 0xbaffae, clay: 0xffb397, dustyBlue: 0xa1eaff, bone: 0xffffff },
};

export function gameTheme(name: Appearance, choice: WarmAccent) {
  const warm = warmTheme(choice);
  if (name === "warm") return warm;
  const accents = accentSets[name];
  const accent = "#" + accents[choice].toString(16).padStart(6, "0");
  return { ...warm, accents, color: { ...alternateColors[name], accent, safe: accent, life: accent } };
}
