import { useState, useEffect } from 'react';

export type DeviceScreenCategory =
  | 'compact_mobile' // < 375px (iPhone SE, compact Androids)
  | 'mobile'         // 375px - 640px (Standard smartphones)
  | 'tablet'         // 641px - 1024px (iPads, Android tablets)
  | 'laptop'         // 1025px - 1440px (MacBooks, Laptops)
  | 'desktop'        // 1441px - 1920px (Desktop monitors)
  | 'ultrawide';     // > 1920px (4K / Ultrawide screens)

export interface ScreenFitState {
  width: number;
  height: number;
  dvh: number;
  category: DeviceScreenCategory;
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  isTouch: boolean;
  orientation: 'portrait' | 'landscape';
  textScaleMultiplier: number;
  pixelRatio: number;
}

/**
 * Universal Automatic Screen Detection & Dynamic Typography Engine
 * Automatically detects device viewport, handles orientations, and injects
 * fluid responsive CSS variables to ensure zero clipping across all screen sizes.
 */
export function useScreenFit(): ScreenFitState {
  const getScreenState = (): ScreenFitState => {
    if (typeof window === 'undefined') {
      return {
        width: 1200,
        height: 800,
        dvh: 800,
        category: 'desktop',
        isMobile: false,
        isTablet: false,
        isDesktop: true,
        isTouch: false,
        orientation: 'landscape',
        textScaleMultiplier: 1,
        pixelRatio: 1,
      };
    }

    const width = window.innerWidth || document.documentElement.clientWidth || document.body.clientWidth || 375;
    const height = window.innerHeight || document.documentElement.clientHeight || document.body.clientHeight || 667;
    const dvh = window.visualViewport?.height || height;
    const orientation = width > height ? 'landscape' : 'portrait';
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    const pixelRatio = window.devicePixelRatio || 1;

    let category: DeviceScreenCategory = 'desktop';
    let textScaleMultiplier = 1;

    if (width < 375) {
      category = 'compact_mobile';
      textScaleMultiplier = 0.90; // Scale text down slightly so long Hindi/English words fit effortlessly
    } else if (width <= 640) {
      category = 'mobile';
      textScaleMultiplier = 0.95;
    } else if (width <= 1024) {
      category = 'tablet';
      textScaleMultiplier = 1.0;
    } else if (width <= 1440) {
      category = 'laptop';
      textScaleMultiplier = 1.02;
    } else if (width <= 1920) {
      category = 'desktop';
      textScaleMultiplier = 1.05;
    } else {
      category = 'ultrawide';
      textScaleMultiplier = 1.1;
    }

    return {
      width,
      height,
      dvh,
      category,
      isMobile: width <= 640,
      isTablet: width > 640 && width <= 1024,
      isDesktop: width > 1024,
      isTouch,
      orientation,
      textScaleMultiplier,
      pixelRatio,
    };
  };

  const [screenState, setScreenState] = useState<ScreenFitState>(getScreenState);

  useEffect(() => {
    const updateScreenDimensions = () => {
      const state = getScreenState();
      setScreenState(state);

      // Inject dynamically calculated CSS variables to Document Root
      const root = document.documentElement;
      root.style.setProperty('--app-vw', `${state.width}px`);
      root.style.setProperty('--app-vh', `${state.height}px`);
      root.style.setProperty('--app-dvh', `${state.dvh}px`);
      root.style.setProperty('--app-text-scale', `${state.textScaleMultiplier}`);

      // Apply dynamic utility class to HTML root for granular device styling
      root.classList.remove(
        'device-compact-mobile',
        'device-mobile',
        'device-tablet',
        'device-laptop',
        'device-desktop',
        'device-ultrawide',
        'app-portrait',
        'app-landscape'
      );
      root.classList.add(`device-${state.category}`);
      root.classList.add(`app-${state.orientation}`);
    };

    // Initial mount calculation
    updateScreenDimensions();

    // Event listeners for window resize, orientation changes, and visualViewport resizing (soft keyboards)
    window.addEventListener('resize', updateScreenDimensions, { passive: true });
    window.addEventListener('orientationchange', updateScreenDimensions, { passive: true });

    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', updateScreenDimensions, { passive: true });
    }

    return () => {
      window.removeEventListener('resize', updateScreenDimensions);
      window.removeEventListener('orientationchange', updateScreenDimensions);
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', updateScreenDimensions);
      }
    };
  }, []);

  return screenState;
}
