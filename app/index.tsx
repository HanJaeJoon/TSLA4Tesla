import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  Pressable,
  View,
  ScrollView,
  ActivityIndicator,
  Alert,
  Keyboard,
  Platform,
  RefreshControl,
  Linking,
  useWindowDimensions,
} from 'react-native';
import Animated, {
  cubicBezier,
  FadeIn,
  FadeOut,
  useReducedMotion,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import {
  parseStockCount,
  calculatePurchase,
  buildHistorySeries,
  shortfallToNextCar,
  getPeriodConfig,
  ChartPeriod,
} from '../lib/calculator';
import { resolveTargetCurrency, formatCurrency, formatDecimal } from '../kit/currency';
import { formatApproxConverted, formatUsdWhole } from '../lib/currency';
import { t, appLocale, deviceCurrencyCode } from '../lib/i18n';
import { saveInputs, loadInputs } from '../lib/preferences';
import {
  AppColors,
  MAX_CONTENT_WIDTH,
  motion,
  radius,
  spacing,
  tabular,
  TOUCH_TARGET,
  type,
  useAppColors,
} from '../lib/theme';
import { ThemedLineChart } from '../kit/chart/ThemedLineChart';
import {
  captureCard,
  shareImage,
  saveImageToLibrary,
  useShareAvailability,
} from '../kit/share/capture';
import { decimateLabels } from '../kit/chart/decimateLabels';
import AdBanner from '../kit/ads/AdBanner';
import {
  shouldRequestAds,
  showPrivacyOptions,
  useAdsConsentResult,
  usePrivacyOptionsRequired,
} from '../kit/ads/consent';
import ShareCard from '../components/ShareCard';
import { ResultHero } from '../components/ResultHero';
import { shareFileName } from '../lib/share-card';
import {
  getSnapshotSeries,
  getSnapshotRate,
  MarketSnapshot,
  SnapshotHistory,
} from '../lib/snapshot';
import marketSnapshotJson from '../assets/data/market-snapshot.json';

// 릴리스 시점에 scripts/update-market-snapshot.js로 갱신되는 오프라인 fallback 데이터
const SNAPSHOT = marketSnapshotJson as MarketSnapshot;

// 기기 지역 통화 기준 환산 표시 대상 (USD 지역이거나 통화를 모르면 null -> 환산 숨김)
const TARGET_CURRENCY = resolveTargetCurrency(deviceCurrencyCode);

const CHART_PERIODS: ChartPeriod[] = ['1M', '6M', '1Y', '5Y'];
const MAX_CHART_LABELS = 6;
const CHART_HEIGHT = 220;
const FETCH_TIMEOUT_MS = 10000;

// 현재 언어의 소수 구분자 ("1.1" 또는 "1,1"의 가운데 글자)
const DECIMAL_SEPARATOR = formatDecimal(1.1, appLocale, 1).charAt(1);

// "{{n}} 대"를 숫자 앞뒤의 단위로 나눈다
const [CARS_PREFIX, CARS_SUFFIX] = t('carsCount', { n: '|' }).split('|');

const EASE_OUT = cubicBezier(0.23, 1, 0.32, 1);

const BANNER_AD_UNIT_ID = 'ca-app-pub-2903995158289675/6341864832';
const PRIVACY_POLICY_URL = 'https://jjester.tistory.com/175';

// Tesla 차량 모델 및 트림 정보
const TESLA_VEHICLES = {
  'Model 3': [
    { label: 'Standard (RWD)', value: 38630 },
    { label: 'Premium (RWD)', value: 44130 },
    { label: 'Premium (AWD)', value: 49130 },
    { label: 'Performance (AWD)', value: 56630 },
  ],
  'Model Y': [
    { label: 'Standard (RWD)', value: 41630 },
    { label: 'Premium (RWD)', value: 46630 },
    { label: 'Premium (AWD)', value: 50630 },
    { label: 'Performance (AWD)', value: 59130 },
  ],
  'Model S': [
    { label: 'AWD', value: 91630 },
    { label: 'Plaid', value: 106630 },
  ],
  'Model X': [
    { label: 'AWD', value: 91630 },
    { label: 'Plaid', value: 106630 },
  ],
  'Cybertruck': [
    { label: 'AWD', value: 79990 },
    { label: 'Cyberbeast', value: 99990 },
  ],
};

type Vehicle = keyof typeof TESLA_VEHICLES;
const VEHICLES = Object.keys(TESLA_VEHICLES) as Vehicle[];

const formatDateTime = (d: Date) => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

// Yahoo Finance는 브라우저 User-Agent가 없는 요청(okhttp 등)을 429로 차단한다
const YAHOO_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36',
};

