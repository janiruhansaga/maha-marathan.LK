import * as THREE from 'three';

export class SkyAndLighting {
  constructor(scene, graphicsPreset) {
    this.scene = scene;
    this.group = new THREE.Group();

    // Warm tropical Sri Lankan Avurudu morning fog
    this.scene.fog = new THREE.Fog(0xF6DFB8, graphicsPreset.fogNear, graphicsPreset.fogFar);
    this.scene.background = new THREE.Color(0x9FD2EE);

    // Sky Dome with golden-hour tropical gradient shader
    const skyGeo = new THREE.SphereGeometry(520, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x2F84C6) },
        midColor: { value: new THREE.Color(0x9CD1EC) },
        horizonColor: { value: new THREE.Color(0xFCE2B4) },
        sunDir: { value: new THREE.Vector3(0.48, 0.36, -0.79).normalize() }
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        uniform vec3 sunDir;
        varying vec3 vWorldDir;
        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.28, h));
          col = mix(col, topColor, smoothstep(0.24, 0.85, h));

          // Golden Avurudu morning sun glow
          float sunDot = max(dot(dir, normalize(sunDir)), 0.0);
          col += vec3(1.0, 0.88, 0.56) * pow(sunDot, 22.0) * 0.45;
          col += vec3(1.0, 0.96, 0.82) * smoothstep(0.9965, 0.9992, sunDot) * 0.9;

          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.group.add(this.skyDome);

    // Subtle fluffy tropical clouds (reused low-poly puffs)
    this._createClouds();

    // Hemisphere light (tropical blue sky + warm golden terracotta ground bounce)
    this.hemiLight = new THREE.HemisphereLight(0xC8E8FF, 0x8C6B43, 0.95);
    this.group.add(this.hemiLight);

    // Main Sunlight DirectionalLight (follows player so shadows stay sharp on low-VRAM GPUs)
    this.sunLight = new THREE.DirectionalLight(0xFFF1D0, 1.85);
    this.sunLight.position.set(38, 52, -32);
    this.sunLight.castShadow = graphicsPreset.shadows;
    this.sunLight.shadow.mapSize.set(graphicsPreset.shadowMapSize, graphicsPreset.shadowMapSize);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 150;
    const d = 36;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0008;
    this.group.add(this.sunLight);
    this.group.add(this.sunLight.target);

    this.scene.add(this.group);
  }

  _createClouds() {
    const cloudMat = new THREE.MeshBasicMaterial({
      color: 0xFFF8EB,
      transparent: true,
      opacity: 0.72,
      fog: false
    });
    const puffGeo = new THREE.SphereGeometry(1, 7, 5);
    this.cloudGroup = new THREE.Group();

    for (let i = 0; i < 14; i++) {
      const cluster = new THREE.Group();
      const angle = (i / 14) * Math.PI * 2;
      const radius = 210 + (i % 3) * 55;
      cluster.position.set(
        Math.cos(angle) * radius,
        85 + (i % 4) * 18,
        Math.sin(angle) * radius
      );
      for (let p = 0; p < 3; p++) {
        const mesh = new THREE.Mesh(puffGeo, cloudMat);
        mesh.position.set((p - 1) * 14, (p === 1 ? 4 : 0), (p % 2) * 5);
        mesh.scale.set(18 + (p === 1 ? 6 : 0), 7 + (p === 1 ? 3 : 0), 11);
        cluster.add(mesh);
      }
      this.cloudGroup.add(cluster);
    }
    this.group.add(this.cloudGroup);
  }

  update(anchorPos, dt) {
    // Keep sky dome & clouds centered around player
    this.skyDome.position.copy(anchorPos);
    this.cloudGroup.position.set(anchorPos.x, 0, anchorPos.z);
    this.cloudGroup.rotation.y += dt * 0.004;

    // Move shadow-casting directional sun cleanly with the runner
    this.sunLight.target.position.set(anchorPos.x, anchorPos.y, anchorPos.z - 12);
    this.sunLight.position.set(anchorPos.x + 36, anchorPos.y + 48, anchorPos.z - 42);
    this.sunLight.target.updateMatrixWorld();
  }

  dispose() {
    this.scene.remove(this.group);
  }
}
