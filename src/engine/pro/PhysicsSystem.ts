import * as THREE from "three";
import * as CANNON from "cannon-es";
import { Box as PlanckBox, Circle as PlanckCircle, Vec2 as PlanckVec2, World as PlanckWorld } from "planck";
import type { BodyShape, BodyType, PhysicsBodyInfo, Workspace } from "./types";

export interface PhysicsNode {
  id: string;
  name: string;
  workspace: Workspace;
  object: THREE.Object3D;
  type: BodyType;
  shape: BodyShape;
  mass: number;
  friction: number;
  restitution: number;
  gravityScale: number;
  linearDamping: number;
  angularDamping: number;
  offsetY: number;
  debug: boolean;
  size: [number, number, number];
  center: [number, number, number];
}

interface BodyEntry {
  node: PhysicsNode;
  body: CANNON.Body | unknown;
  debugMesh: THREE.Mesh;
}

export class PhysicsSystem {
  readonly workspace: Workspace;
  readonly scene: THREE.Scene;
  readonly debugGroup = new THREE.Group();
  readonly entries = new Map<string, BodyEntry>();
  collisions = 0;
  private world3: CANNON.World | null = null;
  private world2: PlanckWorld | null = null;
  private contactMaterials = new Map<string, CANNON.Material>();
  private iterations: number;
  private globalDebug: boolean;
  private onCollision?: (a: string, b: string) => void;

  constructor(
    workspace: Workspace,
    scene: THREE.Scene,
    gravity: [number, number, number],
    iterations: number,
    debug: boolean,
    onCollision?: (a: string, b: string) => void,
  ) {
    this.workspace = workspace;
    this.scene = scene;
    this.iterations = iterations;
    this.globalDebug = debug;
    this.onCollision = onCollision;
    this.debugGroup.name = "Physics Debug";
    this.debugGroup.visible = debug;
    this.scene.add(this.debugGroup);

    if (workspace === "3d") {
      this.world3 = new CANNON.World({ gravity: new CANNON.Vec3(...gravity) });
      this.world3.allowSleep = true;
      (this.world3.solver as unknown as { iterations: number }).iterations = iterations;
      this.world3.addEventListener("beginContact", (event: { bodyA: CANNON.Body; bodyB: CANNON.Body }) => {
        this.collisions += 1;
        const a = String((event.bodyA as unknown as { userData?: { nodeName?: string } }).userData?.nodeName ?? "corpo");
        const b = String((event.bodyB as unknown as { userData?: { nodeName?: string } }).userData?.nodeName ?? "corpo");
        this.onCollision?.(a, b);
      });
    } else {
      this.world2 = new PlanckWorld({ gravity: new PlanckVec2(gravity[0], gravity[1]) });
      const anyWorld = this.world2 as unknown as {
        on?: (name: string, callback: () => void) => void;
      };
      anyWorld.on?.("begin-contact", () => {
        this.collisions += 1;
      });
    }
  }

  add(node: PhysicsNode): void {
    if (this.entries.has(node.id)) return;
    const entry =
      this.workspace === "3d" ? this.add3D(node) : this.add2D(node);
    if (!entry) return;
    this.entries.set(node.id, entry);
    const debugMaterial = new THREE.MeshBasicMaterial({
      color: node.type === "static" ? 0x56d6ff : 0xffc857,
      wireframe: true,
      transparent: true,
      opacity: 0.8,
    });
    const geometry =
      this.workspace === "3d"
        ? node.shape === "sphere"
          ? new THREE.SphereGeometry(Math.max(0.05, Math.max(...node.size) / 2), 14, 10)
          : new THREE.BoxGeometry(node.size[0], node.size[1], node.size[2])
        : node.shape === "circle"
          ? new THREE.CircleGeometry(Math.max(0.05, Math.max(...node.size) / 2), 20)
          : new THREE.PlaneGeometry(node.size[0], node.size[1]);
    entry.debugMesh = new THREE.Mesh(geometry, debugMaterial);
    entry.debugMesh.renderOrder = 10;
    entry.debugMesh.userData.physicsDebug = true;
    this.debugGroup.add(entry.debugMesh);
    this.syncEntry(entry);
    this.syncDebug(entry);
    if (this.workspace === "3d") this.buildContactMaterials();
  }

