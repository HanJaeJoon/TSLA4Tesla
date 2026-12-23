const MAX_SEGMENTS = 4;
// 10과 20은 log10의 부동소수점 오차로 자릿수가 한 단계 낮게 나와도 후보가 남게 한다
const STEP_FACTORS = [1, 2, 2.5, 5, 10, 20];

/**
 * 0부터 시작하는 축의 둥근 최댓값과 구간 수(2~4). 둥글게 만들 수 없는 값이면 null.
 * `minStep`은 눈금 간격의 하한이다. 라벨의 마지막 자릿수(10의 거듭제곱)를 준다.
 */
export function niceAxisMax(
  max: number,
  minStep = 0,
): { max: number; segments: number } | null {
  if (!Number.isFinite(max) || max <= 0) return null;

  const target = Math.max(max / MAX_SEGMENTS, minStep);
  const power = 10 ** Math.floor(Math.log10(target));
  const step = STEP_FACTORS.filter(
    // minStep의 2.5배는 그 자릿수로 적을 수 없어 0, 3, 5, 8, 10처럼 찍힌다
    (factor) => factor !== 2.5 || power > minStep,
  )
    .map((factor) => factor * power)
    .find((candidate) => candidate >= target);
  if (!step) return null;

  // chart-kit은 구간이 1개면 눈금 대신 첫 데이터 값 하나만 찍는다
  const segments = Math.max(2, Math.ceil(max / step));
  const axisMax = Math.max(max, step * segments);
  return Number.isFinite(axisMax) ? { max: axisMax, segments } : null;
}
