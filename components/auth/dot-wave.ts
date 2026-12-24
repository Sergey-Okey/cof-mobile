const GLYPHS = [["11110","11111","11000","11000","11000","11111","11110"],["01110","11111","11011","11011","11011","11111","01110"],["11111","11111","11000","11110","11110","11000","11000"]];
const GLYPH_STRIDE = 8;
const LOGO_COLUMNS = 21;
const LOGO_ROWS = 7;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export const WAVE_STOPS = 16;
export const DOT_OPACITIES = [0.20, 0.33, 0.52, 0.78];

export function waveCell(width: number, height: number) {
  const density = Math.max(Math.ceil(Math.max(width, height) / 58), Math.ceil(Math.min(width, height) / 43));
  // Leave enough columns to keep all three letters in the same grid on narrow, tall phones.
  return Math.max(5, Math.min(density, Math.floor(width / 27)));
}

export function waveColumns(width: number, step: number) {
  const columns = Math.ceil(width / step);
  return columns % 2 === 0 ? columns + 1 : columns;
}

function waveFlow(x: number, y: number, phase: number) {
  const crest = 0.27 * Math.cos(phase) + 0.16 * Math.sin(x * 5.2 - 2 * phase) + 0.2 * x;
  return 10 * (y - crest) + 1.6 * Math.sin(x * 4.2 + y * 2.4 - 2 * phase);
}

function waveFold(flow: number) {
  return 0.5 + 0.5 * Math.cos(flow);
}

function phaseAt(index: number) {
  return index * Math.PI * 2 / WAVE_STOPS;
}

function foldAtLogo(width: number, height: number, markCenterY: number, phase: number) {
  return waveFold(waveFlow(0, (0.5 - markCenterY) * height / Math.max(1, Math.min(width, height)), phase));
}

export function logoWaveFrames(width: number, height: number, markCenterY = 0.5) {
  let reveal = 0, quiet = 0;
  let max = -1, min = 2;
  for (let index = 0; index < WAVE_STOPS; index++) {
    const fold = foldAtLogo(width, height, markCenterY, phaseAt(index));
    if (fold > max) { max = fold; reveal = index; }
    if (fold < min) { min = fold; quiet = index; }
  }
  return { reveal, quiet };
}

export function dotWave(width: number, height: number, markCenterY = 0.5) {
  if (width <= 0 || height <= 0) return [];
  const short = Math.min(width, height);
  const step = waveCell(width, height);
  const size = Math.round(step * 0.64);
  const r = Math.max(1, Math.round(size * 0.27));
  const line = size - 2 * r;
  const dot = `h${line}q${r} 0 ${r} ${r}v${line}q0 ${r} -${r} ${r}h-${line}q-${r} 0 -${r} -${r}v-${line}q0 -${r} ${r} -${r}z`;
  const cols = waveColumns(width, step);
  const rows = Math.ceil(height / step);
  const xStart = Math.round((width - (cols - 1) * step - size) / 2);
  const yStart = Math.round((height - (rows - 1) * step - size) / 2);

  return Array.from({ length: WAVE_STOPS }, (_, index) => {
    const t = phaseAt(index);
    const frame = DOT_OPACITIES.map(() => '');
    const centerFold = foldAtLogo(width, height, markCenterY, t);
    const crestAtLogo = Math.min(1, Math.max(0, (centerFold - 0.52) / 0.42));
    const logoReveal = crestAtLogo * crestAtLogo * (3 - 2 * crestAtLogo);
    for (let col = 0; col < cols; col++) {
      const px = xStart + col * step;
      const x = (px + size / 2 - width / 2) / short;
      for (let row = 0; row < rows; row++) {
        const py = yStart + row * step;
        const y = (height / 2 - py - size / 2) / short;
        const flow = waveFlow(x, y, t);
        const fold = waveFold(flow);
        const swell = 0.5 + 0.5 * Math.sin(x * 3.2 - y * 4 + t);
        const grain = 0.5 + 0.5 * Math.cos(flow * 2 - x * 2.8 + t);
        const letterX = col - (cols - LOGO_COLUMNS) / 2;
        const letterY = row - Math.floor(rows * markCenterY - LOGO_ROWS / 2);
        const withinLogo = letterX >= 0 && letterX < LOGO_COLUMNS && letterY >= 0 && letterY < LOGO_ROWS;
        const letterOn = withinLogo && GLYPHS[Math.floor(letterX / GLYPH_STRIDE)]?.[letterY]?.[letterX % GLYPH_STRIDE] === '1';
        const wave = 0.13 + fold * (0.25 + 0.29 * swell) + 0.13 * grain;
        // The same wave fold controls the sign: the crest reaches it, then each dot picks up the local intensity.
        const energy = letterOn ? wave + logoReveal * (0.75 + 0.18 * fold) : withinLogo ? wave * (1 - 0.72 * logoReveal) : wave;
        const threshold = (BAYER[(row % 4) * 4 + col % 4] + 0.5) / 16;
        if (energy <= threshold * 0.86) continue;
        const tone = Math.min(DOT_OPACITIES.length - 1, Math.floor(energy * 4));
        frame[tone] += `M${px + r} ${py}${dot}`;
      }
    }
    return frame;
  });
}