  private add3D(node: PhysicsNode): BodyEntry | null {
    if (!this.world3) return null;
    const worldPos = new THREE.Vector3();
    node.object.getWorldPosition(worldPos);
    const worldQuat = new THREE.Quaternion();
    node.object.getWorldQuaternion(worldQuat);
    const center = new THREE.Vector3(...node.center).applyQuaternion(worldQuat);
    const shape =
      node.shape === "sphere"
        ? new CANNON.Sphere(Math.max(0.05, Math.max(...node.size) / 2))
        : new CANNON.Box(
            new CANNON.Vec3(
              Math.max(0.03, node.size[0] / 2),
              node.shape === "plane" ? Math.max(0.1, node.size[1] / 2) : Math.max(0.03, node.size[1] / 2),
              Math.max(0.03, node.size[2] / 2),
            ),
          );
    const body = new CANNON.Body({
      mass: node.type === "dynamic" ? Math.max(0.01, node.mass) : 0,
      type:
        node.type === "static"
          ? CANNON.Body.STATIC
          : node.type === "kinematic"
            ? CANNON.Body.KINEMATIC
            : CANNON.Body.DYNAMIC,
      position: new CANNON.Vec3(worldPos.x + center.x, worldPos.y + center.y + node.offsetY, worldPos.z + center.z),
      shape,
      material: this.materialFor(node),
      linearDamping: node.linearDamping,
      angularDamping: node.angularDamping,
      allowSleep: true,
    });
    body.quaternion.set(worldQuat.x, worldQuat.y, worldQuat.z, worldQuat.w);
    body.sleepSpeedLimit = 0.15;
    body.sleepTimeLimit = 0.6;
    (body as unknown as { userData: { nodeId: string; nodeName: string } }).userData = { nodeId: node.id, nodeName: node.name };
    this.world3.addBody(body);
    return { node, body, debugMesh: new THREE.Mesh() };
  }

  private add2D(node: PhysicsNode): BodyEntry | null {
    if (!this.world2) return null;
    const worldPos = new THREE.Vector3();
    node.object.getWorldPosition(worldPos);
    const shape =
      node.shape === "circle"
        ? new PlanckCircle(Math.max(0.05, Math.max(...node.size) / 2))
        : new PlanckBox(Math.max(0.05, node.size[0] / 2), Math.max(0.05, node.size[1] / 2));
    const body = this.world2.createBody({
      type: node.type,
      position: new PlanckVec2(worldPos.x + node.center[0], worldPos.y + node.center[1] + node.offsetY),
      angle: node.object.rotation.z,
      linearDamping: node.linearDamping,
      angularDamping: node.angularDamping,
      fixedRotation: false,
    });
    body.createFixture({
      shape,
      density: node.type === "dynamic" ? Math.max(0.01, node.mass) : 0,
      friction: node.friction,
      restitution: node.restitution,
    });
    const anyBody = body as unknown as { setGravityScale?: (value: number) => void };
    anyBody.setGravityScale?.(node.gravityScale);
    return { node, body, debugMesh: new THREE.Mesh() };
  }

  private materialFor(node: PhysicsNode): CANNON.Material {
    let material = this.contactMaterials.get(node.id);
    if (!material) {
      material = new CANNON.Material(node.id);
      this.contactMaterials.set(node.id, material);
    }
    return material;
  }

  private buildContactMaterials(): void {
    if (!this.world3) return;
    const entries = [...this.entries.values()];
    for (let i = 0; i < entries.length; i += 1) {
      for (let j = i + 1; j < entries.length; j += 1) {
        const a = entries[i];
        const b = entries[j];
        const bodyA = a.body as CANNON.Body;
        const bodyB = b.body as CANNON.Body;
        if (bodyA.type === CANNON.Body.STATIC && bodyB.type === CANNON.Body.STATIC) continue;
        this.world3.addContactMaterial(
          new CANNON.ContactMaterial(bodyA.material as CANNON.Material, bodyB.material as CANNON.Material, {
            friction: Math.max(a.node.friction, b.node.friction),
            restitution: Math.min(1, (a.node.restitution + b.node.restitution) / 2),
          }),
        );
      }
    }
  }

