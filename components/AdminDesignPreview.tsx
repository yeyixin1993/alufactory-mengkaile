import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, RotateCcw } from 'lucide-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { INITIAL_PRODUCTS, PROFILE_VARIANTS } from '../constants';
import type { CartItem, ProductType } from '../types';
import { groupCartItems, type CartGroup } from '../utils/cartProjects';
import { factoryDesignFromItems, factoryDesigns, projectFactoryDesign } from '../utils/factoryDesign';
import { inspectDesignerImportItems } from '../utils/designerImportPreflight';
import type { ImportedSourceMesh } from '../utils/importedSourceMesh';
import { buildLightCustomPreviewGroup, restoreCartDesign, type DIYSceneItem } from './DIYDesigner';

interface OrderLine {
  product_id: string;
  product_type: string;
  product_name: string;
  quantity: number;
  config?: CartItem['config'];
}

type PreviewGroup = CartGroup | { items: DIYSceneItem[]; lookFromLeft: boolean };
interface FulfillmentPreview {
  designs: {
    items: (DIYSceneItem & { meshIndex?: number; meshSource?: ImportedSourceMesh['source'] })[];
    meshes: Omit<ImportedSourceMesh, 'source'>[];
    lookFromLeft: boolean;
  }[];
  parts: { type: string; shape: CartItem['config'] }[];
}

// Staff receive geometry only. Neither an order JSON nor an editable
// snapshot is needed to render these parts with the designer's own viewer.
export function fulfillmentPreviewGroups({ designs, parts }: FulfillmentPreview): PreviewGroup[] {
  const groups: PreviewGroup[] = designs.map(({ items, meshes, lookFromLeft }) => ({
    lookFromLeft,
    items: items.map(({ meshIndex, meshSource, ...item }) => meshIndex !== undefined && meshSource
      ? { ...item, sourceMesh: { ...meshes[meshIndex], source: meshSource } }
      : item),
  }));
  const flat = parts.map(({ type, shape }) => ({
    product_id: type, product_name: type, product_type: type, config: shape, quantity: 1,
  }));
  return groups.concat(orderPreviewGroups(flat));
}

// Keep only the manufacturing rows in memory. Never open the editor, restore
// the admin's local draft, or pass the order JSON through a URL or storage.
export function orderPreviewGroups(lines: OrderLine[]) {
  const rows = lines.map((line, index): CartItem => {
    const id = line.product_id;
    const name = line.product_name || id;
    const type = INITIAL_PRODUCTS.find(product => product.id === id)?.type || String(line.product_type).toUpperCase() as ProductType;
    const config = { ...line.config };
    if (type === 'PROFILE' && !config.variantId && PROFILE_VARIANTS.some(variant => variant.id === id)) {
      config.variantId = id;
    }
    return {
      id: String(index), quantity: line.quantity, config, totalPrice: 0,
      product: { id, type, name: { cn: name, en: name, jp: name }, description: { cn: '', en: '', jp: '' }, imageUrl: '', basePrice: 0 },
    };
  });
  return groupCartItems(rows, true).sort((a, b) => Number(b.project) - Number(a.project));
}

export function restoreOrderPreview(group: PreviewGroup) {
  if ('items' in group) {
    if (!inspectDesignerImportItems(group.items).valid) throw new Error('Invalid preview geometry');
    return { ...group, note: '仅预览原设计外形。分批购买的范围和数量请以本单明细为准。' };
  }
  // Every project row normally repeats the same snapshot. Restore it once,
  // without also laying out any older snapshot-less rows from that project.
  const saved = group.rows.find(row => row.config.designerSnapshot);
  if (saved) {
    try {
      const { items, finishedFurniture } = restoreCartDesign([saved], { preview: true });
      const params = finishedFurniture?.parameters;
      return {
        items: items.filter(item => !item.hiddenInScene && !item.importedBomOnly && item.sourceMesh?.source?.visible !== false),
        lookFromLeft: params?.layout === 'corner' && params.returnSide === 'right',
        note: '展示下单时保存的完整设计。分批购买的范围和数量请以本单明细为准。',
      };
    } catch {
      // An unreadable historical snapshot still has its ordered parts.
    }
  }
  const flatRows = group.rows.map(row => ({ ...row, config: { ...row.config, designerSnapshot: undefined } }));
  const { items } = restoreCartDesign(flatRows);
  return {
    items: items.filter(item => !item.catalogPreviewOnly),
    lookFromLeft: false,
    note: (saved ? '设计快照损坏。' : '') + '按明细平铺可预览的型材和板件，每项展示一件，不表示装配位置。',
  };
}

