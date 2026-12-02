// Ultra-Fast 120FPS & Display Refresh Rate Optimization Engine for NVIEL
import { useState, useEffect } from 'react';

export interface FpsMetrics {
  fps: number;
  refreshRate: 60 | 90 | 120 | 144 | number;
  isHighRefresh: boolean;
  is120Hz: boolean;
  hardwareTier: 'ultra' | 'high' | 'standard';
}

let cachedRefreshRate: number | null = null;

/**
 * Accurately measures the screen's real refresh rate (60Hz, 90Hz, 120Hz, 144Hz)
 * using high-precision requestAnimationFrame timestamps.
 */
export function measureDeviceRefreshRate(callback?: (rate: number) => void): Promise<number> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || typeof requestAnimationFrame === 'undefined') {
      resolve(60);
      return;
    }

    if (cachedRefreshRate !== null) {
      if (callback) callback(cachedRefreshRate);
      resolve(cachedRefreshRate);
      return;
    }

    let frameTimes: number[] = [];
    let lastTime = performance.now();
    let frameCount = 0;
    const TOTAL_SAMPLES = 40;

    const sampleFrame = (now: number) => {
      const delta = now - lastTime;
      lastTime = now;

      // Ignore the initial startup frame anomaly
      if (frameCount > 2 && delta > 4 && delta < 50) {
        frameTimes.push(delta);
      }

      frameCount++;

      if (frameCount < TOTAL_SAMPLES) {
        requestAnimationFrame(sampleFrame);
      } else {
        // Calculate average delta in milliseconds
        const avgDelta = frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length;
        const calculatedFps = Math.round(1000 / avgDelta);

        // Normalize to standard mobile / monitor refresh tiers
        let detectedRate = 60;
        if (calculatedFps >= 130) {
          detectedRate = 144;
        } else if (calculatedFps >= 105) {
          detectedRate = 120; // 120Hz ProMotion / Fluid Display
        } else if (calculatedFps >= 80) {
          detectedRate = 90; // 90Hz AMOLED
        } else {
          detectedRate = 60; // 60Hz Standard
        }

        cachedRefreshRate = detectedRate;

        // Apply hardware performance class to document root
        if (typeof document !== 'undefined') {
          const root = document.documentElement;
          root.classList.remove('rate-60hz', 'rate-90hz', 'rate-120hz', 'rate-144hz');
          root.classList.add(`rate-${detectedRate}hz`);

          if (detectedRate >= 90) {
            root.classList.add('high-refresh-active');
            root.style.setProperty('--app-target-fps', `${detectedRate}fps`);
          }
        }

        if (callback) callback(detectedRate);
        resolve(detectedRate);
      }
    };

    requestAnimationFrame(sampleFrame);
  });
}

/**
 * Initialize 120fps performance optimizations on page load
 */
export function init120FpsEngine() {
  if (typeof window === 'undefined') return;

  // Passive touch event optimization for high refresh rate touch tracking
  try {
    const passiveOpts = { passive: true, capture: false };
    window.addEventListener('touchstart', () => {}, passiveOpts);
    window.addEventListener('touchmove', () => {}, passiveOpts);
  } catch (e) {
    // Ignore
  }

  // Detect and set up refresh rate
  measureDeviceRefreshRate();
}

/**
 * React Hook for real-time FPS & 120Hz Display state
 */
export function useFpsOptimizer(): FpsMetrics {
  const [metrics, setMetrics] = useState<FpsMetrics>({
    fps: 120,
    refreshRate: cachedRefreshRate || 120,
    isHighRefresh: (cachedRefreshRate || 120) >= 90,
    is120Hz: (cachedRefreshRate || 120) >= 115,
    hardwareTier: (cachedRefreshRate || 120) >= 115 ? 'ultra' : (cachedRefreshRate || 120) >= 85 ? 'high' : 'standard'
  });

  useEffect(() => {
    measureDeviceRefreshRate((rate) => {
      setMetrics({
        fps: rate,
        refreshRate: rate,
        isHighRefresh: rate >= 90,
        is120Hz: rate >= 115,
        hardwareTier: rate >= 115 ? 'ultra' : rate >= 85 ? 'high' : 'standard'
      });
    });
  }, []);

  return metrics;
}
