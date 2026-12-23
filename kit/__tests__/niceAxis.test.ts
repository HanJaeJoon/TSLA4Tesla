import { niceAxisMax } from '../chart/niceAxis';

describe('niceAxisMax', () => {
  it.each([
    [150436, 200000, 4],
    [294355, 300000, 3],
    [531390, 600000, 3],
    [100, 100, 4],
    [8, 8, 4],
  ])('%d는 최댓값 %d, %d구간으로 맞춘다', (max, axisMax, segments) => {
    expect(niceAxisMax(max)).toEqual({ max: axisMax, segments });
  });

  it('눈금 간격은 minStep보다 작아지지 않는다', () => {
    expect(niceAxisMax(2)).toEqual({ max: 2, segments: 4 });
    expect(niceAxisMax(2, 1)).toEqual({ max: 2, segments: 2 });
  });

  it('minStep의 자릿수로 적을 수 없는 2.5 간격은 건너뛴다', () => {
    expect(niceAxisMax(9)).toEqual({ max: 10, segments: 4 });
    expect(niceAxisMax(9, 1)).toEqual({ max: 10, segments: 2 });
    expect(niceAxisMax(90, 1)).toEqual({ max: 100, segments: 4 });
  });

  it('최댓값이 minStep 이하여도 구간을 2개 이상 둔다', () => {
    expect(niceAxisMax(1, 1)).toEqual({ max: 2, segments: 2 });
    expect(niceAxisMax(0.3, 1)).toEqual({ max: 2, segments: 2 });
  });

  it.each([0, -1, NaN, Infinity, -Infinity])('%d는 null', (max) => {
    expect(niceAxisMax(max)).toBeNull();
  });

  it('축 최댓값이 유한한 수를 넘으면 null', () => {
    expect(niceAxisMax(Number.MAX_VALUE)).toBeNull();
  });

  it('크기와 상관없이 축은 최댓값을 덮고 구간은 2~4개다', () => {
    for (let exponent = -300; exponent <= 300; exponent += 1) {
      for (const factor of [1, 1.0000000000000002, 2.4, 3, 4, 6, 7, 8, 9.999999999999998]) {
        const max = factor * 10 ** exponent;
        const axis = niceAxisMax(max);
        expect(axis?.max).toBeGreaterThanOrEqual(max);
        expect([2, 3, 4]).toContain(axis?.segments);
      }
    }
  });
});
