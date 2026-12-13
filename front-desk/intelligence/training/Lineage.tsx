'use client';

import { useEffect, useRef, useState } from 'react';
import * as Three from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Candidate } from './contracts';
import { modelNames, modelTasks } from './contracts';
import css from './training.module.css';

export const palette: Record<string, number> = { active: 0x5fd0b5, approved: 0x8fb8e0, candidate: 0xe8b04f, rejected: 0xd97a76, retired: 0x87938f };
const short: Record<string, string> = { intent: 'Intent', recommendation: 'Recommendation', demand: 'Demand', anomaly: 'Anomaly' };

export default function Lineage({ models, selected, select }: {
  models: Candidate[]; selected?: string; select: (id: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const controller = useRef<{ focus: (id?: string) => void } | undefined>(undefined);
  const [available, setAvailable] = useState(true);
  const selectedRef = useRef(selected);
  useEffect(() => { selectedRef.current = selected; }, [selected]);
  useEffect(() => {
    const element = host.current;
    if (!element || !models.length) return;
    let renderer: Three.WebGLRenderer;
    try {
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('webgl2', { antialias: true });
      if (!context) throw Error('WebGL 2 unavailable');
      renderer = new Three.WebGLRenderer({ canvas, context, antialias: true });
    }
    catch { queueMicrotask(() => setAvailable(false)); return; }
    const canvas = renderer.domElement;
    canvas.setAttribute('aria-hidden', 'true');
    element.append(canvas);
    const scene = new Three.Scene();
    scene.background = new Three.Color(0x0f1a1c);
    const camera = new Three.PerspectiveCamera(42, 1, 0.1, 150);
    const controls = new OrbitControls(camera, canvas);
    const geometry = new Three.SphereGeometry(.3, 24, 16);
    const halo = new Three.Mesh(new Three.RingGeometry(.42, .5, 40), new Three.MeshBasicMaterial({ color: 0xf4efe6, transparent: true, opacity: .9, side: Three.DoubleSide }));
    halo.visible = false;
    scene.add(halo);
    const lines = new Three.LineBasicMaterial({ color: 0x7fb7ad });
    const tags: [HTMLSpanElement, Three.Vector3][] = [];
    const tag = (text: string, point: Three.Vector3, kind: string) => {
      const span = document.createElement('span');
      span.textContent = text;
      span.dataset.kind = kind;
      span.className = css.lineageLabel;
      element.append(span);
      tags.push([span, point]);
      return span;
    };
    for (const task of modelTasks) if (models.some(model => model.model_task === task))
      tag(modelNames[task], new Three.Vector3(-1.05, 1.8 - modelTasks.indexOf(task) * 1.15, 0), 'family');
    const nodes = new Map<string, Three.Mesh<Three.SphereGeometry, Three.MeshBasicMaterial>>();
    const counts = new Map<string, number>();
    const materials = new Map<string, Three.MeshBasicMaterial>();
    for (const model of [...models].sort((a, b) => a.version - b.version)) {
      const row = counts.get(model.model_task) ?? 0;
      counts.set(model.model_task, row + 1);
      const key = model.status;
      if (!materials.has(key)) materials.set(key, new Three.MeshBasicMaterial({ color: palette[key] ?? 0xb49aff }));
      const node = new Three.Mesh(geometry, materials.get(key)!);
      node.position.set(row * 1.2, 1.8 - modelTasks.indexOf(model.model_task) * 1.15, (row % 2) * .25);
      node.userData.id = model.model_id;
      nodes.set(model.model_id, node);
      tag(`${short[model.model_task]} v${model.version} · ${model.status}`, node.position, model.status).dataset.id = model.model_id;
      scene.add(node);
    }
    for (const model of models) {
      const current = nodes.get(model.model_id), parent = model.previous_model_id && nodes.get(model.previous_model_id);
      if (current && parent) scene.add(new Three.Line(new Three.BufferGeometry().setFromPoints([parent.position, current.position]), lines));
    }
    const bounds = new Three.Box3();
    nodes.forEach(node => bounds.expandByPoint(node.position));
    bounds.expandByPoint(new Three.Vector3(-1.6, bounds.min.y, 0));
    const center = bounds.getCenter(new Three.Vector3());
    const extent = bounds.getSize(new Three.Vector3());
    const projected = new Three.Vector3();
    const draw = () => {
      renderer.render(scene, camera);
      const width = element.clientWidth, height = element.clientHeight;
      for (const [span, point] of tags) {
        projected.copy(point).project(camera);
        span.style.transform = `translate3d(${(projected.x + 1) * width / 2}px,${(1 - projected.y) * height / 2 + (span.dataset.kind === 'family' ? -8 : 18)}px,0) translateX(-50%)`;
      }
    };
    const focus = (id?: string) => {
      controls.target.copy((id && nodes.get(id)?.position) || center);
      const fit = Math.max(extent.y * 1.35, extent.x / Math.max(.6, camera.aspect) * 1.35) / (2 * Math.tan(Three.MathUtils.degToRad(camera.fov / 2))) + 1.5;
      camera.position.copy(controls.target).add(new Three.Vector3(.5, .7, id ? 4.6 : Math.max(5.5, fit)));
      for (const [key, mesh] of nodes) mesh.scale.setScalar(key === id ? 1.45 : 1);
      const chosen = id ? nodes.get(id) : undefined;
      halo.visible = Boolean(chosen);
      if (chosen) { halo.position.copy(chosen.position); halo.lookAt(camera.position); }
      for (const [span] of tags) span.dataset.selected = String(Boolean(id) && span.dataset.id === id);
      controls.update();
      draw();
    };
    controller.current = { focus };
    focus();
    controls.addEventListener('change', () => { if (halo.visible) halo.lookAt(camera.position); draw(); });
    const resize = () => {
      camera.aspect = element.clientWidth / Math.max(1, element.clientHeight);
      camera.updateProjectionMatrix();
      renderer.setSize(element.clientWidth, element.clientHeight, false);
      focus(selectedRef.current);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    const ray = new Three.Raycaster();
    let origin: [number, number];
    const down = (event: PointerEvent) => { origin = [event.clientX, event.clientY]; };
    const up = (event: PointerEvent) => {
      if (!origin || Math.hypot(event.clientX - origin[0], event.clientY - origin[1]) > 5) return;
      const rectangle = canvas.getBoundingClientRect();
      ray.setFromCamera(new Three.Vector2((event.clientX - rectangle.left) / rectangle.width * 2 - 1,
        1 - (event.clientY - rectangle.top) / rectangle.height * 2), camera);
      const hit = ray.intersectObjects([...nodes.values()])[0];
      if (hit) select(hit.object.userData.id);
    };
    const lose = () => setAvailable(false);
    const restore = () => { setAvailable(true); draw(); };
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('webglcontextlost', lose);
    canvas.addEventListener('webglcontextrestored', restore);
    return () => {
      controller.current = undefined;
      observer.disconnect();
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('webglcontextlost', lose);
      canvas.removeEventListener('webglcontextrestored', restore);
      controls.dispose();
      tags.forEach(([span]) => span.remove());
      halo.geometry.dispose();
      halo.material.dispose();
      scene.children.forEach(child => { if (child instanceof Three.Line) child.geometry.dispose(); });
      geometry.dispose();
      lines.dispose();
      materials.forEach(material => material.dispose());
      renderer.dispose();
      canvas.remove();
    };
  }, [models, select]);
  useEffect(() => { controller.current?.focus(selected); }, [models, selected]);
  return <section className={`${css.card} ${css.vaultCard}`} aria-label="Model lineage">
    <div className={css.title}><div><h2>Model lineage</h2>
      <p>Model versions by family. Lines show recorded predecessor links. Drag to orbit · select a version to focus it.</p></div>
      {available && models.length > 0 && <button type="button" onClick={() => controller.current?.focus()}>Reset lineage camera</button>}</div>
    <ul className={css.statusKey} aria-label="Lineage status colours">{Object.entries(palette).map(([status, color]) =>
      <li key={status}><i style={{ background: '#' + color.toString(16).padStart(6, '0') }} />{status}</li>)}</ul>
    {models.length > 0 && <div ref={host} className={css.lineage} hidden={!available} />}
    {!available && <p role="status">3D is unavailable. Use the version list to inspect the same records.</p>}
    {!models.length && <p>No model versions match the current filters.</p>}
    <div className={css.familyTabs} aria-label="Lineage versions">{models.map(model => <button key={model.model_id}
      aria-pressed={selected === model.model_id} onClick={() => select(model.model_id)}>
      <i style={{ background: '#' + (palette[model.status] ?? 0xe8b04f).toString(16).padStart(6, '0') }} />{modelNames[model.model_task]} v{model.version} · {model.status}
    </button>)}</div>
  </section>;
}
