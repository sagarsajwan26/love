import * as THREE from "three";

export interface LovePhrase {
  text: string;
  lang: string;
}

export const LOVE_PHRASES: readonly LovePhrase[] = [
  { text: "I love you", lang: "English" },
  { text: "Te amo", lang: "Spanish" },
  { text: "Je t'aime", lang: "French" },
  { text: "मैं तुमसे प्यार करता हूँ", lang: "Hindi" },
  { text: "愛してる", lang: "Japanese" },
  { text: "사랑해", lang: "Korean" },
  { text: "我爱你", lang: "Chinese" },
  { text: "أحبك", lang: "Arabic" },
  { text: "Ti amo", lang: "Italian" },
  { text: "Eu te amo", lang: "Portuguese" },
  { text: "Ich liebe dich", lang: "German" },
  { text: "Я тебя люблю", lang: "Russian" },
  { text: "Seni seviyorum", lang: "Turkish" },
  { text: "ฉันรักคุณ", lang: "Thai" },
  { text: "Anh yêu em", lang: "Vietnamese" },
  { text: "Σ'αγαπώ", lang: "Greek" },
  { text: "Ik hou van jou", lang: "Dutch" },
  { text: "Jag älskar dig", lang: "Swedish" },
  { text: "Kocham Cię", lang: "Polish" },
  { text: "Aku cinta kamu", lang: "Indonesian" },
  { text: "Nakupenda", lang: "Swahili" },
  { text: "আমি তোমায় ভালোবাসি", lang: "Bengali" },
  { text: "நான் உன்னை காதலிக்கிறேன்", lang: "Tamil" },
  { text: "دوستت دارم", lang: "Persian" },
  { text: "Я тебе кохаю", lang: "Ukrainian" },
  { text: "Mahal kita", lang: "Tagalog" },
  { text: "Te iubesc", lang: "Romanian" },
  { text: "Miluji tě", lang: "Czech" },
  { text: "Szeretlek", lang: "Hungarian" },
  { text: "אני אוהב אותך", lang: "Hebrew" },
  { text: "Rakastan sinua", lang: "Finnish" },
  { text: "Jeg elsker deg", lang: "Norwegian" },
] as const;

export interface MultilingualSpriteItem {
  sprite: THREE.Sprite;
  material: THREE.SpriteMaterial;
  texture: THREE.CanvasTexture;
  basePos: THREE.Vector3;
  baseScale: THREE.Vector2;
  phase: number;
  speed: number;
  delay: number;
}

function createPhraseTexture(
  phrase: LovePhrase,
  index: number,
  compact: boolean
): {
  texture: THREE.CanvasTexture;
  aspect: number;
} {
  const canvas = document.createElement("canvas");
  const width = compact ? 384 : 512;
  const height = compact ? 96 : 128;
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    const fallback = new THREE.CanvasTexture(canvas);
    fallback.generateMipmaps = false;
    return { texture: fallback, aspect: width / height };
  }

  ctx.clearRect(0, 0, width, height);

  // Subtle pink radial glow behind each phrase
  const glow = ctx.createRadialGradient(
    width / 2,
    height / 2,
    8,
    width / 2,
    height / 2,
    width * 0.42
  );
  glow.addColorStop(0, "rgba(235, 131, 34, 0.24)");
  glow.addColorStop(0.55, "rgba(255, 234, 0, 0.08)");
  glow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Choose readable size dynamically for longer scripts (e.g. Hindi, Tamil, Bengali)
  let fontSize = compact ? 30 : 40;
  const minFont = compact ? 16 : 22;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  while (fontSize > minFont) {
    ctx.font = `600 ${fontSize}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    if (ctx.measureText(phrase.text).width <= width * 0.84) {
      break;
    }
    fontSize -= 2;
  }

  const textTints = ["#FFEA00", "#EB8322"];
  const textColor = textTints[index % textTints.length];

  ctx.shadowColor = "rgba(235, 131, 34, 0.85)";
  ctx.shadowBlur = compact ? 10 : 14;
  ctx.fillStyle = textColor;
  ctx.fillText(phrase.text, width / 2, height * 0.44);

  // Subtle language tag underneath
  ctx.shadowBlur = compact ? 4 : 5;
  ctx.font = `500 ${compact ? 11 : 14}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.fillStyle = index % 2 === 0 ? "rgba(235, 131, 34, 0.85)" : "rgba(255, 234, 0, 0.82)";
  ctx.fillText(phrase.lang.toUpperCase(), width / 2, height * 0.77);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  return { texture, aspect: width / height };
}

/**
 * Creates a Three.js Group containing all multilingual "I love you" sprites distributed
 * across the visible 3D frustum via a jittered grid so phrases never clump together.
 */
export function createMultilingualGroup(
  visibleWidth: number,
  visibleHeight: number,
  isMobile: boolean,
  isLowEnd = false
): {
  group: THREE.Group;
  items: MultilingualSpriteItem[];
  reposition: (newWidth: number, newHeight: number, mobile: boolean) => void;
  dispose: () => void;
} {
  const group = new THREE.Group();
  const items: MultilingualSpriteItem[] = [];

  const count = LOVE_PHRASES.length;
  // Seeded pseudo-random helper for consistent layout
  let seed = 5150;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const randomOffsets = LOVE_PHRASES.map(() => ({
    jx: (rand() - 0.5) * 0.68,
    jy: (rand() - 0.5) * 0.62,
    z: (rand() - 0.5) * 3.8,
    scaleJitter: 0.84 + rand() * 0.34,
    phase: rand() * Math.PI * 2,
    speed: 0.45 + rand() * 0.45,
    delay: rand() * 0.38,
  }));

  const compact = isMobile || isLowEnd;

  LOVE_PHRASES.forEach((phrase, i) => {
    const { texture, aspect } = createPhraseTexture(phrase, i, compact);
    const material = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    const sprite = new THREE.Sprite(material);
    group.add(sprite);

    const meta = randomOffsets[i];
    items.push({
      sprite,
      material,
      texture,
      basePos: new THREE.Vector3(0, 0, meta.z),
      baseScale: new THREE.Vector2(aspect, 1),
      phase: meta.phase,
      speed: meta.speed,
      delay: meta.delay,
    });
  });

  const reposition = (
    newWidth: number,
    newHeight: number,
    mobile: boolean
  ) => {
    const cols = mobile ? 3 : 7;
    const rows = Math.ceil(count / cols);

    const safeW = newWidth * (mobile ? 0.82 : 0.86);
    const safeH = newHeight * (mobile ? 0.72 : 0.76);
    const cellW = safeW / cols;
    const cellH = safeH / rows;

    const spriteHeight = mobile
      ? Math.max(0.46, Math.min(0.72, newWidth * 0.088))
      : Math.max(0.72, Math.min(0.96, newHeight * 0.092));

    items.forEach((item, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const meta = randomOffsets[i];

      const x = -safeW / 2 + (col + 0.5) * cellW + meta.jx * cellW;
      const y = safeH / 2 - (row + 0.5) * cellH + meta.jy * cellH;
      const z = meta.z;

      item.basePos.set(x, y, z);
      item.sprite.position.copy(item.basePos);

      const h = spriteHeight * meta.scaleJitter;
      const w = h * 4;
      item.baseScale.set(w, h);
      item.sprite.scale.set(w, h, 1);
    });
  };

  reposition(visibleWidth, visibleHeight, isMobile);

  const dispose = () => {
    items.forEach((item) => {
      item.texture.dispose();
      item.material.dispose();
    });
  };

  return { group, items, reposition, dispose };
}
