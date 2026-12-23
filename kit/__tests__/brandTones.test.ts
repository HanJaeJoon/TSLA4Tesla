import { brandTones, contrastRatio, PALETTES } from '../theme';

const BRANDS = ['#208AEF', '#F5C518', '#1B2A49', '#2E9E5B', '#E5484D'];

describe('contrastRatio', () => {
  it('검정과 흰색은 21이고 순서와 무관하다', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21);
    expect(contrastRatio('#FFFFFF', '#000000')).toBeCloseTo(21);
  });
});

describe('brandTones', () => {
  describe.each(['light', 'dark'] as const)('%s', (scheme) => {
    it.each(BRANDS)('%s 톤의 글자 대비가 모두 4.5:1 이상이다', (brand) => {
      const tones = brandTones(brand, scheme);
      const { card, background, buttonBg } = PALETTES[scheme];

      expect(contrastRatio(tones.onPrimary, tones.primary)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(tones.onContainer, tones.container)).toBeGreaterThanOrEqual(4.5);
      for (const surface of [card, background, buttonBg]) {
        expect(contrastRatio(tones.accent, surface)).toBeGreaterThanOrEqual(4.5);
      }
    });
  });

  it.each([
    ['light', ['#FFFFFF', '#D5E0EE']],
    ['dark', ['#0E1218', '#33415A']],
  ] as const)('%s: surfaces를 주면 accent가 그 표면 모두와 4.5:1 이상이다', (scheme, surfaces) => {
    const least = (accent: string) => Math.min(...surfaces.map((s) => contrastRatio(accent, s)));

    // 기본 표면으로 고른 톤은 이 표면에서 미달이어야 surfaces가 실제로 쓰였는지 알 수 있다
    expect(least(brandTones('#208AEF', scheme).accent)).toBeLessThan(4.5);
    expect(least(brandTones('#208AEF', scheme, [...surfaces]).accent)).toBeGreaterThanOrEqual(4.5);
  });

  it('흰 글자와 이미 4.5:1을 넘는 브랜드 색은 primary로 그대로 쓴다', () => {
    expect(brandTones('#1B2A49', 'light').primary).toBe('#1B2A49');
  });

  it('primary는 스킴과 무관하게 같다', () => {
    expect(brandTones('#208AEF', 'dark').primary).toBe(brandTones('#208AEF', 'light').primary);
  });

  it.each(['#FFF', '208AEF', '#208AEFFF', '#GGGGGG', 'blue', ''])(
    '#RRGGBB가 아닌 %p는 throw한다',
    (color) => {
      expect(() => brandTones(color, 'light')).toThrow('theme: color must be #RRGGBB');
      expect(() => contrastRatio(color, '#FFFFFF')).toThrow('theme: color must be #RRGGBB');
    },
  );
});
