import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radii, space, type } from '../theme/tokens';
import { Txt } from '../components/Txt';
import { Button, Pill, Toast } from '../components/Controls';
import { ProSheet } from '../components/ProSheet';
import { BackIcon, CheckIcon, SparkIcon } from '../components/Icons';
import { useApp } from '../state/store';
import { useNav } from '../nav/nav';
import { brand } from '../brand';
import { BUILD } from '../config';

export function SettingsScreen() {
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const { settings, updateSettings, pro, scansLeft, setPro, photos, eraseEverything } = useApp();
  const [proSheet, setProSheet] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  /** first tap arms, second tap deletes — no modal, no accidental wipe */
  const [armed, setArmed] = useState(false);
  const [erasing, setErasing] = useState(false);

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
        <Pressable testID="settings-back" onPress={nav.back} hitSlop={12} style={styles.iconBtn}>
          <BackIcon size={20} color={colors.text} />
        </Pressable>
        <Txt variant="caption">Settings</Txt>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: space.l, paddingBottom: insets.bottom + 60 }}>
        <View style={styles.card}>
          <Txt variant="label" color={colors.textDim}>
            Scan engine
          </Txt>
          <Txt variant="caption" color={colors.textFaint} style={{ marginTop: 4, marginBottom: space.m }}>
            On-device always works, offline. Cloud scan is sharper but needs a server and a key.
          </Txt>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pill
              label="On-device"
              active={settings.scanEngine === 'on-device'}
              onPress={() => updateSettings({ scanEngine: 'on-device' })}
            />
            <Pill
              label="Cloud"
              active={settings.scanEngine === 'cloud'}
              onPress={() => updateSettings({ scanEngine: 'cloud' })}
            />
          </View>
          {settings.scanEngine === 'cloud' && !settings.cloudEndpoint.trim() ? (
            <Txt variant="micro" color={colors.coral} style={{ marginTop: space.m }}>
              No endpoint yet — scans stay on-device until you add one
            </Txt>
          ) : null}
          {settings.scanEngine === 'cloud' && (
            <View style={{ marginTop: space.m }}>
              <Txt variant="micro" color={colors.textFaint} style={{ marginBottom: 6 }}>
                Endpoint
              </Txt>
              <TextInput
                value={settings.cloudEndpoint}
                onChangeText={(v) => updateSettings({ cloudEndpoint: v })}
                placeholder="https://your-worker.dev/scan"
                placeholderTextColor={colors.textFaint}
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
              />
              <Txt variant="micro" color={colors.textFaint} style={{ marginTop: 10, marginBottom: 6 }}>
                Key (optional)
              </Txt>
              <TextInput
                value={settings.cloudKey}
                onChangeText={(v) => updateSettings({ cloudKey: v })}
                placeholder="Bearer token"
                placeholderTextColor={colors.textFaint}
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
                style={styles.input}
              />
              <Txt variant="micro" color={colors.textFaint} style={{ marginTop: 8 }}>
                The key is kept in the device keystore, not in the app's settings file.
              </Txt>
              <Txt variant="micro" color={colors.textFaint} style={{ marginTop: 4 }}>
                See server/cloud-scan.js in the repo for a 90-line proxy.
              </Txt>
            </View>
          )}
        </View>

        <View style={styles.card}>
          <Txt variant="label" color={colors.textDim}>
            Camera
          </Txt>
          <Toggle label="Rule-of-thirds grid" value={settings.showGrid} onChange={(v) => updateSettings({ showGrid: v })} />
          <Toggle label="Horizon level" value={settings.showLevel} onChange={(v) => updateSettings({ showLevel: v })} />
          <Toggle label="Haptics" value={settings.haptics} onChange={(v) => updateSettings({ haptics: v })} />
        </View>

        <View style={styles.card}>
          <Txt variant="label" color={colors.textDim}>
            {brand.name} Pro
          </Txt>
          {pro ? (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: space.m }}>
                <View style={styles.tick}>
                  <CheckIcon size={11} color={colors.black} strokeWidth={3} />
                </View>
                <Txt variant="body">Pro is active on this device</Txt>
              </View>
              {BUILD.proFree ? (
                <Txt variant="micro" color={colors.textFaint} style={{ marginTop: 6 }}>
                  {BUILD.proFreeNote} Unlimited scans, every look, every frame, 3200 px exports.
                </Txt>
              ) : null}
            </>
          ) : (
            <>
              <Txt variant="caption" color={colors.textFaint} style={{ marginTop: 4 }}>
                {scansLeft} of {brand.freeScansPerDay} free scans left today
              </Txt>
              <Button
                label="See Pro"
                icon={<SparkIcon size={14} color={colors.black} />}
                onPress={() => setProSheet(true)}
                style={{ marginTop: space.m }}
              />
            </>
          )}
        </View>

        <View style={styles.card}>
          <Txt variant="label" color={colors.textDim}>
            Privacy
          </Txt>
          <Txt variant="body" color={colors.textDim} style={{ marginTop: space.s }}>
            No account, no sign-in, no ads, no location. Photos, edits and your cloud key live on this
            device — the key in the platform keystore.
            {settings.scanEngine === 'cloud'
              ? ' With cloud scan on, one downscaled frame per scan is sent to the endpoint you configured.'
              : ' Scans never leave the phone while the on-device engine is selected.'}
          </Txt>
          <Txt variant="micro" color={colors.textFaint} style={{ marginTop: space.m }}>
            {photos.length} frames stored · {brand.contact}
          </Txt>
          <Pressable
            testID="erase-all"
            disabled={erasing}
            onPress={async () => {
              if (!armed) {
                setArmed(true);
                return;
              }
              setErasing(true);
              await eraseEverything();
              setErasing(false);
              setArmed(false);
              setToast('Everything on this device has been deleted');
            }}
            style={[styles.eraseRow, armed && styles.eraseRowArmed]}
            hitSlop={8}
          >
            <Txt variant="caption" color={armed ? colors.black : colors.coral}>
              {erasing
                ? 'Deleting…'
                : armed
                  ? 'Tap again to delete all photos and settings'
                  : 'Delete all my photos and settings'}
            </Txt>
          </Pressable>
          {armed && !erasing ? (
            <Pressable onPress={() => setArmed(false)} hitSlop={8} style={{ marginTop: 10 }}>
              <Txt variant="micro" color={colors.textFaint}>
                Keep my photos
              </Txt>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.card}>
          <Txt variant="label" color={colors.textDim}>
            About
          </Txt>
          <Txt variant="body" style={{ marginTop: space.s }}>
            {brand.name} — {brand.subtitle}
          </Txt>
          <Txt variant="caption" color={colors.textFaint} style={{ marginTop: 4 }}>
            Version 0.1.0 · {brand.year} · built for Android
          </Txt>
          {__DEV__ ? (
            <Pressable onPress={() => setPro(false)} style={{ marginTop: space.m }} hitSlop={8}>
              <Txt variant="micro" color={colors.textFaint}>
                Reset Pro (dev)
              </Txt>
            </Pressable>
          ) : null}
        </View>
      </ScrollView>

      <ProSheet visible={proSheet} onClose={() => setProSheet(false)} />
      <View style={[styles.toastWrap, { bottom: 40 }]} pointerEvents="none">
        <Toast message={toast} />
      </View>
    </View>
  );
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable onPress={() => onChange(!value)} style={styles.toggleRow}>
      <Txt variant="body">{label}</Txt>
      <View style={[styles.switch, value && styles.switchOn]}>
        <View style={[styles.switchKnob, value && styles.switchKnobOn]} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.black },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.l,
    paddingBottom: space.s,
  },
  iconBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  card: {
    backgroundColor: '#111113',
    borderRadius: radii.l,
    padding: space.l,
    marginBottom: space.m,
    borderWidth: 1,
    borderColor: colors.line,
  },
  input: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: radii.s,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: colors.text,
    fontFamily: type.family.mono,
    fontSize: 12,
  },
  eraseRow: {
    marginTop: space.m,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: colors.coral,
    borderRadius: radii.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  eraseRowArmed: { backgroundColor: colors.coral, borderColor: colors.coral },
  toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10 },
  switch: { width: 46, height: 27, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.16)', padding: 3 },
  switchOn: { backgroundColor: colors.yellow },
  switchKnob: { width: 21, height: 21, borderRadius: 11, backgroundColor: colors.white },
  switchKnobOn: { backgroundColor: colors.black, alignSelf: 'flex-end' },
  tick: {
    width: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: colors.yellow,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  toastWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
});
