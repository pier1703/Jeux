// La caméra suit le chat quelle que soit l'altitude (ville en haut, port 10 m plus bas).
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CameraRig } from '../src/camera';

function settle(rig: CameraRig, cat: { x: number; y: number; z: number }, seconds = 4) {
  for (let t = 0; t < seconds; t += 1 / 60) rig.update(1 / 60, cat, { x: 0, y: 0 }, 0, { heading: 0, amount: 0 });
}

describe('caméra', () => {
  it('redescend avec le chat (haut du phare → quai)', () => {
    const cam = new THREE.PerspectiveCamera();
    const rig = new CameraRig(cam, () => []);
    rig.snap(-33, 2.6, -66.8);
    settle(rig, { x: -33, y: 2.6, z: -66.8 });
    settle(rig, { x: -34, y: -10, z: -60 });
    expect(cam.position.y).toBeLessThan(-10 + 3);
    expect(cam.position.y).toBeGreaterThan(-10);
    const d = cam.position.distanceTo(new THREE.Vector3(-34, -9.55, -60));
    expect(d).toBeLessThan(rig.distance + 0.1);
  });
  it('reste au-dessus du sol en contre-plongée', () => {
    const cam = new THREE.PerspectiveCamera();
    const rig = new CameraRig(cam, () => []);
    rig.pitch = -0.15;
    rig.distance = 7;
    rig.snap(0, 0, 0);
    settle(rig, { x: 0, y: 0, z: 0 });
    expect(cam.position.y).toBeGreaterThanOrEqual(0.25 - 1e-6);
  });
});
