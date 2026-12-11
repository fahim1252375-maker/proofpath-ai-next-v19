import { useEffect, useRef } from 'react';

export default function OrbitalAtlas() {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    let disposed = false;
    let started = false;
    let frame = 0;
    let loadObserver: IntersectionObserver | undefined;
    let visibilityObserver: IntersectionObserver | undefined;
    let resizeObserver: ResizeObserver | undefined;
    let idleHandle: number | undefined;
    let fallbackTimer: number | undefined;
    let cleanupScene = () => {};

    const showFallback = () => {
      root.parentElement?.removeAttribute('data-webgl-ready');
      root.parentElement?.setAttribute('data-webgl-fallback', 'true');
    };

    const start = async () => {
      if (disposed || started) return;
      started = true;
      loadObserver?.disconnect();

      try {
        // Keep Three.js out of the initial route bundle and load it only when
        // the illustration approaches the viewport and the browser is idle.
        const three = await import('three');
        if (disposed) return;

        const {
          AmbientLight, BackSide, BufferGeometry, DirectionalLight, Group,
          Line, LineBasicMaterial, Mesh, MeshBasicMaterial, MeshPhongMaterial,
          PerspectiveCamera, PointLight, QuadraticBezierCurve3, Scene,
          SphereGeometry, SRGBColorSpace, TorusGeometry, TubeGeometry,
          Vector3, WebGLRenderer,
        } = three;
        const pointOnGlobe = (latitude: number, longitude: number, radius: number) => {
          const phi = (90 - latitude) * Math.PI / 180;
          const theta = (longitude + 180) * Math.PI / 180;
          return new Vector3(
            -radius * Math.sin(phi) * Math.cos(theta),
            radius * Math.cos(phi),
            radius * Math.sin(phi) * Math.sin(theta),
          );
        };

        const width = Math.max(1, root.clientWidth);
        const height = Math.max(1, root.clientHeight);
        const scene = new Scene();
        const camera = new PerspectiveCamera(34, width / height, 0.1, 40);
        camera.position.set(0, 0, 8.25);
        const renderer = new WebGLRenderer({
          alpha: true,
          antialias: window.devicePixelRatio < 2,
          powerPreference: 'low-power',
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
        renderer.setSize(width, height);
        renderer.setClearColor(0x000000, 0);
        renderer.outputColorSpace = SRGBColorSpace;
        renderer.domElement.className = 'atlas-webgl-canvas';
        renderer.domElement.setAttribute('aria-hidden', 'true');
        root.appendChild(renderer.domElement);

        scene.add(new AmbientLight(0xc4e2be, 1.65));
        const key = new DirectionalLight(0xd7ffad, 2.8);
        key.position.set(-4, 5, 6);
        scene.add(key);
        const blueFill = new PointLight(0x718bff, 4, 20);
        blueFill.position.set(4, -1, 3);
        scene.add(blueFill);

        const atlas = new Group();
        scene.add(atlas);
        atlas.add(new Mesh(
          new SphereGeometry(2.05, 72, 56),
          new MeshPhongMaterial({ color: 0x173222, specular: 0x344b3d, shininess: 8 }),
        ));
        atlas.add(new Mesh(
          new SphereGeometry(2.105, 64, 48),
          new MeshBasicMaterial({ color: 0xb8ff65, transparent: true, opacity: 0.055, side: BackSide, depthWrite: false }),
        ));

        const gridMaterial = new LineBasicMaterial({ color: 0xb8ff65, transparent: true, opacity: 0.16, depthWrite: false });
        for (let latitude = -75; latitude <= 75; latitude += 15) {
          const points: InstanceType<typeof Vector3>[] = [];
          for (let longitude = 0; longitude <= 360; longitude += 3) points.push(pointOnGlobe(latitude, longitude, 2.058));
          atlas.add(new Line(new BufferGeometry().setFromPoints(points), gridMaterial));
        }
        for (let longitude = 0; longitude < 180; longitude += 15) {
          const points: InstanceType<typeof Vector3>[] = [];
          for (let latitude = -90; latitude <= 90; latitude += 3) points.push(pointOnGlobe(latitude, longitude, 2.058));
          atlas.add(new Line(new BufferGeometry().setFromPoints(points), gridMaterial));
        }

        const places = [[-18, -132], [35, -94], [54, -2], [40, 15], [22, 82], [-24, 135], [8, 38]] as const;
        const nodeGeometry = new SphereGeometry(0.045, 12, 10);
        const limeNode = new MeshBasicMaterial({ color: 0xb8ff65 });
        const blueNode = new MeshBasicMaterial({ color: 0x91a2ff });
        places.forEach(([latitude, longitude], index) => {
          const node = new Mesh(nodeGeometry, index % 3 === 0 ? blueNode : limeNode);
          node.position.copy(pointOnGlobe(latitude, longitude, 2.09));
          atlas.add(node);
        });

        const routeMaterial = new MeshBasicMaterial({ color: 0xb8ff65, transparent: true, opacity: 0.58 });
        const routeBlue = new MeshBasicMaterial({ color: 0x718bff, transparent: true, opacity: 0.55 });
        const routes = [[0, 3, routeMaterial], [2, 4, routeBlue], [1, 5, routeMaterial], [6, 2, routeBlue]] as const;
        routes.forEach(([from, to, material]) => {
          const a = pointOnGlobe(places[from][0], places[from][1], 2.07);
          const b = pointOnGlobe(places[to][0], places[to][1], 2.07);
          const control = a.clone().add(b).normalize().multiplyScalar(2.72);
          atlas.add(new Mesh(new TubeGeometry(new QuadraticBezierCurve3(a, control, b), 48, 0.008, 5, false), material));
        });

        const orbitA = new Mesh(new TorusGeometry(2.58, 0.006, 5, 180), new MeshBasicMaterial({ color: 0xb8ff65, transparent: true, opacity: 0.27 }));
        orbitA.rotation.set(0.78, 0.18, -0.32);
        atlas.add(orbitA);
        const orbitB = new Mesh(new TorusGeometry(2.78, 0.005, 5, 180), new MeshBasicMaterial({ color: 0x718bff, transparent: true, opacity: 0.23 }));
        orbitB.rotation.set(1.14, -0.4, 0.43);
        atlas.add(orbitB);

        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        let visible = true;
        let dragging = false;
        let lastX = 0;
        let lastY = 0;
        let dirty = true;
        const onDown = (event: PointerEvent) => {
          dragging = true;
          lastX = event.clientX;
          lastY = event.clientY;
          renderer.domElement.setPointerCapture(event.pointerId);
        };
        const onMove = (event: PointerEvent) => {
          if (!dragging) return;
          atlas.rotation.y += (event.clientX - lastX) * 0.006;
          atlas.rotation.x = Math.max(-0.75, Math.min(0.75, atlas.rotation.x + (event.clientY - lastY) * 0.004));
          lastX = event.clientX;
          lastY = event.clientY;
          dirty = true;
        };
        const onUp = () => { dragging = false; };
        renderer.domElement.addEventListener('pointerdown', onDown);
        renderer.domElement.addEventListener('pointermove', onMove);
        renderer.domElement.addEventListener('pointerup', onUp);
        renderer.domElement.addEventListener('pointercancel', onUp);

        resizeObserver = new ResizeObserver(() => {
          if (!root.clientWidth || !root.clientHeight) return;
          renderer.setSize(root.clientWidth, root.clientHeight, false);
          camera.aspect = root.clientWidth / root.clientHeight;
          camera.updateProjectionMatrix();
          dirty = true;
        });
        resizeObserver.observe(root);
        const draw = () => {
          if (disposed || !visible) { frame = 0; return; }
          frame = requestAnimationFrame(draw);
          if (!reducedMotion && !dragging) {
            atlas.rotation.y += 0.00045;
            orbitA.rotation.z += 0.00012;
            orbitB.rotation.z -= 0.0001;
            dirty = true;
          }
          if (dirty) {
            renderer.render(scene, camera);
            dirty = false;
          }
        };
        const scheduleDraw = (isVisible: boolean) => {
          visible = isVisible;
          if (!visible && frame) {
            cancelAnimationFrame(frame);
            frame = 0;
          } else if (visible && !frame) {
            frame = requestAnimationFrame(draw);
          }
        };
        visibilityObserver = new IntersectionObserver(entries => scheduleDraw(entries[0]?.isIntersecting ?? true));
        visibilityObserver.observe(root);
        renderer.render(scene, camera);
        dirty = false;
        root.parentElement?.removeAttribute('data-webgl-fallback');
        root.parentElement?.setAttribute('data-webgl-ready', 'true');

        const geometries = new Set<object>();
        const materials = new Set<object>();
        scene.traverse(object => {
          const renderable = object as typeof object & { geometry?: { dispose: () => void }; material?: { dispose: () => void } | Array<{ dispose: () => void }> };
          if (renderable.geometry) geometries.add(renderable.geometry);
          if (Array.isArray(renderable.material)) renderable.material.forEach(material => materials.add(material));
          else if (renderable.material) materials.add(renderable.material);
        });
        cleanupScene = () => {
          renderer.domElement.removeEventListener('pointerdown', onDown);
          renderer.domElement.removeEventListener('pointermove', onMove);
          renderer.domElement.removeEventListener('pointerup', onUp);
          renderer.domElement.removeEventListener('pointercancel', onUp);
          geometries.forEach(geometry => (geometry as { dispose: () => void }).dispose());
          materials.forEach(material => (material as { dispose: () => void }).dispose());
          renderer.dispose();
          renderer.domElement.remove();
          root.parentElement?.removeAttribute('data-webgl-ready');
        };
      } catch {
        if (!disposed) showFallback();
      }
    };

    const scheduleStart = () => {
      const idleWindow = window as Window & {
        requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
      };
      if (idleWindow.requestIdleCallback) idleHandle = idleWindow.requestIdleCallback(() => { void start(); }, { timeout: 1800 });
      else fallbackTimer = window.setTimeout(() => { void start(); }, 250);
    };

    if ('IntersectionObserver' in window) {
      loadObserver = new IntersectionObserver(entries => {
        if (entries[0]?.isIntersecting) {
          loadObserver?.disconnect();
          scheduleStart();
        }
      }, { rootMargin: '120px' });
      loadObserver.observe(root);
    } else {
      scheduleStart();
    }

    return () => {
      disposed = true;
      loadObserver?.disconnect();
      visibilityObserver?.disconnect();
      resizeObserver?.disconnect();
      if (idleHandle !== undefined) {
        const idleWindow = window as Window & { cancelIdleCallback?: (handle: number) => void };
        idleWindow.cancelIdleCallback?.(idleHandle);
      }
      if (fallbackTimer !== undefined) window.clearTimeout(fallbackTimer);
      if (frame) cancelAnimationFrame(frame);
      cleanupScene();
      root.parentElement?.removeAttribute('data-webgl-ready');
    };
  }, []);

  return <div className="hero-atlas-scene" ref={rootRef} role="img" aria-label="Interactive orbital globe illustration. Locations are conceptual and do not represent live university records." />;
}
