import { useEffect, useRef, useState } from 'react';
import { Accelerometer } from 'expo-sensors';

/**
 * Roll angle from the accelerometer, in degrees, 0 = level.
 * Used for the horizon guide and the "Level it" guidance state.
 */
export function useLevel(enabled = true) {
  const [roll, setRoll] = useState(0);
  const [available, setAvailable] = useState(false);
  const smooth = useRef(0);

  useEffect(() => {
    if (!enabled) return;
    let mounted = true;
    let sub: { remove: () => void } | null = null;
    try {
      Accelerometer.setUpdateInterval(80);
      sub = Accelerometer.addListener(({ x, y }) => {
        if (!mounted) return;
        // device upright: gravity ≈ (0,-1,0); tilting right pushes gravity into +x
        const raw = (Math.atan2(x, -y) * 180) / Math.PI;
        smooth.current = smooth.current * 0.72 + raw * 0.28;
        setRoll(smooth.current);
        setAvailable(true);
      });
    } catch {
      setAvailable(false);
    }
    return () => {
      mounted = false;
      sub?.remove();
    };
  }, [enabled]);

  return { roll, available };
}
