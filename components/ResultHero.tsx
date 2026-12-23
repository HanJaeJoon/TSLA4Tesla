import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { VehicleSilhouette } from './VehicleSilhouette';
import {
  AppColors,
  motion,
  radius,
  spacing,
  tabular,
  TOUCH_TARGET,
  type,
  useAppColors,
} from '../lib/theme';

const SILHOUETTE_WIDTH = 104;
// 폭 360에서 제목 두 줄, 안내, 예시 줄과 함께 카드 최소 높이(284) 안에 들어가는 크기
const EMPTY_SILHOUETTE_MAX_WIDTH = 240;
// 입력이 멈춘 뒤 이만큼 지나야 결과를 낭독한다 (키 입력마다 긴 문장이 반복되지 않게)
const ANNOUNCE_DELAY_MS = 700;

export type HeroResult = {
  headline: string;
  /** 숫자와 앞뒤 단위. 언어마다 단위 위치가 달라 나눠 받는다 */
  carsNumber: string;
  carsPrefix: string;
  carsSuffix: string;
  trim: string;
  totalValueLabel: string;
  totalValueText: string;
  convertedText: string | null;
};

type HeroAction = {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  busy: boolean;
  onPress: () => void;
};

export function ResultHero({
  vehicle,
  result,
  emptyTitle,
  emptyHint,
  emptyExample,
  ready,
  actions,
  onLayout,
  onNumberLayout,
}: {
  vehicle: string;
  /** null이면 빈 상태(첫 실행 안내)를 보여준다 */
  result: HeroResult | null;
  emptyTitle: string;
  emptyHint: string;
  /** 고른 차 1대가 몇 주인지 보여주는 문장 */
  emptyExample: string;
  /** 저장된 입력을 복원하기 전에는 false. 재방문 때 빈 상태가 스쳐 보이지 않게 한다 */
  ready: boolean;
  /** 지원하지 않는 환경의 버튼 자리는 false다 */
  actions: (HeroAction | false)[];
  onLayout: (e: LayoutChangeEvent) => void;
  /** 큰 숫자 줄의 위치. y는 히어로 카드 위쪽 기준이다 */
  onNumberLayout: (e: LayoutChangeEvent) => void;
}) {
  const colors = useAppColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { width } = useWindowDimensions();

  const carsText = result
    ? `${result.carsPrefix}${result.carsNumber}${result.carsSuffix}`
    : '';
  const label = result
    ? [
        result.headline,
        carsText,
        `${vehicle} ${result.trim}`,
        `${result.totalValueLabel} ${result.totalValueText}`,
        result.convertedText,
      ]
        .filter(Boolean)
        .join(', ')
    : '';
  const [settledLabel, setSettledLabel] = useState(label);
  useEffect(() => {
    const timer = setTimeout(() => setSettledLabel(label), ANNOUNCE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [label]);

  const silhouette = (silhouetteWidth: number) => (
    <Animated.View
      key={vehicle}
      entering={FadeIn.duration(motion.base)}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <VehicleSilhouette
        vehicle={vehicle}
        width={silhouetteWidth}
        bodyColor={colors.onBrand}
        cutoutColor={colors.brandSurface}
      />
    </Animated.View>
  );

  if (!result) {
    // 화면 여백과 카드 여백을 뺀 폭
    const innerWidth = width - (spacing.lg + spacing.xl) * 2;
    return (
      <View style={styles.card} onLayout={onLayout}>
        {ready && (
          <View style={styles.body}>
            <Text style={styles.emptyTitle} accessibilityRole="header">
              {emptyTitle}
            </Text>
            <Text style={styles.emptyHint}>{emptyHint}</Text>
            <View style={styles.emptySilhouette}>
              {silhouette(Math.min(innerWidth, EMPTY_SILHOUETTE_MAX_WIDTH))}
            </View>
            <Text
              style={styles.emptyExample}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.5}
              maxFontSizeMultiplier={1.3}
            >
              {emptyExample}
            </Text>
          </View>
        )}
      </View>
    );
  }

  return (
    <View style={styles.card} onLayout={onLayout}>
      <View
        style={styles.body}
        accessible
        accessibilityLiveRegion="polite"
        accessibilityLabel={settledLabel}
      >
        <View style={styles.headlineRow}>
          <Text style={styles.headline}>{result.headline}</Text>
        </View>
        <Animated.View
          key={carsText}
          entering={FadeIn.duration(motion.fast)}
          onLayout={onNumberLayout}
        >
          <Text
            style={styles.unit}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.5}
            maxFontSizeMultiplier={1.3}
          >
            {result.carsPrefix}
            <Text style={styles.number}>{result.carsNumber}</Text>
            {result.carsSuffix}
          </Text>
        </Animated.View>
        <View style={styles.modelRow}>
          <View style={styles.modelTexts}>
            <Text style={styles.vehicle}>{vehicle}</Text>
            <Text style={styles.trim}>{result.trim}</Text>
          </View>
          {silhouette(SILHOUETTE_WIDTH)}
        </View>
        <View style={styles.divider} />
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>{result.totalValueLabel}</Text>
          <View style={styles.totalValues}>
            <Text style={styles.totalValue}>{result.totalValueText}</Text>
            {result.convertedText && (
              <Text style={styles.converted}>{result.convertedText}</Text>
            )}
          </View>
        </View>
      </View>

      {/* 본문이 한 덩어리로 읽히도록 버튼은 접근성 묶음 밖에 둔다 */}
      <View style={styles.actions}>
        {actions.map(
          (action) =>
            action && (
              <Pressable
                key={action.icon}
                style={({ pressed }) => [styles.action, pressed && styles.pressed]}
                android_ripple={{ color: colors.onBrandDivider, borderless: true, radius: 20 }}
                onPress={action.onPress}
                disabled={action.busy}
                accessibilityRole="button"
                accessibilityState={{ disabled: action.busy, busy: action.busy }}
                accessibilityLabel={action.label}
              >
                <View style={styles.actionCircle}>
                  {action.busy ? (
                    <ActivityIndicator size="small" color={colors.onBrand} />
                  ) : (
                    <Ionicons name={action.icon} size={20} color={colors.onBrand} />
                  )}
                </View>
              </Pressable>
            )
        )}
      </View>
    </View>
  );
}