  step(delta: number): void {
    const clamped = Math.min(delta, 1 / 20);
    if (this.world3) {
      this.world3.step(1 / 60, clamped, 5);
    } else if (this.world2) {
      this.world2.step(1 / 60, Math.max(3, this.iterations), 4);
    }
    this.entries.forEach((entry) => this.syncEntry(entry));
  }

  private syncEntry(entry: BodyEntry): void {
    const { node } = entry;
    if (node.type === "static") {
      this.syncDebug(entry);
      return;
    }
    if (node.type === "kinematic") {
      const worldPos = new THREE.Vector3();
      const worldQuat = new THREE.Quaternion();
      node.object.getWorldPosition(worldPos);
      node.object.getWorldQuaternion(worldQuat);
      if (this.workspace === "3d") {
        const body = entry.body as CANNON.Body;
        const center = new THREE.Vector3(...node.center).applyQuaternion(worldQuat);
        body.position.set(worldPos.x + center.x, worldPos.y + center.y + node.offsetY, worldPos.z + center.z);
        body.quaternion.set(worldQuat.x, worldQuat.y, worldQuat.z, worldQuat.w);
        body.velocity.setZero();
        body.angularVelocity.setZero();
      } else {
        const body = entry.body as unknown as {
          setPosition: (p: PlanckVec2) => void;
          setAngle: (a: number) => void;
        };
        body.setPosition(new PlanckVec2(worldPos.x + node.center[0], worldPos.y + node.center[1] + node.offsetY));
        body.setAngle(node.object.rotation.z);
      }
      return;
    }
    if (node.type !== "dynamic") return;
    if (this.workspace === "3d") {
      const body = entry.body as CANNON.Body;
      const quat = new THREE.Quaternion(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w);
      const center = new THREE.Vector3(...node.center).applyQuaternion(quat);
      const world = new THREE.Vector3(body.position.x - center.x, body.position.y - center.y - node.offsetY, body.position.z - center.z);
      const parent = node.object.parent;
      if (parent) parent.worldToLocal(world);
      node.object.position.copy(world);
      node.object.quaternion.copy(quat);
    } else {
      const body = entry.body as unknown as {
        getPosition: () => PlanckVec2;
        getAngle: () => number;
      };
      const position = body.getPosition();
      const world = new THREE.Vector3(position.x - node.center[0], position.y - node.center[1] - node.offsetY, node.object.position.z);
      const parent = node.object.parent;
      if (parent) parent.worldToLocal(world);
      node.object.position.x = world.x;
      node.object.position.y = world.y;
      node.object.rotation.z = body.getAngle();
    }
    this.syncDebug(entry);
  }

  private syncDebug(entry: BodyEntry): void {
    if (!this.globalDebug || !entry.node.debug) {
      entry.debugMesh.visible = false;
      return;
    }
    entry.debugMesh.visible = true;
    const center = new THREE.Vector3(...entry.node.center).applyQuaternion(entry.node.object.quaternion);
    entry.debugMesh.position.copy(entry.node.object.position).add(center);
    entry.debugMesh.quaternion.copy(entry.node.object.quaternion);
    if (this.workspace === "2d") {
      entry.debugMesh.position.z += 0.5;
      entry.debugMesh.rotation.z = entry.node.object.rotation.z;
    }
  }

  setDebug(enabled: boolean): void {
    this.globalDebug = enabled;
    this.debugGroup.visible = enabled;
    this.entries.forEach((entry) => this.syncDebug(entry));
  }

  setGravity(gravity: [number, number, number]): void {
    if (this.world3) this.world3.gravity.set(...gravity);
    if (this.world2) {
      const anyWorld = this.world2 as unknown as { setGravity?: (v: PlanckVec2) => void };
      anyWorld.setGravity?.(new PlanckVec2(gravity[0], gravity[1]));
    }
  }

  getBodies(): PhysicsBodyInfo[] {
    return [...this.entries.values()].map((entry) => ({
      nodeId: entry.node.id,
      name: entry.node.name,
      type: entry.node.type,
      shape: entry.node.shape,
    }));
  }

  dispose(): void {
    this.scene.remove(this.debugGroup);
    this.debugGroup.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        const material = child.material;
        if (Array.isArray(material)) material.forEach((item) => item.dispose());
        else material.dispose();
      }
    });
    this.debugGroup.clear();
    this.entries.clear();
    this.world3 = null;
    this.world2 = null;
  }
}
