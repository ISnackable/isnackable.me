import {
  CanvasTexture,
  Color,
  DataTexture,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  PMREMGenerator,
  RepeatWrapping,
  Scene,
  type Material,
  type WebGLRenderer,
} from "three";

import { weavePattern } from "./face";

// Deterministic texture noise uses 32-bit arithmetic.
const seeded = (start: number) => {
  let state = start >>> 0;

  return () => {
    state = (state + 0x6d_2b_79_f5) >>> 0;
    let t = state;

    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);

    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
};

export const buildEnvironment = (renderer: WebGLRenderer) => {
  const scene = new Scene();

  scene.background = new Color(0.035, 0.035, 0.04);
  const geometry = new PlaneGeometry(1, 1);
  const materials: Material[] = [];

  const panel = (
    intensity: number,
    position: [number, number, number],
    scale: [number, number],
    rotation = 0,
  ) => {
    const material = new MeshBasicMaterial({
      color: new Color(intensity, intensity, intensity),
      side: DoubleSide,
    });

    materials.push(material);
    const mesh = new Mesh(geometry, material);

    mesh.position.set(...position);
    mesh.scale.set(scale[0], scale[1], 1);
    mesh.lookAt(0, 0, 0);
    mesh.rotateZ(rotation);
    scene.add(mesh);
  };

  panel(2.6, [0, 4.5, 8], [9, 4]);
  panel(6, [-5.5, 0.5, 7], [0.9, 14]);
  panel(4, [5, -0.5, 8], [0.6, 14]);
  panel(3.5, [0, -1, 9], [24, 0.35], Math.PI / 3);
  panel(2.5, [1, 2.5, 9], [24, 0.2], Math.PI / 3);
  panel(1.4, [0, 6, -6], [12, 4]);
  panel(0.5, [0, -7, 1], [16, 6]);
  panel(0.9, [8, 0, -2], [4, 10]);
  const pmrem = new PMREMGenerator(renderer);
  const target = pmrem.fromScene(scene, 0.035);

  pmrem.dispose();
  geometry.dispose();

  for (const material of materials) {
    material.dispose();
  }

  return target;
};

export const buildGrainTexture = () => {
  const size = 128;
  const canvas = new OffscreenCanvas(size, size);
  const ctx = canvas.getContext("2d");

  if (!ctx) {
    return new CanvasTexture(canvas);
  }

  const random = seeded(7);
  const field = Float32Array.from({ length: size * size }, () => random());

  const height = (x: number, y: number) => {
    let sum = 0;

    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        sum += field[((y + j + size) % size) * size + ((x + i + size) % size)];
      }
    }

    return (sum / 9) * 1.6;
  };

  const image = ctx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = height((x - 1 + size) % size, y) - height((x + 1) % size, y);
      const ny = height(x, (y - 1 + size) % size) - height(x, (y + 1) % size);
      const length = Math.hypot(nx, ny, 1);
      const i = (y * size + x) * 4;

      image.data[i] = ((nx / length) * 0.5 + 0.5) * 255;
      image.data[i + 1] = ((ny / length) * 0.5 + 0.5) * 255;
      image.data[i + 2] = ((1 / length) * 0.5 + 0.5) * 255;
      image.data[i + 3] = 255;
    }
  }

  ctx.putImageData(image, 0, 0);
  const texture = new CanvasTexture(canvas);

  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(5, 7);

  return texture;
};

const threadProfile = (offset: number) => Math.sqrt(Math.max(0, 1 - 4 * offset * offset));

export const buildWeaveTexture = () => {
  const size = 128;
  const threads = 8;
  const random = seeded(19);
  const fiber = Float32Array.from({ length: size * size }, () => random());

  const height = (x: number, y: number) => {
    const px = ((x % size) + size) % size;
    const py = ((y % size) + size) % size;
    const u = (px / size) * threads;
    const v = (py / size) * threads;
    const cu = Math.floor(u);
    const cv = Math.floor(v);
    const fu = u - cu - 0.5;
    const fv = v - cv - 0.5;
    const lift = (cu + cv) % 2 === 0;
    const warp = threadProfile(fu) * (0.55 + 0.45 * Math.cos(fv * Math.PI * (lift ? 1 : 0.6)));
    const weft = threadProfile(fv) * (0.55 + 0.45 * Math.cos(fu * Math.PI * (lift ? 0.6 : 1)));

    return (
      (lift ? Math.max(warp, weft * 0.7) : Math.max(weft, warp * 0.7)) +
      fiber[py * size + px] * 0.08
    );
  };

  const data = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (height(x - 1, y) - height(x + 1, y)) * 1.6;
      const ny = (height(x, y - 1) - height(x, y + 1)) * 1.6;
      const length = Math.hypot(nx, ny, 1);
      const i = (y * size + x) * 4;

      data[i] = ((nx / length) * 0.5 + 0.5) * 255;
      data[i + 1] = ((ny / length) * 0.5 + 0.5) * 255;
      data[i + 2] = ((1 / length) * 0.5 + 0.5) * 255;
      data[i + 3] = 255;
    }
  }

  const texture = new DataTexture(data, size, size);

  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;

  return texture;
};

export const paintStrap = (canvas: OffscreenCanvas) => {
  const { width, height, threads, fabric, edge } = weavePattern;
  const rows = Math.round((width * 2) / height);
  const length = rows * height;

  canvas.width = Math.round(width * 4);
  canvas.height = length * 4;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.scale(canvas.width / width, canvas.height / length);
    ctx.fillStyle = fabric;
    ctx.fillRect(0, 0, width, length);

    for (const thread of threads) {
      const path = new Path2D(thread.path);

      ctx.save();
      ctx.strokeStyle = thread.color;
      ctx.lineWidth = thread.width;

      for (let row = 0; row < rows; row++) {
        ctx.stroke(path);
        ctx.translate(0, height);
      }

      ctx.restore();
    }

    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, 1, length);
    ctx.fillRect(width - 1, 0, 1, length);
  }

  return length / width;
};
