import React, { useState } from 'react';
import { StyleSheet, View, Pressable } from 'react-native';
import { Sheet, Button, Toast } from './Controls';
import { Txt } from './Txt';
import { colors, radii, space } from '../theme/tokens';
import { brand } from '../brand';
import { purchasePro, restorePurchases } from '../lib/entitlements';
import { BUILD } from '../config';
import { useApp } from '../state/store';
import { CheckIcon, SparkIcon, CloseIcon } from './Icons';

const PERKS = [
  'Unlimited scans, every day',
  'All nine film looks',
  'Every frame, including Negative and Specs',
  'Full-resolution exports — 3200 px instead of 1600 px',
  'Support an app with no ads and no feed',
];

export function ProSheet({
  visible,
  onClose,
  reason,
}: {
  visible: boolean;
  onClose: () => void;
  reason?: string;
}) {
  const { setPro } = useApp();
  const [toast, setToast] = useState<string | null>(null);

  const unlock = async () => {
    const res = await purchasePro('yearly');
    setToast(res.message);
    if (res.ok) {
      setPro(true);
      setTimeout(onClose, 900);
    }
  };

  const restore = async () => {
    const res = await restorePurchases();
    setToast(res.message);
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={reason ?? 'Cadre Pro'}>
      <Pressable testID="pro-close" onPress={onClose} style={styles.close} hitSlop={12}>
        <CloseIcon size={18} color={colors.textDim} />
      </Pressable>

      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: space.s }}>
        <SparkIcon size={18} />
        <Txt variant="display" style={{ fontSize: 26, marginLeft: 8 }}>
          {brand.name} Pro
        </Txt>
      </View>
      <Txt variant="body" color={colors.textDim} style={{ marginBottom: space.l }}>
        Scanning and shooting stay free — {brand.freeScansPerDay} scans a day, every day. Pro removes the cap and
        opens the whole lab.
      </Txt>

      {PERKS.map((p) => (
        <View key={p} style={styles.perk}>
          <View style={styles.tick}>
            <CheckIcon size={11} color={colors.black} strokeWidth={3} />
          </View>
          <Txt variant="body" style={{ flex: 1 }}>
            {p}
          </Txt>
        </View>
      ))}

      {BUILD.proFree ? (
        <View style={styles.freeNote} testID="pro-free-note">
          <Txt variant="caption" color={colors.black}>
            {BUILD.proFreeNote}
          </Txt>
        </View>
      ) : null}

      <View style={styles.plans}>
        <View style={[styles.plan, styles.planActive]}>
          <Txt variant="label" color={colors.yellow}>
            Yearly
          </Txt>
          <Txt variant="title" style={{ fontSize: 22, marginTop: 2 }}>
            {brand.proPriceLabel}
          </Txt>
          <Txt variant="caption" color={colors.textDim}>
            3-day free trial
          </Txt>
        </View>
        <View style={styles.plan}>
          <Txt variant="label" color={colors.textDim}>
            Monthly
          </Txt>
          <Txt variant="title" style={{ fontSize: 22, marginTop: 2 }}>
            ₹49
          </Txt>
          <Txt variant="caption" color={colors.textDim}>
            Cancel anytime
          </Txt>
        </View>
      </View>

      {BUILD.proFree ? (
        <Button label="Got it" onPress={onClose} style={{ marginTop: space.l }} />
      ) : (
        <Button label="Start the 3-day trial" onPress={unlock} style={{ marginTop: space.l }} />
      )}
      <Pressable onPress={restore} style={{ alignItems: 'center', paddingVertical: space.m }}>
        <Txt variant="caption" color={colors.textFaint}>
          Restore purchases
        </Txt>
      </Pressable>
      <Txt variant="micro" color={colors.textFaint} style={{ textAlign: 'center' }}>
        {BUILD.proFree ? 'Test build · everything unlocked' : 'Demo build · billing not connected'}
      </Txt>
      <Toast message={toast} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  close: { position: 'absolute', right: space.l, top: space.l, padding: 6, zIndex: 2 },
  perk: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  tick: {
    width: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: colors.yellow,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  freeNote: {
    backgroundColor: colors.yellow,
    borderRadius: radii.s,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: space.m,
  },
  plans: { flexDirection: 'row', gap: 10, marginTop: space.m },
  plan: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.l,
    padding: space.m,
  },
  planActive: { borderColor: colors.yellow, backgroundColor: 'rgba(245,228,0,0.08)' },
});
