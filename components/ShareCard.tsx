import React, { forwardRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BrandCard } from '../kit/share/BrandCard';
import { BRAND_SURFACE, type } from '../lib/theme';
import { VehicleSilhouette } from './VehicleSilhouette';

const CARD_WIDTH = 360;

// 빨강 배경 위 반투명 흰색(0.92)과 같은 불투명색. 겹쳐 그려도 진해지지 않게 덧칠 부위에 쓴다.
const BODY_SOLID = '#FCEDED';

export type ShareCardProps = {
  headline: string;
  carsText: string;
  model: string;
  vehicle: string;
  totalValueLabel: string;
  totalValueText: string;
  nextTargetText: string;
  shortfallText: string;
  asOfText: string;
};

// 카드 골격(브랜드 색 배경, 앱 이름 헤더, 푸터)은 kit/share/BrandCard가 담당하고
// 여기서는 TSLA4Tesla 고유의 내용만 children으로 채운다.
const ShareCard = forwardRef<View, ShareCardProps>(function ShareCard(props, ref) {
  return (
    <BrandCard
      ref={ref}
      brandColor={BRAND_SURFACE}
      appName="TSLA4Tesla"
      footerText={props.asOfText}
      width={CARD_WIDTH}
    >
      <Text style={styles.headline}>{props.headline}</Text>
      <Text style={styles.carsText}>{props.carsText}</Text>
      <Text style={styles.model}>{props.model}</Text>
      <View style={styles.silhouette}>
        <VehicleSilhouette
          vehicle={props.vehicle}
          width={220}
          bodyColor={BODY_SOLID}
          cutoutColor={BRAND_SURFACE}
        />
      </View>
      <View style={styles.divider} />
      <View style={styles.detailRow}>
        <Text style={styles.detailLabel}>{props.totalValueLabel}</Text>
        <Text style={styles.detailValue}>{props.totalValueText}</Text>
      </View>
      <Text style={styles.nextTarget}>{props.nextTargetText}</Text>
      <Text style={styles.shortfall}>{props.shortfallText}</Text>
    </BrandCard>
  );
});

export default ShareCard;

const styles = StyleSheet.create({
  headline: {
    fontSize: 15,
    color: '#fff',
    marginBottom: 4,
  },
  carsText: {
    fontSize: 44,
    fontWeight: type.display.fontWeight,
    letterSpacing: type.display.letterSpacing,
    color: '#fff',
    marginBottom: 4,
  },
  model: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
  },
  silhouette: {
    alignItems: 'center',
    marginTop: 16,
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.3)',
    marginVertical: 16,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  detailLabel: {
    fontSize: 13,
    color: '#fff',
  },
  detailValue: {
    fontSize: 15,
    fontWeight: '600',
    color: '#fff',
  },
  nextTarget: {
    fontSize: 13,
    color: '#fff',
    marginBottom: 2,
  },
  shortfall: {
    fontSize: 15,
    fontWeight: '600',
    color: '#fff',
    marginBottom: 14,
  },
});
