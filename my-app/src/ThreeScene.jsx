import { useEffect, useRef } from 'react';
import * as THREE from 'three';

function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function damp(a, b, lambda, dt) {
  return lerp(a, b, 1 - Math.exp(-lambda * dt));
}

function smoothstep(t) {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

/* Generate crisp circular radial glow sprite in memory (no external textures needed) */
function createGlowTexture(innerColor, midColor) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.28, midColor);
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* Camera chapters along scroll progress (0.0 -> 1.0), inspired by Kage's damped camera rig */
const CAM_KEYS = [
  // Hero
  { p: 0.0, pos: [-1.4, 0.7, 9.5], look: [0.4, 0.15, -4.0], fov: 44 },
  // About
  { p: 0.2, pos: [1.8, 1.0, 1.5], look: [0.0, 0.0, -14.0], fov: 42 },
  // Skills
  { p: 0.4, pos: [-1.9, 1.6, -9.5], look: [0.3, 0.1, -24.0], fov: 45 },
  // Experience
  { p: 0.6, pos: [1.4, 2.2, -20.5], look: [0.0, -0.4, -35.0], fov: 43 },
  // Showcase
  { p: 0.82, pos: [-0.8, 1.2, -31.5], look: [0.0, 0.2, -46.0], fov: 41 },
  // Contact
  { p: 1.0, pos: [0.0, 0.8, -40.5], look: [0.0, 1.1, -58.0], fov: 40 },
];

function sampleCamera(prog) {
  const t = clamp(prog, 0, 1);
  let i = 0;
  while (i < CAM_KEYS.length - 2 && t > CAM_KEYS[i + 1].p) i++;
  const a = CAM_KEYS[i];
  const b = CAM_KEYS[i + 1];
  const span = Math.max(0.0001, b.p - a.p);
  const u = smoothstep((t - a.p) / span);
  return {
    px: lerp(a.pos[0], b.pos[0], u),
    py: lerp(a.pos[1], b.pos[1], u),
    pz: lerp(a.pos[2], b.pos[2], u),
    lx: lerp(a.look[0], b.look[0], u),
    ly: lerp(a.look[1], b.look[1], u),
    lz: lerp(a.look[2], b.look[2], u),
    fov: lerp(a.fov, b.fov, u),
  };
}

