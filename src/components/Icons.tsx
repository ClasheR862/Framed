import React from 'react';
import Svg, { Circle, Path, Rect, G } from 'react-native-svg';

type IconProps = { size?: number; color?: string; strokeWidth?: number };

const base = (size = 22) => ({ width: size, height: size, viewBox: '0 0 24 24' });

/** the scan mark: a target with a spark */
export function ScanIcon({ size = 22, color = '#F5E400', strokeWidth = 1.6 }: IconProps) {
  return (
    <Svg {...base(size)} fill="none">
      <Circle cx="12" cy="12" r="7.2" stroke={color} strokeWidth={strokeWidth} />
      <Circle cx="12" cy="12" r="1.7" fill={color} />
      <Path d="M12 1.8v3.1M12 19.1v3.1M1.8 12h3.1M19.1 12h3.1" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </Svg>
  );
}

export function FlashIcon({ size = 20, color = '#FFFFFF' }: IconProps) {
  return (
    <Svg {...base(size)} fill="none">
      <Path d="M13 2 5.5 13.5H11L10 22l7.5-11.5H12L13 2Z" stroke={color} strokeWidth={1.5} strokeLinejoin="round" />
    </Svg>
  );
}

export function FlashOffIcon({ size = 20, color = '#FFFFFF' }: IconProps) {
  return (
    <Svg {...base(size)} fill="none">
      <Path d="M13 2 5.5 13.5H11L10 22l7.5-11.5H12L13 2Z" stroke={color} strokeWidth={1.5} strokeLinejoin="round" opacity={0.55} />
      <Path d="M3 3l18 18" stroke={color} strokeWidth={1.5} strokeLinecap="round" />
    </Svg>
  );
}

