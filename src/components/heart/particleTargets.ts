/**
 * Deterministic PRNG so particle formations stay stable across frames and resizes.
 */
function createRng(seed = 1337) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/**
 * Generates a volumetric 3D parametric heart particle cloud centered at (0, 0, 0).
 */
export function generateHeartTargets(count: number, scale = 1): Float32Array {
  const positions = new Float32Array(count * 3);
  const rand = createRng(2026);

  // Parametric heart normalization factor (x spans ~[-16, 16], y spans ~[-17, 13])
  const norm = 0.165 * scale;

  for (let i = 0; i < count; i++) {
    const idx = i * 3;
    const isAura = rand() < 0.07;

    const t = rand() * Math.PI * 2;
    const sinT = Math.sin(t);
    const cosT = Math.cos(t);

    const hx = 16 * sinT * sinT * sinT;
    const hy =
      13 * cosT -
      5 * Math.cos(2 * t) -
      2 * Math.cos(3 * t) -
      Math.cos(4 * t) +
      2.2;

    if (isAura) {
      // Soft halo sparkles floating slightly outside the heart silhouette
      const auraRadial = 1.06 + rand() * 0.24;
      positions[idx] = hx * norm * auraRadial + (rand() - 0.5) * 0.25;
      positions[idx + 1] = hy * norm * auraRadial + (rand() - 0.5) * 0.25;
      positions[idx + 2] = (rand() - 0.5) * 1.4 * scale;
      continue;
    }

    // Bias radial fill toward the rim for a crisp silhouette while keeping 3D volume
    const u = rand();
    const radial = u < 0.42 ? 0.88 + rand() * 0.14 : Math.pow(rand(), 0.46);
    const zSign = rand() < 0.5 ? 1 : -1;
    const zThickness = Math.sqrt(Math.max(0.02, 1 - radial * radial * 0.85));
    const hz = zSign * (0.2 + rand() * 0.8) * zThickness * 1.45 * scale;

    positions[idx] = hx * norm * radial + (rand() - 0.5) * 0.05;
    positions[idx + 1] = hy * norm * radial + (rand() - 0.5) * 0.05;
    positions[idx + 2] = hz;
  }

  return positions;
}

/**
 * Generates 3D particle coordinates by rasterizing crisp typography onto an offscreen canvas.
 * Adapts line wrapping for portrait mobile screens vs landscape desktop screens.
 */
