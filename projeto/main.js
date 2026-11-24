import * as THREE from 'three';
import { Timer } from 'three';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import { GUI } from 'three/addons/libs/lil-gui.module.min.js';

// =============================================================================
// 1. CONFIGURAÇÃO BÁSICA DA CENA, CÂMERA E RENDERER
// =============================================================================
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x080e16);
scene.fog = new THREE.FogExp2(0x080e16, 0.022);

const camera = new THREE.PerspectiveCamera(
  65,
  window.innerWidth / window.innerHeight,
  0.1,
  150
);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance'
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap; // Sombras suaves e realistas
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.body.appendChild(renderer.domElement);

// Timer para cálculo de delta independente de frame rate (Requisito 3.2)
const timer = new Timer();

// =============================================================================
// 2. MODOS DE DIAGNÓSTICO DO PIPELINE (Requisito 3.3)
// =============================================================================
let diagnosticMode = 'none'; // 'none', 'frustum', 'wireframe', 'depth'
let backfaceCullingActive = true;
let frustumCullingActive = true;
const originalWireframeStates = new Map();
const originalSides = new Map();

// --- Visualização Superior do Frustum (CameraHelper e Mapa 2D) ---
const frustumScene = new THREE.Scene();
frustumScene.background = new THREE.Color(0x0d1520);

const frustumViewCamera = new THREE.OrthographicCamera(-55, 55, 55, -55, 0.1, 300);
frustumViewCamera.position.set(0, 130, 0);
frustumViewCamera.up.set(0, 0, -1);
frustumViewCamera.lookAt(0, 0, 0);

// CameraHelper oficial do Three.js para o frustum 3D da câmera principal
const cameraHelper = new THREE.CameraHelper(camera);
frustumScene.add(cameraHelper);

// Objetos para cálculo do Frustum Culling em tempo de execução
const cameraFrustum = new THREE.Frustum();
const frustumProjectionView = new THREE.Matrix4();
const treeBounds = [];

const insideFrustumColor = 0x35e06f;
const outsideFrustumColor = 0xff5252;

const treeMarkerGeometry = new THREE.PlaneGeometry(1.0, 1.0);
const treeMarkerMaterials = {
  inside: new THREE.MeshBasicMaterial({
    color: insideFrustumColor,
    side: THREE.DoubleSide,
    depthTest: false
  }),
  outside: new THREE.MeshBasicMaterial({
    color: outsideFrustumColor,
    side: THREE.DoubleSide,
    depthTest: false
  })
};

const treeMarkers = new THREE.Group();
frustumScene.add(treeMarkers);

// Limites do mapa no frustum top-down
const mapBorderPoints = [
  new THREE.Vector3(-50, 0, -50),
  new THREE.Vector3(50, 0, -50),
  new THREE.Vector3(50, 0, 50),
  new THREE.Vector3(-50, 0, 50)
];
const mapBorder = new THREE.LineLoop(
  new THREE.BufferGeometry().setFromPoints(mapBorderPoints),
  new THREE.LineBasicMaterial({ color: 0x64748b, depthTest: false })
);
mapBorder.position.y = 0.05;
frustumScene.add(mapBorder);

// Grade de referência
const gridPoints = [];
for (let i = -50; i <= 50; i += 10) {
  gridPoints.push(
    new THREE.Vector3(i, 0, -50),
    new THREE.Vector3(i, 0, 50),
    new THREE.Vector3(-50, 0, i),
    new THREE.Vector3(50, 0, i)
  );
}
const grid = new THREE.LineSegments(
  new THREE.BufferGeometry().setFromPoints(gridPoints),
  new THREE.LineBasicMaterial({
    color: 0x263442,
    transparent: true,
    opacity: 0.7,
    depthTest: false
  })
);
grid.position.y = 0.02;
frustumScene.add(grid);

// Projeção 2D do campo de visão da câmera no chão
const frustumLineMaterial = new THREE.LineBasicMaterial({
  color: 0xffd166,
  depthTest: false,
  depthWrite: false
});
const frustumFootprintGeometry = new THREE.BufferGeometry();
const frustumFootprint = new THREE.LineSegments(
  frustumFootprintGeometry,
  frustumLineMaterial
);
frustumFootprint.renderOrder = 10;
frustumScene.add(frustumFootprint);

// Marcadores de posição e direção da câmera no mapa superior
const cameraMarker = new THREE.Mesh(
  new THREE.CircleGeometry(1.3, 16),
  new THREE.MeshBasicMaterial({
    color: 0x00d4ff,
    side: THREE.DoubleSide,
    depthTest: false
  })
);
cameraMarker.rotation.x = -Math.PI / 2;
cameraMarker.position.y = 0.2;
cameraMarker.renderOrder = 11;
frustumScene.add(cameraMarker);

const cameraDirectionGeometry = new THREE.BufferGeometry();
const cameraDirectionLine = new THREE.Line(
  cameraDirectionGeometry,
  new THREE.LineBasicMaterial({ color: 0x00d4ff, depthTest: false })
);
cameraDirectionLine.renderOrder = 11;
frustumScene.add(cameraDirectionLine);

// HUD de diagnóstico e contadores estatísticos
const diagnosticInfo = document.createElement('div');
diagnosticInfo.style.cssText =
  'position:fixed;left:20px;top:70px;padding:8px 14px;' +
  'background:rgba(8,14,22,0.85);color:#fff;font:13px monospace;' +
  'border-left:4px solid #38bdf8;border-radius:4px;pointer-events:none;z-index:10;display:none;';
document.body.appendChild(diagnosticInfo);

const frustumStats = document.createElement('div');
frustumStats.style.cssText =
  'position:fixed;right:20px;top:380px;padding:10px 14px;' +
  'background:rgba(8,14,22,0.9);color:#fff;font:12px monospace;' +
  'line-height:1.7;border:1px solid #334455;border-radius:6px;pointer-events:none;z-index:10;display:none;';
