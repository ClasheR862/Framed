import React, { useCallback, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { colors, radii, space, type } from '../theme/tokens';
import { Txt } from './Txt';

/* -------------------------------------------------------------------- pill */

export function Pill({
  label,
  active,
  onPress,
  style,
  icon,
  disabled,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  icon?: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.pill,
        active && styles.pillActive,
        pressed && { opacity: 0.72 },
        disabled && { opacity: 0.4 },
        style,
      ]}
    >
      {icon}
      <Txt variant="micro" color={active ? colors.black : colors.text} style={icon ? { marginLeft: 6 } : undefined}>
        {label}
      </Txt>
    </Pressable>
  );
}

/* ------------------------------------------------------------------ button */

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  style,
  disabled,
  testID,
}: {
  label: string;
  onPress?: () => void;
  variant?: 'primary' | 'ghost' | 'quiet';
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
  testID?: string;
}) {
  const isPrimary = variant === 'primary';
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        isPrimary && { backgroundColor: colors.yellow },
        variant === 'ghost' && { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.line },
        pressed && { opacity: 0.8, transform: [{ scale: 0.99 }] },
        disabled && { opacity: 0.4 },
        style,
      ]}
    >
      {icon}
      <Txt
        variant="label"
        color={isPrimary ? colors.black : colors.text}
        style={[{ fontSize: 12 }, icon ? { marginLeft: space.s } : null]}
      >
        {label}
      </Txt>
    </Pressable>
  );
}

/* ------------------------------------------------------------------ slider */

export function Slider({
  label,
  value,
  min = -100,
  max = 100,
  onChange,
  center = 0,
  format,
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  onChange: (v: number) => void;
  center?: number;
  format?: (v: number) => string;
}) {
  const [width, setWidth] = useState(240);
  const widthRef = useRef(240);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const range = max - min;

  const apply = useCallback(
    (x: number) => {
      const t = Math.max(0, Math.min(1, x / widthRef.current));
      onChangeRef.current(Math.round(min + t * range));
    },
    [min, range],
  );

  // PanResponder.create runs once, so it must not capture `apply` from the first
  // render: a slider whose min/max change (or that is reused) would keep writing
  // values from the old range. Hand it a live ref instead.
  const applyRef = useRef(apply);
  applyRef.current = apply;

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => applyRef.current(e.nativeEvent.locationX),
      onPanResponderMove: (e) => applyRef.current(e.nativeEvent.locationX),
    }),
  ).current;

  const pct = (value - min) / range;
  const centerPct = (center - min) / range;
  const isBipolar = min < 0 && max > 0;
  const display = format ? format(value) : value > 0 ? `+${value}` : `${value}`;

  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    widthRef.current = w;
    setWidth(w);
  };

  return (
    <View style={{ marginBottom: space.l }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
        <Txt variant="caption" color={colors.textDim}>
          {label}
        </Txt>
        <Txt variant="micro" color={Math.abs(value - center) > 0.5 ? colors.yellow : colors.textFaint}>
          {display}
        </Txt>
      </View>
      <View {...responder.panHandlers} onLayout={onLayout} style={styles.sliderHit}>
        <View style={styles.sliderTrack} />
        {isBipolar ? (
          <View
            style={[
              styles.sliderFill,
              {
                left: `${Math.min(pct, centerPct) * 100}%`,
                width: `${Math.abs(pct - centerPct) * 100}%`,
              },
            ]}
          />
        ) : (
          <View style={[styles.sliderFill, { left: 0, width: `${pct * 100}%` }]} />
        )}
        {isBipolar && <View style={[styles.sliderCentre, { left: `${centerPct * 100}%` }]} />}
        <View style={[styles.sliderKnob, { left: Math.max(0, Math.min(width - 14, pct * width - 7)) }]} />
      </View>
    </View>
  );
}

/* --------------------------------------------------------------- segmented */

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: Array<{ id: T; label: string; dot?: boolean }>;
  value: T;
  onChange: (id: T) => void;
}) {
  return (
    <View style={styles.segmented}>
      {options.map((o) => {
        const active = o.id === value;
        return (
          <Pressable
            key={o.id}
            testID={`segment-${o.id}`}
            onPress={() => onChange(o.id)}
            style={[styles.segment, active && styles.segmentActive]}
          >
            <Txt variant="caption" color={active ? colors.text : colors.textDim} style={{ fontFamily: type.family.sansMedium }}>
              {o.label}
            </Txt>
            {o.dot && <View style={styles.dot} />}
          </Pressable>
        );
      })}
    </View>
  );
}

/* ------------------------------------------------------------------- sheet */

export function Sheet({
  visible,
  onClose,
  children,
  title,
}: {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  title?: string;
}) {
  const anim = useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    Animated.timing(anim, { toValue: visible ? 1 : 0, duration: 180, useNativeDriver: true }).start();
  }, [visible, anim]);

  if (!visible) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.55)' }]} onPress={onClose} />
      <Animated.View
        style={[
          styles.sheet,
          {
            transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [220, 0] }) }],
          },
        ]}
      >
        <View style={styles.sheetHandle} />
        {title ? (
          <Txt variant="label" color={colors.textDim} style={{ marginBottom: space.m }}>
            {title}
          </Txt>
        ) : null}
        {children}
      </Animated.View>
    </View>
  );
}

/* ------------------------------------------------------------------ toast */

export function Toast({ message }: { message: string | null }) {
  const anim = useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    Animated.timing(anim, { toValue: message ? 1 : 0, duration: 160, useNativeDriver: true }).start();
  }, [message, anim]);
  if (!message) return null;
  return (
    <Animated.View style={[styles.toast, { opacity: anim }]} pointerEvents="none">
      <Txt variant="caption" color={colors.black}>
        {message}
      </Txt>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: radii.pill,
    backgroundColor: colors.pill,
  },
  pillActive: { backgroundColor: colors.yellow },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 15,
    paddingHorizontal: 22,
    borderRadius: radii.pill,
  },
  sliderHit: { height: 30, justifyContent: 'center' },
  sliderTrack: { height: 2, backgroundColor: colors.line, borderRadius: 2 },
  sliderFill: { position: 'absolute', height: 2, backgroundColor: colors.yellow, borderRadius: 2 },
  sliderCentre: { position: 'absolute', width: 1, height: 8, backgroundColor: colors.textFaint },
  sliderKnob: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: colors.yellow,
    borderWidth: 2,
    borderColor: '#12120F',
  },
  segmented: {
    flexDirection: 'row',
    backgroundColor: colors.pill,
    borderRadius: radii.pill,
    padding: 3,
    alignSelf: 'center',
  },
  segment: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
  },
  segmentActive: { backgroundColor: 'rgba(255,255,255,0.13)' },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.yellow, marginLeft: 5, marginTop: -6 },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#141415',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: space.xl,
    paddingBottom: 34,
    borderTopWidth: 1,
    borderColor: colors.line,
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.line,
    alignSelf: 'center',
    marginBottom: space.l,
  },
  toast: {
    position: 'absolute',
    bottom: 120,
    alignSelf: 'center',
    backgroundColor: colors.yellow,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: radii.pill,
  },
});