const makeStyles = (colors: AppColors) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.brandSurface,
      borderRadius: radius.xl,
      // 환산 금액 줄까지 있는 결과 상태의 높이(web 284, Android 계산값 271) 중 큰 값.
      // 첫 입력 때 아래 입력 카드가 움직이지 않게 하고, 남는 높이는 modelRow가 받는다
      minHeight: 284,
    },
    // 여백을 카드가 아니라 본문에 두어 숫자 줄의 y가 곧 카드 기준 위치가 되게 한다
    body: { flexGrow: 1, padding: spacing.xl },
    headlineRow: {
      minHeight: TOUCH_TARGET,
      justifyContent: 'center',
      // 오른쪽 위 버튼 2개 자리
      paddingRight: TOUCH_TARGET * 2,
    },
    headline: { ...type.label, color: colors.onBrand },
    unit: { ...type.displayUnit, lineHeight: type.display.lineHeight, color: colors.onBrand },
    number: type.display,
    modelRow: {
      flexGrow: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      marginTop: spacing.xs,
    },
    modelTexts: { flex: 1 },
    vehicle: { ...type.headline, color: colors.onBrand },
    trim: { ...type.label, fontWeight: '400', color: colors.onBrand },
    divider: {
      height: 1,
      backgroundColor: colors.onBrandDivider,
      marginVertical: spacing.lg,
    },
    totalRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      columnGap: spacing.md,
    },
    totalLabel: {
      ...type.caption,
      lineHeight: type.headline.lineHeight,
      color: colors.onBrand,
    },
    totalValues: { alignItems: 'flex-end', flexShrink: 1 },
    totalValue: { ...type.headline, ...tabular, color: colors.onBrand },
    converted: { ...type.caption, ...tabular, color: colors.onBrand, textAlign: 'right' },
    actions: {
      position: 'absolute',
      top: spacing.xl,
      // 48 터치 영역 안의 40 원이 카드 여백에 맞도록 4만큼 당긴다
      right: spacing.xl - spacing.xs,
      flexDirection: 'row',
    },
    action: {
      width: TOUCH_TARGET,
      height: TOUCH_TARGET,
      alignItems: 'center',
      justifyContent: 'center',
    },
    actionCircle: {
      width: 40,
      height: 40,
      borderRadius: radius.full,
      backgroundColor: colors.onBrandOverlay,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pressed: { opacity: 0.75 },
    emptyTitle: { ...type.title, fontWeight: '700', color: colors.onBrand },
    emptyHint: { ...type.body, marginTop: spacing.sm, color: colors.onBrand },
    emptySilhouette: {
      flexGrow: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: spacing.sm,
    },
    emptyExample: { ...type.label, ...tabular, color: colors.onBrand },
  });
