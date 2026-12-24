import { useEffect } from 'react';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ensureAdsConsent } from '../kit/ads/consent';

// 저장된 입력을 복원한 화면이 준비되면 index.tsx가 스플래시를 걷는다.
// 네이티브 스플래시가 없는 환경에서 거부돼도 앱 동작에는 영향이 없다
SplashScreen.preventAutoHideAsync().catch(() => undefined);

// 복원이 끝나지 않아도 스플래시가 남지 않게 하는 상한
const SPLASH_MAX_MS = 3000;

export default function RootLayout() {
  useEffect(() => {
    const timer = setTimeout(() => SplashScreen.hide(), SPLASH_MAX_MS);
    return () => clearTimeout(timer);
  }, []);

  // UMP 동의는 앱 시작 시 1회만 확인한다 (배너 요청보다 앞서야 한다)
  useEffect(() => {
    void ensureAdsConsent();
  }, []);

  return (
    <SafeAreaProvider>
      <Stack
        screenOptions={{
          headerShown: false,
        }}
      />
    </SafeAreaProvider>
  );
}
