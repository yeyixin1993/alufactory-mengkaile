import React, { useEffect, useMemo, useState } from 'react';
import type { LightCustomConfig } from '../utils/lightCustomPresets';

/**
 * Renders a light-custom preset to a PNG once, using the exact designer scene
 * builders (materializeLightCustomScene + buildLightCustomPreviewGroup), and shows
 * it as an image. This keeps the homepage preset cards accurate to the current 3D
 * product (no stale/mismatched JPGs) without holding six live WebGL canvases:
 * each thumbnail is rendered off-screen serially, cached, and reused.
 *
 * Falls back to the supplied static image while rendering, or if WebGL is
 * unavailable. The output PNG has a transparent background so the card's CSS
 * studio gradient shows through.
 */

const thumbCache = new Map<string, string>();
let depsPromise: Promise<{ T: any; designer: any }> | null = null;
// Serialize renders so only one off-screen WebGL context exists at a time.
let renderQueue: Promise<unknown> = Promise.resolve();

const loadDeps = () => {
  if (!depsPromise) {
    depsPromise = Promise.all([import('three'), import('./DIYDesigner')]).then(([T, designer]) => ({ T, designer }));
  }
  return depsPromise;
};

const configSignature = (c: LightCustomConfig) =>
  [
    c.presetId, c.widthMm, c.heightMm, c.depthMm, c.columns, c.layers,
    c.profileColorId, c.marineBoardColorId, c.frameOption, c.edgeOption, c.baseOption, c.withDoors,
    c.sidePanels?.left, c.sidePanels?.right, c.sidePanels?.back, c.sidePanels?.returnEnd,
    c.cornerSide, c.returnSpanMm, c.returnColumns, c.sidePanelType, c.sidePanelPegboard, c.backPanelOverlay,
  ].join('|');

const renderConfigToPng = async (
  config: LightCustomConfig,
  catalog: unknown,
  width: number,
  height: number,
): Promise<string | null> => {
  const { T, designer } = await loadDeps();
  const { items } = designer.materializeLightCustomScene(config, catalog);
  if (!items || !items.length) return null;

  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height, false);

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(35, width / height, 0.01, 5000);
  scene.add(new T.HemisphereLight(0xffffff, 0x8a9a90, 1.7));
  const key = new T.DirectionalLight(0xffffff, 1.4);
  key.position.set(6, 10, 8);
  scene.add(key);
  const fill = new T.DirectionalLight(0xffffff, 0.5);
  fill.position.set(-8, 6, -6);
  scene.add(fill);

  const group = designer.buildLightCustomPreviewGroup(items);
  scene.add(group);

  const bounds = new T.Box3().setFromObject(group);
  if (bounds.isEmpty()) {
    renderer.dispose();
    return null;
  }
  const center = bounds.getCenter(new T.Vector3());
  const size = bounds.getSize(new T.Vector3());
  const radius = (Math.max(size.x, size.y, size.z) || 1) / 2;
  const vFov = T.MathUtils.degToRad(camera.fov);
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * (width / height));
  const distance = Math.max(radius / Math.tan(vFov / 2), radius / Math.tan(hFov / 2)) * 1.15;
  const dir = new T.Vector3(0.5, 0.32, 1).normalize();
  camera.position.copy(center).addScaledVector(dir, distance);
  camera.lookAt(center);

  renderer.render(scene, camera);
  let url: string | null = null;
  try {
    url = renderer.domElement.toDataURL('image/png');
  } catch {
    url = null;
  }

  group.traverse((child: any) => {
    child.geometry?.dispose?.();
    if (child.material) {
      (Array.isArray(child.material) ? child.material : [child.material]).forEach((m: any) => m.dispose?.());
    }
  });
  renderer.dispose();
  renderer.domElement.remove?.();
  return url;
};

interface PresetRenderThumbProps {
  config: LightCustomConfig;
  catalog?: unknown;
  fallbackSrc?: string;
  alt?: string;
  className?: string;
}

const PresetRenderThumb: React.FC<PresetRenderThumbProps> = ({ config, catalog, fallbackSrc, alt, className }) => {
  const signature = useMemo(() => configSignature(config), [config]);
  const [src, setSrc] = useState<string>(() => thumbCache.get(signature) || fallbackSrc || '');

  useEffect(() => {
    const cached = thumbCache.get(signature);
    if (cached) {
      setSrc(cached);
      return;
    }
    let active = true;
    renderQueue = renderQueue
      .then(async () => {
        if (!active || thumbCache.has(signature)) return;
        const url = await renderConfigToPng(config, catalog, 640, 520);
        if (!active || !url) return;
        thumbCache.set(signature, url);
        setSrc(url);
      })
      .catch(() => {
        /* keep the static fallback on any WebGL failure */
      });
    return () => {
      active = false;
    };
    // config/catalog are stable per preset; re-render only when the signature changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  return <img src={src} alt={alt} loading="lazy" decoding="async" className={className} />;
};

export default PresetRenderThumb;