export default function ThreeScene() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isCoarse = window.matchMedia('(hover: none)').matches;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return undefined;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x030406);
    scene.fog = new THREE.FogExp2(0x040508, 0.032);

    const camera = new THREE.PerspectiveCamera(
      44,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.1,
      140
    );

    const disposables = [];
    const trackGeo = (g) => {
      disposables.push(g);
      return g;
    };
    const trackMat = (m) => {
      disposables.push(m);
      return m;
    };

    /* ─── LIGHTING (Obsidian darkness + crisp silver key + crimson rim) ─── */
    const ambient = new THREE.AmbientLight(0xdbe2f0, 0.42);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.5);
    keyLight.position.set(8, 14, 12);
    scene.add(keyLight);

    const rimCrimson = new THREE.PointLight(0xe63030, 5.5, 42, 1.6);
    rimCrimson.position.set(-4.5, 2.2, -6);
    scene.add(rimCrimson);

    const horizonGlow = new THREE.PointLight(0xe63030, 9.0, 55, 1.4);
    horizonGlow.position.set(0, 3.2, -55);
    scene.add(horizonGlow);

    const coolFill = new THREE.PointLight(0x9cb4e8, 3.2, 36, 1.6);
    coolFill.position.set(5, 3, -24);
    scene.add(coolFill);

    /* ─── 1. HERO SCULPTURAL ORBITAL DATA CORE ─── */
    const heroGroup = new THREE.Group();
    heroGroup.position.set(1.6, 0.35, 1.2);
    scene.add(heroGroup);

    const coreGeo = trackGeo(new THREE.IcosahedronGeometry(1.45, 1));
    const coreSolidMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0b0c10,
        roughness: 0.25,
        metalness: 0.88,
        flatShading: true,
      })
    );
    const coreMesh = new THREE.Mesh(coreGeo, coreSolidMat);
    heroGroup.add(coreMesh);

    const coreWireGeo = trackGeo(new THREE.IcosahedronGeometry(1.52, 1));
    const coreWireMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        wireframe: true,
        transparent: true,
        opacity: 0.16,
      })
    );
    const coreWire = new THREE.Mesh(coreWireGeo, coreWireMat);
    heroGroup.add(coreWire);

    const innerPulseGeo = trackGeo(new THREE.OctahedronGeometry(0.68, 0));
    const innerPulseMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xe63030,
        wireframe: true,
        transparent: true,
        opacity: 0.72,
      })
    );
    const innerPulse = new THREE.Mesh(innerPulseGeo, innerPulseMat);
    heroGroup.add(innerPulse);

    const ring1Geo = trackGeo(new THREE.TorusGeometry(2.35, 0.014, 16, 110));
    const ring1Mat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.28,
      })
    );
    const ring1 = new THREE.Mesh(ring1Geo, ring1Mat);
    ring1.rotation.x = Math.PI * 0.36;
    ring1.rotation.y = Math.PI * 0.14;
    heroGroup.add(ring1);

    const ring2Geo = trackGeo(new THREE.TorusGeometry(2.9, 0.012, 16, 120));
    const ring2Mat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xe63030,
        transparent: true,
        opacity: 0.45,
      })
    );
    const ring2 = new THREE.Mesh(ring2Geo, ring2Mat);
    ring2.rotation.x = -Math.PI * 0.28;
    ring2.rotation.y = -Math.PI * 0.24;
    heroGroup.add(ring2);

    /* ─── 2. PROCEDURAL RIPPLING DATA TERRAIN (GROUND PLANE) ─── */
    const terrainGeo = trackGeo(new THREE.PlaneGeometry(76, 86, 68, 76));
    terrainGeo.rotateX(-Math.PI / 2);
    const terrainBaseY = new Float32Array(terrainGeo.attributes.position.count);
    const tPos = terrainGeo.attributes.position;
    for (let i = 0; i < tPos.count; i++) {
      const x = tPos.getX(i);
      const z = tPos.getZ(i);
      const canyon = Math.pow(clamp(Math.abs(x) / 14, 0, 1.5), 1.7) * 2.1;
      const base = canyon + Math.sin(x * 0.35) * Math.cos(z * 0.28) * 0.32;
      terrainBaseY[i] = base;
      tPos.setY(i, base);
    }
    terrainGeo.computeVertexNormals();

    const terrainWireMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        wireframe: true,
        transparent: true,
        opacity: 0.07,
      })
    );
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainWireMat);
    terrainMesh.position.set(0, -3.9, -25);
    scene.add(terrainMesh);

    const floorMirrorGeo = trackGeo(new THREE.PlaneGeometry(76, 86));
    floorMirrorGeo.rotateX(-Math.PI / 2);
    const floorMirrorMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x050608,
        roughness: 0.38,
        metalness: 0.72,
      })
    );
    const floorMirror = new THREE.Mesh(floorMirrorGeo, floorMirrorMat);
    floorMirror.position.set(0, -4.02, -25);
    scene.add(floorMirror);

    /* ─── 3. ARCHITECTURAL GATEWAY RINGS & DATA MONOLITHS ALONG SCROLL PATH ─── */
    const portals = [];
    const portalGeo = trackGeo(new THREE.TorusGeometry(6.8, 0.018, 12, 96));
    const portalAccentGeo = trackGeo(new THREE.TorusGeometry(7.05, 0.01, 10, 96));
    for (let i = 0; i < 6; i++) {
      const group = new THREE.Group();
      const z = -6 - i * 8.2;
      group.position.set(i % 2 === 0 ? 0.5 : -0.5, 0.2, z);

      const mWhite = trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.14,
        })
      );
      const ringA = new THREE.Mesh(portalGeo, mWhite);
      ringA.rotation.z = i * 0.4;
      group.add(ringA);

      if (i % 2 === 1) {
        const mRed = trackMat(
          new THREE.MeshBasicMaterial({
            color: 0xe63030,
            transparent: true,
            opacity: 0.24,
          })
        );
        const ringB = new THREE.Mesh(portalAccentGeo, mRed);
        group.add(ringB);
      }

      scene.add(group);
      portals.push(group);
    }

    /* Suspended Neural Data Nodes & Filaments in Mid-Corridor */
    const neuralGroup = new THREE.Group();
    scene.add(neuralGroup);
    const nodeGeo = trackGeo(new THREE.OctahedronGeometry(0.2, 0));
    const nodePositions = [];
    const nodeMeshes = [];

    for (let i = 0; i < 24; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const x = side * (2.6 + ((i * 1.73) % 4.2));
      const y = -1.3 + ((i * 1.19) % 3.8);
      const z = -3.5 - i * 1.95;
      const isCrimson = i % 4 === 0;
      const mat = trackMat(
        new THREE.MeshStandardMaterial({
          color: isCrimson ? 0xe63030 : 0xffffff,
          emissive: isCrimson ? 0x601010 : 0x181c24,
          roughness: 0.25,
          metalness: 0.85,
          transparent: true,
          opacity: isCrimson ? 0.9 : 0.72,
        })
      );
      const mesh = new THREE.Mesh(nodeGeo, mat);
      mesh.position.set(x, y, z);
      const sc = 0.65 + ((i * 0.37) % 0.9);
      mesh.scale.setScalar(sc);
      neuralGroup.add(mesh);
      nodePositions.push(new THREE.Vector3(x, y, z));
      nodeMeshes.push({ mesh, baseY: y, phase: i * 0.7, speed: 0.7 + (i % 3) * 0.25 });
    }

    const linePts = [];
    for (let i = 0; i < nodePositions.length; i++) {
      for (let j = i + 1; j < nodePositions.length; j++) {
        if (nodePositions[i].distanceTo(nodePositions[j]) < 7.2) {
          linePts.push(nodePositions[i], nodePositions[j]);
        }
      }
    }
    const lineGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(linePts));
    const lineMat = trackMat(
      new THREE.LineBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.085,
      })
    );
    const neuralLines = new THREE.LineSegments(lineGeo, lineMat);
    neuralGroup.add(neuralLines);

    /* ─── 4. DISTANT CRIMSON ECLIPSE HORIZON (HOMAGE TO KAGE SANCTUARY MOON) ─── */
    const eclipseGroup = new THREE.Group();
    eclipseGroup.position.set(0, 2.2, -59);
    scene.add(eclipseGroup);

    const moonDiskGeo = trackGeo(new THREE.SphereGeometry(4.2, 48, 32));
    const moonDiskMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x050507,
      })
    );
    eclipseGroup.add(new THREE.Mesh(moonDiskGeo, moonDiskMat));

    const coronaGeo = trackGeo(new THREE.RingGeometry(4.28, 4.42, 96));
    const coronaMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xe63030,
        transparent: true,
        opacity: 0.75,
        side: THREE.DoubleSide,
      })
    );
    eclipseGroup.add(new THREE.Mesh(coronaGeo, coronaMat));

    const haloOuterGeo = trackGeo(new THREE.RingGeometry(4.42, 5.9, 96));
    const haloOuterMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xe63030,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
      })
    );
    eclipseGroup.add(new THREE.Mesh(haloOuterGeo, haloOuterMat));

    /* ─── 5. FLOATING ATMOSPHERIC MOTES & CRIMSON EMBERS (KAGE STYLE) ─── */
    const whiteTex = createGlowTexture('rgba(255,255,255,1)', 'rgba(220,230,255,0.35)');
    const redTex = createGlowTexture('rgba(255,120,100,1)', 'rgba(230,48,48,0.45)');
    disposables.push(whiteTex, redTex);

    function createParticleField(count, tex, size, opacity, spreadZ, colorHex) {
      const geo = trackGeo(new THREE.BufferGeometry());
      const positions = new Float32Array(count * 3);
      const phases = new Float32Array(count);
      const speeds = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        positions[i * 3] = (Math.random() - 0.5) * 28;
        positions[i * 3 + 1] = -3.8 + Math.random() * 11.5;
        positions[i * 3 + 2] = 10 - Math.random() * spreadZ;
        phases[i] = Math.random() * Math.PI * 2;
        speeds[i] = 0.25 + Math.random() * 0.65;
      }
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const mat = trackMat(
        new THREE.PointsMaterial({
          color: colorHex,
          map: tex,
          size,
          transparent: true,
          opacity,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          sizeAttenuation: true,
        })
      );
      const points = new THREE.Points(geo, mat);
      scene.add(points);
      return { geo, positions, phases, speeds, count };
    }

    const dustField = createParticleField(360, whiteTex, 0.16, 0.58, 70, 0xffffff);
    const emberField = createParticleField(150, redTex, 0.26, 0.78, 68, 0xff4444);

    /* ─── DAMPED RIG STATE & PERFORMANCE GOVERNOR ─── */
    const rig = {
      prog: 0,
      smooth: 0,
      mx: 0,
      my: 0,
      tmx: 0,
      tmy: 0,
    };

    const perf = {
      scale: 1,
      acc: 0,
      n: 0,
      locked: false,
    };

    const getScrollProgress = () => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      return clamp(window.scrollY / maxScroll, 0, 1);
    };

    const resize = () => {
      const w = window.innerWidth;
      const h = Math.max(1, window.innerHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75) * perf.scale;
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };

    const onMouseMove = (e) => {
      if (isCoarse || reduceMotion) return;
      rig.tmx = (e.clientX / window.innerWidth - 0.5) * 2;
      rig.tmy = (e.clientY / window.innerHeight - 0.5) * 2;
    };

    const onScroll = () => {
      rig.prog = getScrollProgress();
    };

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });

    rig.prog = getScrollProgress();
    rig.smooth = rig.prog;
    resize();

    let rafId = 0;
    let running = true;
    let tPrev = performance.now();
    let elapsed = 0;

    const onVisibility = () => {
      if (document.hidden) {
        running = false;
        cancelAnimationFrame(rafId);
      } else if (!running) {
        running = true;
        tPrev = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    function tick(now) {
      if (!running) return;
      const rawDt = (now - tPrev) / 1000 || 0;
      const dt = Math.min(rawDt, 0.05);
      tPrev = now;
      if (!reduceMotion) elapsed += dt;

      if (!perf.locked && elapsed > 2.2) {
        perf.acc += rawDt;
        perf.n += 1;
        if (perf.n >= 45 || perf.acc > 1.0) {
          const avg = perf.acc / perf.n;
          perf.acc = 0;
          perf.n = 0;
          if (avg > 0.026 && perf.scale > 0.6) {
            perf.scale = Math.max(0.6, perf.scale * 0.85);
            resize();
          } else {
            perf.locked = true;
          }
        }
      }

      rig.prog = getScrollProgress();
      rig.smooth = reduceMotion ? rig.prog : damp(rig.smooth, rig.prog, 5.2, dt);
      rig.mx = reduceMotion ? 0 : damp(rig.mx, rig.tmx, 2.8, dt);
      rig.my = reduceMotion ? 0 : damp(rig.my, rig.tmy, 2.8, dt);

      const camPose = sampleCamera(rig.smooth);
      const isNarrow = window.innerWidth < 900;
      const heroShiftX = isNarrow ? 0 : camPose.px;
      camera.position.set(
        heroShiftX + rig.mx * 0.72,
        camPose.py - rig.my * 0.36,
        camPose.pz
      );
      camera.lookAt(
        camPose.lx + rig.mx * 0.35,
        camPose.ly - rig.my * 0.25,
        camPose.lz
      );
      if (Math.abs(camera.fov - camPose.fov) > 0.02) {
        camera.fov = camPose.fov;
        camera.updateProjectionMatrix();
      }

      heroGroup.position.x = isNarrow ? 0 : 1.75;
      heroGroup.position.y = 0.32 + Math.sin(elapsed * 0.9) * 0.16;
      coreMesh.rotation.y = elapsed * 0.24;
      coreMesh.rotation.x = elapsed * 0.14;
      coreWire.rotation.y = elapsed * 0.24;
      coreWire.rotation.x = elapsed * 0.14;
      innerPulse.rotation.y = -elapsed * 0.55;
      innerPulse.rotation.z = elapsed * 0.38;
      ring1.rotation.z = elapsed * 0.32;
      ring2.rotation.z = -elapsed * 0.25;

      const posAttr = terrainGeo.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        const x = posAttr.getX(i);
        const z = posAttr.getZ(i);
        const wave = Math.sin(x * 0.28 + elapsed * 0.85) * Math.cos(z * 0.24 + elapsed * 0.65) * 0.18;
        posAttr.setY(i, terrainBaseY[i] + wave);
      }
      posAttr.needsUpdate = true;

      for (let i = 0; i < portals.length; i++) {
        portals[i].rotation.z = elapsed * (i % 2 === 0 ? 0.08 : -0.07) + i * 0.3;
      }

      for (let i = 0; i < nodeMeshes.length; i++) {
        const n = nodeMeshes[i];
        n.mesh.rotation.y = elapsed * n.speed;
        n.mesh.rotation.x = elapsed * n.speed * 0.6;
        n.mesh.position.y = n.baseY + Math.sin(elapsed * n.speed + n.phase) * 0.22;
      }

      if (!reduceMotion) {
        const dPos = dustField.geo.attributes.position;
        for (let i = 0; i < dustField.count; i++) {
          let y = dPos.getY(i) + dt * 0.16 * dustField.speeds[i];
          const x = dPos.getX(i) + Math.sin(elapsed * 0.5 + dustField.phases[i]) * dt * 0.12;
          if (y > 7.8) y = -3.8;
          dPos.setXY(i, x, y);
        }
        dPos.needsUpdate = true;

        const ePos = emberField.geo.attributes.position;
        for (let i = 0; i < emberField.count; i++) {
          let y = ePos.getY(i) + dt * 0.42 * emberField.speeds[i];
          const x = ePos.getX(i) + Math.sin(elapsed * 0.9 + emberField.phases[i]) * dt * 0.28;
          if (y > 7.8) y = -3.8;
          ePos.setXY(i, x, y);
        }
        ePos.needsUpdate = true;
      }

      haloOuterMat.opacity = 0.11 + Math.sin(elapsed * 1.4) * 0.04;

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(tick);
    }

    rafId = requestAnimationFrame(tick);

    return () => {
      running = false;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', onVisibility);
      disposables.forEach((d) => {
        if (d && typeof d.dispose === 'function') d.dispose();
      });
      renderer.dispose();
    };
  }, []);

  return (
    <>
      <canvas ref={canvasRef} className="three-bg-canvas" aria-hidden="true" />
      <div className="three-bg-vignette" aria-hidden="true" />
    </>
  );
}