document.body.appendChild(frustumStats);

const frustumLabel = document.createElement('div');
frustumLabel.textContent = 'VISUALIZAÇÃO SUPERIOR DO FRUSTUM (CameraHelper)';
frustumLabel.style.cssText =
  'position:fixed;right:20px;top:20px;padding:6px 12px;' +
  'background:rgba(8,14,22,0.9);color:#ffd166;font:12px monospace;font-weight:bold;' +
  'border:1px solid #ffd166;border-radius:4px;pointer-events:none;z-index:10;display:none;';
document.body.appendChild(frustumLabel);

// Shader de profundidade linearizada para visualização do Z-Buffer
const depthMaterial = new THREE.ShaderMaterial({
  uniforms: {
    nearPlane: { value: camera.near },
    displayFar: { value: 50.0 }
  },
  vertexShader: `
    varying float vViewDepth;
    void main() {
      vec4 localPosition = vec4(position, 1.0);
      #ifdef USE_INSTANCING
        localPosition = instanceMatrix * localPosition;
      #endif
      vec4 viewPosition = viewMatrix * modelMatrix * localPosition;
      vViewDepth = -viewPosition.z;
      gl_Position = projectionMatrix * viewPosition;
    }
  `,
  fragmentShader: `
    uniform float nearPlane;
    uniform float displayFar;
    varying float vViewDepth;
    void main() {
      float linearDepth = clamp(
        (vViewDepth - nearPlane) / (displayFar - nearPlane),
        0.0,
        1.0
      );
      float depthValue = 1.0 - linearDepth;
      gl_FragColor = vec4(vec3(depthValue), 1.0);
    }
  `,
  depthTest: true,
  depthWrite: true,
  side: THREE.DoubleSide
});

function restoreWireframe() {
  originalWireframeStates.forEach((wireframe, material) => {
    material.wireframe = wireframe;
  });
  originalWireframeStates.clear();
}

function setDiagnosticMode(mode) {
  if (diagnosticMode === 'wireframe') restoreWireframe();

  diagnosticMode = diagnosticMode === mode ? 'none' : mode;
  scene.overrideMaterial = diagnosticMode === 'depth' ? depthMaterial : null;

  diagnosticInfo.style.display = diagnosticMode === 'none' ? 'none' : 'block';
  frustumLabel.style.display = diagnosticMode === 'frustum' ? 'block' : 'none';
  frustumStats.style.display = diagnosticMode === 'frustum' ? 'block' : 'none';

  if (diagnosticMode === 'wireframe') {
    scene.traverse((object) => {
      if (!object.isMesh) return;
      const materials = Array.isArray(object.material)
        ? object.material
        : [object.material];
      materials.forEach((material) => {
        if (!material) return;
        if (!originalWireframeStates.has(material)) {
          originalWireframeStates.set(material, material.wireframe);
        }
        material.wireframe = true;
      });
    });
  }

  const labels = {
    none: 'Desativado',
    frustum: 'Frustum Culling (Vista Superior)',
    wireframe: 'Wireframe Geral',
    depth: 'Z-Buffer (Profundidade linear 0–50 unidades)'
  };

  diagnosticInfo.textContent = `DIAGNÓSTICO ATIVO: ${labels[diagnosticMode]}`;
}

// Alternar Back-Face Culling (THREE.FrontSide vs THREE.DoubleSide)
function setBackfaceCulling(enabled) {
  backfaceCullingActive = enabled;
  scene.traverse((object) => {
    if (!object.isMesh || !object.material) return;
    const materials = Array.isArray(object.material)
      ? object.material
      : [object.material];
    materials.forEach((mat) => {
      if (!originalSides.has(mat)) {
        originalSides.set(mat, mat.side);
      }
      mat.side = enabled ? THREE.FrontSide : THREE.DoubleSide;
      mat.needsUpdate = true;
    });
  });
}

// Alternar Frustum Culling dos objetos da cena
function setFrustumCulling(enabled) {
  frustumCullingActive = enabled;
  scene.traverse((object) => {
    if (object.isMesh) {
      object.frustumCulled = enabled;
    }
  });
}

// =============================================================================
// 3. ILUMINAÇÃO JUSTIFICADA (Requisito 3.1 & 3.2)
// =============================================================================
// Luz Hemisférica: Iluminação ambiental suave do céu noturno e reflexo da terra
const hemiLight = new THREE.HemisphereLight(0x3a4b66, 0x181410, 0.85);
scene.add(hemiLight);

// Luz Direcional (Luar): Luz fria direcional com projeção de sombras que segue o jogador
const moon = new THREE.DirectionalLight(0x9db9ff, 0.8);
moon.castShadow = true;
moon.shadow.mapSize.set(1024, 1024);
moon.shadow.camera.left = -30;
moon.shadow.camera.right = 30;
moon.shadow.camera.top = 30;
moon.shadow.camera.bottom = -30;
moon.shadow.camera.near = 1;
moon.shadow.camera.far = 80;
moon.shadow.bias = -0.0005;
scene.add(moon);
scene.add(moon.target);
const moonOffset = new THREE.Vector3(-12, 22, 6);

// Luz Pontual (Fogueira Central): Luz quente e oscilante com sombras locais
const fireLight = new THREE.PointLight(0xff7928, 8, 20, 2);
fireLight.position.set(0, 1.4, 0);
fireLight.castShadow = true;
fireLight.shadow.mapSize.set(512, 512);
fireLight.shadow.bias = -0.001;
scene.add(fireLight);

