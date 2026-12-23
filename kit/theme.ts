import { useColorScheme } from 'react-native';

export type ThemeColors = {
  background: string;
  card: string;
  text: string;
  subtext: string;
  faint: string;
  border: string;
  buttonBg: string;
  chartGrid: string;
  bannerBg: string;
};

export const PALETTES: { light: ThemeColors; dark: ThemeColors } = {
  light: {
    background: '#f5f5f5',
    card: '#ffffff',
    text: '#333333',
    subtext: '#666666',
    // 흰 배경에서 텍스트 대비 4.5:1을 넘는 가장 밝은 회색 (#999999는 2.85:1이라 테두리로도 부족하다)
    faint: '#767676',
    border: '#dddddd',
    buttonBg: '#f0f0f0',
    chartGrid: '#f0f0f0',
    bannerBg: '#fbeaea',
  },
  dark: {
    background: '#121212',
    card: '#1e1e1e',
    text: '#f2f2f2',
    subtext: '#b3b3b3',
    faint: '#8a8a8a',
    border: '#3a3a3a',
    buttonBg: '#2a2a2a',
    chartGrid: '#2e2e2e',
    bannerBg: '#332222',
  },
};

// 앱은 브랜드 색에서 파생된 값만 override로 덮어쓴다.
export function useThemeColors(overrides?: {
  light?: Partial<ThemeColors>;
  dark?: Partial<ThemeColors>;
}): ThemeColors {
  const scheme = useColorScheme();
  const isDark = scheme === 'dark';
  const base = isDark ? PALETTES.dark : PALETTES.light;
  const override = isDark ? overrides?.dark : overrides?.light;
  return override ? { ...base, ...override } : base;
}

export type BrandTones = {
  /** 채운 버튼/히어로 배경. `onPrimary`와 4.5:1 이상 */
  primary: string;
  onPrimary: string;
  /** 옅은 강조 표면 */
  container: string;
  /** `container`와 4.5:1 이상 */
  onContainer: string;
  /** 표면 위 강조 글자. `surfaces`(생략하면 그 스킴 PALETTES의 card/background/buttonBg) 모두와 4.5:1 이상 */
  accent: string;
};

const MIN_TEXT_CONTRAST = 4.5;
const TONE_STEP_PERCENT = 5;

/**
 * 앱 브랜드 색 하나에서 글자 대비가 보장된 톤을 만든다. 색은 `#RRGGBB`만 받는다(아니면 throw).
 * 표면 색을 덮어쓴 앱은 `surfaces`로 그 색들을 넘긴다. light는 밝은 표면, dark는 어두운 표면이어야 한다.
 */
export function brandTones(
  brandColor: string,
  scheme: 'light' | 'dark',
  surfaces?: string[],
): BrandTones {
  const isDark = scheme === 'dark';
  const { card, background, buttonBg } = PALETTES[scheme];
  const container = isDark ? mix(brandColor, '#121212', 72) : mix(brandColor, '#FFFFFF', 88);
  const textEnd = isDark ? '#FFFFFF' : '#000000';
  return {
    primary: firstReadableTone(brandColor, '#000000', ['#FFFFFF']),
    onPrimary: '#FFFFFF',
    container,
    onContainer: firstReadableTone(brandColor, textEnd, [container]),
    accent: firstReadableTone(brandColor, textEnd, surfaces ?? [card, background, buttonBg]),
  };
}

export function useBrandTones(brandColor: string, surfaces?: string[]): BrandTones {
  return brandTones(brandColor, useColorScheme() === 'dark' ? 'dark' : 'light', surfaces);
}

/** WCAG 대비(1~21). `#RRGGBB`만 받는다. */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export type StatusColors = { error: string; errorContainer: string };

export const STATUS_COLORS: { light: StatusColors; dark: StatusColors } = {
  light: { error: '#B3261E', errorContainer: '#F9DEDC' },
  dark: { error: '#F2B8B5', errorContainer: '#8C1D18' },
};

export function useStatusColors(): StatusColors {
  return useColorScheme() === 'dark' ? STATUS_COLORS.dark : STATUS_COLORS.light;
}

// `from`을 `to` 쪽으로 조금씩 옮기며 모든 표면에서 읽히는 첫 톤을 고른다. 브랜드 색을 최대한 유지하려는 것이다.
function firstReadableTone(from: string, to: string, surfaces: string[]): string {
  for (let percent = 0; percent < 100; percent += TONE_STEP_PERCENT) {
    const tone = mix(from, to, percent);
    if (surfaces.every((surface) => contrastRatio(tone, surface) >= MIN_TEXT_CONTRAST)) return tone;
  }
  return to;
}

/** `a`에 `b`를 `percent`만큼 섞는다. */
function mix(a: string, b: string, percent: number): string {
  const to = parseHex(b);
  const channels = parseHex(a).map((v, i) => Math.round(v + ((to[i] - v) * percent) / 100));
  return `#${channels.map((v) => v.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

function luminance(hex: string): number {
  const [r, g, b] = parseHex(hex).map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function parseHex(hex: string): number[] {
  if (!/^#[0-9A-Fa-f]{6}$/.test(hex)) {
    throw new Error('theme: color must be #RRGGBB');
  }
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}
