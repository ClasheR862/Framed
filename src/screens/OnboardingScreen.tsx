import React from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radii, space } from '../theme/tokens';
import { Txt } from '../components/Txt';
import { Button } from '../components/Controls';
import { ScanIcon, SparkIcon, LooksIcon, FrameIcon } from '../components/Icons';
import { useApp } from '../state/store';
import { useNav } from '../nav/nav';
import { brand } from '../brand';
import { LOOKS } from '../develop/looks';

export function OnboardingScreen() {
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { updateSettings } = useApp();

  const enter = (to: 'camera' | 'library') => {
    updateSettings({ onboarded: true });
    nav.replace({ name: to });
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 20 }]}>
      <View style={{ paddingHorizontal: space.xl }}>
        <Txt variant="label" color={colors.yellow}>
          {brand.upper}
        </Txt>
        <Txt variant="display" style={{ marginTop: space.m }}>
          {brand.promise[0]}
          {'\n'}
          {brand.promise[1]}
        </Txt>
        <Txt variant="body" color={colors.textDim} style={{ marginTop: space.m }}>
          Point at anything. {brand.name} finds the shot inside — then you develop it like film.
        </Txt>
      </View>

      <View style={styles.demoWrap}>
        <View style={[styles.demoFrame, { width: Math.min(width * 0.6, 260) }]}>
          <View style={styles.demoGrid} />
          <View style={styles.demoTarget} />
          <View style={styles.demoHint}>
            <ScanIcon size={13} color={colors.black} />
            <Txt variant="micro" color={colors.black} style={{ marginLeft: 6 }}>
              Move your phone up
            </Txt>
          </View>
        </View>
        <View style={styles.looksRow}>
          {LOOKS.slice(0, 5).map((l) => (
            <View key={l.id} style={[styles.swatch, { backgroundColor: l.swatch[0] }]}>
              <View style={[styles.swatchInner, { backgroundColor: l.swatch[1] }]} />
            </View>
          ))}
        </View>
      </View>

      <View style={{ paddingHorizontal: space.xl }}>
        <Row icon={<ScanIcon size={17} color={colors.yellow} />} title="It finds the frame" body="One tap reads the light, the subject and the composition — then walks you into the shot." />
        <Row icon={<LooksIcon size={17} color={colors.yellow} />} title="Develop it like film" body="Looks, grain, halation, light leaks. All chosen after the shot, on the photo you took." />
        <Row icon={<FrameIcon size={17} color={colors.yellow} />} title="Finish it" body="White, paper, black, negative or a print of your settings — plus an amber date stamp." />
      </View>

      <View style={{ paddingHorizontal: space.xl, marginTop: 'auto' }}>
        <Button testID="onboarding-start" label="Open the camera" onPress={() => enter('camera')} />
        <Pressable testID="onboarding-sheet" onPress={() => enter('library')} style={{ alignItems: 'center', paddingVertical: 14 }}>
          <Txt variant="caption" color={colors.textDim}>
            See the contact sheet
          </Txt>
        </Pressable>
        <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 }}>
          <SparkIcon size={10} />
          <Txt variant="micro" color={colors.textFaint}>
            No account · no ads · nothing uploaded
          </Txt>
        </View>
      </View>
    </View>
  );
}

function Row({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return (
    <View style={styles.row}>
      <View style={styles.rowIcon}>{icon}</View>
      <View style={{ flex: 1 }}>
        <Txt variant="caption" color={colors.text} style={{ fontSize: 13 }}>
          {title}
        </Txt>
        <Txt variant="caption" color={colors.textFaint} style={{ marginTop: 2, lineHeight: 17 }}>
          {body}
        </Txt>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.black },
  demoWrap: { alignItems: 'center', marginVertical: space.xl },
  demoFrame: {
    aspectRatio: 3 / 4,
    borderRadius: 18,
    backgroundColor: '#1B2430',
    borderWidth: 1,
    borderColor: colors.line,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  demoGrid: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  demoTarget: {
    width: '58%',
    aspectRatio: 3 / 4,
    borderWidth: 1.6,
    borderColor: colors.yellow,
    borderRadius: 10,
  },
  demoHint: {
    position: 'absolute',
    bottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.yellow,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  looksRow: { flexDirection: 'row', gap: 8, marginTop: space.l },
  swatch: { width: 36, height: 46, borderRadius: 6, overflow: 'hidden' },
  swatchInner: { flex: 1, marginTop: 22 },
  row: { flexDirection: 'row', marginBottom: space.l },
  rowIcon: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: 'rgba(245,228,0,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: space.m,
  },
});
