import { useEffect, useRef } from 'react';
import type { VerifiedUniversityLocation } from '../lib/globeLocations';

type Controller = { focus: (id: string) => void; dispose: () => void };
type Props = {
  locations?: VerifiedUniversityLocation[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  onHover?: (id: string | null) => void;
};
const emptyLocations: VerifiedUniversityLocation[] = [];
const noop = () => {};

export default function OrbitalAtlas({
  locations = emptyLocations,
  selectedId = null,
  onSelect = noop,
  onHover = noop,
}: Props = {}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<Controller | null>(null);
  const callbacks = useRef({ onSelect, onHover, selectedId });

  useEffect(() => {
    callbacks.current = { onSelect, onHover, selectedId };
  }, [onSelect, onHover, selectedId]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    let disposed = false;
    let started = false;
    let idleHandle: number | undefined;
    let timer: number | undefined;
    let loadObserver: IntersectionObserver | undefined;
    let controller: Controller | null = null;

    const fallback = () => {
      root.parentElement?.removeAttribute('data-webgl-ready');
      root.parentElement?.setAttribute('data-webgl-fallback', 'true');
    };
    const start = async () => {
      if (disposed || started) return;
      started = true;
      loadObserver?.disconnect();
      try {
        // Load the scene and Three.js only when the globe nears the viewport.
        const { mountOrbitalAtlasScene } = await import('./OrbitalAtlasScene');
        if (disposed) return;
        controller = mountOrbitalAtlasScene(root, locations, {
          onSelect: (id) => callbacks.current.onSelect(id),
          onHover: (id) => callbacks.current.onHover(id),
        });
        controllerRef.current = controller;
        if (callbacks.current.selectedId) controller.focus(callbacks.current.selectedId);
        root.parentElement?.removeAttribute('data-webgl-fallback');
        root.parentElement?.setAttribute('data-webgl-ready', 'true');
      } catch {
        if (!disposed) fallback();
      }
    };
    const schedule = () => {
      const idleWindow = window as Window & {
        requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
      };
      if (idleWindow.requestIdleCallback) idleHandle = idleWindow.requestIdleCallback(() => void start(), { timeout: 1800 });
      else timer = window.setTimeout(() => void start(), 250);
    };

    if ('IntersectionObserver' in window) {
      loadObserver = new IntersectionObserver((entries) => {
        if (entries[0]?.isIntersecting) schedule();
      }, { rootMargin: '120px' });
      loadObserver.observe(root);
    } else schedule();

    return () => {
      disposed = true;
      loadObserver?.disconnect();
      if (idleHandle !== undefined) {
        const idleWindow = window as Window & { cancelIdleCallback?: (handle: number) => void };
        idleWindow.cancelIdleCallback?.(idleHandle);
      }
      if (timer !== undefined) window.clearTimeout(timer);
      controller?.dispose();
      controllerRef.current = null;
      root.parentElement?.removeAttribute('data-webgl-ready');
    };
  }, [locations]);

  useEffect(() => {
    if (selectedId) controllerRef.current?.focus(selectedId);
  }, [selectedId]);

  return <div className="hero-atlas-scene" ref={rootRef} aria-hidden="true" />;
}
