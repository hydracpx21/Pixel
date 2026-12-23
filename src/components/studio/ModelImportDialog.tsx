import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { MODEL_UNIT_LABELS, prepareModelFiles, type ModelAnchor, type ModelUnits, type PreparedModel } from "../../engine/pro/modelImport";
import { IconClose, IconCube } from "../icons";

interface ModelImportDialogProps {
  files: File[];
  onCancel: () => void;
  onConfirm: (model: PreparedModel, addToScene: boolean) => void;
}

const number = new Intl.NumberFormat("pt-BR");

function formatDimension(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return value.toLocaleString("pt-BR", { maximumFractionDigits: 3 });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function ModelPreview({ model }: { model: PreparedModel }) {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0f18);

    const box = new THREE.Box3().setFromObject(model.scene, true);
    const size = box.isEmpty() ? new THREE.Vector3(1, 1, 1) : box.getSize(new THREE.Vector3());
    const center = box.isEmpty() ? new THREE.Vector3() : box.getCenter(new THREE.Vector3());
    const maxSize = Math.max(size.x, size.y, size.z, 0.001);

    const camera = new THREE.PerspectiveCamera(42, 1, maxSize / 1000, maxSize * 100);
    camera.position.copy(center).add(new THREE.Vector3(maxSize * 1.25, maxSize * 0.8, maxSize * 1.65));
    camera.lookAt(center);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    mount.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(center);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.screenSpacePanning = true;

    scene.add(new THREE.HemisphereLight(0xe8f2ff, 0x1b2233, 2.1));
    const key = new THREE.DirectionalLight(0xffffff, 2.6);
    key.position.copy(center).add(new THREE.Vector3(maxSize, maxSize * 1.4, maxSize));
    scene.add(key);
    const fill = new THREE.DirectionalLight(0x8fb8ff, 1.1);
    fill.position.copy(center).add(new THREE.Vector3(-maxSize, maxSize * 0.5, -maxSize));
    scene.add(fill);

    const grid = new THREE.GridHelper(maxSize * 4, 30, 0x2d3a52, 0x182131);
    grid.position.y = box.isEmpty() ? 0 : box.min.y;
    scene.add(grid);
    if (!box.isEmpty()) scene.add(new THREE.Box3Helper(box, 0x3b82f6));

    scene.add(model.scene);
    const mixer = model.clips.length > 0 ? new THREE.AnimationMixer(model.scene) : null;
    if (mixer && model.clips[0]) mixer.clipAction(model.clips[0]).play();

    const clock = new THREE.Clock();
    let frame = 0;
    const render = () => {
      frame = requestAnimationFrame(render);
      const delta = clock.getDelta();
      mixer?.update(delta);
      controls.update();
      renderer.render(scene, camera);
    };
    const resize = () => {
      const width = Math.max(1, mount.clientWidth);
      const height = Math.max(1, mount.clientHeight);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(mount);
    resize();
    render();

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      mixer?.stopAllAction();
      controls.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      scene.remove(model.scene);
    };
  }, [model]);

  return <div className="model-import__preview-canvas" ref={mountRef} />;
}