// Luz Focal (Lampião do Jogador): SpotLight cônica + PointLight suave no bulbo
const lanternLightGroup = new THREE.Group();
const lanternSpot = new THREE.SpotLight(0xffe082, 12, 24, Math.PI / 4.2, 0.5, 1.8);
lanternSpot.castShadow = true;
lanternSpot.shadow.mapSize.set(1024, 1024);
lanternSpot.shadow.bias = -0.0005;
lanternLightGroup.add(lanternSpot);

const lanternSpotTarget = new THREE.Object3D();
lanternSpotTarget.position.set(0, -0.6, -8);
lanternLightGroup.add(lanternSpotTarget);
lanternSpot.target = lanternSpotTarget;

const lanternBulb = new THREE.PointLight(0xffc66e, 2.5, 4, 2);
lanternLightGroup.add(lanternBulb);

// =============================================================================
// 4. CARREGAMENTO DE TEXTURAS E MATERIAIS PBR (Requisito 3.1 & 3.3)
// =============================================================================
const textureLoader = new THREE.TextureLoader();
const exrLoader = new EXRLoader();

function configureTexture(texture, repeatX = 1, repeatY = 1) {
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return texture;
}

function loadTexture(path, colorSpace, repeatX = 1, repeatY = 1) {
  const tex = textureLoader.load(path);
  tex.colorSpace = colorSpace;
  return configureTexture(tex, repeatX, repeatY);
}

function loadEXRTexture(path, repeatX = 1, repeatY = 1) {
  const tex = exrLoader.load(path);
  tex.colorSpace = THREE.NoColorSpace;
  return configureTexture(tex, repeatX, repeatY);
}

// 1. Texturas do Terreno (Grama)
const grassTextures = {
  map: loadTexture('/textures/grass/diffuse.jpg', THREE.SRGBColorSpace, 12, 12),
  normalMap: loadEXRTexture('/textures/grass/normal.exr', 12, 12),
  roughnessMap: loadEXRTexture('/textures/grass/roughness.exr', 12, 12)
};

// 2. Texturas das Árvores (Casca / Madeira)
const barkTextures = {
  map: loadTexture('/textures/bark/diffuse.jpg', THREE.SRGBColorSpace, 1, 2),
  normalMap: loadEXRTexture('/textures/bark/normal.exr', 1, 2),
  roughnessMap: loadTexture('/textures/bark/roughness.jpg', THREE.NoColorSpace, 1, 2)
};

// 3. Texturas do Lampião (Metal)
const metalTextures = {
  map: loadTexture('/textures/metal/diffuse.jpg', THREE.SRGBColorSpace),
  normalMap: loadEXRTexture('/textures/metal/normal.exr'),
  roughnessMap: loadTexture('/textures/metal/roughness.jpg', THREE.NoColorSpace)
};

// Materiais PBR
const groundMat = new THREE.MeshStandardMaterial({
  ...grassTextures,
  roughness: 0.95,
  metalness: 0.05,
  normalScale: new THREE.Vector2(0.6, 0.6)
});

const treeTrunkMat = new THREE.MeshStandardMaterial({
  ...barkTextures,
  roughness: 0.9,
  metalness: 0.05,
  normalScale: new THREE.Vector2(0.7, 0.7)
});

const leavesMat = new THREE.MeshStandardMaterial({
  color: 0x163324,
  roughness: 0.8,
  flatShading: true
});

const woodLogMat = new THREE.MeshStandardMaterial({
  color: 0x422a1d,
  roughness: 0.85,
  flatShading: true
});

// =============================================================================
// 5. CONSTRUÇÃO DO CENÁRIO (Terreno, Árvores Procedurais e Fogueira)
// =============================================================================
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(100, 100, 32, 32),
  groundMat
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const colliders = [];

// Árvores Procedurais (InstancedMesh para performance)
const treeData = [];
function addTree(x, z, scale = 1) {
  treeData.push({ x, z, scale, yaw: Math.random() * Math.PI * 2 });
  colliders.push({
    x,
    z,
    radius: 0.65 * scale,
    camRadius: 1.3 * scale,
    top: 6.3 * scale
  });
}

// Povoa a floresta deixando o clareamento do acampamento
for (let i = 0; i < 180; i++) {
  const x = THREE.MathUtils.randFloatSpread(86);
  const z = THREE.MathUtils.randFloatSpread(86);
  if (Math.hypot(x, z) < 11) continue;
  addTree(x, z, THREE.MathUtils.randFloat(0.7, 1.5));
}

// Muralha de árvores nos limites do mapa
for (let i = -46; i <= 46; i += 4) {
  addTree(i, -47, 1.4);
  addTree(i, 47, 1.4);
  addTree(-47, i, 1.4);
  addTree(47, i, 1.4);
}

// Bounding boxes para o frustum culling
treeData.forEach((tree) => {
  const extent = 1.5 * tree.scale;
  const box = new THREE.Box3(
    new THREE.Vector3(tree.x - extent, 0, tree.z - extent),
    new THREE.Vector3(tree.x + extent, 6.3 * tree.scale, tree.z + extent)
  );

  const marker = new THREE.Mesh(
    treeMarkerGeometry,
    treeMarkerMaterials.outside
  );
  marker.rotation.x = -Math.PI / 2;
  marker.position.set(tree.x, 0.12, tree.z);
  marker.renderOrder = 5;
  treeMarkers.add(marker);

  treeBounds.push({ box, marker });
});

// Troncos e copas instanciados
const trunkGeo = new THREE.CylinderGeometry(0.22, 0.38, 2.5, 6);
const trunks = new THREE.InstancedMesh(trunkGeo, treeTrunkMat, treeData.length);
trunks.castShadow = true;
trunks.receiveShadow = true;

const leafLayers = [];
for (let i = 0; i < 3; i++) {
  const geo = new THREE.ConeGeometry(1.5 - i * 0.25, 2.5, 6);
  const layer = new THREE.InstancedMesh(geo, leavesMat, treeData.length);
  layer.castShadow = true;
  layer.receiveShadow = true;
  leafLayers.push(layer);
}

