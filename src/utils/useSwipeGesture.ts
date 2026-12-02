import { useEffect, useRef } from 'react';
import { triggerHaptic } from './deviceNativeFeatures';

interface SwipeGestureOptions {
  onSwipeDown?: () => void;
  onSwipeUp?: () => void;
  onSwipeLeft?: () => void;
  onSwipeRight?: () => void;
  threshold?: number;
  velocityThreshold?: number;
  enableHaptics?: boolean;
}

/**
 * Universal Mobile Gesture & Swipe Hook for iOS, Android, Foldables & Tablets
 * Seamlessly handles swipe-down to dismiss, horizontal swipe gestures, and tactile feedback.
 */
export function useSwipeGesture(options: SwipeGestureOptions) {
  const {
    onSwipeDown,
    onSwipeUp,
    onSwipeLeft,
    onSwipeRight,
    threshold = 50,
    velocityThreshold = 0.3,
    enableHaptics = true
  } = options;

  const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);

  const handleTouchStart = (e: React.TouchEvent | TouchEvent) => {
    if (e.touches.length === 1) {
      touchStartRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
        time: Date.now()
      };
    }
  };

  const handleTouchEnd = (e: React.TouchEvent | TouchEvent) => {
    if (!touchStartRef.current || e.changedTouches.length === 0) return;

    const touchEnd = {
      x: e.changedTouches[0].clientX,
      y: e.changedTouches[0].clientY,
      time: Date.now()
    };

    const deltaX = touchEnd.x - touchStartRef.current.x;
    const deltaY = touchEnd.y - touchStartRef.current.y;
    const deltaTime = Math.max(touchEnd.time - touchStartRef.current.time, 1);

    const absX = Math.abs(deltaX);
    const absY = Math.abs(deltaY);
    const velocityY = absY / deltaTime;
    const velocityX = absX / deltaTime;

    touchStartRef.current = null;

    // Check vertical swipe (e.g. Swipe down to dismiss modal)
    if (absY > absX && (absY > threshold || velocityY > velocityThreshold)) {
      if (deltaY > 0 && onSwipeDown) {
        if (enableHaptics) triggerHaptic('light');
        onSwipeDown();
      } else if (deltaY < 0 && onSwipeUp) {
        if (enableHaptics) triggerHaptic('light');
        onSwipeUp();
      }
      return;
    }

    // Check horizontal swipe (e.g. Next/Prev slide or tab)
    if (absX > absY && (absX > threshold || velocityX > velocityThreshold)) {
      if (deltaX < 0 && onSwipeLeft) {
        if (enableHaptics) triggerHaptic('light');
        onSwipeLeft();
      } else if (deltaX > 0 && onSwipeRight) {
        if (enableHaptics) triggerHaptic('light');
        onSwipeRight();
      }
    }
  };

  return {
    onTouchStart: handleTouchStart,
    onTouchEnd: handleTouchEnd
  };
}