export function ModelImportDialog({ files, onCancel, onConfirm }: ModelImportDialogProps) {
  const [prepared, setPrepared] = useState<PreparedModel | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [addToScene, setAddToScene] = useState(true);
  const [units, setUnits] = useState<ModelUnits>("auto");
  const [anchor, setAnchor] = useState<ModelAnchor>("base");
  const preparedRef = useRef<PreparedModel | null>(null);

  useEffect(() => {
    let cancelled = false;
    setPrepared(null);
    setError(null);
    void prepareModelFiles(files, { units, anchor })
      .then((model) => {
        if (cancelled) {
          model.dispose();
          return;
        }
        preparedRef.current = model;
        setPrepared(model);
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Falha ao importar o modelo.");
      });
    return () => {
      cancelled = true;
      preparedRef.current?.dispose();
      preparedRef.current = null;
    };
  }, [files, units, anchor]);

  const close = () => {
    preparedRef.current?.dispose();
    preparedRef.current = null;
    onCancel();
  };

  const confirm = () => {
    if (!prepared) return;
    onConfirm(prepared, addToScene);
    preparedRef.current?.dispose();
    preparedRef.current = null;
  };

  return (
    <div className="model-import" role="dialog" aria-modal="true" aria-label="Importar modelo 3D" onClick={close}>
      <div className="model-import__panel" onClick={(event) => event.stopPropagation()}>
        <header className="model-import__header">
          <div className="model-import__title">
            <span className="model-import__mark"><IconCube size={22} /></span>
            <div>
              <h2>Importar modelo 3D</h2>
              <p>{files.find((file) => /\.(fbx|obj|dae|gltf|glb|stl)$/i.test(file.name))?.name ?? files[0]?.name}</p>
            </div>
            {prepared ? <span className="model-import__format">{prepared.format}</span> : null}
          </div>
          <button type="button" className="panel-close" onClick={close} aria-label="Cancelar importação"><IconClose size={16} /></button>
        </header>

        {error ? (
          <div className="model-import__error">
            <strong>Não foi possível ler o modelo.</strong>
            <p>{error}</p>
            <p className="model-import__hint">Para OBJ/DAE com texturas, selecione o arquivo do modelo junto com o .mtl, .bin e as imagens.</p>
          </div>
        ) : !prepared ? (
          <div className="model-import__loading">
            <span className="model-import__spinner" />
            <strong>Lendo geometria, materiais e animações…</strong>
            <p>Modelos grandes podem levar alguns segundos.</p>
          </div>
        ) : (
          <div className="model-import__body">
            <div className="model-import__preview">
              <ModelPreview model={prepared} />
              <span className="model-import__preview-hint">Arraste para orbitar · scroll para zoom</span>
            </div>
            <aside className="model-import__info">
              <section>
                <h3>Escala e dimensões</h3>
                <div className="model-import__field">
                  <span>Unidade do arquivo</span>
                  <select value={units} onChange={(event) => setUnits(event.target.value as ModelUnits)}>
                    {(Object.keys(MODEL_UNIT_LABELS) as ModelUnits[]).map((value) => <option key={value} value={value}>{MODEL_UNIT_LABELS[value]}</option>)}
                  </select>
                </div>
                <div className="model-import__field">
                  <span>Pivô</span>
                  <select value={anchor} onChange={(event) => setAnchor(event.target.value as ModelAnchor)}>
                    <option value="base">Base no chão</option>
                    <option value="center">Centro no chão</option>
                    <option value="keep">Manter original</option>
                  </select>
                </div>
                <div className="model-import__dimensions">
                  <div><span>Largura X</span><strong>{formatDimension(prepared.dimensions[0])} m</strong></div>
                  <div><span>Altura Y</span><strong>{formatDimension(prepared.dimensions[1])} m</strong></div>
                  <div><span>Profundidade Z</span><strong>{formatDimension(prepared.dimensions[2])} m</strong></div>
                </div>
                <p className="model-import__note">1 unidade = 1 metro. {prepared.unitLabel}. Use a unidade do arquivo para corrigir modelos autorais em cm, mm, polegadas ou pés. O pivô “Base no chão” coloca o modelo apoiado em Y = 0.</p>
              </section>

              <section>
                <h3>Estrutura</h3>
                <div className="model-import__stats">
                  <div><span>Hierarquia</span><strong>{number.format(prepared.stats.nodes)} nós</strong></div>
                  <div><span>Malhas</span><strong>{number.format(prepared.stats.meshes)}</strong></div>
                  <div><span>Vértices</span><strong>{number.format(prepared.stats.vertices)}</strong></div>
                  <div><span>Triângulos</span><strong>{number.format(prepared.stats.triangles)}</strong></div>
                  <div><span>Materiais</span><strong>{number.format(prepared.stats.materials)}</strong></div>
                  <div><span>Texturas</span><strong>{number.format(prepared.stats.textures)}</strong></div>
                  <div><span>Ossos</span><strong>{number.format(prepared.stats.bones)}</strong></div>
                  <div><span>Malhas com skin</span><strong>{number.format(prepared.stats.skinnedMeshes)}</strong></div>
                </div>
              </section>

              <section>
                <h3>Animações</h3>
                {prepared.animations.length > 0 ? (
                  <ul className="model-import__animations">
                    {prepared.animations.map((animation) => <li key={animation}>{animation}</li>)}
                  </ul>
                ) : <p className="model-import__muted">Nenhuma animação no arquivo.</p>}
              </section>

              <section className="model-import__meta">
                <div><span>Arquivo</span><strong>{formatBytes(prepared.sourceBytes)}</strong></div>
                <div><span>Raiz</span><strong>{prepared.rootName}</strong></div>
              </section>
            </aside>
          </div>
        )}

        <footer className="model-import__footer">
          <label className="model-import__check">
            <input type="checkbox" checked={addToScene} onChange={(event) => setAddToScene(event.target.checked)} disabled={!prepared} />
            <span>Adicionar à cena atual</span>
          </label>
          <div>
            <button type="button" className="btn btn--ghost" onClick={close}>Cancelar</button>
            <button type="button" className="btn btn--primary" onClick={confirm} disabled={!prepared}>Importar modelo</button>
          </div>
        </footer>
      </div>
    </div>
  );
}