export function FlipIcon({ size = 20, color = '#FFFFFF' }: IconProps) {
  return (
    <Svg {...base(size)} fill="none">
      <Path d="M4 8a8 8 0 0 1 13.5-3.5L20 7" stroke={color} strokeWidth={1.5} strokeLinecap="round" />
      <Path d="M20 3.5V7h-3.5" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M20 16a8 8 0 0 1-13.5 3.5L4 17" stroke={color} strokeWidth={1.5} strokeLinecap="round" />
      <Path d="M4 20.5V17h3.5" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function GridIcon({ size = 20, color = '#FFFFFF' }: IconProps) {
  return (
    <Svg {...base(size)} fill="none">
      <Rect x="3.5" y="3.5" width="17" height="17" rx="2" stroke={color} strokeWidth={1.4} />
      <Path d="M9.2 3.5v17M14.8 3.5v17M3.5 9.2h17M3.5 14.8h17" stroke={color} strokeWidth={1} opacity={0.8} />
    </Svg>
  );
}

export function DotsIcon({ size = 20, color = '#FFFFFF' }: IconProps) {
  return (
    <Svg {...base(size)} fill="none">
      <Circle cx="5" cy="12" r="1.6" fill={color} />
      <Circle cx="12" cy="12" r="1.6" fill={color} />
      <Circle cx="19" cy="12" r="1.6" fill={color} />
    </Svg>
  );
}

export function ChevronDown({ size = 14, color = '#FFFFFF' }: IconProps) {
  return (
    <Svg {...base(size)} fill="none">
      <Path d="M5 9l7 7 7-7" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function CloseIcon({ size = 20, color = '#FFFFFF' }: IconProps) {
  return (
    <Svg {...base(size)} fill="none">
      <Path d="M5 5l14 14M19 5L5 19" stroke={color} strokeWidth={1.7} strokeLinecap="round" />
    </Svg>
  );
}

export function CheckIcon({ size = 18, color = '#0A0A0A', strokeWidth = 2.2 }: IconProps) {
  return (
    <Svg {...base(size)} fill="none">
      <Path d="M4 12.5l5 5L20 6.5" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function BackIcon({ size = 22, color = '#FFFFFF' }: IconProps) {
  return (
    <Svg {...base(size)} fill="none">
      <Path d="M15 4l-8 8 8 8" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function StackIcon({ size = 20, color = '#FFFFFF' }: IconProps) {
  return (
    <Svg {...base(size)} fill="none">
      <Rect x="3" y="6" width="18" height="14" rx="2.2" stroke={color} strokeWidth={1.4} />
      <Path d="M6.5 6V4.6A1.6 1.6 0 0 1 8.1 3h9.8a1.6 1.6 0 0 1 1.6 1.6V6" stroke={color} strokeWidth={1.2} opacity={0.75} />
    </Svg>
  );
}

export function LooksIcon({ size = 20, color = '#FFFFFF' }: IconProps) {
  return (
    <Svg {...base(size)} fill="none">
      <Circle cx="12" cy="12" r="4.2" stroke={color} strokeWidth={1.5} />
      <Path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.2 5.2l1.7 1.7M17.1 17.1l1.7 1.7M18.8 5.2l-1.7 1.7M6.9 17.1l-1.7 1.7" stroke={color} strokeWidth={1.5} strokeLinecap="round" />
    </Svg>
  );
}

export function SlidersIcon({ size = 20, color = '#FFFFFF' }: IconProps) {
  return (
    <Svg {...base(size)} fill="none">
      <Path d="M4 7h10M18 7h2M4 17h4M12 17h8" stroke={color} strokeWidth={1.5} strokeLinecap="round" />
      <Circle cx="16" cy="7" r="2.2" stroke={color} strokeWidth={1.5} />
      <Circle cx="10" cy="17" r="2.2" stroke={color} strokeWidth={1.5} />
    </Svg>
  );
}

export function EffectsIcon({ size = 20, color = '#FFFFFF' }: IconProps) {
  return (
    <Svg {...base(size)} fill="none">
      <Path d="M4 20V9l5-4 5 4v11" stroke={color} strokeWidth={1.5} strokeLinejoin="round" />
      <Path d="M14 20V13h6v7" stroke={color} strokeWidth={1.5} strokeLinejoin="round" />
      <Circle cx="8" cy="12" r="1.1" fill={color} />
      <Circle cx="17" cy="16" r="1" fill={color} />
    </Svg>
  );
}

export function FrameIcon({ size = 20, color = '#FFFFFF' }: IconProps) {
  return (
    <Svg {...base(size)} fill="none">
      <Rect x="3" y="3" width="18" height="18" rx="2" stroke={color} strokeWidth={1.5} />
      <Rect x="7" y="7" width="10" height="10" rx="1" stroke={color} strokeWidth={1.4} opacity={0.8} />
    </Svg>
  );
}

export function HeartIcon({ size = 18, color = '#FFFFFF', filled = false }: IconProps & { filled?: boolean }) {
  return (
    <Svg {...base(size)} fill="none">
      <Path
        d="M12 20s-7.5-4.6-7.5-9.6A4.4 4.4 0 0 1 12 7.4a4.4 4.4 0 0 1 7.5 3c0 5-7.5 9.6-7.5 9.6Z"
        stroke={color}
        strokeWidth={1.5}
        strokeLinejoin="round"
        fill={filled ? color : 'none'}
      />
    </Svg>
  );
}

export function DownloadIcon({ size = 20, color = '#0A0A0A' }: IconProps) {
  return (
    <Svg {...base(size)} fill="none">
      <Path d="M12 3v11M7.5 10.5 12 15l4.5-4.5" stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M4 17.5V19a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-1.5" stroke={color} strokeWidth={1.7} strokeLinecap="round" />
    </Svg>
  );
}

export function ShareIcon({ size = 20, color = '#FFFFFF' }: IconProps) {
  return (
    <Svg {...base(size)} fill="none">
      <Path d="M12 16V3.5M8 7l4-3.5L16 7" stroke={color} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" stroke={color} strokeWidth={1.6} strokeLinecap="round" />
    </Svg>
  );
}

export function TrashIcon({ size = 18, color = '#FF5A45' }: IconProps) {
  return (
    <Svg {...base(size)} fill="none">
      <Path d="M4 7h16M9.5 7V4.8h5V7M6.5 7l.8 12.2a1.8 1.8 0 0 0 1.8 1.7h5.8a1.8 1.8 0 0 0 1.8-1.7L17.5 7" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function SparkIcon({ size = 14, color = '#F5E400' }: IconProps) {
  return (
    <Svg {...base(size)} fill="none">
      <Path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z" fill={color} />
    </Svg>
  );
}

export function CompareIcon({ size = 20, color = '#FFFFFF' }: IconProps) {
  return (
    <Svg {...base(size)} fill="none">
      <Path d="M12 3v18" stroke={color} strokeWidth={1.4} strokeDasharray="2 3" />
      <Path d="M8 8H4v8h4M16 8h4v8h-4" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export const IconArrow = ({ direction, size = 16, color = '#0A0A0A' }: { direction: 'up' | 'down' | 'left' | 'right'; size?: number; color?: string }) => {
  const rotate = { up: 0, right: 90, down: 180, left: 270 }[direction];
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ transform: [{ rotate: `${rotate}deg` }] }}>
      <G>
        <Path d="M12 19V5M6 11l6-6 6 6" stroke={color} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
      </G>
    </Svg>
  );
};

/** a body silhouette in a frame — the pose library mark */
export function PoseIcon({ size = 20, color = '#FFFFFF', strokeWidth = 1.5 }: IconProps) {
  return (
    <Svg {...base(size)} fill="none">
      <Circle cx="12" cy="6.4" r="2.4" stroke={color} strokeWidth={strokeWidth} />
      <Path d="M12 8.8v5.4M12 14.2l-2.6 5.2M12 14.2l2.6 5.2M8.2 11.2l3.8-1 3.8 1" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function SearchIcon({ size = 16, color = '#FFFFFF', strokeWidth = 1.7 }: IconProps) {
  return (
    <Svg {...base(size)} fill="none">
      <Circle cx="10.6" cy="10.6" r="6.2" stroke={color} strokeWidth={strokeWidth} />
      <Path d="M15.2 15.2 20 20" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </Svg>
  );
}
