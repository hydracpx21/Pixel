import * as THREE from "three";

const VERTEX = /* glsl */ `
void main() {
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const FRAGMENT = /* glsl */ `
precision highp float;

uniform vec2 uResolution;
uniform mat4 uInverseProjection;
uniform mat4 uCameraWorld;
uniform mat4 uViewProjection;
uniform vec3 uCameraPosition;
uniform float uCellSize;
uniform float uMajorEvery;
uniform float uOpacity;
uniform float uFadeStart;
uniform float uFadeEnd;
uniform vec3 uMinorColor;
uniform vec3 uMajorColor;
uniform vec3 uAxisXColor;
uniform vec3 uAxisZColor;

out vec4 fragColor;

float lineMask(vec2 world, float spacing, float widthPx) {
  vec2 coord = world / spacing;
  vec2 derivative = max(fwidth(coord), vec2(1e-5));
  vec2 distanceToLine = abs(fract(coord - 0.5) - 0.5) / derivative;
  return 1.0 - smoothstep(0.0, widthPx, min(distanceToLine.x, distanceToLine.y));
}

void main() {
  vec2 ndc = gl_FragCoord.xy / uResolution * 2.0 - 1.0;
  vec4 viewRay = uInverseProjection * vec4(ndc, 1.0, 1.0);
  viewRay.xyz /= viewRay.w;
  vec3 rayDirection = normalize(mat3(uCameraWorld) * normalize(viewRay.xyz));

  if (abs(rayDirection.y) < 1e-5) discard;
  float distanceToPlane = -uCameraPosition.y / rayDirection.y;
  if (distanceToPlane <= 0.0) discard;

  vec3 worldPosition = uCameraPosition + rayDirection * distanceToPlane;
  if (worldPosition.y > 0.02 || worldPosition.y < -0.02) discard;

  float cell = max(0.0001, uCellSize);
  float cellPixels = max(fwidth(worldPosition.x), fwidth(worldPosition.z)) / cell;
  float minorFade = 1.0 - smoothstep(0.14, 0.48, cellPixels);
  float minor = lineMask(worldPosition.xz, cell, 1.0) * minorFade;
  float major = lineMask(worldPosition.xz, cell * uMajorEvery, 1.25);
  float axisX = 1.0 - smoothstep(0.0, 1.2, abs(worldPosition.z) / max(fwidth(worldPosition.z), 1e-5));
  float axisZ = 1.0 - smoothstep(0.0, 1.2, abs(worldPosition.x) / max(fwidth(worldPosition.x), 1e-5));

  float alpha = max(max(minor * 0.55, major * 0.9), max(axisX, axisZ));
  if (alpha < 0.01) discard;

  vec3 color = mix(uMinorColor, uMajorColor, major);
  color = mix(color, uAxisXColor, axisX);
  color = mix(color, uAxisZColor, axisZ);

  float distanceFromCamera = length(worldPosition.xz - uCameraPosition.xz);
  float fade = 1.0 - smoothstep(uFadeStart, uFadeEnd, distanceFromCamera);
  alpha *= fade * uOpacity;
  if (alpha < 0.01) discard;

  vec4 clip = uViewProjection * vec4(worldPosition, 1.0);
  if (clip.w <= 0.0) discard;
  float ndcDepth = clip.z / clip.w;
  gl_FragDepth = clamp(ndcDepth * 0.5 + 0.5, 0.0, 1.0);

  fragColor = vec4(color, alpha);
}`;

export class InfiniteGrid {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private resolution = new THREE.Vector2(1, 1);

  constructor() {
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        transparent: true,
        depthTest: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false,
        toneMapped: false,
        uniforms: {
          uResolution: { value: this.resolution },
          uInverseProjection: { value: new THREE.Matrix4() },
          uCameraWorld: { value: new THREE.Matrix4() },
          uViewProjection: { value: new THREE.Matrix4() },
          uCameraPosition: { value: new THREE.Vector3() },
          uCellSize: { value: 1 },
          uMajorEvery: { value: 10 },
          uOpacity: { value: 0.9 },
          uFadeStart: { value: 70 },
          uFadeEnd: { value: 240 },
          uMinorColor: { value: new THREE.Color("#2b3442") },
          uMajorColor: { value: new THREE.Color("#53657c") },
          uAxisXColor: { value: new THREE.Color("#d75b62") },
          uAxisZColor: { value: new THREE.Color("#4f8fe8") },
        },
      }),
    );
    this.mesh.name = "Grade 3D infinita";
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -10;
    this.mesh.userData.editorOnly = true;
  }

  update(camera: THREE.Camera, size: THREE.Vector2, cellSize: number, visible: boolean): void {
    this.mesh.visible = visible;
    if (!visible) return;
    camera.updateMatrixWorld();
    this.resolution.set(Math.max(1, size.x), Math.max(1, size.y));
    const uniforms = this.mesh.material.uniforms;
    uniforms.uResolution.value = this.resolution;
    uniforms.uInverseProjection.value.copy(camera.projectionMatrixInverse);
    uniforms.uCameraWorld.value.copy(camera.matrixWorld);
    uniforms.uViewProjection.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    uniforms.uCameraPosition.value.setFromMatrixPosition(camera.matrixWorld);
    uniforms.uCellSize.value = Math.max(0.0001, cellSize);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