const dummy = new THREE.Object3D();
treeData.forEach((t, index) => {
  dummy.scale.setScalar(t.scale);
  dummy.position.set(t.x, 1.25 * t.scale, t.z);
  dummy.rotation.set(0, t.yaw, 0);
  dummy.updateMatrix();
  trunks.setMatrixAt(index, dummy.matrix);

  leafLayers.forEach((layer, i) => {
    dummy.position.set(t.x, (2.5 + i * 1.25) * t.scale, t.z);
    dummy.rotation.set(0, t.yaw + i * 0.7, 0);
    dummy.updateMatrix();
    layer.setMatrixAt(index, dummy.matrix);
  });
});
trunks.instanceMatrix.needsUpdate = true;
leafLayers.forEach((l) => (l.instanceMatrix.needsUpdate = true));
scene.add(trunks, ...leafLayers);

// Fogueira Central (Geometria procedural base)
const fireGroup = new THREE.Group();
scene.add(fireGroup);

for (let i = 0; i < 4; i++) {
  const log = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.2, 2.2, 6),
    woodLogMat
  );
  log.rotation.z = Math.PI / 2;
  log.rotation.y = (i * Math.PI) / 4;
  log.position.y = 0.2;
  log.castShadow = true;
  log.receiveShadow = true;
  fireGroup.add(log);
}

const flameMat = new THREE.MeshBasicMaterial({ color: 0xff6a16 });
const flame = new THREE.Mesh(new THREE.ConeGeometry(0.65, 2.2, 6), flameMat);
flame.position.y = 1.35;
fireGroup.add(flame);

colliders.push({ x: 0, z: 0, radius: 1.4, camRadius: 1.4, top: 3 });

// Troncos de banco ao redor da fogueira
const sittingLogs = [];
for (let i = 0; i < 4; i++) {
  const angle = (i * Math.PI) / 2 + Math.PI / 4;
  const log = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.34, 2.2, 6),
    treeTrunkMat
  );

  const cx = Math.cos(angle) * 4;
  const cz = Math.sin(angle) * 4;
  log.position.set(cx, 0.32, cz);
  log.rotation.z = Math.PI / 2;
  log.rotation.y = -angle + Math.PI / 2;
  log.castShadow = true;
  log.receiveShadow = true;
  scene.add(log);
  sittingLogs.push({ cx, cz, angle, mesh: log });

  const tx = -Math.sin(angle);
  const tz = Math.cos(angle);
  for (const off of [-0.8, 0, 0.8]) {
    colliders.push({
      x: cx + tx * off,
      z: cz + tz * off,
      radius: 0.42,
      camRadius: 0.45,
      top: 0.85
    });
  }
}

// =============================================================================
// 6. PERSONAGEM E LAMPIÃO
// =============================================================================
const player = new THREE.Group();
scene.add(player);

// Geometria temporária (será escondida assim que o modelo glTF do personagem carregar)
const placeholderBody = new THREE.Mesh(
  new THREE.BoxGeometry(0.8, 1.2, 0.5),
  new THREE.MeshStandardMaterial({ color: 0x536b79, flatShading: true })
);
placeholderBody.position.y = 1.25;
placeholderBody.castShadow = true;
player.add(placeholderBody);

const placeholderHead = new THREE.Mesh(
  new THREE.IcosahedronGeometry(0.38, 0),
  new THREE.MeshStandardMaterial({ color: 0xbba18a })
);
placeholderHead.position.y = 2.1;
placeholderHead.castShadow = true;
player.add(placeholderHead);

// Lampião PBR detalhado segurado na mão direita
const lantern = new THREE.Group();
lantern.position.set(0.65, 0.95, -0.25);
player.add(lantern);

const lanternBody = new THREE.Mesh(
  new THREE.BoxGeometry(0.3, 0.4, 0.3),
  new THREE.MeshStandardMaterial({
    ...metalTextures,
    metalness: 0.8,
    roughness: 0.35,
    normalScale: new THREE.Vector2(0.5, 0.5)
  })
);
lanternBody.castShadow = true;
lantern.add(lanternBody);

const lanternGlassMat = new THREE.MeshBasicMaterial({ color: 0xffd47a });
const lanternGlass = new THREE.Mesh(
  new THREE.OctahedronGeometry(0.15, 0),
  lanternGlassMat
);
lanternGlass.position.y = -0.02;
lantern.add(lanternGlass);

lantern.add(lanternLightGroup);

// Posição inicial do jogador (ao sul da fogueira, olhando para o norte)
player.position.set(0, 0, 7);
player.rotation.y = Math.PI;

// =============================================================================
// 7. CARREGAMENTO DOS MODELOS 3D EXTERNOS (Requisito 3.1 & 3.4)
//    - Modelo 1 (OBJ + MTL + Textura): Pedras Estilizadas (rock.obj)
//    - Modelo 2 (GLTF/GLB): Árvores Retorcidas Ancestrais (tree.glb)
//    - Modelo 3 (GLTF/GLB): Fogueira 3D Detalhada (campfire.glb)
//    - Modelo 4 (GLTF/GLB): Machado Clandestino no Tronco (axe.glb)
//    - Modelo 5 (GLTF/GLB): Personagem Esqueleto Estilizado (skeleton.glb)
// =============================================================================
const gltfLoader = new GLTFLoader();
const objLoader = new OBJLoader();
const mtlLoader = new MTLLoader();