// 타임아웃이 헤더 수신뿐 아니라 본문 파싱까지 커버하도록 json 읽기까지 포함한다
const fetchJsonWithTimeout = async (url: string) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: YAHOO_HEADERS,
    });
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
};

// 'loading' 이후 실시간 조회 성공 여부에 따라 live / stale(과거 성공값 표시) / snapshot(번들 데이터)
type PriceStatus = 'loading' | 'live' | 'stale' | 'snapshot';

export default function HomeScreen() {
  const colors = useAppColors();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const reduceMotion = useReducedMotion();
  const { width } = useWindowDimensions();
  // 화면 여백과 카드 여백을 뺀 카드 안쪽 폭
  const cardInnerWidth = Math.min(width, MAX_CONTENT_WIDTH) - spacing.lg * 4;
  const chipWidth = Math.floor((cardInnerWidth - spacing.sm * 2) / 3);
  // UMP 동의 판정 (ensureAdsConsent 는 app/_layout.tsx 에서 1회 호출한다)
  const adsConsent = useAdsConsentResult();
  const privacyOptionsRequired = usePrivacyOptionsRequired();

  const [stockCount, setStockCount] = useState('');
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle>('Model 3');
  const [selectedTrimPrice, setSelectedTrimPrice] = useState(TESLA_VEHICLES['Model 3'][0].value);
  const [stockPrice, setStockPrice] = useState(SNAPSHOT.price);
  const [isLoadingPrice, setIsLoadingPrice] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [priceStatus, setPriceStatus] = useState<PriceStatus>('loading');
  const [lastUpdated, setLastUpdated] = useState<string>(SNAPSHOT.updatedAt);
  const [usdRate, setUsdRate] = useState<number | null>(
    TARGET_CURRENCY ? getSnapshotRate(SNAPSHOT, TARGET_CURRENCY) : null
  );
  const [chartPeriod, setChartPeriod] = useState<ChartPeriod>('1Y');
  const [hydrated, setHydrated] = useState(false);
  const [isInputFocused, setIsInputFocused] = useState(false);
  // 완료 키를 눌렀는지. 입력이 바뀌면 해제한다
  const [isSubmitted, setIsSubmitted] = useState(false);
  // 기간별 원시 히스토리. 'fallback'은 조회 실패로 번들 스냅샷을 쓰는 중이라는 뜻이다
  const [history, setHistory] = useState<
    Partial<Record<ChartPeriod, SnapshotHistory | 'fallback'>>
  >({});
  const [isNumberCovered, setIsNumberCovered] = useState(false);
  const heroY = useRef(0);
  const numberMiddle = useRef(0);

  const trim =
    TESLA_VEHICLES[selectedVehicle].find((v) => v.value === selectedTrimPrice)?.label ?? '';
  const selectedModel = `${selectedVehicle} ${trim}`;

  // 결과는 입력과 시세에서 바로 파생한다 (시세가 갱신되면 결과도 따라온다)
  const parsed = useMemo(() => parseStockCount(stockCount, DECIMAL_SEPARATOR), [stockCount]);
  const result = useMemo(() => {
    if (!parsed.ok) return null;
    return {
      ...calculatePurchase(parsed.value, stockPrice, selectedTrimPrice),
      stockCountNum: parsed.value,
      shortfall: shortfallToNextCar(parsed.value, stockPrice, selectedTrimPrice),
    };
  }, [parsed, stockPrice, selectedTrimPrice]);
  // "0.5"를 치는 도중의 "0"을 오류로 알리지 않는다. 빈 입력은 완료 키를 눌렀을 때만 알린다.
  const showError = isSubmitted || (stockCount.trim() !== '' && !isInputFocused);
  const error = !parsed.ok && showError ? parsed.error : null;

  const priceFetchInFlight = useRef(false);

  // 실시간 주가 가져오기. 수동 새로고침일 때만 실패 Alert 표시
  const fetchStockPrice = useCallback(async (alertOnError: boolean) => {
    if (priceFetchInFlight.current) return;
    priceFetchInFlight.current = true;
    setIsLoadingPrice(true);
    try {
      const data = await fetchJsonWithTimeout(
        'https://query1.finance.yahoo.com/v8/finance/chart/TSLA?interval=1d&range=1d'
      );

      const currentPrice = data?.chart?.result?.[0]?.meta?.regularMarketPrice;
      if (!currentPrice) {
        throw new Error('가격 정보를 가져올 수 없습니다');
      }
      setStockPrice(currentPrice);
      setPriceStatus('live');
      setLastUpdated(formatDateTime(new Date()));
    } catch (err) {
      // 이전에 실시간 값을 받은 적이 있으면 그 값을 유지하며 stale로,
      // 아니면 번들 스냅샷 데이터를 사용 중임을 표시
      setPriceStatus((prev) => (prev === 'live' || prev === 'stale' ? 'stale' : 'snapshot'));
      if (alertOnError) {
        Alert.alert(t('alertPriceFailTitle'), t('alertPriceFailBody'), [
          { text: t('alertOk') },
        ]);
      }
      console.error('Stock price fetch error:', err);
    } finally {
      priceFetchInFlight.current = false;
      setIsLoadingPrice(false);
    }
  }, []);

  // USD -> 기기 지역 통화 환율 조회 (실패 시 스냅샷 환율 유지, 대상 통화 없으면 조회 안 함)
  const fetchExchangeRate = useCallback(async () => {
    if (!TARGET_CURRENCY) return;
    try {
      const data = await fetchJsonWithTimeout(
        `https://query1.finance.yahoo.com/v8/finance/chart/${TARGET_CURRENCY}=X?interval=1d&range=1d`
      );
      const rate = data?.chart?.result?.[0]?.meta?.regularMarketPrice;
      if (rate) setUsdRate(rate);
    } catch {
      // 환율 없이도 앱은 동작
    }
  }, []);

  // 컴포넌트 마운트 시 주가/환율 자동 조회 (실패해도 Alert 없이 배너로 안내)
  // 이펙트 본문에서 곧바로 호출하면 로딩 플래그 setState 가 커밋 중에 실행돼
  // 연쇄 렌더가 된다. 마이크로태스크로 미뤄 커밋 이후에 시작한다.
  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      fetchStockPrice(false);
      fetchExchangeRate();
    });
    return () => {
      cancelled = true;
    };
  }, [fetchStockPrice, fetchExchangeRate]);

  // 저장된 입력값 복원
  useEffect(() => {
    (async () => {
      const saved = await loadInputs();
      const vehicle = saved?.vehicle as Vehicle | undefined;
      if (saved && vehicle && TESLA_VEHICLES[vehicle]) {
        setStockCount(saved.stockCount);
        setSelectedVehicle(vehicle);
        const trims = TESLA_VEHICLES[vehicle];
        setSelectedTrimPrice(
          trims.some((t) => t.value === saved.trimPrice) ? saved.trimPrice : trims[0].value
        );
      }
      setHydrated(true);
    })();
  }, []);

  // 복원한 값이 그려진 뒤에 스플래시를 걷는다 (app/_layout.tsx에서 붙잡아 둔다)
  useEffect(() => {
    if (hydrated) SplashScreen.hide();
  }, [hydrated]);

  // 입력값 변경 시 저장 (복원 완료 전에는 기본값으로 덮어쓰지 않음)
  useEffect(() => {
    if (!hydrated) return;
    saveInputs({ stockCount, vehicle: selectedVehicle, trimPrice: selectedTrimPrice });
  }, [hydrated, stockCount, selectedVehicle, selectedTrimPrice]);

  const historyInFlight = useRef(new Set<ChartPeriod>());

  // 기간별 원시 데이터를 1회만 조회한다. 기간별로 저장하므로 늦게 도착한 응답이
  // 다른 기간의 화면을 덮지 않는다.
  const fetchPriceHistory = useCallback(async (period: ChartPeriod) => {
    if (historyInFlight.current.has(period)) return;
    historyInFlight.current.add(period);
    let raw: SnapshotHistory | 'fallback';
    try {
      const { range, interval } = getPeriodConfig(period, appLocale);
      const data = await fetchJsonWithTimeout(
        `https://query1.finance.yahoo.com/v8/finance/chart/TSLA?interval=${interval}&range=${range}`
      );
      const chartResult = data?.chart?.result?.[0];
      if (!chartResult) throw new Error('데이터 없음');
      raw = {
        timestamps: chartResult.timestamps ?? chartResult.timestamp ?? [],
        closes: chartResult.indicators?.quote?.[0]?.close ?? [],
      };
    } catch {
      raw = 'fallback';
    }
    historyInFlight.current.delete(period);
    setHistory((prev) => ({ ...prev, [period]: raw }));
  }, []);

  const rawHistory = history[chartPeriod];
  const needsHistory = result !== null && rawHistory === undefined;
  useEffect(() => {
    if (needsHistory) void fetchPriceHistory(chartPeriod);
  }, [needsHistory, chartPeriod, fetchPriceHistory]);

  // 조회에 실패해 스냅샷으로 채운 기간을 버린다. 보고 있는 기간은 위 이펙트가 다시 조회한다.
  const discardFallbackHistory = useCallback(() => {
    setHistory(
      (prev) =>
        Object.fromEntries(
          Object.entries(prev).filter(([, raw]) => raw !== 'fallback')
        ) as typeof prev
    );
  }, []);

  const stockCountNum = result?.stockCountNum;
  const historyData = useMemo(() => {
    if (!rawHistory || stockCountNum === undefined) return null;
    // 조회 실패 시 번들 스냅샷 데이터로 대체 (그래도 없으면 안내 문구 표시)
    const series =
      rawHistory === 'fallback'
        ? getSnapshotSeries(SNAPSHOT, chartPeriod, stockCountNum, selectedTrimPrice, appLocale)
        : buildHistorySeries(
            rawHistory.timestamps,
            rawHistory.closes,
            stockCountNum,
            selectedTrimPrice,
            getPeriodConfig(chartPeriod, appLocale).formatLabel
          );
    if (!series || series.values.length < 2) return null;
    return { labels: decimateLabels(series.labels, MAX_CHART_LABELS), values: series.values };
  }, [rawHistory, chartPeriod, stockCountNum, selectedTrimPrice]);

  const onPullToRefresh = useCallback(async () => {
    setIsRefreshing(true);
    discardFallbackHistory();
    await Promise.all([fetchStockPrice(false), fetchExchangeRate()]);
    setIsRefreshing(false);
  }, [discardFallbackHistory, fetchStockPrice, fetchExchangeRate]);

  const selectVehicle = (vehicle: Vehicle) => {
    Keyboard.dismiss();
    setSelectedVehicle(vehicle);
    // 새 차량에 현재 트림 가격이 없으면 첫 번째 트림으로 이동
    const trims = TESLA_VEHICLES[vehicle];
    if (!trims.some((t) => t.value === selectedTrimPrice)) {
      setSelectedTrimPrice(trims[0].value);
    }
  };

  // 공유 시트를 지원하는 환경에서만 공유 버튼 노출
  const shareCardRef = useRef<View>(null);
  const canShare = useShareAvailability();
  const [isSharing, setIsSharing] = useState(false);

  const shareResultCard = async () => {
    if (isSharing) return;
    setIsSharing(true);
    try {
      await shareImage(await captureCard(shareCardRef, shareFileName()));
    } catch {
      Alert.alert(t('shareFailTitle'), t('shareFailBody'), [{ text: t('alertOk') }]);
    } finally {
      setIsSharing(false);
    }
  };

  // 갤러리 저장 (web은 MediaLibrary 미지원이라 버튼 숨김)
  const canSave = Platform.OS !== 'web';
  const [isSaving, setIsSaving] = useState(false);

  const saveResultCard = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const result = await saveImageToLibrary(await captureCard(shareCardRef, shareFileName()));
      if (result === 'denied') {
        Alert.alert(t('saveFailTitle'), t('savePermission'), [{ text: t('alertOk') }]);
        return;
      }
      Alert.alert(t('saveDoneTitle'), t('saveDoneBody'), [{ text: t('alertOk') }]);
    } catch {
      Alert.alert(t('saveFailTitle'), t('saveFailBody'), [{ text: t('alertOk') }]);
    } finally {
      setIsSaving(false);
    }
  };

  const carsNumber = result ? formatDecimal(result.numberOfCars, appLocale, 2) : '';
  const carsText = `${CARS_PREFIX}${carsNumber}${CARS_SUFFIX}`;
  const convert = (usd: number) =>
    TARGET_CURRENCY && usdRate != null
      ? formatApproxConverted(usd, usdRate, TARGET_CURRENCY, appLocale)
      : null;
  // 다음 1대까지의 진척 (1.12대면 0.12)
  const progress = result ? result.numberOfCars - Math.floor(result.numberOfCars) : 0;
  const nextTargetText = result
    ? t('nextTargetLabel', { count: result.shortfall.targetCars })
    : '';
  const shortfallText = result
    ? t('shortfall', {
        shares: formatDecimal(result.shortfall.neededShares, appLocale, 1),
        value: formatCurrency(result.shortfall.neededValue, appLocale),
      })
    : '';
  const shortfallConverted = result && convert(result.shortfall.neededValue);

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="auto" />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        stickyHeaderIndices={[0]}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={16}
        onScroll={(e) =>
          // 상단 바가 본문 위를 덮으므로, 본문 기준 위치가 곧 가려지는 스크롤 위치다
          setIsNumberCovered(
            e.nativeEvent.contentOffset.y >= heroY.current + numberMiddle.current
          )
        }
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={onPullToRefresh}
            tintColor={colors.text}
            colors={[colors.text]}
            // Android 기본 원은 다크에서도 밝아 text 색 표시가 묻힌다
            progressBackgroundColor={colors.card}
          />
        }
      >
        <View style={styles.header}>
          {/* 네이티브의 sticky 헤더는 바로 아래 View의 style을 바깥 래퍼로 옮기므로 가로 배치는 한 겹 안에 둔다 */}
          <View style={styles.headerRow}>
            <Text style={styles.title} accessibilityRole="header" maxFontSizeMultiplier={1.3}>
              TSLA4Tesla
            </Text>
            {result && isNumberCovered && (
              <Animated.View
                style={styles.summaryPill}
                entering={FadeIn.duration(motion.fast)}
                exiting={FadeOut.duration(motion.fast)}
                // 히어로와 같은 내용이라 화면 낭독기에는 숨긴다
                importantForAccessibility="no-hide-descendants"
                accessibilityElementsHidden
              >
                <Text style={styles.summaryText} numberOfLines={1} maxFontSizeMultiplier={1.3}>
                  {carsText}
                </Text>
              </Animated.View>
            )}
          </View>
        </View>

        <View style={styles.body}>
          <ResultHero
            vehicle={selectedVehicle}
            result={
              result && {
                headline: t('shareHeadline', { count: result.stockCountNum }),
                carsNumber,
                carsPrefix: CARS_PREFIX,
                carsSuffix: CARS_SUFFIX,
                trim,
                totalValueLabel: t('totalValueLabel'),
                totalValueText: formatCurrency(result.totalValue, appLocale),
                convertedText: convert(result.totalValue),
              }
            }
            emptyTitle={t('subtitle')}
            emptyHint={t('emptyHint')}
            emptyExample={t('emptyExample', {
              model: selectedModel,
              shares: formatDecimal(
                shortfallToNextCar(0, stockPrice, selectedTrimPrice).neededShares,
                appLocale,
                1
              ),
            })}
            ready={hydrated}
            actions={[
              canSave && {
                icon: 'download-outline',
                label: t('saveA11y'),
                busy: isSaving,
                onPress: saveResultCard,
              },
              canShare && {
                icon: 'share-social-outline',
                label: t('shareA11y'),
                busy: isSharing,
                onPress: shareResultCard,
              },
            ]}
            onLayout={(e) => {
              heroY.current = e.nativeEvent.layout.y;
            }}
            onNumberLayout={(e) => {
              const { y, height } = e.nativeEvent.layout;
              numberMiddle.current = y + height / 2;
            }}
          />

          <View>
            <View style={styles.priceRow}>
              <View style={styles.priceTexts} accessible>
                <Text style={styles.priceLabel}>{t('currentPriceLabel')}</Text>
                <View style={styles.priceLine}>
                  <Text style={styles.price}>{formatCurrency(stockPrice, appLocale)}</Text>
                  <Text style={styles.asOf}>{t('asOf', { time: lastUpdated })}</Text>
                </View>
              </View>
              <Pressable
                style={({ pressed }) => [styles.refreshButton, pressed && styles.pressed]}
                // 배경 물결은 overflow: 'hidden'에 잘리지 않아 둥근 모서리 밖으로 나온다. 내용 위에 그리면 잘린다
                android_ripple={{ color: colors.ripple, foreground: true }}
                onPress={() => {
                  discardFallbackHistory();
                  fetchStockPrice(true);
                }}
                disabled={isLoadingPrice}
                accessibilityRole="button"
                accessibilityState={{ disabled: isLoadingPrice, busy: isLoadingPrice }}
                accessibilityLabel={t('refreshA11y')}
              >
                {isLoadingPrice ? (
                  <ActivityIndicator size="small" color={colors.text} />
                ) : (
                  <Ionicons name="refresh" size={22} color={colors.text} />
                )}
              </Pressable>
            </View>
            {(priceStatus === 'snapshot' || priceStatus === 'stale') && (
              <View style={styles.fallbackBanner} accessible>
                <Ionicons name="information-circle-outline" size={16} color={colors.subtext} />
                <Text style={styles.fallbackBannerText}>
                  {t(priceStatus === 'snapshot' ? 'fallbackSnapshot' : 'fallbackStale')}
                </Text>
              </View>
            )}
          </View>

          <View style={[styles.card, styles.inputCard]}>
            <View style={styles.field}>
              <Text style={styles.label}>{t('stockCountLabel')}</Text>
              <TextInput
                style={[
                  styles.input,
                  stockCount === '' && styles.inputEmpty,
                  (isInputFocused || error) && styles.inputActive,
                  error && styles.inputError,
                ]}
                accessibilityLabel={t('stockCountLabel')}
                keyboardType="decimal-pad"
                returnKeyType="done"
                selectTextOnFocus
                onFocus={() => setIsInputFocused(true)}
                onBlur={() => setIsInputFocused(false)}
                onSubmitEditing={() => setIsSubmitted(true)}
                placeholder={t('stockCountPlaceholder')}
                placeholderTextColor={colors.faint}
                value={stockCount}
                onChangeText={(text) => {
                  setStockCount(text);
                  setIsSubmitted(false);
                }}
              />
              {error && (
                <Text
                  style={styles.errorText}
                  accessibilityRole="alert"
                  accessibilityLiveRegion="polite"
                >
                  {t(`errors.${error}`)}
                </Text>
              )}
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>{t('vehicleModelLabel')}</Text>
              <View style={styles.chips} accessibilityRole="radiogroup">
                {VEHICLES.map((vehicle) => {
                  const checked = vehicle === selectedVehicle;
                  return (
                    <Pressable
                      key={vehicle}
                      style={({ pressed }) => [
                        styles.chip,
                        { minWidth: chipWidth },
                        checked && styles.chipChecked,
                        pressed && styles.pressed,
                      ]}
                      android_ripple={{
                        color: checked ? colors.rippleOnSelected : colors.ripple,
                        foreground: true,
                      }}
                      onPress={() => selectVehicle(vehicle)}
                      accessibilityRole="radio"
                      accessibilityState={{ checked }}
                    >
                      <Text style={[styles.label, checked && styles.chipTextChecked]}>
                        {vehicle}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>{t('trimLabel')}</Text>
              <View accessibilityRole="radiogroup">
                {TESLA_VEHICLES[selectedVehicle].map(({ label, value }) => {
                  const checked = value === selectedTrimPrice;
                  const price = formatUsdWhole(value, appLocale);
                  return (
                    <Pressable
                      key={label}
                      style={({ pressed }) => [
                        styles.trim,
                        checked && styles.trimChecked,
                        pressed && styles.pressed,
                      ]}
                      android_ripple={{ color: colors.ripple, foreground: true }}
                      onPress={() => {
                        Keyboard.dismiss();
                        setSelectedTrimPrice(value);
                      }}
                      accessibilityRole="radio"
                      accessibilityState={{ checked }}
                      accessibilityLabel={`${label}, ${price}`}
                    >
                      <Ionicons
                        name={checked ? 'radio-button-on' : 'radio-button-off'}
                        size={22}
                        color={checked ? colors.text : colors.faint}
                      />
                      <View style={styles.trimTexts}>
                        <Text style={[styles.trimName, checked && styles.trimNameChecked]}>
                          {label}
                        </Text>
                        <Text style={[styles.trimPrice, checked && styles.trimPriceChecked]}>
                          {price}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>

          {result && (
            <View
              style={styles.card}
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel={[nextTargetText, shortfallText, shortfallConverted]
                .filter(Boolean)
                .join(', ')}
              accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}
            >
              <View style={styles.targetRow}>
                <Text style={[styles.label, styles.targetLabel]}>{nextTargetText}</Text>
                <Text style={styles.targetPercent}>
                  {new Intl.NumberFormat(appLocale, {
                    style: 'percent',
                    maximumFractionDigits: 0,
                  }).format(progress)}
                </Text>
              </View>
              <View style={styles.progressTrack}>
                <Animated.View
                  style={[
                    styles.progressFill,
                    {
                      width: `${progress * 100}%`,
                      transitionProperty: 'width',
                      // CSS 전환은 시스템의 동작 줄이기 설정을 스스로 따르지 않는다
                      transitionDuration: reduceMotion ? 0 : motion.base,
                      transitionTimingFunction: EASE_OUT,
                    },
                  ]}
                />
              </View>
              <Text style={styles.shortfall}>{shortfallText}</Text>
              {shortfallConverted && (
                <Text style={styles.shortfallConverted}>{shortfallConverted}</Text>
              )}
            </View>
          )}

          {result && (
            <View style={styles.card}>
              <Text style={styles.chartTitle} accessibilityRole="header">
                {t('chartTitle')}
              </Text>
              <Text style={styles.chartSubtitle}>
                {t('chartSubtitle', { model: selectedModel })}
              </Text>
              <View style={styles.periodTabs} accessibilityRole="tablist">
                {CHART_PERIODS.map((period) => {
                  const selected = chartPeriod === period;
                  return (
                    <Pressable
                      key={period}
                      style={({ pressed }) => [styles.periodTab, pressed && styles.pressed]}
                      // 안쪽 알약에 가려지지 않게 물결을 내용 위에 그린다
                      android_ripple={{
                        color: selected ? colors.rippleOnSelected : colors.ripple,
                        foreground: true,
                      }}
                      onPress={() => setChartPeriod(period)}
                      accessibilityRole="tab"
                      accessibilityState={{ selected }}
                      accessibilityLabel={t(`periodA11y.${period}`)}
                    >
                      <View
                        style={[styles.periodPill, selected && styles.periodPillSelected]}
                        // 배경 없는 View는 Android에서 생략됐다가 선택될 때 borderRadius 없이 만들어진다
                        collapsable={false}
                      >
                        <Text style={[styles.periodText, selected && styles.periodTextSelected]}>
                          {period}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
              {historyData ? (
                <View
                  accessible
                  accessibilityRole="image"
                  accessibilityLabel={[
                    t('chartLegend'),
                    t(`periodA11y.${chartPeriod}`),
                    [Math.min(...historyData.values), Math.max(...historyData.values)]
                      .map((n) => t('carsCount', { n: formatDecimal(n, appLocale, 2) }))
                      .join(' - '),
                  ].join(', ')}
                >
                  <ThemedLineChart
                    labels={historyData.labels}
                    values={historyData.values}
                    width={cardInnerWidth}
                    height={CHART_HEIGHT}
                    yAxisSuffix={t('chartYAxisSuffix')}
                    locale={appLocale}
                    brandColor={colors.brand}
                    colors={colors}
                    hideVerticalLines
                    hideDots
                    // 곡선 보간은 실제 종가 사이에 없는 값을 그린다
                    straight
                  />
                </View>
              ) : (
                <View style={styles.chartPlaceholder}>
                  {needsHistory && <ActivityIndicator size="small" color={colors.subtext} />}
                  <Text style={styles.chartStatusText}>
                    {t(needsHistory ? 'chartLoading' : 'chartError')}
                  </Text>
                </View>
              )}
            </View>
          )}

          <View style={styles.footerLinks}>
            {privacyOptionsRequired && (
              <Pressable
                style={({ pressed }) => [styles.footerLink, pressed && styles.pressed]}
                android_ripple={{ color: colors.ripple, foreground: true }}
                onPress={() => {
                  void showPrivacyOptions();
                }}
                accessibilityRole="button"
              >
                <Text style={styles.footerLinkText}>{t('privacyOptions')}</Text>
              </Pressable>
            )}
            <Pressable
              style={({ pressed }) => [styles.footerLink, pressed && styles.pressed]}
              android_ripple={{ color: colors.ripple, foreground: true }}
              onPress={() => {
                void Linking.openURL(PRIVACY_POLICY_URL);
              }}
              accessibilityRole="link"
            >
              <Text style={styles.footerLinkText}>{t('privacyPolicy')}</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
      {result && (
        <View
          style={styles.shareCardOffscreen}
          pointerEvents="none"
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          <ShareCard
            ref={shareCardRef}
            headline={t('shareHeadline', { count: result.stockCountNum })}
            carsText={carsText}
            model={selectedModel}
            vehicle={selectedVehicle}
            totalValueLabel={t('totalValueLabel')}
            totalValueText={formatCurrency(result.totalValue, appLocale)}
            nextTargetText={nextTargetText}
            shortfallText={shortfallText}
            asOfText={t('asOf', { time: lastUpdated })}
          />
        </View>
      )}
      <AdBanner productionUnitId={BANNER_AD_UNIT_ID} enabled={shouldRequestAds(adsConsent)} />
    </SafeAreaView>
  );
}

const makeStyles = (colors: AppColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    scroll: {
      flex: 1,
    },
    scrollContent: {
      width: '100%',
      maxWidth: MAX_CONTENT_WIDTH,
      alignSelf: 'center',
    },
    // 위에 고정되므로 아래로 지나가는 본문이 비치지 않게 배경을 칠한다
    header: { backgroundColor: colors.background },
    headerRow: {
      minHeight: 56,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
      paddingHorizontal: spacing.lg,
    },
    title: { ...type.title, color: colors.brand },
    summaryPill: {
      minHeight: 32,
      flexShrink: 1,
      justifyContent: 'center',
      paddingHorizontal: spacing.md,
      borderRadius: radius.full,
      backgroundColor: colors.brandSurface,
    },
    summaryText: { ...type.label, ...tabular, color: colors.onBrand },
    body: {
      gap: spacing.lg,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.xs,
    },
    pressed: { opacity: 0.75 },
    card: {
      backgroundColor: colors.card,
      borderRadius: radius.lg,
      padding: spacing.lg,
    },
    inputCard: { gap: spacing.xl },
    field: { gap: spacing.sm },
    label: { ...type.label, color: colors.text },
    priceRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      // 카드 안 내용과 왼쪽 끝을 맞춘다
      paddingHorizontal: spacing.lg,
    },
    priceTexts: { flex: 1 },
    priceLabel: { ...type.caption, color: colors.subtext },
    priceLine: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'baseline',
      columnGap: spacing.sm,
    },
    price: { ...type.headline, ...tabular, fontWeight: '700', color: colors.text },
    asOf: { ...type.micro, color: colors.faint },
    refreshButton: {
      width: TOUCH_TARGET,
      height: TOUCH_TARGET,
      borderRadius: radius.full,
      overflow: 'hidden',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.card,
    },
    fallbackBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginTop: spacing.xs,
      paddingHorizontal: spacing.lg,
    },
    fallbackBannerText: { ...type.caption, flex: 1, color: colors.subtext },
    input: {
      ...type.input,
      minHeight: 56,
      borderRadius: radius.md,
      // 테두리 + 안쪽 여백의 합을 inputActive와 같게 둬, 굵기가 바뀌어도 글자가 밀리지 않는다
      borderWidth: 1,
      paddingHorizontal: spacing.lg + 1,
      paddingVertical: spacing.sm + 1,
      borderColor: colors.faint,
      // web 기본 포커스 외곽선이 테두리 색을 덮는다
      outlineColor: 'transparent',
      backgroundColor: colors.buttonBg,
      color: colors.text,
    },
    // 예시 문구가 채워진 값처럼 보이지 않게 한다
    inputEmpty: { fontWeight: '400' },
    inputActive: {
      borderWidth: 2,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      borderColor: colors.text,
    },
    inputError: { borderColor: colors.error },
    errorText: { ...type.caption, color: colors.error },
    chips: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    chip: {
      // 두 줄 다 오른쪽 끝이 맞도록 남는 폭을 나눠 갖는다
      flexGrow: 1,
      // 폭은 3열에 맞춘 minWidth로 준다. 글꼴을 키우면 글자에 맞춰 넓어지며 줄이 바뀐다
      minHeight: TOUCH_TARGET,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.xs,
      borderRadius: radius.full,
      overflow: 'hidden',
      backgroundColor: colors.buttonBg,
    },
    chipChecked: { backgroundColor: colors.selected },
    chipTextChecked: { color: colors.onSelected },
    trim: {
      minHeight: 52,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      borderRadius: radius.md,
      overflow: 'hidden',
    },
    trimChecked: { backgroundColor: colors.buttonBg },
    // 글꼴을 크게 키우면 가격이 이름 아래로 내려간다
    trimTexts: {
      flex: 1,
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      columnGap: spacing.sm,
    },
    trimName: { ...type.body, flexShrink: 1, color: colors.text },
    trimNameChecked: { fontWeight: '600' },
    trimPrice: { ...type.body, ...tabular, color: colors.subtext },
    trimPriceChecked: { color: colors.text },
    targetRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      gap: spacing.md,
    },
    targetLabel: { flex: 1 },
    targetPercent: { ...type.label, ...tabular, color: colors.brandText },
    progressTrack: {
      height: 8,
      marginVertical: spacing.md,
      borderRadius: radius.full,
      overflow: 'hidden',
      backgroundColor: colors.buttonBg,
    },
    progressFill: {
      position: 'absolute',
      left: 0,
      top: 0,
      bottom: 0,
      borderRadius: radius.full,
      backgroundColor: colors.brand,
    },
    shortfall: { ...type.body, ...tabular, fontWeight: '600', color: colors.text },
    shortfallConverted: { ...type.caption, ...tabular, color: colors.faint },
    chartTitle: { ...type.headline, color: colors.text },
    chartSubtitle: { ...type.caption, color: colors.faint },
    periodTabs: {
      flexDirection: 'row',
      marginVertical: spacing.md,
      paddingHorizontal: spacing.xs,
      borderRadius: radius.full,
      backgroundColor: colors.buttonBg,
    },
    periodTab: {
      flex: 1,
      minHeight: TOUCH_TARGET,
      paddingVertical: spacing.xs,
      borderRadius: radius.full,
      overflow: 'hidden',
    },
    periodPill: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.full,
    },
    periodPillSelected: { backgroundColor: colors.selected },
    periodText: { ...type.label, color: colors.subtext },
    periodTextSelected: { color: colors.onSelected },
    chartPlaceholder: {
      // 차트와 높이를 맞춰 로딩이 끝날 때 아래 내용이 밀리지 않게 한다
      minHeight: CHART_HEIGHT,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
    },
    chartStatusText: { ...type.label, fontWeight: '400', color: colors.faint },
    shareCardOffscreen: {
      position: 'absolute',
      top: 0,
      left: -9999,
    },
    footerLinks: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      columnGap: spacing.sm,
    },
    footerLink: {
      minHeight: TOUCH_TARGET,
      justifyContent: 'center',
      paddingHorizontal: spacing.sm,
      borderRadius: radius.sm,
      overflow: 'hidden',
    },
    footerLinkText: {
      ...type.micro,
      color: colors.faint,
      textDecorationLine: 'underline',
    },
  });
