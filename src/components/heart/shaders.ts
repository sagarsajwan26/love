export const particleVertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uMorph;
  uniform float uBeat;
  uniform float uSwirl;
  uniform vec3 uPointer;
  uniform float uPointerActive;
  uniform float uPointerSpeed;
  uniform float uShockwave;
  uniform float uPixelRatio;
  uniform float uPointScale;
  uniform float uMaxPointSize;
  uniform float uScatterMode;

  attribute vec3 aPosTo;
  attribute vec3 aSeed;

  varying float vColorMix;
  varying float vAlpha;
  varying float vGlowBoost;

  float quinticEase(float t) {
    return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
  }

  void main() {
    float delay = aSeed.x * 0.34;
    float localT = clamp((uMorph - delay) / 0.66, 0.0, 1.0);
    float ease = quinticEase(localT);

    vec3 pos = mix(position, aPosTo, ease);

    // Organic 3D swirl arc during transitions
    float arc = sin(ease * 3.14159265);
    if (arc > 0.001) {
      float angle = arc * uSwirl * (0.6 + aSeed.y * 1.1) * (aSeed.z > 0.5 ? 1.0 : -1.0);
      float s = sin(angle);
      float c = cos(angle);
      pos.xz = mat2(c, -s, s, c) * pos.xz;
      pos.y += sin(aSeed.x * 12.566 + uTime * 2.0) * arc * 0.72;
      pos.z += cos(aSeed.y * 12.566) * arc * 1.05;
    }

    // Gentle heartbeat pulse in heart states
    pos *= 1.0 + uBeat * (0.055 + 0.025 * aSeed.y);

    // Subtle ambient floating drift (stronger when scattered)
    float floatAmp = mix(0.03, 0.2, uScatterMode);
    float phase = aSeed.x * 6.28318 + aSeed.y * 12.0;
    pos.x += sin(uTime * (0.7 + aSeed.z * 0.6) + phase) * floatAmp;
    pos.y += cos(uTime * (0.6 + aSeed.x * 0.5) + phase * 1.3) * floatAmp;
    pos.z += sin(uTime * (0.5 + aSeed.y * 0.6) + phase * 0.7) * floatAmp;

    // Interactive cursor / touch ripple & magnetic swirl (skip extra math when idle)
    float cursorBoost = 0.0;
    if (uPointerActive > 0.005) {
      vec2 diff = pos.xy - uPointer.xy;
      float distSq = dot(diff, diff);
      float radius = 0.52 + min(uPointerSpeed * 0.16, 0.22);
      if (distSq < radius * radius) {
        float dist = sqrt(distSq);
        float influence = (1.0 - smoothstep(0.0, radius, dist)) * uPointerActive;
        vec2 dir = dist > 0.0001 ? diff / dist : vec2(0.0, 1.0);
        vec2 tangent = vec2(-dir.y, dir.x);
        float ripple = sin(dist * 10.0 - uTime * 7.5) * 0.06;
        float push = (0.32 + uPointerSpeed * 0.22) * influence;
        pos.xy += dir * (push + ripple * influence);
        pos.xy += tangent * (0.24 * influence * (0.4 + aSeed.z));
        pos.z += influence * (0.48 + ripple * 0.9);
        cursorBoost = influence * 0.95;
      }
    }

    // Shockwave burst when "Love from Heart" is clicked
    float shockBoost = 0.0;
    if (uShockwave > 0.001) {
      float ringRadius = uShockwave * 9.5;
      float ringDist = length(pos.xy) - ringRadius;
      float ring = exp(-ringDist * ringDist * 1.6) * (1.0 - uShockwave * 0.7);
      pos.z += ring * 1.2;
      pos.xy += normalize(pos.xy + vec2(0.0001)) * ring * 0.42;
      shockBoost = ring;
    }

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float twinkle = 0.84 + 0.16 * sin(uTime * (2.1 + aSeed.z * 2.2) + aSeed.x * 31.4);
    float baseSize = mix(24.0, 44.0, aSeed.y) * uPointScale * twinkle;
    baseSize *= (1.0 + cursorBoost * 0.6 + shockBoost * 0.8);

    gl_PointSize = clamp(baseSize * uPixelRatio / max(-mvPosition.z, 1.5), 2.0, uMaxPointSize);

    vColorMix = aSeed.z;
    vGlowBoost = clamp(cursorBoost * 0.9 + shockBoost * 1.1 + uBeat * 0.45, 0.0, 1.5);
    vAlpha = mix(0.78, 1.0, aSeed.y) * twinkle;
  }
`;

export const particleFragmentShader = /* glsl */ `
  varying float vColorMix;
  varying float vAlpha;
  varying float vGlowBoost;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float r2 = dot(uv, uv);
    if (r2 > 0.25) discard;

    // Fast branchless polynomial glow (avoids expensive sqrt/exp/pow on mobile GPUs)
    float inv = 1.0 - r2 * 4.0;
    float halo = inv * inv;
    float core = halo * halo;
    float intensity = core * 1.1 + halo * 0.82;

    // #E04282 primary heart pink with matching deeper & brighter accents
    vec3 deepPink = vec3(0.722, 0.145, 0.384);     // #B82562
    vec3 primaryPink = vec3(0.878, 0.259, 0.510);  // #E04282
    vec3 highlightPink = vec3(0.949, 0.392, 0.616); // #F2649D

    vec3 baseColor = mix(deepPink, primaryPink, smoothstep(0.0, 0.5, vColorMix));
    baseColor = mix(baseColor, highlightPink, smoothstep(0.55, 1.0, vColorMix));

    vec3 finalColor = mix(baseColor, highlightPink, clamp(core * 0.42 + vGlowBoost * 0.38, 0.0, 0.78));
    float alpha = clamp(intensity * vAlpha * (0.92 + vGlowBoost * 0.35), 0.0, 1.0);

    gl_FragColor = vec4(finalColor, alpha);
  }
`;