// 1. CARREGAR PEDRAS ESTILIZADAS EM FORMATO OBJ + MTL COM TEXTURA UV
mtlLoader.setPath('/models/');
mtlLoader.load(
  'rock.mtl',
  (materials) => {
    materials.preload();
    objLoader.setMaterials(materials);
    objLoader.setPath('/models/');
    objLoader.load(
      'rock.obj',
      (rockObject) => {
        console.log('[MODELO OBJ CARREGADO] rock.obj com sucesso!');
        rockObject.traverse((child) => {
          if (child.isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
            if (child.material) {
              child.material.roughness = 0.9;
              child.material.metalness = 0.1;
            }
          }
        });

        // Instancia formações rochosas ao redor do acampamento e clareira
        const rockSpawns = [
          { x: -5.5, z: 4.5, scale: 1.1, rot: 0.4 },
          { x: 5.8, z: -4.2, scale: 1.3, rot: 1.8 },
          { x: 2.4, z: 2.8, scale: 0.7, rot: -0.6 },
          { x: -11.5, z: -7.0, scale: 1.6, rot: 2.2 },
          { x: 9.5, z: 8.0, scale: 1.2, rot: -1.4 },
          { x: -8.0, z: 12.0, scale: 1.4, rot: 0.9 }
        ];

        rockSpawns.forEach((spawn) => {
          const rock = rockObject.clone();
          rock.position.set(spawn.x, 0, spawn.z);
          rock.scale.setScalar(spawn.scale);
          rock.rotation.y = spawn.rot;
          scene.add(rock);

          // Registra colisor para o jogador
          colliders.push({
            x: spawn.x,
            z: spawn.z,
            radius: 0.8 * spawn.scale,
            camRadius: 1.0 * spawn.scale,
            top: 2.0 * spawn.scale
          });
        });
      },
      undefined,
      (err) => console.error('[ERRO OBJ] Falha ao carregar rock.obj:', err)
    );
  },
  undefined,
  (err) => console.error('[ERRO MTL] Falha ao carregar rock.mtl:', err)
);

// 2. CARREGAR ÁRVORES RETORCIDAS ANCESTRAIS (GLTF/GLB)
gltfLoader.load(
  '/models/tree.glb',
  (gltf) => {
    console.log('[MODELO GLB CARREGADO] tree.glb com sucesso!');
    const treeMesh = gltf.scene;
    treeMesh.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });

    // Posiciona árvores imponentes em pontos marcantes
    const specialTrees = [
      { x: 8.0, z: 6.5, scale: 1.5, rot: 0.3 },
      { x: -9.5, z: -6.0, scale: 1.6, rot: 2.1 },
      { x: -7.0, z: 8.5, scale: 1.3, rot: -1.2 },
      { x: 11.0, z: -7.5, scale: 1.4, rot: 1.5 }
    ];

    specialTrees.forEach((t) => {
      const treeClone = treeMesh.clone();
      treeClone.position.set(t.x, 0, t.z);
      treeClone.scale.setScalar(t.scale);
      treeClone.rotation.y = t.rot;
      scene.add(treeClone);

      colliders.push({
        x: t.x,
        z: t.z,
        radius: 1.0 * t.scale,
        camRadius: 1.8 * t.scale,
        top: 7.0 * t.scale
      });
    });
  },
  undefined,
  (err) => console.error('[ERRO GLB] Falha ao carregar tree.glb:', err)
);

// 3. CARREGAR FOGUEIRA 3D DETALHADA (GLTF/GLB)
gltfLoader.load(
  '/models/campfire.glb',
  (gltf) => {
    console.log('[MODELO GLB CARREGADO] campfire.glb com sucesso!');
    const campModel = gltf.scene;
    campModel.position.set(0, 0, 0);
    campModel.scale.setScalar(0.038);
    campModel.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    fireGroup.add(campModel);
  },
  undefined,
  (err) => console.error('[ERRO GLB] Falha ao carregar campfire.glb:', err)
);

// 4. CARREGAR MACHADO NO TRONCO (GLTF/GLB)
gltfLoader.load(
  '/models/axe.glb',
  (gltf) => {
    console.log('[MODELO GLB CARREGADO] axe.glb com sucesso!');
    const axe = gltf.scene;
    axe.scale.setScalar(0.013);
    if (sittingLogs.length > 0) {
      const targetLog = sittingLogs[0];
      axe.position.set(targetLog.cx, 0.62, targetLog.cz);
      axe.rotation.set(0.3, targetLog.angle + 1.2, 0.2);
    }
    axe.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    scene.add(axe);
  },
  undefined,
  (err) => console.error('[ERRO GLB] Falha ao carregar axe.glb:', err)
);

// 5. CARREGAR PERSONAGEM ESQUELETO (GLTF/GLB)
gltfLoader.load(
  '/models/skeleton.glb',
  (gltf) => {
    console.log('[MODELO GLB CARREGADO] skeleton.glb com sucesso!');
    const skeleton = gltf.scene;
    skeleton.scale.setScalar(0.72);
    skeleton.position.set(0, 0, 0);
    skeleton.rotation.y = Math.PI; // Alinha com a orientação do grupo player

    skeleton.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        if (child.material) {
          child.material.roughness = 0.8;
          child.material.metalness = 0.1;
        }
      }
    });

    player.add(skeleton);

    // Oculta a geometria provisória
    placeholderBody.visible = false;
    placeholderHead.visible = false;
  },
  undefined,
  (err) => console.error('[ERRO GLB] Falha ao carregar skeleton.glb:', err)
);

// =============================================================================
// 8. CONTROLES, NAVEGAÇÃO E CÂMERA EM TERCEIRA PESSOA ORBITAL
// =============================================================================
const keys = {};

