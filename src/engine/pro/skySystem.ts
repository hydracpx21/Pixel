import * as THREE from "three";
import {
  DEFAULT_SKY,
  DEFAULT_SKYBOX,
  DEFAULT_WEATHER,
  type SceneSettings,
  type SkySettings,
  type WeatherSettings,
} from "./types";

function linear(hex: string): THREE.Color {
  return new THREE.Color(hex).convertSRGBToLinear();
}

function sunDirection(timeOfDay: number): THREE.Vector3 {
  const angle = (timeOfDay / 24) * Math.PI * 2 - Math.PI / 2;
  return new THREE.Vector3(Math.cos(angle), Math.sin(angle), 0.28).normalize();
}

export function normalizeAtmosphere(settings: SceneSettings): void {
  settings.sky = { ...DEFAULT_SKY, ...settings.sky };
  settings.skybox = { ...DEFAULT_SKYBOX, ...(settings.skybox ?? {}) };
  settings.weather = { ...DEFAULT_WEATHER, ...settings.weather };
}

const SKY_VERTEX = /* glsl */ `
varying vec3 vDirection;
void main() {
  vDirection = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const SKY_FRAGMENT = /* glsl */ `
precision highp float;
varying vec3 vDirection;

uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uGround;
uniform vec3 uSunColor;
uniform vec3 uMoonColor;
uniform vec3 uCloudColor;
uniform vec3 uCloudShadow;
uniform vec3 uCameraPos;
uniform float uSunIntensity;
uniform float uMoonIntensity;
uniform float uStars;
uniform float uTime;
uniform float uCloudCoverage;
uniform float uCloudDensity;
uniform float uCloudSpeed;
uniform float uCloudScale;
uniform float uCloudHeight;
uniform float uCloudThickness;
uniform float uHaze;
uniform float uStorm;
uniform float uLightning;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float noise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i + vec3(0.0, 0.0, 0.0)), hash(i + vec3(1.0, 0.0, 0.0)), f.x),
        mix(hash(i + vec3(0.0, 1.0, 0.0)), hash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
    mix(mix(hash(i + vec3(0.0, 0.0, 1.0)), hash(i + vec3(1.0, 0.0, 1.0)), f.x),
        mix(hash(i + vec3(0.0, 1.0, 1.0)), hash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}

float fbm(vec3 p) {
  float value = 0.0;
  float amplitude = 0.5;
  for (int i = 0; i < 4; i++) {
    value += amplitude * noise(p);
    p = p * 2.03 + vec3(7.1, 3.7, 5.3);
    amplitude *= 0.5;
  }
  return value;
}

float stars(vec3 dir) {
  vec2 uv = vec2(atan(dir.z, dir.x) / 6.2831853 + 0.5, asin(clamp(dir.y, -1.0, 1.0)) / 3.1415926 + 0.5);
  vec2 grid = uv * vec2(520.0, 260.0);
  vec2 id = floor(grid);
  vec2 f = fract(grid) - 0.5;
  float h = hash(vec3(id, 1.7));
  float star = step(0.996, h) * smoothstep(0.09, 0.0, length(f));
  return star * (0.7 + 0.3 * sin(uTime * 2.5 + h * 90.0));
}

vec4 cloudColor(vec3 dir) {
  if (dir.y <= 0.01) return vec4(0.0);
  float distanceToLayer = (uCloudHeight - uCameraPos.y) / max(dir.y, 0.02);
  if (distanceToLayer <= 0.0) return vec4(0.0);

  float thickness = uCloudThickness;
  float stepSize = thickness / 5.0;
  float transmittance = 1.0;
  vec3 accum = vec3(0.0);
  float daylight = smoothstep(-0.18, 0.18, uSunDir.y);
  float sunLight = clamp(uSunDir.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 lit = mix(uCloudShadow, uCloudColor, sunLight * 0.85 + 0.15);
  lit = mix(uCloudShadow * 0.1, lit, daylight);
  lit += uSunColor * pow(max(dot(dir, uSunDir), 0.0), 8.0) * 0.12 * daylight;

  for (int i = 0; i < 5; i++) {
    vec3 samplePoint = uCameraPos + dir * (distanceToLayer + stepSize * float(i));
    vec3 q = samplePoint * uCloudScale;
    q.xz += vec2(uTime * uCloudSpeed * 0.055, uTime * uCloudSpeed * 0.022);
    q.y += uTime * uCloudSpeed * 0.004;
    float n = fbm(q) * 0.68 + fbm(q * 2.15 + vec3(11.0, 4.0, 8.0)) * 0.32;
    float threshold = mix(0.7, 0.28, uCloudCoverage);
    float density = smoothstep(threshold, threshold + 0.2, n);
    float vertical = smoothstep(0.0, 0.18, float(i) / 5.0) * smoothstep(1.0, 0.7, float(i) / 5.0);
    density *= mix(0.65, 1.0, vertical);
    float shade = clamp((n - threshold) * 4.2 + 0.28, 0.0, 1.0);
    vec3 sampleColor = mix(uCloudShadow, uCloudColor, shade);
    sampleColor += uSunColor * pow(max(dot(dir, uSunDir), 0.0), 8.0) * 0.12 * daylight;
    float alpha = 1.0 - exp(-density * uCloudDensity * stepSize * 0.1);
    accum += sampleColor * alpha * transmittance;
    transmittance *= 1.0 - alpha;
    if (transmittance < 0.02) break;
  }

  float horizonFade = smoothstep(0.0, 0.045, dir.y);
  return vec4(accum, (1.0 - transmittance) * horizonFade);
}

void main() {
  vec3 dir = normalize(vDirection);
  vec3 sun = normalize(uSunDir);
  vec3 moon = normalize(uMoonDir);
  float sunAmount = max(dot(dir, sun), 0.0);
  float moonAmount = max(dot(dir, moon), 0.0);

  float height = clamp(dir.y, 0.0, 1.0);
  vec3 color = mix(uHorizon, uZenith, pow(height, 0.58));
  color += uHorizon * pow(1.0 - height, 6.0) * 0.08;
  color += uSunColor * pow(sunAmount, 10.0) * 0.18 * uSunIntensity;

  float haze = uHaze * pow(1.0 - height, 5.0);
  color = mix(color, uHorizon * 1.08 + uSunColor * sunAmount * 0.12, clamp(haze, 0.0, 0.58));

  float night = 1.0 - smoothstep(-0.12, 0.08, sun.y);
  color += vec3(0.72, 0.84, 1.0) * stars(dir) * uStars * night;

  float sunDisk = smoothstep(0.99935, 0.99975, sunAmount);
  float sunGlow = pow(sunAmount, 96.0) * 0.45 + pow(sunAmount, 14.0) * 0.1;
  color += uSunColor * (sunDisk * 3.2 + sunGlow) * uSunIntensity * smoothstep(-0.06, 0.04, sun.y);

  float moonDisk = smoothstep(0.99925, 0.9997, moonAmount);
  float moonGlow = pow(moonAmount, 42.0) * 0.18;
  color += uMoonColor * (moonDisk * 2.4 + moonGlow) * uMoonIntensity * smoothstep(-0.06, 0.04, moon.y);

  vec4 cloud = cloudColor(dir);
  float cloudAlpha = clamp(cloud.a * 1.18, 0.0, 0.98);
  color = mix(color, cloud.rgb, cloudAlpha);
  color = mix(color, uCloudShadow * 0.55, uStorm * 0.15 * smoothstep(-0.05, 0.35, dir.y));
  color += uSunColor * uLightning * 0.75;

  if (dir.y < 0.0) {
    vec3 ground = mix(uGround, uHorizon, smoothstep(-0.35, 0.0, dir.y));
    color = mix(ground, color, smoothstep(-0.16, 0.0, dir.y));
  }

  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const WEATHER_VERTEX = /* glsl */ `
attribute float aSeed;
uniform float uTime;
uniform float uIntensity;
uniform float uWind;
uniform float uMode;
uniform vec3 uCamera;
varying float vAlpha;

void main() {
  float speed = mix(25.0, 4.5, uMode);
  vec3 p = position;
  p.y = mod(p.y - uTime * speed - aSeed * 37.0, 46.0) - 4.0;
  p.x = mod(p.x + uWind * (uTime * 9.0 + aSeed * 13.0) + 23.0, 46.0) - 23.0;
  p.z = mod(p.z + uWind * (uTime * 4.0 + aSeed * 7.0) + 23.0, 46.0) - 23.0;
  p.x += sin(uTime * 2.0 + aSeed * 30.0) * mix(0.0, 1.8, uMode);
  p.z += cos(uTime * 1.5 + aSeed * 20.0) * mix(0.0, 1.4, uMode);
  vec3 world = uCamera + p;
  vec4 mv = viewMatrix * vec4(world, 1.0);
  gl_Position = projectionMatrix * mv;
  float distance = max(1.0, -mv.z);
  gl_PointSize = mix(2.0, 5.5, uMode) * (220.0 / distance);
  vAlpha = uIntensity * smoothstep(85.0, 8.0, distance) * (0.35 + 0.65 * aSeed);
}`;

const WEATHER_FRAGMENT = /* glsl */ `
precision highp float;
uniform float uMode;
uniform vec3 uColor;
varying float vAlpha;

void main() {
  vec2 uv = gl_PointCoord - 0.5;
  float alpha;
  if (uMode < 0.5) {
    alpha = smoothstep(0.12, 0.0, abs(uv.x)) * smoothstep(0.5, 0.15, abs(uv.y));
  } else {
    alpha = smoothstep(0.5, 0.1, length(uv));
  }
  if (alpha < 0.02) discard;
  gl_FragColor = vec4(uColor, alpha * vAlpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class SkyAtmosphere {
  private group = new THREE.Group();
  private dome: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private animeTexture: THREE.Texture;
  private weatherPoints: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private sunLight = new THREE.DirectionalLight(0xfff1c9, 1.2);
  private moonLight = new THREE.DirectionalLight(0xc9d9ff, 0.2);
  private hemisphere = new THREE.HemisphereLight(0xb8d9f0, 0x33404d, 0.35);
  private sunTarget = new THREE.Object3D();
  private moonTarget = new THREE.Object3D();
  private elapsed = 0;
  private flash = 0;
  private flashCooldown = 0;
  private settings: SkySettings = { ...DEFAULT_SKY };

  constructor(private scene: THREE.Scene) {
    this.group.name = "Atmosfera";
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(1, 64, 32),
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERTEX,
        fragmentShader: SKY_FRAGMENT,
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false,
        fog: false,
        toneMapped: true,
        uniforms: {
          uSunDir: { value: new THREE.Vector3(0, 1, 0) },
          uMoonDir: { value: new THREE.Vector3(0, -1, 0) },
          uZenith: { value: linear(DEFAULT_SKY.zenithColor) },
          uHorizon: { value: linear(DEFAULT_SKY.horizonColor) },
          uGround: { value: linear(DEFAULT_SKY.groundColor) },
          uSunColor: { value: linear(DEFAULT_SKY.sunColor) },
          uMoonColor: { value: linear(DEFAULT_SKY.moonColor) },
          uCloudColor: { value: linear(DEFAULT_SKY.cloudColor) },
          uCloudShadow: { value: linear(DEFAULT_SKY.cloudShadowColor) },
          uCameraPos: { value: new THREE.Vector3() },
          uSunIntensity: { value: DEFAULT_SKY.sunIntensity },
          uMoonIntensity: { value: DEFAULT_SKY.moonIntensity },
          uStars: { value: DEFAULT_SKY.starIntensity },
          uTime: { value: 0 },
          uCloudCoverage: { value: DEFAULT_SKY.cloudCoverage },
          uCloudDensity: { value: DEFAULT_SKY.cloudDensity },
          uCloudSpeed: { value: DEFAULT_SKY.cloudSpeed },
          uCloudScale: { value: DEFAULT_SKY.cloudScale },
          uCloudHeight: { value: DEFAULT_SKY.cloudHeight },
          uCloudThickness: { value: DEFAULT_SKY.cloudThickness },
          uHaze: { value: DEFAULT_SKY.haze },
          uStorm: { value: 0 },
          uLightning: { value: 0 },
        },
      }),
    );
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -1000;
    this.group.add(this.dome);

    this.animeTexture = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}textures/anime-sky.jpg`);
    this.animeTexture.mapping = THREE.EquirectangularReflectionMapping;
    this.animeTexture.colorSpace = THREE.SRGBColorSpace;
    this.animeTexture.wrapS = THREE.RepeatWrapping;
    this.animeTexture.wrapT = THREE.ClampToEdgeWrapping;
    this.animeTexture.minFilter = THREE.LinearMipmapLinearFilter;
    this.animeTexture.magFilter = THREE.LinearFilter;

    const count = 1500;
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 46;
      positions[i * 3 + 1] = Math.random() * 46;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 46;
      seeds[i] = Math.random();
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
    this.weatherPoints = new THREE.Points(
      geometry,
      new THREE.ShaderMaterial({
        vertexShader: WEATHER_VERTEX,
        fragmentShader: WEATHER_FRAGMENT,
        transparent: true,
        depthWrite: false,
        toneMapped: true,
        uniforms: {
          uTime: { value: 0 },
          uIntensity: { value: 0 },
          uWind: { value: 0.3 },
          uMode: { value: 0 },
          uCamera: { value: new THREE.Vector3() },
          uColor: { value: linear("#b8d4ef") },
        },
      }),
    );
    this.weatherPoints.frustumCulled = false;
    this.weatherPoints.renderOrder = 10;
    this.group.add(this.weatherPoints);

    this.sunLight.castShadow = false;
    this.moonLight.castShadow = false;
    this.sunLight.target = this.sunTarget;
    this.moonLight.target = this.moonTarget;
    this.group.add(this.sunLight, this.sunTarget, this.moonLight, this.moonTarget, this.hemisphere);
    scene.add(this.group);
  }

  setSettings(settings: SkySettings, _weather: WeatherSettings): void {
    this.settings = { ...DEFAULT_SKY, ...settings };
  }

  setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  setDomeVisible(visible: boolean): void {
    this.dome.visible = visible;
  }

  get animeBackground(): THREE.Texture {
    return this.animeTexture;
  }

  get timeOfDay(): number {
    return this.settings.timeOfDay;
  }

  update(delta: number, camera: THREE.Camera, settings: SkySettings, weather: WeatherSettings): number {
    this.setSettings(settings, weather);
    if (this.settings.autoCycle) {
      this.settings.timeOfDay = (this.settings.timeOfDay + delta * this.settings.cycleSpeed * 0.02 + 24) % 24;
    }
    this.elapsed += delta;
    const sky = this.settings;
    const sun = sunDirection(sky.timeOfDay);
    const moon = sun.clone().multiplyScalar(-1);
    const cameraPos = camera.position;
    const far = camera instanceof THREE.PerspectiveCamera || camera instanceof THREE.OrthographicCamera ? camera.far : 1000;
    const radius = Math.max(120, far * 0.92);
    this.dome.scale.setScalar(radius);
    this.dome.position.copy(cameraPos);

    const storm = weather.mode === "storm" ? 1 : weather.mode === "cloudy" ? 0.28 : weather.mode === "rain" ? 0.55 : weather.mode === "snow" ? 0.42 : 0;
    if (weather.mode === "storm" && weather.lightning) {
      this.flashCooldown -= delta;
      if (this.flashCooldown <= 0) {
        this.flash = 1;
        this.flashCooldown = 1.4 + Math.random() * 4.5;
      }
      this.flash = Math.max(0, this.flash - delta * 3.8);
    } else {
      this.flash = Math.max(0, this.flash - delta * 4);
    }

    const uniforms = this.dome.material.uniforms;
    uniforms.uSunDir.value.copy(sun);
    uniforms.uMoonDir.value.copy(moon);
    uniforms.uZenith.value.copy(linear(sky.zenithColor));
    uniforms.uHorizon.value.copy(linear(sky.horizonColor));
    uniforms.uGround.value.copy(linear(sky.groundColor));
    uniforms.uSunColor.value.copy(linear(sky.sunColor));
    uniforms.uMoonColor.value.copy(linear(sky.moonColor));
    uniforms.uCloudColor.value.copy(linear(sky.cloudColor));
    uniforms.uCloudShadow.value.copy(linear(sky.cloudShadowColor));
    uniforms.uCameraPos.value.copy(cameraPos);
    uniforms.uSunIntensity.value = sky.sunIntensity * (weather.mode === "storm" ? 0.78 : 1);
    uniforms.uMoonIntensity.value = sky.moonIntensity;
    uniforms.uStars.value = sky.starIntensity * (1 - storm * 0.85);
    uniforms.uTime.value = this.elapsed;
    uniforms.uCloudCoverage.value = clamp01(sky.cloudCoverage + storm * 0.3 + weather.intensity * 0.08);
    uniforms.uCloudDensity.value = sky.cloudDensity * (1 + storm * 0.8 + weather.intensity * 0.4);
    uniforms.uCloudSpeed.value = sky.cloudSpeed * (1 + weather.wind * 1.4);
    uniforms.uCloudScale.value = sky.cloudScale;
    uniforms.uCloudHeight.value = sky.cloudHeight;
    uniforms.uCloudThickness.value = sky.cloudThickness;
    uniforms.uHaze.value = clamp01(sky.haze + weather.intensity * 0.12 + storm * 0.18);
    uniforms.uStorm.value = storm;
    uniforms.uLightning.value = this.flash;

    const sunUp = Math.max(0, sun.y + 0.12);
    const moonUp = Math.max(0, moon.y + 0.12);
    this.sunLight.position.copy(cameraPos).addScaledVector(sun, 120);
    this.sunLight.target.position.copy(cameraPos);
    this.sunLight.color.copy(linear(sky.sunColor));
    this.sunLight.intensity = sky.sunIntensity * sunUp * (1 - storm * 0.45);
    this.moonLight.position.copy(cameraPos).addScaledVector(moon, 120);
    this.moonLight.target.position.copy(cameraPos);
    this.moonLight.color.copy(linear(sky.moonColor));
    this.moonLight.intensity = sky.moonIntensity * moonUp;
    this.hemisphere.color.copy(linear(sky.horizonColor));
    this.hemisphere.groundColor.copy(linear(sky.groundColor));
    this.hemisphere.intensity = sky.ambientIntensity * (0.55 + sunUp * 0.7) + this.flash * 1.8;

    const rain = weather.mode === "rain" || weather.mode === "storm";
    const snow = weather.mode === "snow";
    const active = rain || snow;
    this.weatherPoints.visible = active && weather.intensity > 0.01;
    const weatherUniforms = this.weatherPoints.material.uniforms;
    weatherUniforms.uTime.value = this.elapsed;
    weatherUniforms.uIntensity.value = active ? Math.min(1.5, weather.intensity * (weather.mode === "storm" ? 1.25 : 0.9)) : 0;
    weatherUniforms.uWind.value = weather.wind * (weather.mode === "storm" ? 2.4 : 1);
    weatherUniforms.uMode.value = snow ? 1 : 0;
    weatherUniforms.uCamera.value.copy(cameraPos);
    weatherUniforms.uColor.value.copy(linear(snow ? "#eef7ff" : weather.mode === "storm" ? "#5b7895" : "#b8d4ef"));
    this.weatherPoints.position.set(0, 0, 0);

    return this.settings.timeOfDay;
  }

  dispose(): void {
    this.scene.remove(this.group);
    this.dome.geometry.dispose();
    this.dome.material.dispose();
    this.weatherPoints.geometry.dispose();
    this.weatherPoints.material.dispose();
  }
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}
