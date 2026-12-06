import * as THREE from "three";

export interface LoveEmojiEntry {
  emoji: string;
  message: string;
}

export interface LoveEmojiSelection {
  id: number;
  emoji: string;
  message: string;
}

export const LOVE_EMOJI_ENTRIES: readonly LoveEmojiEntry[] = [
  { emoji: "❤️", message: "Every beat of my heart whispers your name." },
  { emoji: "💖", message: "You turn ordinary moments into pure magic." },
  { emoji: "🥰", message: "My favorite place in the world is right beside you." },
  { emoji: "💘", message: "Since the moment I met you, my heart chose you." },
  { emoji: "✨", message: "You are the brightest spark in my darkest sky." },
  { emoji: "🌹", message: "My love for you blooms deeper with every sunrise." },
  { emoji: "😘", message: "Sending you a thousand quiet kisses across the stars." },
  { emoji: "💞", message: "Two hearts, one rhythm, forever intertwined." },
  { emoji: "🫶", message: "No matter where life takes us, I am always yours." },
  { emoji: "💓", message: "Even after all this time, you still make my heart race." },
  { emoji: "😍", message: "In a crowd of millions, my eyes always find you." },
  { emoji: "💝", message: "You are the greatest gift my life has ever received." },
  { emoji: "💗", message: "With you, every silence feels warm and safe." },
  { emoji: "💌", message: "If I wrote every reason I love you, I'd never stop." },
  { emoji: "🦋", message: "You still give me butterflies every single day." },
  { emoji: "🌟", message: "You are my wish upon every shooting star." },
  { emoji: "💕", message: "Loving you is the easiest and sweetest thing I do." },
  { emoji: "💐", message: "You deserve all the beauty and tenderness in the world." },
  { emoji: "🔥", message: "Your smile lights up a warmth inside me nothing can dim." },
  { emoji: "🌙", message: "Through every night and dawn, my heart stays with you." },
  { emoji: "💫", message: "Every orbit of my world gently leads back to you." },
  { emoji: "🤍", message: "Pure, endless, unconditional love — always for you." },
  { emoji: "🌷", message: "Thank you for making my life softer, kinder, and brighter." },
  { emoji: "♾️", message: "Forever isn't long enough when I get to spend it with you." },
] as const;

export interface EmojiSphereItem {
  sprite: THREE.Sprite;
  material: THREE.SpriteMaterial;
  texture: THREE.CanvasTexture;
  localPos: THREE.Vector3;
  baseScale: number;
  phase: number;
}

function createEmojiTexture(emoji: string, compact: boolean): THREE.CanvasTexture {
  const size = compact ? 96 : 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;

  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, size, size);

    // Subtle warm amber-gold halo behind each emoji
    const glow = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.08,
      size / 2,
      size / 2,
      size * 0.46
    );
    glow.addColorStop(0, "rgba(255, 234, 0, 0.34)");
    glow.addColorStop(0.55, "rgba(235, 131, 34, 0.16)");
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, size, size);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `${Math.round(size * 0.56)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    ctx.fillText(emoji, size / 2, size / 2 + size * 0.03);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createEmojiSphereGroup(
  radius: number,
  isMobile: boolean,
  isLowEnd: boolean
): {
  group: THREE.Group;
  items: EmojiSphereItem[];
  sprites: THREE.Sprite[];
  setRadius: (nextRadius: number, mobile: boolean) => void;
  updateVisuals: (
    visibility: number,
    elapsed: number,
    selectedId: number | null,
    selectedPop: number,
    cameraPos: THREE.Vector3
  ) => void;
  dispose: () => void;
} {
  const group = new THREE.Group();
  group.visible = false;

  const items: EmojiSphereItem[] = [];
  const sprites: THREE.Sprite[] = [];
  const count = LOVE_EMOJI_ENTRIES.length;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const compact = isMobile || isLowEnd;

  const unitDirs: THREE.Vector3[] = [];
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    unitDirs.push(new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r));
  }

  LOVE_EMOJI_ENTRIES.forEach((entry, i) => {
    const texture = createEmojiTexture(entry.emoji, compact);
    const material = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    const sprite = new THREE.Sprite(material);
    sprite.userData = { emojiIndex: i };
    group.add(sprite);
    sprites.push(sprite);

    items.push({
      sprite,
      material,
      texture,
      localPos: unitDirs[i].clone().multiplyScalar(radius),
      baseScale: isMobile ? 0.88 : 0.96,
      phase: i * 0.7,
    });
  });

  const setRadius = (nextRadius: number, mobile: boolean) => {
    const scale = mobile ? 0.88 : 0.96;
    for (let i = 0; i < items.length; i++) {
      items[i].localPos.copy(unitDirs[i]).multiplyScalar(nextRadius);
      items[i].baseScale = scale;
      items[i].sprite.position.copy(items[i].localPos);
    }
  };

  // Pre-allocated scratch vectors for zero-GC per-frame updates
  const worldPos = new THREE.Vector3();
  const groupWorldPos = new THREE.Vector3();
  const camDir = new THREE.Vector3();
  const itemDir = new THREE.Vector3();

  const updateVisuals = (
    visibility: number,
    elapsed: number,
    selectedId: number | null,
    selectedPop: number,
    cameraPos: THREE.Vector3
  ) => {
    if (visibility <= 0.005) {
      group.visible = false;
      return;
    }

    group.visible = true;
    group.getWorldPosition(groupWorldPos);
    camDir.subVectors(cameraPos, groupWorldPos).normalize();

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const bob = Math.sin(elapsed * 1.4 + item.phase) * 0.06;
      item.sprite.position.set(
        item.localPos.x,
        item.localPos.y + bob,
        item.localPos.z
      );

      item.sprite.getWorldPosition(worldPos);
      itemDir.subVectors(worldPos, groupWorldPos).normalize();
      // Facing factor: +1 when closest to camera, -1 when on far side of sphere
      const facing = itemDir.dot(camDir);
      const depthFactor = THREE.MathUtils.clamp((facing + 1) * 0.5, 0, 1);

      const isSelected = selectedId === i;
      const popBoost = isSelected ? 1 + selectedPop * 0.38 : 1;
      const depthScale = 0.72 + depthFactor * 0.42;
      const enterScale = 0.4 + visibility * 0.6;
      const finalScale = item.baseScale * depthScale * enterScale * popBoost;

      item.sprite.scale.set(finalScale, finalScale, 1);
      item.material.opacity =
        visibility * (0.34 + depthFactor * 0.66) * (isSelected ? 1 : 0.95);
    }
  };

  const dispose = () => {
    for (let i = 0; i < items.length; i++) {
      items[i].texture.dispose();
      items[i].material.dispose();
    }
  };

  return {
    group,
    items,
    sprites,
    setRadius,
    updateVisuals,
    dispose,
  };
}