export function generateTextTargets(
  lines: string[],
  count: number,
  maxWorldWidth: number,
  maxWorldHeight: number,
  isLowEnd = false
): Float32Array {
  const positions = new Float32Array(count * 3);
  const rand = createRng(9090);

  if (typeof document === "undefined") {
    return generateHeartTargets(count, 1);
  }

  const canvas = document.createElement("canvas");
  const canvasWidth = isLowEnd ? 768 : 1024;
  const canvasHeight = isLowEnd ? 384 : 512;
  canvas.width = canvasWidth;
  canvas.height = canvasHeight;

  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return generateHeartTargets(count, 1);
  }

  ctx.clearRect(0, 0, canvasWidth, canvasHeight);
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Pick largest font size where all lines comfortably fit inside the offscreen canvas
  const longestLine = lines.reduce(
    (longest, line) => (line.length > longest.length ? line : longest),
    ""
  );
  let fontSize = Math.round((lines.length > 1 ? 155 : 170) * (canvasWidth / 1024));

  while (fontSize > 36) {
    ctx.font = `700 ${fontSize}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    const measuredWidth = ctx.measureText(longestLine).width;
    const totalHeight = lines.length * fontSize * 1.18;
    if (measuredWidth <= canvasWidth * 0.86 && totalHeight <= canvasHeight * 0.84) {
      break;
    }
    fontSize -= 5;
  }

  const lineHeight = fontSize * 1.18;
  const startY = canvasHeight / 2 - ((lines.length - 1) * lineHeight) / 2;

  lines.forEach((line, i) => {
    ctx.fillText(line, canvasWidth / 2, startY + i * lineHeight);
  });

  const imageData = ctx.getImageData(0, 0, canvasWidth, canvasHeight).data;
  const samples: Array<[number, number]> = [];

  // Sample every 2px for crisp edges with high throughput
  let minX = canvasWidth;
  let maxX = 0;
  let minY = canvasHeight;
  let maxY = 0;

  for (let y = 0; y < canvasHeight; y += 2) {
    for (let x = 0; x < canvasWidth; x += 2) {
      const alpha = imageData[(y * canvasWidth + x) * 4 + 3];
      if (alpha > 110) {
        samples.push([x, y]);
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (samples.length === 0) {
    return generateHeartTargets(count, 1);
  }

  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;

  const scaleX = maxWorldWidth / spanX;
  const scaleY = maxWorldHeight / spanY;
  const worldScale = Math.min(scaleX, scaleY);

  for (let i = 0; i < count; i++) {
    const idx = i * 3;
    // Stratified cycling through pixel samples so every letter gets even particle coverage
    const sampleIdx =
      Math.floor((i / count) * samples.length + rand() * 3) % samples.length;
    const [px, py] = samples[sampleIdx];

    positions[idx] = (px - centerX) * worldScale + (rand() - 0.5) * 0.035;
    positions[idx + 1] = -(py - centerY) * worldScale + (rand() - 0.5) * 0.035;
    // Slight 3D depth extrusion so letters catch parallax and camera rotation
    positions[idx + 2] = (rand() - 0.5) * 0.42;
  }

  return positions;
}

/**
 * Generates a wide 3D constellation scatter filling the viewport for the multilingual phase.
 */
export function generateScatterTargets(
  count: number,
  spreadX: number,
  spreadY: number,
  spreadZ = 7.5
): Float32Array {
  const positions = new Float32Array(count * 3);
  const rand = createRng(4242);

  for (let i = 0; i < count; i++) {
    const idx = i * 3;
    // Combine uniform viewport coverage with deeper cosmic starfield depth
    const isForeground = rand() < 0.72;
    const rx = (rand() - 0.5) * 2;
    const ry = (rand() - 0.5) * 2;
    const rz = (rand() - 0.5) * 2;

    if (isForeground) {
      positions[idx] = rx * spreadX;
      positions[idx + 1] = ry * spreadY;
      positions[idx + 2] = rz * (spreadZ * 0.55);
    } else {
      positions[idx] = rx * spreadX * 1.45;
      positions[idx + 1] = ry * spreadY * 1.45;
      positions[idx + 2] = rz * spreadZ - 1.2;
    }
  }

  return positions;
}

/**
 * Generates a luminous 3D spherical shell with inner glow layers and delicate orbital sparkles.
 */
export function generateSphereTargets(count: number, radius = 2.45): Float32Array {
  const positions = new Float32Array(count * 3);
  const rand = createRng(8080);
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  for (let i = 0; i < count; i++) {
    const idx = i * 3;
    const isHalo = rand() < 0.08;

    if (isHalo) {
      // Delicate tilted orbital ring sparkles around the sphere
      const angle = rand() * Math.PI * 2;
      const ringR = radius * (1.26 + rand() * 0.22);
      const rx = Math.cos(angle) * ringR;
      const rz = Math.sin(angle) * ringR;
      const ry = (rand() - 0.5) * 0.24;
      // Tilt ring ~22 degrees
      const tilt = 0.38;
      positions[idx] = rx;
      positions[idx + 1] = ry * Math.cos(tilt) - rz * Math.sin(tilt);
      positions[idx + 2] = ry * Math.sin(tilt) + rz * Math.cos(tilt);
      continue;
    }

    // Fibonacci distribution blended with slight random radial shell thickness
    const y = 1 - ((i + rand() * 0.4) / count) * 2;
    const clampedY = Math.max(-1, Math.min(1, y));
    const r = Math.sqrt(Math.max(0, 1 - clampedY * clampedY));
    const theta = goldenAngle * i + (rand() - 0.5) * 0.12;

    const shellBias = rand() < 0.65 ? 0.94 + rand() * 0.09 : 0.45 + rand() * 0.5;
    const finalR = radius * shellBias;

    positions[idx] = Math.cos(theta) * r * finalR;
    positions[idx + 1] = clampedY * finalR;
    positions[idx + 2] = Math.sin(theta) * r * finalR;
  }

  return positions;
}

/**
 * Generates static per-particle random seeds (delay, size/twinkle, palette tint).
 */
export function generateParticleSeeds(count: number): Float32Array {
  const seeds = new Float32Array(count * 3);
  const rand = createRng(777);

  for (let i = 0; i < count; i++) {
    const idx = i * 3;
    seeds[idx] = rand();
    seeds[idx + 1] = rand();
    seeds[idx + 2] = rand();
  }

  return seeds;
}
