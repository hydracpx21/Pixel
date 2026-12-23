import * as THREE from "three";
import type { PlayerComponent } from "./types";

export interface PlayerInputState {
  forward: number;
  strafe: number;
  sprint: boolean;
  jump: boolean;
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

const shortestAngle = (from: number, to: number): number => {
  let diff = (to - from) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
};

/**
 * Character controller used only while the scene is playing. It owns the render
 * camera and moves the player node along the ground with a downward raycast, so
 * it works with any mesh collider without requiring a rigid body.
 */
export class PlayerController {
  readonly camera: THREE.PerspectiveCamera;
  readonly object: THREE.Object3D;
  private config: PlayerComponent;
  private getColliders: () => THREE.Object3D[];
  private raycaster = new THREE.Raycaster();
  private down = new THREE.Vector3(0, -1, 0);
  private velocityY = 0;
  private yaw = 0;
  private pitch = -0.16;
  private grounded = true;
  private groundY = 0;
  private radius = 0.35;
  private height = 2;
  private footOffset = 0;
  private readonly desired = new THREE.Vector3();
  private readonly move = new THREE.Vector3();
  private readonly forward = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly origin = new THREE.Vector3();
  private readonly lookDir = new THREE.Vector3();
  private readonly target = new THREE.Vector3();

  constructor(
    config: PlayerComponent,
    object: THREE.Object3D,
    getColliders: () => THREE.Object3D[],
  ) {
    this.config = config;
    this.object = object;
    this.getColliders = getColliders;
    this.yaw = object.rotation.y;
    this.camera = new THREE.PerspectiveCamera(config.cameraFov, 1, 0.1, 2000);
    this.camera.rotation.order = "YXZ";
    this.measure(object);
    this.syncCamera(0, true);
  }

  resize(aspect: number): void {
    this.camera.aspect = Math.max(0.0001, aspect);
    this.camera.updateProjectionMatrix();
  }

  setConfig(config: PlayerComponent): void {
    this.config = config;
    this.camera.fov = config.cameraFov;
    this.camera.updateProjectionMatrix();
  }

  applyLook(deltaX: number, deltaY: number): void {
    const sensitivity = this.config.lookSensitivity;
    this.yaw -= deltaX * sensitivity;
    this.pitch = clamp(this.pitch - deltaY * sensitivity, -1.3, 1.2);
  }

  update(delta: number, input: PlayerInputState): void {
    const config = this.config;
    this.forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this.right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    this.move
      .copy(this.forward).multiplyScalar(input.forward)
      .addScaledVector(this.right, input.strafe);
    const moving = this.move.lengthSq() > 0.0001;
    if (this.move.lengthSq() > 1) this.move.normalize();

    const speed = config.speed * (input.sprint ? config.sprintMultiplier : 1);
    const distance = speed * delta;
    if (moving && distance > 0) {
      const allowed = this.resolveWall(distance);
      this.object.position.addScaledVector(this.move, allowed);
    }

    if (input.jump && this.grounded) {
      this.velocityY = config.jumpVelocity;
      this.grounded = false;
    }
    this.velocityY -= config.gravity * delta;
    this.object.position.y += this.velocityY * delta;
    this.resolveGround();

    if (config.rotateToMove && moving) {
      const targetYaw = Math.atan2(this.move.x, this.move.z);
      this.object.rotation.y += shortestAngle(this.object.rotation.y, targetYaw) * (1 - Math.exp(-14 * delta));
    }

    this.syncCamera(delta, false);
  }

  isGrounded(): boolean {
    return this.grounded;
  }

  private measure(object: THREE.Object3D): void {
    const box = new THREE.Box3().setFromObject(object);
    if (box.isEmpty()) return;
    const size = box.getSize(new THREE.Vector3());
    this.height = Math.max(0.6, size.y);
    this.radius = Math.max(0.2, Math.min(size.x, size.z) * 0.5);
    this.footOffset = box.min.y - object.position.y;
  }

  private resolveWall(distance: number): number {
    this.origin.copy(this.object.position);
    this.origin.y += this.footOffset + this.height * 0.5;
    this.raycaster.set(this.origin, this.move);
    this.raycaster.far = distance + this.radius;
    const hit = this.raycaster
      .intersectObjects(this.getColliders(), true)
      .find((item) => !item.object.userData.outline && !item.object.userData.playerBody);
    if (!hit) return distance;
    return clamp(hit.distance - this.radius, 0, distance);
  }

  private resolveGround(): void {
    this.origin.copy(this.object.position);
    this.origin.y += Math.max(1.2, this.height);
    this.raycaster.set(this.origin, this.down);
    this.raycaster.far = 1000;
    const hit = this.raycaster
      .intersectObjects(this.getColliders(), true)
      .find((item) => !item.object.userData.outline && !item.object.userData.playerBody);
    if (!hit) {
      this.grounded = false;
      return;
    }
    const groundY = hit.point.y;
    const feet = this.object.position.y + this.footOffset;
    const stepUp = groundY - feet;
    if (this.velocityY <= 0 && feet <= groundY + 0.06) {
      this.object.position.y = groundY - this.footOffset;
      this.velocityY = 0;
      this.grounded = true;
      this.groundY = groundY;
      return;
    }
    if (this.grounded && this.velocityY <= 0 && stepUp > 0 && stepUp <= 0.45) {
      this.object.position.y = groundY - this.footOffset;
      this.velocityY = 0;
      this.groundY = groundY;
      return;
    }
    this.grounded = false;
  }

  private syncCamera(delta: number, snap: boolean): void {
    const config = this.config;
    const position = this.object.position;
    const feetY = position.y + this.footOffset;
    this.target.set(position.x, feetY + config.cameraHeight, position.z);
    if (config.cameraMode === "first") {
      this.camera.position.set(position.x, feetY + config.eyeHeight, position.z);
      this.camera.rotation.set(this.pitch, this.yaw, 0);
      return;
    }
    this.lookDir.set(
      -Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * Math.cos(this.pitch),
    );
    this.desired.copy(this.target).addScaledVector(this.lookDir, -config.cameraDistance);
    if (this.desired.y < this.groundY + 0.5) this.desired.y = this.groundY + 0.5;
    if (snap) this.camera.position.copy(this.desired);
    else this.camera.position.lerp(this.desired, 1 - Math.exp(-16 * delta));
    this.camera.rotation.set(this.pitch, this.yaw, 0);
  }
}