export function StaticDesignPreview({ group }: { group: PreviewGroup }) {
  const design = 'items' in group ? factoryDesignFromItems(group.items, group.lookFromLeft) : factoryDesigns(group.rows)[0];
  if (!design) return <p role="alert" className="p-6 text-center">无法显示 3D 预览，请检查订单数据和浏览器 WebGL 支持。</p>;
  const { faces, viewBox, strokeWidth } = projectFactoryDesign(design);
  return (
    <figure className="absolute inset-0 flex flex-col gap-4 p-6">
      <figcaption role="status" className="text-center text-sm text-slate-600">
        互动预览暂不可用，已显示原设计静态示意图。采购范围和数量以本单明细为准。
      </figcaption>
      <svg viewBox={viewBox} className="min-h-0 w-full flex-1" role="img" aria-label="原设计静态示意图"
        stroke="#374151" strokeWidth={strokeWidth} strokeLinejoin="round" strokeOpacity="0.8">
        {faces.map(({ points, fill }, index) => <polygon key={index} points={points} fill={fill} />)}
      </svg>
    </figure>
  );
}

function ProjectView({ group }: { group: PreviewGroup }) {
  const host = useRef<HTMLDivElement>(null);
  const reset = useRef<() => void>(null);
  const [note, setNote] = useState('');
  const [state, setState] = useState<'loading' | 'ready' | 'empty' | 'fallback'>('loading');

  useEffect(() => {
    const element = host.current!;
    const scene = new THREE.Scene();
    let renderer: THREE.WebGLRenderer | undefined;
    let orbit: OrbitControls | undefined;
    let observer: ResizeObserver | undefined;

    const frame = requestAnimationFrame(() => {
      try {
        const restored = restoreOrderPreview(group);
        if (!restored.items.length) {
          setState('empty');
          return;
        }
        const model = buildLightCustomPreviewGroup(restored.items);
        scene.add(model);
        const sphere = new THREE.Box3().setFromObject(model).getBoundingSphere(new THREE.Sphere());
        if (!Number.isFinite(sphere.radius) || sphere.radius <= 0) throw new Error('Invalid bounds');
        const key = new THREE.DirectionalLight(0xffffff, 1.5);
        key.position.set(6, 10, 8);
        const fill = new THREE.DirectionalLight(0xffffff, 0.5);
        fill.position.set(-8, 6, -6);
        scene.add(new THREE.HemisphereLight(0xffffff, 0x8a9a90, 1.7), key, fill);
        scene.background = new THREE.Color('#f5f7f6');

        const camera = new THREE.PerspectiveCamera(38);
        renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.domElement.addEventListener('webglcontextlost', () => setState('fallback'), { once: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        element.appendChild(renderer.domElement);
        orbit = new OrbitControls(camera, renderer.domElement);
        const render = () => renderer.render(scene, camera);
        const fit = () => {
          const halfAngle = THREE.MathUtils.degToRad(camera.fov / 2);
          const limitingAngle = Math.min(halfAngle, Math.atan(Math.tan(halfAngle) * camera.aspect));
          const distance = 1.05 * sphere.radius / Math.sin(limitingAngle);
          const direction = new THREE.Vector3(restored.lookFromLeft ? -14 : 14, 11, 16);
          camera.position.copy(sphere.center).addScaledVector(direction.normalize(), distance);
          camera.near = distance / 5000;
          camera.far = distance * 10;
          camera.updateProjectionMatrix();
          orbit.target.copy(sphere.center);
          orbit.minDistance = distance * 0.01;
          orbit.maxDistance = distance * 6;
          orbit.update();
          render();
        };
        reset.current = fit;
        orbit.addEventListener('change', render);
        const resize = () => {
          const width = element.clientWidth;
          const height = element.clientHeight;
          if (!width || !height) return;
          renderer.setSize(width, height);
          camera.aspect = width / height;
          fit();
        };
        resize();
        observer = new ResizeObserver(resize);
        observer.observe(element);
        setNote(restored.note);
        setState('ready');
      } catch {
        setState('fallback');
      }
    });

    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      orbit?.dispose();
      scene.traverse(child => {
        if (child instanceof THREE.Mesh || child instanceof THREE.Line) {
          child.geometry.dispose();
          const materials = Array.isArray(child.material) ? child.material : [child.material];
          materials.forEach(material => material.dispose());
        }
      });
      renderer?.dispose();
      renderer?.domElement.remove();
    };
  }, [group]);

  return (
    <>
      <div className="relative min-h-[300px] flex-1 bg-[#f5f7f6]">
        <div ref={host} hidden={state === 'fallback'} className="absolute inset-0 cursor-grab touch-none active:cursor-grabbing" aria-label="订单三维模型" />
        {state === 'fallback' ? <StaticDesignPreview group={group} /> : state === 'empty' ? (
          <p role="status" className="relative p-6 text-center">没有可显示的设计或型材、板件。请返回订单核对商品明细。</p>
        ) : state === 'ready' ? (
          <button className="absolute right-4 top-4 flex items-center gap-2 rounded-lg border bg-white px-3 py-2 text-sm shadow-sm"
            onClick={() => reset.current?.()}><RotateCcw size={16} />重置视图</button>
        ) : <p role="status" className="relative p-6 text-center">正在还原设计…</p>}
      </div>
      {state === 'ready' && <footer className="flex flex-wrap justify-between gap-2 border-t bg-white px-5 py-3 text-sm text-slate-600">
        <span>{note}</span>
        <span className="font-medium"><span className="hidden sm:inline">左键旋转 · 右键平移 · 滚轮缩放</span>
          <span className="sm:hidden">单指旋转 · 双指平移或缩放</span></span>
      </footer>}
    </>
  );
}

export default function AdminDesignPreview({ orderId, fulfillment = false }: { orderId: string; fulfillment?: boolean }) {
  const [source, setSource] = useState<{ number: string; groups: PreviewGroup[] } | null>(null);
  const [active, setActive] = useState(0);
  const [error, setError] = useState('');
  useEffect(() => {
    document.title = '订单设计预览 · 后台管理';
    const controller = new AbortController();
    const token = localStorage.getItem('authToken');
    const checkSession = () => {
      if (token && token === localStorage.getItem('authToken')) return true;
      controller.abort();
      setSource(null);
      setError('登录已失效，请返回后台重新登录。');
      return false;
    };
    const load = async () => {
      if (!checkSession()) return;
      const url = fulfillment ? '/api/fulfillment/orders/' + encodeURIComponent(orderId) + '/design-preview'
        : '/api/admin/orders/' + encodeURIComponent(orderId) + '/json';
      const response = await fetch(url, {
        headers: { Authorization: 'Bearer ' + token }, cache: 'no-store', signal: controller.signal,
      });
      if (!response.ok) {
        setError([401, 403].includes(response.status) ? '请使用有权查看订单的账号登录。' : '无法读取该订单，请返回后台核对。');
        return;
      }
      const data = await response.json();
      if (controller.signal.aborted || !checkSession()) return;
      if (data.id !== orderId || (fulfillment ? !Array.isArray(data.designs) || !Array.isArray(data.parts)
        : !Array.isArray(data.order_json?.items) || !data.order_json.items.length)) {
        setError('订单明细缺失或不匹配，无法预览。');
        return;
      }
      const groups = fulfillment ? fulfillmentPreviewGroups(data) : orderPreviewGroups(data.order_json.items);
      if (!groups.length) return setError('该订单没有可预览的设计、型材或板件。');
      setSource({ number: data.order_number || orderId, groups });
    };
    window.addEventListener('storage', checkSession);
    window.addEventListener('pageshow', checkSession);
    load().catch(() => { if (!controller.signal.aborted) setError('读取订单失败，请刷新页面重试。'); });
    return () => {
      controller.abort();
      window.removeEventListener('storage', checkSession);
      window.removeEventListener('pageshow', checkSession);
    };
  }, [orderId, fulfillment]);

  return (
    <main className="flex h-dvh min-h-[440px] flex-col text-slate-900" lang="zh-CN">
      <header className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b bg-white px-5 py-4">
        <a className="flex items-center gap-1 text-sm text-brand-700" href={fulfillment ? '/admin/fulfillment.html' : '/admin/#orders_profile'}><ArrowLeft size={16} />返回订单</a>
        <h1 className="font-bold">订单设计预览 <span className="ml-1 rounded bg-slate-100 px-2 py-1 text-xs text-slate-600">只读</span></h1>
        {source && <span className="grow break-all text-sm text-slate-600">{source.number}</span>}
        {source && source.groups.length > 1 && (
          <select aria-label="切换设计项目" className="max-w-full rounded-lg border px-3 py-2 text-sm"
            value={active} onChange={event => setActive(Number(event.target.value))}>
            {source.groups.map((group, index) => (
              <option key={index} value={index}>{'items' in group ? '设计 ' + (index + 1) : group.project
                ? '设计 ' + (index + 1) + ' · ' + (group.rows[0].config.designerProjectName || group.rows[0].product.name.cn)
                : '其他商品明细'}</option>
            ))}
          </select>
        )}
      </header>
      {error ? <p role="alert" className="p-6">{error}</p> : source
        ? React.createElement(ProjectView, { key: active, group: source.groups[active] })
        : <p role="status" className="p-6">正在读取订单…</p>}
    </main>
  );
}
