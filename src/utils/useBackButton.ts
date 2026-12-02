import { useEffect, useRef } from 'react';

// Global stack to track all currently open modals/drawers/views
interface ModalStackEntry {
  id: string;
  close: () => void;
}

const modalStack: ModalStackEntry[] = [];
let isPopStateInitialized = false;
let isPopStateHandling = false;
let suppressNextPopState = false;

function setupGlobalPopState() {
  if (isPopStateInitialized || typeof window === 'undefined') return;
  isPopStateInitialized = true;

  window.addEventListener('popstate', () => {
    if (suppressNextPopState) {
      suppressNextPopState = false;
      return;
    }

    if (modalStack.length > 0) {
      isPopStateHandling = true;
      // Close ONLY the topmost active modal on back press
      const topModal = modalStack.pop();
      if (topModal) {
        topModal.close();
      }
      // Reset flag after frame
      setTimeout(() => {
        isPopStateHandling = false;
      }, 50);
    }
  });
}

/**
 * Universal Back Button & Swipe Back Hook for Android, iOS, and Desktop Web Browsers.
 * 
 * Automatically intercepts back button gestures/clicks when a modal, drawer, or sub-view
 * is open and closes it smoothly instead of navigating away or exiting the application.
 *
 * @param isOpen Boolean indicating if the modal or view is currently open
 * @param onClose Callback function to close the modal or view
 * @param modalName Descriptive identifier for debugging
 */
export function useBackButton(
  isOpen: boolean,
  onClose: () => void,
  modalName: string = 'nviel-modal'
) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    setupGlobalPopState();

    if (!isOpen) return;

    // Avoid duplicate history pushes if modal with the same modalName is already registered
    const existingIndex = modalStack.findIndex((item) => item.id.startsWith(modalName));
    if (existingIndex !== -1) {
      modalStack[existingIndex].close = () => onCloseRef.current();
      return () => {
        const idx = modalStack.findIndex((item) => item.id.startsWith(modalName));
        if (idx !== -1) {
          modalStack.splice(idx, 1);
        }
      };
    }

    // Generate unique history entry ID
    const uniqueModalId = `${modalName}-${Date.now()}-${Math.floor(Math.random() * 10000)}`;

    // Push entry to browser history stack
    window.history.pushState({ nvielModalId: uniqueModalId, name: modalName }, '');

    const entry: ModalStackEntry = {
      id: uniqueModalId,
      close: () => {
        onCloseRef.current();
      },
    };

    modalStack.push(entry);

    return () => {
      // Remove from stack on unmount / close
      const index = modalStack.findIndex((item) => item.id === uniqueModalId);
      if (index !== -1) {
        modalStack.splice(index, 1);
      }

      // If closed via UI click ('X' / 'Close') rather than browser popstate gesture
      if (!isPopStateHandling && window.history.state?.nvielModalId === uniqueModalId) {
        suppressNextPopState = true;
        try {
          window.history.back();
        } catch {}
      }
    };
  }, [isOpen, modalName]);
}

/**
 * Check if any modal is currently active in the modal stack.
 */
export function isModalActive(): boolean {
  return modalStack.length > 0;
}
