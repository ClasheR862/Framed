import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect, G } from 'react-native-svg';
import { colors } from '../theme/tokens';
import type { Rect as NormRect } from '../vision/types';

/** rule-of-thirds grid */
export function Grid({ width, height, visible }: { width: number; height: number; visible: boolean }) {
  if (!visible || !width) return null;
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
      <G stroke="rgba(255,255,255,0.22)" strokeWidth={0.7}>
        <Line x1={width / 3} y1={0} x2={width / 3} y2={height} />
        <Line x1={(width * 2) / 3} y1={0} x2={(width * 2) / 3} y2={height} />
        <Line x1={0} y1={height / 3} x2={width} y2={height / 3} />
        <Line x1={0} y1={(height * 2) / 3} x2={width} y2={(height * 2) / 3} />
      </G>
    </Svg>
  );
}

export type GuideState = 'idle' | 'guided' | 'ready' | 'drawing';

/**
 * The mark.
 * A rounded rectangle with corner ticks, a dashed datum down the middle and a
 * crosshair — the exact vocabulary of the app we're building for, drawn on the phone.
 */
export function FrameGuide({
  width,
  height,
  frame,
  state,
  showHandles,
}: {
  width: number;
  height: number;
  frame: NormRect | null;
  state: GuideState;
  showHandles?: boolean;
}) {
  if (!frame || !width) return null;
  const x = frame.x * width;
  const y = frame.y * height;
  const w = frame.w * width;
  const h = frame.h * height;
  const stroke = state === 'ready' ? colors.white : colors.yellow;
  const opacity = state === 'idle' ? 0.32 : 1;
  const tick = Math.min(22, Math.max(12, w * 0.16));
  const corner = (cx: number, cy: number, dx: number, dy: number) => (
    <G stroke={stroke} strokeWidth={2.4} strokeLinecap="square">
      <Line x1={cx} y1={cy} x2={cx + dx * tick} y2={cy} />
      <Line x1={cx} y1={cy} x2={cx} y2={cy + dy * tick} />
    </G>
  );

  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={10}
        stroke={stroke}
        strokeWidth={state === 'ready' ? 2 : 1.6}
        strokeOpacity={opacity}
        fill="none"
      />
      <Line
        x1={x + w / 2}
        y1={y + h * 0.08}
        x2={x + w / 2}
        y2={y + h * 0.92}
        stroke={stroke}
        strokeOpacity={opacity * 0.75}
        strokeWidth={1.2}
        strokeDasharray="7 7"
      />
      {[0, 1, 2, 3].map((i) => {
        const cx = i % 2 === 0 ? x : x + w;
        const cy = i < 2 ? y : y + h;
        return (
          <React.Fragment key={i}>
            {corner(cx, cy, i % 2 === 0 ? 1 : -1, i < 2 ? 1 : -1)}
          </React.Fragment>
        );
      })}
      <G stroke={stroke} strokeWidth={1.4} strokeOpacity={opacity * 0.9}>
        <Line x1={x + w / 2 - 8} y1={y + h / 2} x2={x + w / 2 + 8} y2={y + h / 2} />
        <Line x1={x + w / 2} y1={y + h / 2 - 8} x2={x + w / 2} y2={y + h / 2 + 8} />
      </G>
      {showHandles
        ? [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].map(([hx, hy], i) => (
            <Circle key={i} cx={hx} cy={hy} r={7} fill={colors.black} stroke={stroke} strokeWidth={2} />
          ))
        : null}
    </Svg>
  );
}

/** brackets around the tracked subject */
export function SubjectBrackets({
  width,
  height,
  box,
}: {
  width: number;
  height: number;
  box: NormRect | null;
}) {
  if (!box || !width) return null;
  const x = box.x * width;
  const y = box.y * height;
  const w = box.w * width;
  const h = box.h * height;
  const l = Math.min(18, w * 0.3);
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
      <G stroke={colors.white} strokeOpacity={0.5} strokeWidth={1.6} strokeLinecap="round">
        <Path d={`M${x} ${y + l} L${x} ${y} L${x + l} ${y}`} />
        <Path d={`M${x + w - l} ${y} L${x + w} ${y} L${x + w} ${y + l}`} />
        <Path d={`M${x} ${y + h - l} L${x} ${y + h} L${x + l} ${y + h}`} />
        <Path d={`M${x + w - l} ${y + h} L${x + w} ${y + h} L${x + w} ${y + h - l}`} />
      </G>
    </Svg>
  );
}

/** horizon/pitch line: drifts as you tilt, snaps to centre when level */
export function LevelLine({
  width,
  height,
  roll,
  visible,
}: {
  width: number;
  height: number;
  roll: number;
  visible: boolean;
}) {
  if (!visible || !width) return null;
  const level = Math.abs(roll) < 1.2;
  const offset = Math.max(-40, Math.min(40, roll * 3.2));
  const cx = width / 2;
  const cy = height / 2 + offset;
  const len = Math.min(width * 0.42, 190);
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
      <G
        stroke={level ? colors.yellow : 'rgba(255,255,255,0.62)'}
        strokeWidth={level ? 2 : 1.3}
        strokeLinecap="round"
      >
        <Line x1={cx - len / 2} y1={cy} x2={cx - 18} y2={cy} />
        <Line x1={cx + 18} y1={cy} x2={cx + len / 2} y2={cy} />
      </G>
      <Circle cx={cx} cy={cy} r={2.4} fill={level ? colors.yellow : 'rgba(255,255,255,0.7)'} />
    </Svg>
  );
}

/** corner bracket "crop" marks for the chosen aspect ratio */
export function CropMarks({ width, height, insetTop, insetBottom }: { width: number; height: number; insetTop: number; insetBottom: number }) {
  const l = 26;
  const stroke = 'rgba(255,255,255,0.55)';
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
      <G stroke={stroke} strokeWidth={1.4} strokeLinecap="round">
        <Path d={`M0 ${insetTop + l} L0 ${insetTop} L${l} ${insetTop}`} />
        <Path d={`M${width - l} ${insetTop} L${width} ${insetTop} L${width} ${insetTop + l}`} />
        <Path d={`M0 ${height - insetBottom - l} L0 ${height - insetBottom} L${l} ${height - insetBottom}`} />
        <Path d={`M${width - l} ${height - insetBottom} L${width} ${height - insetBottom} L${width} ${height - insetBottom - l}`} />
      </G>
    </Svg>
  );
}

export function ViewerFrame({ children, style }: { children: React.ReactNode; style?: object }) {
  return <View style={[{ flex: 1 }, style]}>{children}</View>;
}
