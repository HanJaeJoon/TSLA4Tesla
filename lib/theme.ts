import { TextStyle, useColorScheme } from 'react-native';
import type { ThemeColors } from '../kit/theme';

// 앱 전용 색 역할. 흰 글씨가 올라가는 채움은 brand가 아니라 brandSurface를 쓴다
// (#E82127 위 흰 글씨는 4.49:1이라 WCAG AA 4.5:1에 못 미친다)
export type AppColors = ThemeColors & {
  brand: string;
  brandSurface: string;
  onBrand: string;
  /** brandSurface 위 구분선 */
  onBrandDivider: string;
  /** brandSurface 위 버튼 배경 */
  onBrandOverlay: string;
  /** 조작부의 선택 채움. 빨강은 답과 데이터, 오류에만 쓴다 */
  selected: string;
  onSelected: string;
  /** 눌림 물결. 글자 위에 그리므로 글자를 가리지 않게 반투명으로 둔다 */
  ripple: string;
  /** selected 채움 위의 눌림 물결 */
  rippleOnSelected: string;
  /** 배경/카드 위의 작은 브랜드 색 글씨 */
  brandText: string;
  error: string;
};

/** 색 구성표와 무관하게 고정이라 훅을 쓰지 않는 공유 카드도 가져다 쓴다 */
export const BRAND_SURFACE = '#DF1D23';

const BRAND = {
  brand: '#E82127',
  brandSurface: BRAND_SURFACE,
  onBrand: '#FFFFFF',
  onBrandDivider: 'rgba(255, 255, 255, 0.28)',
  onBrandOverlay: 'rgba(255, 255, 255, 0.18)',
};

const COLORS: { light: AppColors; dark: AppColors } = {
  light: {
    ...BRAND,
    background: '#F4F4F5',
    card: '#FFFFFF',
    text: '#18181B',
    subtext: '#52525B',
    faint: '#6B6B73',
    border: '#E4E4E7',
    buttonBg: '#EFEFF1',
    chartGrid: '#EFEFF1',
    bannerBg: '#FDECEC',
    selected: '#18181B',
    onSelected: '#FFFFFF',
    ripple: 'rgba(24, 24, 27, 0.12)',
    rippleOnSelected: 'rgba(255, 255, 255, 0.24)',
    brandText: '#C4161C',
    error: '#C4161C',
  },
  dark: {
    ...BRAND,
    background: '#0F0F10',
    card: '#1A1A1C',
    text: '#F4F4F5',
    subtext: '#B4B4BB',
    faint: '#9A9AA2',
    border: '#2E2E32',
    buttonBg: '#26262A',
    chartGrid: '#2A2A2E',
    bannerBg: '#3A1719',
    selected: '#F4F4F5',
    onSelected: '#18181B',
    ripple: 'rgba(244, 244, 245, 0.16)',
    rippleOnSelected: 'rgba(24, 24, 27, 0.16)',
    brandText: '#FF4B51',
    error: '#FF6B70',
  },
};

// kit의 useThemeColors는 override를 주면 렌더마다 새 객체를 돌려준다. 실시간 계산은 입력마다
// 렌더하므로 StyleSheet 메모가 유지되도록 고정 객체를 그대로 돌려준다.
export function useAppColors(): AppColors {
  return COLORS[useColorScheme() === 'dark' ? 'dark' : 'light'];
}

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 };

export const radius = { sm: 10, md: 14, lg: 20, xl: 28, full: 999 };

/** 태블릿에서 내용이 퍼지지 않게 하는 최대 폭 */
export const MAX_CONTENT_WIDTH = 600;

/** Android 최소 터치 크기 */
export const TOUCH_TARGET = 48;

export const type = {
  display: {
    fontSize: 56,
    lineHeight: 60,
    fontWeight: '800',
    letterSpacing: -1.5,
    fontVariant: ['tabular-nums'],
  },
  displayUnit: { fontSize: 24, lineHeight: 28, fontWeight: '700', letterSpacing: 0 },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '800', letterSpacing: -0.3 },
  input: { fontSize: 20, fontWeight: '600', fontVariant: ['tabular-nums'] },
  headline: { fontSize: 17, lineHeight: 24, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 24, fontWeight: '400' },
  label: { fontSize: 14, lineHeight: 20, fontWeight: '600' },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
  micro: { fontSize: 12, lineHeight: 16, fontWeight: '500' },
} satisfies Record<string, TextStyle>;

export const tabular: TextStyle = { fontVariant: ['tabular-nums'] };

/** ms */
export const motion = { fast: 120, base: 200, slow: 300 };