window.addEventListener('keydown', (event) => {
  keys[event.code] = true;

  if (!event.repeat) {
    if (event.code === 'F1') {
      event.preventDefault();
      setDiagnosticMode('frustum');
    } else if (event.code === 'F2') {
      event.preventDefault();
      setDiagnosticMode('wireframe');
    } else if (event.code === 'F3') {
      event.preventDefault();
      setDiagnosticMode('depth');
    } else if (event.code === 'F4') {
      event.preventDefault();
      setBackfaceCulling(!backfaceCullingActive);
    } else if (event.code === 'F5') {
      event.preventDefault();
      setFrustumCulling(!frustumCullingActive);
    } else if (event.code === 'KeyF') {
      lanternSpot.visible = !lanternSpot.visible;
      lanternBulb.visible = lanternSpot.visible;
      lanternGlassMat.color.set(lanternSpot.visible ? 0xffd47a : 0x2b241a);
    } else if (event.code === 'KeyH') {
      gui.show(gui._hidden);
    }
  }
});

window.addEventListener('keyup', (event) => {
  keys[event.code] = false;
});

// Estado da câmera orbital
let cameraYaw = Math.PI;
let cameraPitch = 0.55;
let preferredDistance = 7.0;
let currentDistance = preferredDistance;

const mouseSensitivity = 0.0025;
const minPitch = -0.1;
const maxPitch = 1.3;

const canvas = renderer.domElement;
const hint = document.createElement('div');
hint.textContent = 'Clique na tela para controlar a câmera com o mouse (ESC para liberar)';
hint.style.cssText =
  'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);' +
  'padding:12px 20px;background:rgba(8,14,22,0.85);color:#fff;' +
  'font:14px monospace;border:1px solid #4ade80;border-radius:8px;pointer-events:none;z-index:20;';
document.body.appendChild(hint);

canvas.addEventListener('click', () => {
  if (document.pointerLockElement !== canvas) canvas.requestPointerLock();
});

document.addEventListener('pointerlockchange', () => {
  hint.style.display = document.pointerLockElement === canvas ? 'none' : 'block';
});

document.addEventListener('mousemove', (event) => {
  if (document.pointerLockElement !== canvas) return;
  cameraYaw -= event.movementX * mouseSensitivity;
  cameraPitch = THREE.MathUtils.clamp(
    cameraPitch + event.movementY * mouseSensitivity,
    minPitch,
    maxPitch
  );
});

window.addEventListener('wheel', (event) => {
  preferredDistance = THREE.MathUtils.clamp(
    preferredDistance + Math.sign(event.deltaY) * 0.8,
    3,
    14
  );
});

// Vetores auxiliares para cálculo de movimento e câmera
const cameraTarget = new THREE.Vector3();
const camDir = new THREE.Vector3();
const cameraForward = new THREE.Vector3();
const cameraRight = new THREE.Vector3();
const moveDirection = new THREE.Vector3();

const worldLimit = 43;
const playerRadius = 0.55;
const moveSpeed = 5.0; // Velocidade em unidades por segundo (Requisito 3.2)
const cameraTurnSpeed = 2.0; // Velocidade de rotação em rad/s
const minCameraDistance = 1.2;
const cameraMargin = 0.4;
const cameraMinHeight = 0.4;

function canMoveTo(x, z) {
  if (Math.abs(x) > worldLimit || Math.abs(z) > worldLimit) return false;
  for (const c of colliders) {
    const dx = x - c.x;
    const dz = z - c.z;
    const minDistance = c.radius + playerRadius;
    if (dx * dx + dz * dz < minDistance * minDistance) return false;
  }
  return true;
}

// Câmera orbital com suavização e amortecimento contra obstáculos
function updateCamera(delta, snap = false) {
  cameraTarget.set(player.position.x, player.position.y + 1.3, player.position.z);

  const cosP = Math.cos(cameraPitch);
  camDir.set(
    -Math.sin(cameraYaw) * cosP,
    Math.sin(cameraPitch),
    -Math.cos(cameraYaw) * cosP
  );

  const vx = camDir.x * preferredDistance;
  const vy = camDir.y * preferredDistance;
  const vz = camDir.z * preferredDistance;

  let tMax = 1;
  const a = vx * vx + vz * vz;
  if (a > 1e-6) {
    for (const c of colliders) {
      const ox = cameraTarget.x - c.x;
      const oz = cameraTarget.z - c.z;
      const cc = ox * ox + oz * oz - c.camRadius * c.camRadius;
      if (cc <= 0) continue;

      const b = 2 * (vx * ox + vz * oz);
      if (b >= 0) continue;

      const disc = b * b - 4 * a * cc;
      if (disc < 0) continue;

      const t = (-b - Math.sqrt(disc)) / (2 * a);
      if (t >= tMax) continue;

      if (cameraTarget.y + vy * t < c.top) tMax = t;
    }
  }

  if (cameraTarget.y + vy < cameraMinHeight) {
    const t = (cameraMinHeight - cameraTarget.y) / vy;
    if (t < tMax) tMax = Math.max(t, 0);
  }

  const allowed =
    tMax < 1
      ? THREE.MathUtils.clamp(
          tMax * preferredDistance - cameraMargin,
          minCameraDistance,
          preferredDistance
        )
      : preferredDistance;

  if (snap) {
    currentDistance = allowed;
  } else {
    const rate = allowed < currentDistance ? 25 : 3;
    currentDistance += (allowed - currentDistance) * (1 - Math.exp(-rate * delta));
  }

  camera.position.copy(cameraTarget).addScaledVector(camDir, currentDistance);
  camera.lookAt(cameraTarget);
}
updateCamera(0, true);

