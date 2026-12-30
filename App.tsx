import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppProvider, useApp } from './src/state/store';
import { NavProvider, useNav } from './src/nav/nav';
import { useAppFonts } from './src/theme/fonts';
import { colors } from './src/theme/tokens';
import { Txt } from './src/components/Txt';
import { brand } from './src/brand';

import { OnboardingScreen } from './src/screens/OnboardingScreen';
import { CameraScreen } from './src/screens/CameraScreen';
import { DevelopScreen } from './src/screens/DevelopScreen';
import { LibraryScreen } from './src/screens/LibraryScreen';
import { PosesScreen } from './src/screens/PosesScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';

export default function App() {
  const { loaded } = useAppFonts();
  if (!loaded) {
    return (
      <View style={styles.splash}>
        <ActivityIndicator color={colors.yellow} />
      </View>
    );
  }
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <AppProvider>
        <Boundary>
          <Root />
        </Boundary>
      </AppProvider>
    </SafeAreaProvider>
  );
}

function Root() {
  const { hydrated, settings } = useApp();

  if (!hydrated) {
    return (
      <View style={styles.splash}>
        <Txt variant="label" color={colors.yellow}>
          {brand.upper}
        </Txt>
        <ActivityIndicator color={colors.yellow} style={{ marginTop: 18 }} />
      </View>
    );
  }

  return (
    <NavProvider initial={settings.onboarded ? { name: 'camera' } : { name: 'onboarding' }}>
      <Router />
    </NavProvider>
  );
}

function Router() {
  const { route } = useNav();

  switch (route.name) {
    case 'onboarding':
      return <OnboardingScreen />;
    case 'camera':
      return <CameraScreen />;
    case 'develop':
      return <DevelopScreen key={route.photoId} photoId={route.photoId} />;
    case 'library':
      return <LibraryScreen />;
    case 'poses':
      return <PosesScreen />;
    case 'settings':
      return <SettingsScreen />;
    default:
      return <CameraScreen />;
  }
}

type BoundaryState = { error: Error | null };

/** Last line of defence: never show a white screen — show what broke. */
class Boundary extends React.Component<{ children: React.ReactNode }, BoundaryState> {
  state: BoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error };
  }

  componentDidCatch(error: Error) {
    // eslint-disable-next-line no-console
    console.error('Cadre crashed:', error);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <View style={styles.crash}>
        <Txt variant="label" color={colors.yellow}>
          Something broke
        </Txt>
        <Txt variant="body" color={colors.textDim} style={{ marginTop: 12, textAlign: 'center' }}>
          {this.state.error.message}
        </Txt>
        <Txt
          variant="caption"
          color={colors.textFaint}
          style={{ marginTop: 18, textAlign: 'center' }}
          onPress={() => this.setState({ error: null })}
        >
          Tap to try again
        </Txt>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  crash: { flex: 1, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center', padding: 28 },
  splash: { flex: 1, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center' },
});
