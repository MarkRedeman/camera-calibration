import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

const INITIAL_PITCH = -0.55;
const INITIAL_YAW = 0.55;
const PITCH_LIMIT = 1.35;
const ROTATE_STEP = 0.12;

function clampPitch(value: number): number {
  return Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, value));
}

function detectWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2'));
  } catch {
    return false;
  }
}

/** Pointer/keyboard orbit shared by the plate preview and the calibration explainer. */
export function useOrbitView(initialPitch = INITIAL_PITCH, initialYaw = INITIAL_YAW) {
  const [pitch, setPitch] = useState(initialPitch);
  const [yaw, setYaw] = useState(initialYaw);
  const [dragging, setDragging] = useState(false);
  const [webglAvailable] = useState(detectWebGL);
  const dragRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);

  const resetView = () => {
    setPitch(initialPitch);
    setYaw(initialYaw);
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    // Keep clicks on the canvas so Three.js can pick objects after pointerup.
    const surface = event.target instanceof HTMLCanvasElement ? event.target : event.currentTarget;
    surface.setPointerCapture(event.pointerId);
    dragRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    setDragging(true);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    drag.x = event.clientX;
    drag.y = event.clientY;
    setYaw((current) => current + dx * 0.008);
    setPitch((current) => clampPitch(current + dy * 0.008));
  };

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragging(false);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setYaw((current) => current - ROTATE_STEP);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      setYaw((current) => current + ROTATE_STEP);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setPitch((current) => clampPitch(current - ROTATE_STEP));
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      setPitch((current) => clampPitch(current + ROTATE_STEP));
    } else if (event.key === 'Home' || event.key === '0') {
      event.preventDefault();
      resetView();
    }
  };

  return {
    pitch,
    yaw,
    dragging,
    webglAvailable,
    resetView,
    handlePointerDown,
    handlePointerMove,
    endDrag,
    handleKeyDown,
  };
}