// Atualização da vista superior do frustum (Câmera ortográfica e CameraHelper)
function updateFrustumView() {
  camera.updateMatrixWorld(true);
  cameraHelper.update();

  frustumProjectionView.multiplyMatrices(
    camera.projectionMatrix,
    camera.matrixWorldInverse
  );
  cameraFrustum.setFromProjectionMatrix(frustumProjectionView);

  let insideCount = 0;
  let outsideCount = 0;

  treeBounds.forEach((tree) => {
    const isInside = cameraFrustum.intersectsBox(tree.box);
    tree.marker.material = isInside
      ? treeMarkerMaterials.inside
      : treeMarkerMaterials.outside;
    if (isInside) insideCount++;
    else outsideCount++;
  });

  frustumStats.innerHTML =
    `<span style="color:#35e06f">■ Dentro do frustum: ${insideCount}</span><br>` +
    `<span style="color:#ff5252">■ Fora do frustum: ${outsideCount}</span><br>` +
    `<span style="color:#ffffff">Total de árvores: ${treeBounds.length}</span><br>` +
    `<span style="color:#38bdf8">Frustum Culling GPU: ${frustumCullingActive ? 'ATIVADO' : 'DESATIVADO'}</span>`;

  cameraMarker.position.set(camera.position.x, 0.2, camera.position.z);

  const direction = new THREE.Vector3();
  camera.getWorldDirection(direction);
  direction.y = 0;
  direction.normalize();

  const directionEnd = new THREE.Vector3(
    camera.position.x + direction.x * 8,
    0.2,
    camera.position.z + direction.z * 8
  );

  cameraDirectionGeometry.setFromPoints([
    new THREE.Vector3(camera.position.x, 0.2, camera.position.z),
    directionEnd
  ]);
  cameraDirectionGeometry.attributes.position.needsUpdate = true;

  const farCorners = [
    new THREE.Vector3(-1, -1, 1).unproject(camera),
    new THREE.Vector3(1, -1, 1).unproject(camera),
    new THREE.Vector3(1, 1, 1).unproject(camera),
    new THREE.Vector3(-1, 1, 1).unproject(camera)
  ];

  const cameraGround = new THREE.Vector3(camera.position.x, 0.15, camera.position.z);
  const footprintPoints = [];

  farCorners.forEach((corner) => {
    footprintPoints.push(
      cameraGround.clone(),
      new THREE.Vector3(corner.x, 0.15, corner.z)
    );
  });

  for (let i = 0; i < farCorners.length; i++) {
    const current = farCorners[i];
    const next = farCorners[(i + 1) % farCorners.length];
    footprintPoints.push(
      new THREE.Vector3(current.x, 0.15, current.z),
      new THREE.Vector3(next.x, 0.15, next.z)
    );
  }

  frustumFootprintGeometry.setFromPoints(footprintPoints);
  frustumFootprintGeometry.attributes.position.needsUpdate = true;
}

// =============================================================================
// 9. PAINEL DE CONTROLE INTERATIVO (lil-gui) (Requisito 3.3)
// =============================================================================
const gui = new GUI({ title: 'Painel do Projeto' });
gui.domElement.style.position = 'fixed';
gui.domElement.style.top = '16px';
gui.domElement.style.right = '16px';
gui.domElement.style.zIndex = '100';

const guiParams = {
  diagnostic: 'Nenhum',
  backfaceCulling: true,
  frustumCulling: true,
  drawCalls: 0,
  triangles: 0,
  geometries: 0,
  textures: 0,
  lanternOn: true,
  lanternIntensity: 12.0,
  lanternColor: '#ffe082',
  fireIntensity: 8.0,
  fireFlicker: true,
  moonIntensity: 0.8,
  hemiIntensity: 0.85,
  fov: 65,
  near: 0.1,
  far: 150
};

// Pasta: Pipeline de Diagnóstico
const diagFolder = gui.addFolder('Pipeline de Diagnóstico');
diagFolder
  .add(guiParams, 'diagnostic', ['Nenhum', 'Frustum Culling', 'Wireframe', 'Z-Buffer'])
  .name('Modo Ativo')
  .listen()
  .onChange((val) => {
    const map = {
      Nenhum: 'none',
      'Frustum Culling': 'frustum',
      Wireframe: 'wireframe',
      'Z-Buffer': 'depth'
    };
    setDiagnosticMode(map[val]);
  });

diagFolder
  .add(guiParams, 'backfaceCulling')
  .name('Back-Face Culling')
  .listen()
  .onChange(setBackfaceCulling);

diagFolder
  .add(guiParams, 'frustumCulling')
  .name('Frustum Culling')
  .listen()
  .onChange(setFrustumCulling);

const infoCallsController = diagFolder.add(guiParams, 'drawCalls').name('Draw Calls').listen().disable();
const infoTrisController = diagFolder.add(guiParams, 'triangles').name('Triângulos').listen().disable();
const infoGeomsController = diagFolder.add(guiParams, 'geometries').name('Geometrias').listen().disable();
const infoTexsController = diagFolder.add(guiParams, 'textures').name('Texturas').listen().disable();

// Pasta: Iluminação
const lightFolder = gui.addFolder('Iluminação Justificada');
lightFolder
  .add(guiParams, 'lanternOn')
  .name('Lampião (F)')
  .listen()
  .onChange((on) => {
    lanternSpot.visible = on;
    lanternBulb.visible = on;
    lanternGlassMat.color.set(on ? 0xffd47a : 0x2b241a);
  });

lightFolder
  .add(guiParams, 'lanternIntensity', 0, 30, 0.5)
  .name('Lampião Intens.')
  .onChange((val) => {
    lanternSpot.intensity = val;
    lanternBulb.intensity = val * 0.2;
  });

lightFolder
  .addColor(guiParams, 'lanternColor')
  .name('Lampião Cor')
  .onChange((hex) => {
    lanternSpot.color.set(hex);
    lanternBulb.color.set(hex);
  });

lightFolder
  .add(guiParams, 'fireIntensity', 0, 20, 0.5)
  .name('Fogueira Intens.')
  .onChange((val) => (fireLight.intensity = val));

lightFolder.add(guiParams, 'fireFlicker').name('Fogueira Oscilar');

lightFolder
  .add(guiParams, 'moonIntensity', 0, 2, 0.05)
  .name('Luar Intens.')
  .onChange((val) => (moon.intensity = val));

