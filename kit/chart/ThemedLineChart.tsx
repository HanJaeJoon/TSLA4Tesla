import React from 'react';
import { ViewStyle } from 'react-native';
import { LineChart } from 'react-native-chart-kit';
import { formatDecimal } from '../currency';
import { ThemeColors } from '../theme';
import {
  assertLegendLength,
  buildChartDatasets,
  ChartSeries,
  hexToRgba,
} from './chartDatasets';
import { niceAxisMax } from './niceAxis';
import { yAxisDecimalPlaces } from './yAxisDecimalPlaces';

// chart-kit은 style.paddingRight를 y축 라벨 자리(플롯 시작 x좌표)로 쓴다. 아래는 그 기본값이다.
const Y_LABEL_AREA = 64;

export function ThemedLineChart(props: {
  labels: string[];
  values: number[];
  /**
   * 주 계열과 함께 그릴 추가 계열. 방식별 비교처럼 여러 곡선을 겹칠 때 쓴다.
   * 색은 앱이 지정한다 - kit 은 브랜드 색 외의 팔레트를 모른다.
   */
  extraSeries?: ChartSeries[];
  /** 계열 이름. 주 계열부터 extraSeries 순서로 대응한다. */
  legend?: string[];
  width: number;
  height?: number;
  yAxisSuffix?: string;
  // Y축 숫자 라벨을 locale 표기법(소수 구분자 등)으로 표시한다. 없으면 기본 표기(점)
  locale?: string;
  brandColor: string;
  colors: ThemeColors;
  // react-native-chart-kit의 style prop은 Partial<ViewStyle>만 받는다 (StyleProp 불가)
  style?: Partial<ViewStyle>;
  /** 점을 숨긴다. 회차가 많아 점이 뭉개질 때 쓴다. */
  hideDots?: boolean;
  /** 세로 격자선을 숨긴다. 점이 많아 격자가 빗살처럼 촘촘할 때 쓴다. */
  hideVerticalLines?: boolean;
  /** 곡선 보간을 끄고 직선으로 잇는다. 점이 많아 보간이 계단처럼 보일 때 쓴다. */
  straight?: boolean;
  /**
   * 곡선 아래 면 채움을 끈다.
   *
   * chart-kit 은 면을 chartConfig.color 로 칠하기 때문에 계열마다 색을 줘도
   * 면이 겹쳐 곡선 색이 묻힌다. 여러 계열을 겹칠 때는 꺼야 구분이 된다.
   */
  hideFill?: boolean;
  /** y축을 0부터 그린다. */
  fromZero?: boolean;
  /** y축 눈금을 0 / 50,000 / 100,000 같은 둥근 값으로 맞춘다. `fromZero`이고 값이 모두 0 이상일 때만 적용된다. */
  roundYAxis?: boolean;
}) {
  const { colors, brandColor, locale } = props;
  assertLegendLength(props.legend, props.extraSeries?.length ?? 0);
  // chart-kit 은 Y축 min/max 를 전 계열 합집합으로 잡는다. 주 계열만 보면
  // 주 계열 범위가 거칠고 실제 축 범위가 작을 때 라벨이 전부 0.0 으로 뭉개진다.
  const allValues = [
    ...props.values,
    ...(props.extraSeries ?? []).flatMap((s) => s.values),
  ];
  const decimalPlaces = yAxisDecimalPlaces([...allValues, ...(props.fromZero ? [0] : [])]);
  const axis =
    props.roundYAxis && props.fromZero && allValues.every((value) => value >= 0)
      ? niceAxisMax(Math.max(...allValues), 10 ** -decimalPlaces)
      : null;

  // chart-kit이 toFixed로 만든 라벨을 locale 소수 구분자 표기로 바꾼다 (de/es는 쉼표)
  const formatYLabel = locale
    ? (yLabel: string) => formatDecimal(Number(yLabel), locale, decimalPlaces)
    : undefined;
  const yMax = axis?.max ?? Math.max(...allValues);
  const yMaxLabel = Number.isFinite(yMax) ? yMax.toFixed(decimalPlaces) : '';
  const longestYLabel = (formatYLabel?.(yMaxLabel) ?? yMaxLabel) + (props.yAxisSuffix ?? '');
  const yLabelArea = yLabelAreaWidth(longestYLabel, props.width);

  const datasets = buildChartDatasets(props.values, brandColor, props.extraSeries);
  return (
    <LineChart
      data={{ labels: props.labels, datasets, legend: props.legend }}
      width={props.width}
      height={props.height ?? 220}
      yAxisSuffix={props.yAxisSuffix ?? ''}
      yAxisInterval={1}
      fromZero={props.fromZero}
      // fromZero와 같이 주면 chart-kit이 축 최댓값으로 쓴다
      fromNumber={axis?.max}
      segments={axis?.segments}
      withDots={!props.hideDots}
      withVerticalLines={!props.hideVerticalLines}
      withShadow={!props.hideFill}
      formatYLabel={formatYLabel}
      chartConfig={{
        backgroundColor: colors.card,
        backgroundGradientFrom: colors.card,
        backgroundGradientTo: colors.card,
        decimalPlaces,
        color: (opacity = 1) => hexToRgba(brandColor, opacity),
        labelColor: () => colors.subtext,
        propsForDots: { r: '4', strokeWidth: '2', stroke: brandColor },
        propsForBackgroundLines: { stroke: colors.chartGrid },
      }}
      bezier={!props.straight}
      // starter와 달리 roundYAxis일 때만 넓힌다. 이 옵션을 안 쓰는 기존 화면의 플롯 폭을 바꾸지 않기 위해서다.
      style={
        props.roundYAxis && yLabelArea > Y_LABEL_AREA
          ? { paddingRight: yLabelArea, ...props.style }
          : props.style
      }
    />
  );
}

/** 가장 긴 y축 라벨이 잘리지 않는 라벨 자리의 폭(px). 플롯이 사라지지 않게 차트 폭의 40%까지만 넓힌다. */
export function yLabelAreaWidth(longestLabel: string, chartWidth: number): number {
  // fontSize 12 기준 글자당 약 7px, 라벨과 플롯 사이 간격(12)을 포함한 여유 16px
  return Math.max(Y_LABEL_AREA, Math.min(longestLabel.length * 7 + 16, chartWidth * 0.4));
}
