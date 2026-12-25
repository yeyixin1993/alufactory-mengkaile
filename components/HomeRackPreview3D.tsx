import React, { useEffect, useRef } from 'react';
import type { LightCustomConfig } from '../utils/lightCustomPresets';

/**
 * A small, read-only 3D preview of a light-custom piece, rendered with the exact
 * DIYDesigner scene builders (`materializeLightCustomScene` +
 * `buildLightCustomPreviewGroup`). Used on the homepage "调一个架子" trial card so
 * the preview is the real product render and reacts live to the width/height/
 * colour sliders — no more mismatch between a static image and the sliders.
 *
 * Three.js and the designer engine are loaded lazily (same pattern as
 * AIProfile3D) so this never bloats the initial homepage bundle.
 */
interface HomeRackPreview3DProps {
  config: LightCustomConfig;
  catalog?: unknown;
  className?: string;
}

const HomeRackPreview3D: React.FC<HomeRackPreview3DProps> = ({ config, catalog, className }) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<{ markDirty: () => void } | null>(null);
  const configRef = useRef(config);
  const catalogRef = useRef(catalog);
  configRef.current = config;
  catalogRef.current = catalog;

  // Mark the model dirty whenever the config changes; the render loop rebuilds
  // at most once per animation frame, so dragging a slider stays smooth.
  useEffect(() => {
    engineRef.current?.markDirty();
  }, [config, catalog]);

  useEffect(() => {
    let disposed = false;
    let cleanup = () => {};

    Promise.all([
      import('three'),
      import('three/addons/controls/OrbitControls.js'),
      import('./DIYDesigner'),
    ])
      .then(([T, { OrbitControls }, designer]) => {
        if (disposed || !hostRef.current) return;
        const element = hostRef.current;

        const scene = new T.Scene();
        scene.background = new T.Color('#F7F8F5');
        const camera = new T.PerspectiveCamera(38, 1, 0.01, 4000);
        const renderer = new T.WebGLRenderer({ antialias: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        renderer.domElement.style.display = 'block';
        element.appendChild(renderer.domElement);

        const controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.enablePan = false;
        controls.rotateSpeed = 0.85;

        scene.add(new T.HemisphereLight(0xffffff, 0x8a9a90, 1.7));
        const key = new T.DirectionalLight(0xffffff, 1.5);
        key.position.set(6, 10, 8);
        scene.add(key);
        const fill = new T.DirectionalLight(0xffffff, 0.5);
        fill.position.set(-8, 6, -6);
        scene.add(fill);

        const model = new T.Group();
        scene.add(model);

        const disposeObject = (object: any) =>
          object.traverse((child: any) => {
            child.geometry?.dispose?.();
            if (child.material) {
              (Array.isArray(child.material) ? child.material : [child.material]).forEach((m: any) => m.dispose?.());
            }
          });

        const lastCenter = new T.Vector3();
        let firstFit = true;

        const refit = (object: any) => {
          const bounds = new T.Box3().setFromObject(object);
          if (bounds.isEmpty()) return;
          const center = bounds.getCenter(new T.Vector3());
          const size = bounds.getSize(new T.Vector3());
          const radius = (Math.max(size.x, size.y, size.z) || 1) / 2;
          const vFov = T.MathUtils.degToRad(camera.fov);
          const hFov = 2 * Math.atan(Math.tan(vFov / 2) * (camera.aspect || 1));
          const distance = Math.max(radius / Math.tan(vFov / 2), radius / Math.tan(hFov / 2)) * 1.12;
          let dir: any;
          if (firstFit) {
            dir = new T.Vector3(0.55, 0.4, 1).normalize();
          } else {
            dir = camera.position.clone().sub(lastCenter);
            if (dir.lengthSq() < 1e-6) dir = new T.Vector3(0.55, 0.4, 1);
            dir.normalize();
          }
          controls.target.copy(center);
          camera.position.copy(center).addScaledVector(dir, distance);
          camera.near = Math.max(0.01, distance / 1000);
          camera.far = distance * 100;
          camera.updateProjectionMatrix();
          controls.minDistance = distance * 0.3;
          controls.maxDistance = distance * 6;
          controls.update();
          lastCenter.copy(center);
          firstFit = false;
        };

        const rebuild = () => {
          model.children.slice().forEach((child: any) => {
            model.remove(child);
            disposeObject(child);
          });
          const { items } = designer.materializeLightCustomScene(configRef.current, catalogRef.current as any);
          const group = designer.buildLightCustomPreviewGroup(items);
          model.add(group);
          refit(group);
        };

        let dirty = false;
        engineRef.current = { markDirty: () => { dirty = true; } };

        const resize = () => {
          const w = Math.max(1, element.clientWidth);
          const h = Math.max(1, element.clientHeight);
          renderer.setSize(w, h);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
        };
        resize();
        rebuild();
        const observer = new ResizeObserver(resize);
        observer.observe(element);

        let frame = 0;
        const draw = () => {
          if (dirty) {
            dirty = false;
            rebuild();
          }
          controls.update();
          renderer.render(scene, camera);
          frame = requestAnimationFrame(draw);
        };
        draw();

        cleanup = () => {
          cancelAnimationFrame(frame);
          observer.disconnect();
          controls.dispose();
          disposeObject(model);
          renderer.dispose();
          renderer.domElement.remove();
          engineRef.current = null;
        };
      })
      .catch((err) => {
        console.error('[HomeRackPreview3D] 3D preview failed to initialise', err);
      });

    return () => {
      disposed = true;
      cleanup();
    };
  }, []);

  return (
    <div
      ref={hostRef}
      className={className}
      style={{ touchAction: 'none', cursor: 'grab', width: '100%', height: '100%' }}
      aria-label="轻定制三维预览 / 3D preview"
    />
  );
};

export default HomeRackPreview3D;