lightFolder
  .add(guiParams, 'hemiIntensity', 0, 2, 0.05)
  .name('Ambiente Intens.')
  .onChange((val) => (hemiLight.intensity = val));

// Pasta: Câmera & Projeção
const camFolder = gui.addFolder('Câmera & Projeção');
camFolder
  .add(guiParams, 'fov', 45, 90, 1)
  .name('FOV')
  .onChange((val) => {
    camera.fov = val;
    camera.updateProjectionMatrix();
  });

camFolder
  .add(guiParams, 'near', 0.05, 5, 0.05)
  .name('Near Plane')
  .onChange((val) => {
    camera.near = val;
    camera.updateProjectionMatrix();
    depthMaterial.uniforms.nearPlane.value = val;
  });

camFolder
  .add(guiParams, 'far', 30, 250, 5)
  .name('Far Plane')
  .onChange((val) => {
    camera.far = val;
    camera.updateProjectionMatrix();
  });

camFolder.close();

// =============================================================================
// 10. LOOP DE ANIMAÇÃO COM THREE.Timer (Requisito 3.2)
// =============================================================================
function animate() {
  requestAnimationFrame(animate);

  // THREE.Timer: update() chamado exatamente uma vez por quadro antes do delta
  timer.update();
  const delta = Math.min(timer.getDelta(), 0.05);
  const elapsed = timer.getElapsed();

  // Controles de rotação com Q/E
  if (keys.KeyQ) cameraYaw += cameraTurnSpeed * delta;
  if (keys.KeyE) cameraYaw -= cameraTurnSpeed * delta;

  // Entrada de deslocamento
  let forward = 0;
  let sideways = 0;
  if (keys.KeyW || keys.ArrowUp) forward += 1;
  if (keys.KeyS || keys.ArrowDown) forward -= 1;
  if (keys.KeyD || keys.ArrowRight) sideways += 1;
  if (keys.KeyA || keys.ArrowLeft) sideways -= 1;

  cameraForward.set(Math.sin(cameraYaw), 0, Math.cos(cameraYaw));
  cameraRight.set(-cameraForward.z, 0, cameraForward.x);

  moveDirection.set(0, 0, 0);
  moveDirection.addScaledVector(cameraForward, forward);
  moveDirection.addScaledVector(cameraRight, sideways);

  if (moveDirection.lengthSq() > 0) {
    moveDirection.normalize();

    const nextX = player.position.x + moveDirection.x * moveSpeed * delta;
    const nextZ = player.position.z + moveDirection.z * moveSpeed * delta;

    // Colisão independente por eixo (permite deslizar nas laterais de obstáculos)
    if (canMoveTo(nextX, player.position.z)) {
      player.position.x = nextX;
    }
    if (canMoveTo(player.position.x, nextZ)) {
      player.position.z = nextZ;
    }

    const targetAngle = Math.atan2(moveDirection.x, moveDirection.z);
    const angleDifference = Math.atan2(
      Math.sin(targetAngle - player.rotation.y),
      Math.cos(targetAngle - player.rotation.y)
    );
    player.rotation.y += angleDifference * (1 - Math.exp(-12 * delta));
  }

  // Atualização orbital da câmera
  updateCamera(delta);

  // A luz do luar e seu volume de sombra acompanham o personagem
  moon.target.position.copy(player.position);
  moon.position.copy(player.position).add(moonOffset);

  // Animação da chama e oscilação orgânica da fogueira
  const flicker = guiParams.fireFlicker ? 0.85 + Math.random() * 0.3 : 1.0;
  flame.scale.set(
    0.9 + Math.sin(elapsed * 8) * 0.1,
    0.85 + Math.sin(elapsed * 11) * 0.15,
    0.9 + Math.cos(elapsed * 7) * 0.1
  );
  flame.rotation.y = Math.sin(elapsed * 3) * 0.15;
  fireLight.intensity = guiParams.fireIntensity * flicker;

  // Atualiza sincronização do modo de diagnóstico no GUI
  const revMap = {
    none: 'Nenhum',
    frustum: 'Frustum Culling',
    wireframe: 'Wireframe',
    depth: 'Z-Buffer'
  };
  guiParams.diagnostic = revMap[diagnosticMode];
  guiParams.lanternOn = lanternSpot.visible;
  guiParams.backfaceCulling = backfaceCullingActive;
  guiParams.frustumCulling = frustumCullingActive;

  // Renderização da cena principal
  renderer.render(scene, camera);

  // Atualiza contadores estatísticos em tempo de execução
  guiParams.drawCalls = renderer.info.render.calls;
  guiParams.triangles = renderer.info.render.triangles;
  guiParams.geometries = renderer.info.memory.geometries;
  guiParams.textures = renderer.info.memory.textures;

  // Renderiza a visualização superior do Frustum Culling em viewport recortada
  if (diagnosticMode === 'frustum') {
    updateFrustumView();

    const insetWidth = Math.min(440, Math.floor(window.innerWidth * 0.45));
    const insetHeight = Math.min(360, Math.floor(window.innerHeight * 0.45));
    const insetX = window.innerWidth - insetWidth - 16;
    const insetY = window.innerHeight - insetHeight - 16;

    renderer.clearDepth();
    renderer.setScissorTest(true);
    renderer.setViewport(insetX, insetY, insetWidth, insetHeight);
    renderer.setScissor(insetX, insetY, insetWidth, insetHeight);

    const aspect = insetWidth / insetHeight;
    const viewSize = 55;
    frustumViewCamera.left = -viewSize * aspect;
    frustumViewCamera.right = viewSize * aspect;
    frustumViewCamera.top = viewSize;
    frustumViewCamera.bottom = -viewSize;
    frustumViewCamera.updateProjectionMatrix();

    renderer.render(frustumScene, frustumViewCamera);

    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, window.innerWidth, window.innerHeight);
  }
}

// Redimensionamento de janela responsivo
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

animate();
