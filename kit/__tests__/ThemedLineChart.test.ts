import { yLabelAreaWidth } from '../chart/ThemedLineChart';

describe('yLabelAreaWidth', () => {
  it('짧은 라벨은 chart-kit 기본값 64를 쓴다', () => {
    expect(yLabelAreaWidth('', 300)).toBe(64);
    expect(yLabelAreaWidth('50,000', 300)).toBe(64);
  });

  it('긴 라벨은 글자 수만큼 넓힌다', () => {
    expect(yLabelAreaWidth('10,000,000', 300)).toBe(86);
  });

  it('차트 폭의 40%를 넘기지 않지만 기본값보다 좁아지지도 않는다', () => {
    expect(yLabelAreaWidth('9'.repeat(300), 300)).toBe(120);
    expect(yLabelAreaWidth('9'.repeat(300), 100)).toBe(64);
  });
});
