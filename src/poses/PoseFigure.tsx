import React from 'react';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { colors } from '../theme/tokens';
import { BONES, torsoPath } from './rigs';
import type { Joint, Pose } from './types';

type Props = {
  pose: Pose;
  width: number;
  height: number;
  color?: string;
  /** overlay mode: hollow, translucent, so the scene still reads through it */
  ghost?: boolean;
  /** extra thin lines for the joints, used on the big detail preview */
  showJoints?: boolean;
  opacity?: number;
};

const JOINTS: Joint[] = ['head', 'neck', 'lShoulder', 'rShoulder', 'lElbow', 'rElbow', 'lWrist', 'rWrist', 'lHip', 'rHip', 'lKnee', 'rKnee', 'lAnkle', 'rAnkle'];

/**
 * One pose, drawn from fourteen points. Torso is a filled quad so the figure
 * reads as a body rather than a wireframe; limbs are round-capped strokes.
 * Nothing here is a bitmap, so a card, a sheet and the camera overlay all share
 * exactly the same shape at any size.
 */
export function PoseFigure({ pose, width, height, color = colors.cream, ghost = false, showJoints = false, opacity = 1 }: Props) {
  const j = pose.rig.joints;
  const px = (k: Joint) => j[k][0] * width;
  const py = (k: Joint) => j[k][1] * height;
  const stroke = Math.max(2, width * (ghost ? 0.045 : 0.07));
  const headR = Math.max(3, pose.rig.headR * width);
  const fillOpacity = ghost ? 0.16 : 0.92;

  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} opacity={opacity}>
      <Path d={torsoPath(j, width, height)} fill={color} fillOpacity={fillOpacity} stroke={color} strokeWidth={ghost ? 1 : 1.4} strokeLinejoin="round" />
      {BONES.map(([a, b]) => {
        if (a === 'lShoulder' && b === 'lHip') return null;
        if (a === 'rShoulder' && b === 'rHip') return null;
        return (
          <Line
            key={`${a}-${b}`}
            x1={px(a)}
            y1={py(a)}
            x2={px(b)}
            y2={py(b)}
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            opacity={a === 'neck' || b === 'neck' ? 1 : 0.96}
          />
        );
      })}
      <Circle cx={px('head')} cy={py('head')} r={headR} fill={ghost ? 'none' : color} fillOpacity={ghost ? 0 : 1} stroke={color} strokeWidth={ghost ? 2 : 1.4} />
      {showJoints
        ? JOINTS.map((k) => <Circle key={k} cx={px(k)} cy={py(k)} r={2} fill={colors.yellow} />)
        : null}
    </Svg>
  );
}

/** a tiny version for chips and rows */
export function PoseGlyph({ pose, size = 34, color = colors.cream }: { pose: Pose; size?: number; color?: string }) {
  return <PoseFigure pose={pose} width={size * 0.75} height={size} color={color} />;
}
