import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, radii, space } from '../theme/tokens';
import { Txt } from './Txt';
import { ChevronDown, PoseIcon } from './Icons';
import { FRAMING_SHORT, type Pose } from '../poses/types';

/**
 * The live guide, in the smallest form that still works: which pose, which cue,
 * and how many are left. It never covers more than two lines of the viewfinder,
 * because the overlay behind it is the real instruction.
 */
export function PoseBar({
  pose,
  step,
  onOpen,
  onNext,
}: {
  pose: Pose;
  step: number;
  onOpen: () => void;
  onNext: () => void;
}) {
  const i = Math.min(Math.max(step, 0), pose.cues.length - 1);
  return (
    <Pressable testID="pose-bar" onPress={onOpen} style={styles.bar}>
      <View style={styles.head}>
        <PoseIcon size={13} color={colors.yellow} />
        <Txt variant="micro" color={colors.yellow} style={{ fontSize: 9 }}>
          Pose
        </Txt>
        <Txt variant="caption" numberOfLines={1} style={{ flex: 1, fontSize: 12 }}>
          {pose.short}
        </Txt>
        <Txt variant="micro" color={colors.textFaint} style={{ fontSize: 8 }}>
          {FRAMING_SHORT[pose.framing].toUpperCase()}
        </Txt>
        <ChevronDown size={11} color={colors.textDim} />
      </View>
      <View style={styles.cueRow}>
        <Txt variant="caption" color={colors.text} numberOfLines={2} style={{ flex: 1, fontSize: 12.5, lineHeight: 17 }}>
          {pose.cues[i]}
        </Txt>
        <Pressable testID="pose-next" onPress={onNext} hitSlop={12} style={styles.step}>
          <Txt variant="micro" color={colors.black} style={{ fontSize: 9 }}>
            {i + 1}/{pose.cues.length}
          </Txt>
        </Pressable>
      </View>
    </Pressable>
  );
}

/** with no pose chosen, the same slot invites you into the library */
export function PoseBarIdle({ count, onPress }: { count: number; onPress: () => void }) {
  return (
    <Pressable testID="pose-bar-idle" onPress={onPress} style={styles.idle}>
      <PoseIcon size={14} color={colors.textDim} />
      <Txt variant="micro" color={colors.textDim} style={{ flex: 1, fontSize: 9 }}>
        Pose library · {count} shapes
      </Txt>
      <Txt variant="micro" color={colors.yellow} style={{ fontSize: 9 }}>
        Browse
      </Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: 'rgba(10,10,10,0.82)',
    borderWidth: 1,
    borderColor: 'rgba(245,228,0,0.34)',
    borderRadius: radii.m,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginBottom: space.s,
    gap: 4,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cueRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  step: {
    minWidth: 32,
    paddingVertical: 3,
    paddingHorizontal: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.yellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  idle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(10,10,10,0.55)',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginBottom: space.s,
    alignSelf: 'center',
  },
});
