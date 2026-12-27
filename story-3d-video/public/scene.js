import * as THREE from 'three';

const DURATION = 120.0;
const WIDTH = 720;
const HEIGHT = 1280;

// ---------- Deterministic math & easing helpers ----------
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const invLerp = (a, b, v) => clamp((v - a) / (b - a), 0, 1);
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeInCubic = (t) => Math.pow(clamp(t, 0, 1), 3);
const easeInOutCubic = (t) => {
  t = clamp(t, 0, 1);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};
const easeOutBack = (t) => {
  t = clamp(t, 0, 1);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

// Seeded PRNG
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(20261227);

// ---------- Procedural Glow & Shadow Textures ----------
function createRadialTexture(innerColor, midColor, outerColor, size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, innerColor);
  g.addColorStop(0.35, midColor);
  g.addColorStop(1, outerColor);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function createStarSpriteTexture(size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const g = ctx.createRadialGradient(cx, cx, 0, cx, cx, cx);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.22, 'rgba(255,244,200,0.9)');
  g.addColorStop(0.5, 'rgba(255,214,120,0.22)');
  g.addColorStop(1, 'rgba(255,200,100,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  // Crisp sparkle cross
  ctx.save();
  ctx.translate(cx, cx);
  ctx.fillStyle = 'rgba(255,255,245,0.95)';
  for (let i = 0; i < 2; i++) {
    ctx.beginPath();
    ctx.ellipse(0, 0, cx * 0.78, cx * 0.06, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(Math.PI / 2);
  }
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

const texGlowWarm = createRadialTexture(
  'rgba(255,246,205,1)',
  'rgba(255,196,88,0.45)',
  'rgba(255,140,40,0)'
);
const texGlowTeal = createRadialTexture(
  'rgba(220,255,252,1)',
  'rgba(80,235,220,0.5)',
  'rgba(20,140,180,0)'
);
const texGlowPink = createRadialTexture(
  'rgba(255,240,250,1)',
  'rgba(255,140,205,0.48)',
  'rgba(180,60,160,0)'
);
const texGlowBlue = createRadialTexture(
  'rgba(230,245,255,1)',
  'rgba(110,185,255,0.45)',
  'rgba(40,90,210,0)'
);
const texGlowWhite = createRadialTexture(
  'rgba(255,255,255,1)',
  'rgba(220,236,255,0.4)',
  'rgba(140,180,255,0)'
);
const texStarSpark = createStarSpriteTexture(128);
const texShadow = createRadialTexture(
  'rgba(4,8,24,0.58)',
  'rgba(4,8,24,0.28)',
  'rgba(4,8,24,0)'
);

// ---------- Subtitles & Story Timeline (Bengali) ----------
const SUBTITLES = [
  // Scene 1: Opening
  { s: 4.8, e: 8.8, text: 'প্রতি রাতে, ছোট্ট রোবট রুবু দ্বীপের সব বাতি জ্বালাতো।' },
  { s: 9.0, e: 12.8, text: 'সে ভাবতো, আকাশের তারারা বুঝি কখনো নিচে নামে না…' },
  { s: 13.0, e: 16.2, text: '…কিন্তু সেদিন রাতে, ঠিক উল্টোটাই ঘটল!' },

  // Scene 2: Crash & Comedy Meet-Cute
  { s: 17.6, e: 21.8, text: 'একটা ছোট্ট তারা ধপাস করে পড়ল রুবুর বাগানে!' },
  { s: 22.0, e: 25.4, text: 'রুবু ভয়ে ভয়ে কাছে গেল…' },
  { s: 25.6, e: 29.8, text: 'হাঁচ্চো! এক ঝলক আলোর ছিটায় রুবু উল্টে পড়ল!' },
  { s: 30.0, e: 33.8, text: 'কিন্তু তারাটা রেগে ছিল না—সে যেন হাসছিল।' },

  // Scene 3: Friendship & Playful Montage
  { s: 34.8, e: 39.2, text: 'তারাটা বাড়ি ফিরতে চাইল… কিন্তু উড়তে পারল না।' },
  { s: 39.5, e: 44.0, text: 'রুবু তাকে সঙ্গ দিল—শুরু হলো মজার খেলা!' },
  { s: 44.3, e: 49.0, text: 'তারার ছোঁয়ায় দ্বীপের সব ফুল আর বাতি জেগে উঠল।' },
  { s: 49.3, e: 53.5, text: 'জীবনে প্রথমবার, রুবু আর একা ছিল না।' },

  // Scene 4: The Storm Conflict
  { s: 54.6, e: 58.8, text: 'হঠাৎ, আকাশ ঢেকে গেল কালো ঝড়ের মেঘে!' },
  { s: 59.0, e: 63.2, text: 'প্রবল বাতাসে তারাটার আলো নিভতে শুরু করল…' },
  { s: 63.4, e: 67.4, text: 'ঝড়ের গর্জনে ছোট্ট তারাটি ভয়ে কাঁপছিল।' },
  { s: 67.6, e: 71.8, text: 'কিন্তু রুবু পিছু হটল না। সে ঢাল হয়ে দাঁড়াল!' },

  // Scene 5: Climax & Sacrifice
  { s: 72.8, e: 77.2, text: 'বাড়ি ফেরার পথ খুলতে হলে চাই অনেক আলো…' },
  { s: 77.4, e: 81.4, text: 'রুবু দেখল তার বুকের শেষ ব্যাটারির আলোটা।' },
  { s: 81.6, e: 86.0, text: 'এক মুহূর্তও ভাবল না—সবটুকু আলো দিল তারাটাকে!' },
  { s: 86.2, e: 90.0, text: 'তারাটি জ্বলে উঠল… আর রুবুর চোখ নিভে গেল।' },

  // Scene 6: Miracle & Revival
  { s: 91.2, e: 95.8, text: 'তারাটা আকাশে উঠে ঝড়ের মেঘকেই আলোর রঙে রাঙিয়ে দিল!' },
  { s: 96.2, e: 99.8, text: 'কিন্তু সে ভুলে যায়নি তার ছোট্ট বন্ধুকে…' },
  { s: 100.0, e: 104.2, text: 'নেমে এসে, নিজের আলোর এক টুকরো দিল রুবুর বুকে!' },
  { s: 104.4, e: 108.0, text: 'টুং! রুবুর আলো এবার আগের চেয়েও উজ্জ্বল!' },

  // Scene 7: Finale
  { s: 108.8, e: 113.0, text: 'সেই থেকে, আকাশে জ্বলে উঠল নতুন এক তারা।' },
];

// ---------- Renderer & Scene Setup ----------
const canvas = document.getElementById('webgl');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true,
});
renderer.setSize(WIDTH, HEIGHT, false);
renderer.setPixelRatio(1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.96;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x10183a, 0.014);

const camera = new THREE.PerspectiveCamera(50, WIDTH / HEIGHT, 0.1, 240);

// ---------- Sky Dome Shader (Midnight -> Storm -> Aurora Twilight) ----------
const skyUniforms = {
  uTopColor: { value: new THREE.Color(0x05081f) },
  uMidColor: { value: new THREE.Color(0x142254) },
  uBottomColor: { value: new THREE.Color(0x283668) },
  uAuroraMix: { value: 0.0 },
  uTime: { value: 0.0 },
};

const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  uniforms: skyUniforms,
  vertexShader: /* glsl */ `
    varying vec3 vWorldPos;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 uTopColor;
    uniform vec3 uMidColor;
    uniform vec3 uBottomColor;
    uniform float uAuroraMix;
    uniform float uTime;
    varying vec3 vWorldPos;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
        u.y
      );
    }

    void main() {
      vec3 dir = normalize(vWorldPos);
      float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
      vec3 col = mix(uBottomColor, uMidColor, smoothstep(0.18, 0.56, h));
      col = mix(col, uTopColor, smoothstep(0.52, 0.96, h));

      // Subtle glowing Milky Way haze band
      float band = exp(-pow((dir.x * 0.55 + dir.y * 0.45 - 0.12) * 3.8, 2.0));
      float neb = noise(dir.xz * 4.5 + vec2(dir.y * 2.0, 0.0));
      col += vec3(0.09, 0.12, 0.28) * band * neb * (1.0 - 0.4 * uAuroraMix);

      // Magical Aurora ribbons in Scene 6 & 7
      if (uAuroraMix > 0.005) {
        float wave1 = sin(dir.x * 4.5 + uTime * 0.55 + sin(dir.z * 2.5) * 1.4);
        float wave2 = sin(dir.x * 6.8 - uTime * 0.35 + dir.z * 3.2);
        float r1 = exp(-pow((dir.y - 0.32 - wave1 * 0.11) * 8.5, 2.0));
        float r2 = exp(-pow((dir.y - 0.48 - wave2 * 0.09) * 10.0, 2.0));
        float shimmer = 0.72 + 0.28 * sin(dir.x * 16.0 - uTime * 1.8);
        vec3 aCol1 = mix(vec3(0.12, 0.92, 0.78), vec3(1.0, 0.42, 0.76), smoothstep(-0.6, 0.6, dir.x));
        vec3 aCol2 = mix(vec3(1.0, 0.80, 0.32), vec3(0.38, 0.68, 1.0), smoothstep(-0.7, 0.7, wave2));
        col += (aCol1 * r1 * 0.78 + aCol2 * r2 * 0.55) * shimmer * uAuroraMix * smoothstep(-0.08, 0.16, dir.y);
      }

      gl_FragColor = vec4(col, 1.0);
    }
  `,
});
const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(140, 32, 24), skyMat);
scene.add(skyMesh);

// ---------- Starfield ----------
const starCount = 900;
const starPos = new Float32Array(starCount * 3);
const starColors = new Float32Array(starCount * 3);
const starPhase = new Float32Array(starCount);
const starPalette = [
  new THREE.Color(0xffffff),
  new THREE.Color(0xfff0c4),
  new THREE.Color(0xbfe0ff),
  new THREE.Color(0xffd0ea),
];
for (let i = 0; i < starCount; i++) {
  const r = 68 + rand() * 52;
  const theta = rand() * Math.PI * 2;
  const phi = Math.acos(rand() * 1.35 - 0.35);
  starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
  starPos[i * 3 + 1] = Math.abs(r * Math.cos(phi)) - 6;
  starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  const sc = starPalette[Math.floor(rand() * starPalette.length)];
  starColors[i * 3] = sc.r;
  starColors[i * 3 + 1] = sc.g;
  starColors[i * 3 + 2] = sc.b;
  starPhase[i] = rand() * Math.PI * 2;
}
const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
const starMat = new THREE.PointsMaterial({
  size: 1.45,
  map: texGlowWhite,
  vertexColors: true,
  transparent: true,
  opacity: 0.92,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  sizeAttenuation: true,
});
const starField = new THREE.Points(starGeo, starMat);
scene.add(starField);

// ---------- Seamless Glowing Crescent Moon (CanvasTexture Sprite) ----------
function createCrescentMoonTexture(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.34;
  // Soft outer glow first
  const glow = ctx.createRadialGradient(cx, cy, r * 0.5, cx, cy, size * 0.5);
  glow.addColorStop(0, 'rgba(255, 240, 185, 0.52)');
  glow.addColorStop(0.6, 'rgba(255, 224, 150, 0.16)');
  glow.addColorStop(1, 'rgba(255, 210, 120, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  // Draw crisp glowing crescent using destination-out on offscreen layer
  const mc = document.createElement('canvas');
  mc.width = mc.height = size;
  const mctx = mc.getContext('2d');
  const mg = mctx.createRadialGradient(cx - r * 0.25, cy + r * 0.1, r * 0.1, cx, cy, r * 1.1);
  mg.addColorStop(0, '#fffbef');
  mg.addColorStop(0.75, '#ffeab3');
  mg.addColorStop(1, '#ffd478');
  mctx.fillStyle = mg;
  mctx.beginPath();
  mctx.arc(cx, cy, r, 0, Math.PI * 2);
  mctx.fill();
  mctx.globalCompositeOperation = 'destination-out';
  mctx.beginPath();
  mctx.arc(cx + r * 0.42, cy - r * 0.26, r * 0.86, 0, Math.PI * 2);
  mctx.fill();

  ctx.drawImage(mc, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const moonGroup = new THREE.Group();
moonGroup.position.set(-1.5, 19.5, -36);
scene.add(moonGroup);

const moonSprite = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: createCrescentMoonTexture(256),
    transparent: true,
    opacity: 0.96,
    depthWrite: false,
  })
);
moonSprite.scale.set(13.5, 13.5, 1);
moonGroup.add(moonSprite);

const moonHalo = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: texGlowWarm,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
);
moonHalo.scale.set(22, 22, 1);
moonGroup.add(moonHalo);

// ---------- Lighting ----------
const hemiLight = new THREE.HemisphereLight(0x8bb2ff, 0x2a2444, 0.78);
scene.add(hemiLight);

const moonLight = new THREE.DirectionalLight(0xcbe0ff, 1.05);
moonLight.position.set(-14, 24, 16);
scene.add(moonLight);

const rimLight = new THREE.DirectionalLight(0xffb5e8, 0.55);
rimLight.position.set(16, 12, -18);
scene.add(rimLight);

const warmFill = new THREE.PointLight(0xffc970, 1.15, 22, 1.6);
warmFill.position.set(0, 5.5, 4);
scene.add(warmFill);

// Helper to add soft ground contact shadow
function addShadow(parent, x, y, z, rx, rz, opacity = 0.65) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(rx * 2, rz * 2),
    new THREE.MeshBasicMaterial({
      map: texShadow,
      transparent: true,
      opacity,
      depthWrite: false,
    })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y + 0.025, z);
  parent.add(m);
  return m;
}

// ---------- Floating Island Terrain Height Function ----------
function islandHeight(x, z) {
  // Base meadow gently rolls around y = 0
  let h = Math.sin(x * 0.25) * 0.16 + Math.cos(z * 0.27) * 0.16;
  // Lighthouse hill rising behind-left
  const dxH = x + 3.2;
  const dzH = z + 5.8;
  const dH = Math.sqrt(dxH * dxH + dzH * dzH);
  h += 4.35 * Math.exp(-(dH * dH) / 14.5);
  // Subtle pond basin on front-right
  const dxP = x - 2.7;
  const dzP = z - 0.8;
  const dP = Math.sqrt((dxP / 1.15) ** 2 + (dzP / 0.9) ** 2);
  if (dP < 3.1) {
    h -= 0.72 * Math.cos((dP / 3.1) * Math.PI * 0.5) ** 1.6;
  }
  return h;
}

const worldGroup = new THREE.Group();
scene.add(worldGroup);

// Island top grassy plateau (custom sculpted disc/dome)
const topGeo = new THREE.CylinderGeometry(11.6, 10.6, 1.35, 48, 1);
// Sculpt top surface vertices using a grid cap
const islandCapGeo = new THREE.CircleGeometry(11.8, 56);
islandCapGeo.rotateX(-Math.PI / 2);
// Subdivide a radial disk nicely via PlaneGeometry clipped/morphed
const terrainGeo = new THREE.PlaneGeometry(24, 24, 48, 48);
terrainGeo.rotateX(-Math.PI / 2);
const tPos = terrainGeo.attributes.position;
const tCol = new Float32Array(tPos.count * 3);
const grassLow = new THREE.Color(0x1f594d);
const grassMid = new THREE.Color(0x2f7d5d);
const grassTop = new THREE.Color(0x4ea36b);
const pathCol = new THREE.Color(0x8c7b67);
const mudCol = new THREE.Color(0x25484f);

for (let i = 0; i < tPos.count; i++) {
  let x = tPos.getX(i);
  let z = tPos.getZ(i);
  const r = Math.sqrt(x * x + z * z);
  const maxR = 11.4 + Math.sin(Math.atan2(z, x) * 5) * 0.45 + Math.cos(Math.atan2(z, x) * 3) * 0.4;
  if (r > maxR) {
    const s = maxR / r;
    x *= s;
    z *= s;
  }
  let y = islandHeight(x, z);
  // Edge bevel
  const edge = smoothstep(maxR - 1.35, maxR, r);
  y -= edge * 0.9;
  tPos.setXYZ(i, x, y, z);

  // Vertex colors for rich painterly look
  const c = new THREE.Color().copy(grassMid);
  if (y > 0.6) c.lerp(grassTop, clamp((y - 0.6) / 3.8, 0, 1));
  if (y < -0.15) c.lerp(mudCol, clamp((-y - 0.15) / 0.65, 0, 1));
  else if (y < 0.15) c.lerp(grassLow, 0.35);
  // Winding cobblestone path tint from front to hill
  const px = Math.sin(z * 0.42 + 0.8) * 1.45 - 0.6;
  const distPath = Math.abs(x - px);
  if (distPath < 0.95 && z > -6.0 && z < 6.0 && y > -0.1) {
    c.lerp(pathCol, (1 - distPath / 0.95) * 0.65);
  }
  tCol[i * 3] = c.r;
  tCol[i * 3 + 1] = c.g;
  tCol[i * 3 + 2] = c.b;
}
terrainGeo.setAttribute('color', new THREE.BufferAttribute(tCol, 3));
terrainGeo.computeVertexNormals();
const terrainMat = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.9,
  metalness: 0.04,
  flatShading: true,
});
const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
worldGroup.add(terrainMesh);

// Rocky floating island underside
const underGeo = new THREE.ConeGeometry(11.3, 10.5, 22, 4);
underGeo.rotateX(Math.PI);
const uPos = underGeo.attributes.position;
for (let i = 0; i < uPos.count; i++) {
  const x = uPos.getX(i);
  const y = uPos.getY(i);
  const z = uPos.getZ(i);
  const n = 1 + Math.sin(x * 0.85 + y * 0.5) * 0.12 + Math.cos(z * 0.9 - y * 0.4) * 0.1;
  uPos.setXYZ(i, x * n, y, z * n);
}
underGeo.computeVertexNormals();
const underMesh = new THREE.Mesh(
  underGeo,
  new THREE.MeshStandardMaterial({
    color: 0x3b354d,
    roughness: 0.95,
    flatShading: true,
  })
);
underMesh.position.set(0, -5.85, 0);
worldGroup.add(underMesh);

// Floating companion mini-islets around the main island
const miniRocks = [];
for (let i = 0; i < 6; i++) {
  const ang = (i / 6) * Math.PI * 2 + 0.4;
  const dist = 13.5 + rand() * 3.5;
  const g = new THREE.Group();
  const rock = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.85 + rand() * 0.75, 0),
    new THREE.MeshStandardMaterial({ color: 0x45415e, roughness: 0.92, flatShading: true })
  );
  rock.scale.set(1.1, 0.75, 1.0);
  g.add(rock);
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.8, 0.95, 0.35, 7),
    new THREE.MeshStandardMaterial({ color: 0x357d62, roughness: 0.9, flatShading: true })
  );
  cap.position.y = 0.48;
  g.add(cap);
  g.position.set(Math.cos(ang) * dist, -1.5 + (rand() - 0.5) * 4.5, Math.sin(ang) * dist - 2);
  worldGroup.add(g);
  miniRocks.push({ group: g, baseY: g.position.y, phase: rand() * Math.PI * 2, spd: 0.5 + rand() * 0.4 });
}

// ---------- Shimmering Glowing Pond & Arched Bridge ----------
const pondGeo = new THREE.CircleGeometry(3.25, 36);
pondGeo.rotateX(-Math.PI / 2);
const pondMat = new THREE.MeshStandardMaterial({
  color: 0x1a5f8e,
  emissive: 0x0b2d52,
  emissiveIntensity: 0.75,
  roughness: 0.14,
  metalness: 0.65,
  transparent: true,
  opacity: 0.92,
});
const pondMesh = new THREE.Mesh(pondGeo, pondMat);
pondMesh.scale.set(1.12, 1, 0.88);
pondMesh.position.set(2.7, -0.14, 0.8);
worldGroup.add(pondMesh);

// Pond shimmer ripples
const rippleRings = [];
for (let i = 0; i < 3; i++) {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.35, 0.42, 32),
    new THREE.MeshBasicMaterial({
      color: 0x9de6ff,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(2.7 + (i - 1) * 0.55, -0.11, 0.8 + (i % 2) * 0.4);
  worldGroup.add(ring);
  rippleRings.push({ mesh: ring, phase: i * 1.9 });
}

// Curved wooden bridge across the edge of the pond
const bridgeGroup = new THREE.Group();
bridgeGroup.position.set(1.5, 0.02, 1.55);
bridgeGroup.rotation.y = -0.58;
const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a3c, roughness: 0.85, flatShading: true });
const woodDark = new THREE.MeshStandardMaterial({ color: 0x5c3824, roughness: 0.9, flatShading: true });
for (let i = -5; i <= 5; i++) {
  const u = i / 5;
  const plank = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.11, 0.36), i % 2 === 0 ? woodMat : woodDark);
  plank.position.set(0, Math.cos(u * Math.PI * 0.5) * 0.52, u * 2.25);
  plank.rotation.x = Math.sin(u * Math.PI * 0.5) * 0.28;
  bridgeGroup.add(plank);
}
for (const side of [-0.72, 0.72]) {
  for (let i = -4; i <= 4; i += 2) {
    const u = i / 5;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.65, 6), woodDark);
    post.position.set(side, Math.cos(u * Math.PI * 0.5) * 0.52 + 0.32, u * 2.25);
    bridgeGroup.add(post);
  }
  const railCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(side, 0.55, -2.0),
    new THREE.Vector3(side, 1.04, 0),
    new THREE.Vector3(side, 0.55, 2.0),
  ]);
  const rail = new THREE.Mesh(new THREE.TubeGeometry(railCurve, 16, 0.045, 6, false), woodMat);
  bridgeGroup.add(rail);
}
worldGroup.add(bridgeGroup);

// ---------- Tall Stylized Lighthouse on the Hill ----------
const lhBaseY = islandHeight(-3.2, -5.8);
const lighthouseGroup = new THREE.Group();
lighthouseGroup.position.set(-3.2, lhBaseY - 0.15, -5.8);
worldGroup.add(lighthouseGroup);
addShadow(worldGroup, -3.2, lhBaseY, -5.8, 2.4, 2.4, 0.6);

const stripeCream = new THREE.MeshStandardMaterial({ color: 0xf8eed8, roughness: 0.72 });
const stripeRed = new THREE.MeshStandardMaterial({ color: 0xd94f4f, roughness: 0.72 });
const trimDark = new THREE.MeshStandardMaterial({ color: 0x2b3348, roughness: 0.55, metalness: 0.45 });
for (let i = 0; i < 6; i++) {
  const rBot = lerp(1.38, 0.78, i / 6);
  const rTop = lerp(1.38, 0.78, (i + 1) / 6);
  const seg = new THREE.Mesh(
    new THREE.CylinderGeometry(rTop, rBot, 0.92, 16),
    i % 2 === 0 ? stripeCream : stripeRed
  );
  seg.position.y = i * 0.9 + 0.45;
  seg.rotation.z = (i > 2 ? 0.025 : 0);
  lighthouseGroup.add(seg);
}
// Little wooden door
const lhDoor = new THREE.Mesh(
  new THREE.BoxGeometry(0.55, 0.85, 0.15),
  new THREE.MeshStandardMaterial({ color: 0x5c3624, roughness: 0.8 })
);
lhDoor.position.set(0.25, 0.45, 1.28);
lighthouseGroup.add(lhDoor);

// Balcony & lantern room
const lhBalcony = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 0.95, 0.24, 16), trimDark);
lhBalcony.position.y = 5.48;
lighthouseGroup.add(lhBalcony);
const lhGlassMat = new THREE.MeshBasicMaterial({ color: 0xffe89e });
const lhGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 1.05, 16), lhGlassMat);
lhGlass.position.y = 6.1;
lighthouseGroup.add(lhGlass);
const lhRoof = new THREE.Mesh(new THREE.ConeGeometry(1.02, 1.15, 16), stripeRed);
lhRoof.position.y = 7.18;
lighthouseGroup.add(lhRoof);
const lhTip = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), new THREE.MeshBasicMaterial({ color: 0xffde7d }));
lhTip.position.y = 7.8;
lighthouseGroup.add(lhTip);

const lhHalo = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: texGlowWarm,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
);
lhHalo.position.set(0, 6.1, 0);
lhHalo.scale.set(5.5, 5.5, 1);
lighthouseGroup.add(lhHalo);

// Rotating lighthouse beam cones
const lhBeamPivot = new THREE.Group();
lhBeamPivot.position.set(0, 6.1, 0);
const beamMat = new THREE.MeshBasicMaterial({
  color: 0xffebaa,
  transparent: true,
  opacity: 0.14,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  side: THREE.DoubleSide,
});
for (const dir of [-1, 1]) {
  const beam = new THREE.Mesh(new THREE.ConeGeometry(2.1, 14, 18, 1, true), beamMat);
  beam.rotation.z = dir * Math.PI * 0.5;
  beam.position.x = dir * 7.2;
  lhBeamPivot.add(beam);
}
lighthouseGroup.add(lhBeamPivot);

// ---------- Cozy Miniature Cottages ----------
function makeCottage(x, z, rotY, roofColor, scale = 1) {
  const g = new THREE.Group();
  const baseY = islandHeight(x, z);
  const walls = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 1.25, 1.55),
    new THREE.MeshStandardMaterial({ color: 0xdfd4bf, roughness: 0.85, flatShading: true })
  );
  walls.position.y = 0.62;
  g.add(walls);

  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(1.52, 1.15, 4),
    new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.78, flatShading: true })
  );
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 1.8;
  roof.scale.set(1.08, 1, 0.96);
  g.add(roof);

  const chimney = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.75, 0.28),
    new THREE.MeshStandardMaterial({ color: 0x6f6875, roughness: 0.9 })
  );
  chimney.position.set(0.45, 2.05, -0.2);
  g.add(chimney);

  // Glowing warm windows
  const winMat = new THREE.MeshBasicMaterial({ color: 0xffd578 });
  const winFront = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.42), winMat);
  winFront.position.set(0.38, 0.68, 0.79);
  g.add(winFront);
  const winGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: texGlowWarm,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  winGlow.position.set(0.38, 0.68, 0.88);
  winGlow.scale.set(1.8, 1.8, 1);
  g.add(winGlow);

  const door = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.72, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x6b3e28, roughness: 0.85 })
  );
  door.position.set(-0.36, 0.36, 0.78);
  g.add(door);

  g.position.set(x, baseY - 0.1, z);
  g.rotation.y = rotY;
  g.scale.setScalar(scale);
  worldGroup.add(g);
  addShadow(worldGroup, x, baseY, z, 1.35 * scale, 1.15 * scale, 0.55);
  return g;
}

makeCottage(-5.6, 1.2, 0.62, 0x7051a8, 0.96);
makeCottage(4.8, -3.9, -0.58, 0xc75c55, 0.9);
makeCottage(6.2, -0.2, -1.25, 0x4b7fa8, 0.82);

// ---------- Stylized Swaying Pine & Round Trees ----------
const trees = [];
function makePineTree(x, z, sc = 1) {
  const g = new THREE.Group();
  const baseY = islandHeight(x, z);
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.22, 0.95, 7),
    new THREE.MeshStandardMaterial({ color: 0x5d3d2e, roughness: 0.92, flatShading: true })
  );
  trunk.position.y = 0.45;
  g.add(trunk);

  const leafColors = [0x1c5c50, 0x24735c, 0x2f8f6c];
  for (let i = 0; i < 3; i++) {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.95 - i * 0.22, 1.25 - i * 0.12, 7),
      new THREE.MeshStandardMaterial({ color: leafColors[i], roughness: 0.85, flatShading: true })
    );
    cone.position.y = 1.18 + i * 0.68;
    cone.rotation.y = i * 0.7;
    g.add(cone);
  }
  g.position.set(x, baseY - 0.12, z);
  g.scale.setScalar(sc);
  worldGroup.add(g);
  addShadow(worldGroup, x, baseY, z, 0.85 * sc, 0.85 * sc, 0.45);
  trees.push({ group: g, phase: rand() * Math.PI * 2, baseScale: sc });
}

const treeSpots = [
  [-6.9, -2.5, 1.15],
  [-6.2, -5.8, 1.0],
  [-1.2, -7.8, 1.2],
  [2.1, -6.7, 1.05],
  [6.5, -5.8, 0.95],
  [7.6, -2.5, 1.08],
  [7.4, 2.8, 0.92],
  [-4.4, 4.9, 1.05],
  [-7.2, 3.6, 0.88],
  [-0.2, -4.4, 0.82],
  [3.9, -1.6, 0.78],
  [-4.9, 3.1, 0.85],
];
for (const [tx, tz, ts] of treeSpots) makePineTree(tx, tz, ts);

// ---------- Glowing Mushrooms ----------
const mushColors = [0x46f0e4, 0xff8ad4, 0xffe073];
for (let i = 0; i < 14; i++) {
  const ang = rand() * Math.PI * 2;
  const rad = 3.2 + rand() * 5.4;
  const mx = Math.cos(ang) * rad;
  const mz = Math.sin(ang) * rad;
  if (Math.hypot(mx - 2.7, mz - 0.8) < 3.4) continue;
  const my = islandHeight(mx, mz);
  const mg = new THREE.Group();
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.08, 0.24, 6),
    new THREE.MeshStandardMaterial({ color: 0xeee4d2, roughness: 0.7 })
  );
  stem.position.y = 0.12;
  mg.add(stem);
  const mc = mushColors[i % mushColors.length];
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6),
    new THREE.MeshBasicMaterial({ color: mc })
  );
  cap.position.y = 0.23;
  mg.add(cap);
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: i % 3 === 0 ? texGlowTeal : i % 3 === 1 ? texGlowPink : texGlowWarm,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  sp.position.y = 0.26;
  sp.scale.set(0.85, 0.85, 1);
  mg.add(sp);
  mg.position.set(mx, my - 0.02, mz);
  worldGroup.add(mg);
}

// ---------- Vintage Streetlamps (Light up dynamically!) ----------
const lamps = [];
function makeStreetLamp(x, z, rotY = 0) {
  const g = new THREE.Group();
  const baseY = islandHeight(x, z);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x262f42, roughness: 0.48, metalness: 0.6 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 2.25, 8), poleMat);
  pole.position.y = 1.12;
  g.add(pole);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.06, 0.06), poleMat);
  arm.position.set(0.26, 2.15, 0);
  g.add(arm);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0x4b556e });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), bulbMat);
  bulb.position.set(0.5, 1.96, 0);
  g.add(bulb);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.16, 8), poleMat);
  cap.position.set(0.5, 2.1, 0);
  g.add(cap);
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: texGlowWarm,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  halo.position.set(0.5, 1.96, 0);
  halo.scale.set(2.9, 2.9, 1);
  g.add(halo);
  g.position.set(x, baseY - 0.05, z);
  g.rotation.y = rotY;
  worldGroup.add(g);
  lamps.push({ bulbMat, halo, group: g, pos: new THREE.Vector3(x, baseY + 1.96, z) });
}
makeStreetLamp(-2.1, 2.5, 0.3);
makeStreetLamp(-0.3, -1.6, 2.8);
makeStreetLamp(-5.2, -3.5, 0.45);

// ---------- Animated Blooming Flowers ----------
const flowers = [];
const flowerPalette = [0xff7eb6, 0xffd56e, 0x70f5e8, 0xc39bff, 0xff9e7d];
for (let i = 0; i < 32; i++) {
  const ang = rand() * Math.PI * 2;
  const rad = 1.4 + rand() * 5.8;
  const fx = Math.cos(ang) * rad - 0.8;
  const fz = Math.sin(ang) * rad + 0.4;
  if (Math.hypot(fx - 2.7, fz - 0.8) < 3.25) continue;
  const fy = islandHeight(fx, fz);
  const fg = new THREE.Group();
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.03, 0.36, 5),
    new THREE.MeshStandardMaterial({ color: 0x3fa86e, roughness: 0.8 })
  );
  stem.position.y = 0.18;
  fg.add(stem);

  const head = new THREE.Group();
  head.position.y = 0.37;
  const petalColor = flowerPalette[i % flowerPalette.length];
  const pMat = new THREE.MeshBasicMaterial({ color: petalColor });
  for (let p = 0; p < 5; p++) {
    const a = (p / 5) * Math.PI * 2;
    const petal = new THREE.Mesh(new THREE.SphereGeometry(0.11, 7, 7), pMat);
    petal.scale.set(1.2, 0.55, 0.8);
    petal.position.set(Math.cos(a) * 0.14, 0, Math.sin(a) * 0.14);
    head.add(petal);
  }
  const center = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xfff5c0 })
  );
  head.add(center);
  fg.add(head);

  fg.position.set(fx, fy - 0.02, fz);
  worldGroup.add(fg);
  flowers.push({ group: fg, head, dist: Math.hypot(fx, fz), phase: rand() * Math.PI * 2, delay: rand() * 0.8 });
}

// ---------- Fireflies ----------
const fireflyCount = 42;
const fireflies = [];
for (let i = 0; i < fireflyCount; i++) {
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: i % 3 === 0 ? texGlowTeal : texGlowWarm,
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const sz = 0.24 + rand() * 0.24;
  sp.scale.set(sz, sz, 1);
  worldGroup.add(sp);
  fireflies.push({
    sprite: sp,
    cx: (rand() - 0.5) * 14,
    cy: 0.8 + rand() * 4.2,
    cz: (rand() - 0.5) * 13,
    rad: 0.6 + rand() * 1.4,
    spd: 0.6 + rand() * 0.8,
    phase: rand() * Math.PI * 2,
    baseScale: sz,
  });
}

// ---------- CHARACTER 1: রুবু (Rubu the Little Lantern Robot) ----------
const rubuFaceCanvas = document.createElement('canvas');
rubuFaceCanvas.width = 256;
rubuFaceCanvas.height = 160;
const rfCtx = rubuFaceCanvas.getContext('2d');
const rubuFaceTex = new THREE.CanvasTexture(rubuFaceCanvas);
rubuFaceTex.colorSpace = THREE.SRGBColorSpace;

let lastFaceKey = '';
function drawRubuFace(mood, blink, power = 1) {
  const key = `${mood}_${blink ? 1 : 0}_${Math.round(power * 10)}`;
  if (key === lastFaceKey) return;
  lastFaceKey = key;

  rfCtx.fillStyle = '#07131f';
  rfCtx.fillRect(0, 0, 256, 160);

  if (power <= 0.04) {
    // Offline faint lines
    rfCtx.strokeStyle = 'rgba(70,130,145,0.28)';
    rfCtx.lineWidth = 6;
    rfCtx.lineCap = 'round';
    rfCtx.beginPath();
    rfCtx.moveTo(56, 84); rfCtx.lineTo(100, 84);
    rfCtx.moveTo(156, 84); rfCtx.lineTo(200, 84);
    rfCtx.stroke();
    rubuFaceTex.needsUpdate = true;
    return;
  }

  const eyeCol = mood === 'heart'
    ? '#ff7ebc'
    : mood === 'brave'
      ? '#ffd86b'
      : mood === 'super'
        ? '#fff2b0'
        : '#5cf5eb';

  rfCtx.save();
  rfCtx.globalAlpha = clamp(power, 0.1, 1);
  rfCtx.shadowColor = eyeCol;
  rfCtx.shadowBlur = 18;
  rfCtx.fillStyle = eyeCol;
  rfCtx.strokeStyle = eyeCol;
  rfCtx.lineWidth = 10;
  rfCtx.lineCap = 'round';

  const drawHeart = (cx, cy, s) => {
    rfCtx.beginPath();
    rfCtx.moveTo(cx, cy + s * 0.45);
    rfCtx.bezierCurveTo(cx - s * 1.1, cy - s * 0.1, cx - s * 0.65, cy - s * 1.0, cx, cy - s * 0.35);
    rfCtx.bezierCurveTo(cx + s * 0.65, cy - s * 1.0, cx + s * 1.1, cy - s * 0.1, cx, cy + s * 0.45);
    rfCtx.fill();
  };

  if (blink && mood !== 'off') {
    rfCtx.beginPath();
    rfCtx.moveTo(56, 82); rfCtx.lineTo(102, 82);
    rfCtx.moveTo(154, 82); rfCtx.lineTo(200, 82);
    rfCtx.stroke();
  } else if (mood === 'happy' || mood === 'super') {
    rfCtx.beginPath();
    rfCtx.arc(78, 92, 24, Math.PI * 1.12, Math.PI * 1.88);
    rfCtx.stroke();
    rfCtx.beginPath();
    rfCtx.arc(178, 92, 24, Math.PI * 1.12, Math.PI * 1.88);
    rfCtx.stroke();
    // tiny smile
    rfCtx.lineWidth = 6;
    rfCtx.beginPath();
    rfCtx.arc(128, 108, 18, 0.18 * Math.PI, 0.82 * Math.PI);
    rfCtx.stroke();
  } else if (mood === 'heart') {
    drawHeart(78, 86, 26);
    drawHeart(178, 86, 26);
    rfCtx.lineWidth = 6;
    rfCtx.beginPath();
    rfCtx.arc(128, 112, 16, 0.15 * Math.PI, 0.85 * Math.PI);
    rfCtx.stroke();
  } else if (mood === 'surprise') {
    rfCtx.beginPath();
    rfCtx.arc(78, 80, 26, 0, Math.PI * 2);
    rfCtx.arc(178, 80, 26, 0, Math.PI * 2);
    rfCtx.fill();
    rfCtx.fillStyle = '#07131f';
    rfCtx.shadowBlur = 0;
    rfCtx.beginPath();
    rfCtx.arc(78, 80, 9, 0, Math.PI * 2);
    rfCtx.arc(178, 80, 9, 0, Math.PI * 2);
    rfCtx.fill();
    rfCtx.fillStyle = eyeCol;
    rfCtx.beginPath();
    rfCtx.arc(128, 122, 10, 0, Math.PI * 2);
    rfCtx.fill();
  } else if (mood === 'worried') {
    rfCtx.beginPath();
    rfCtx.ellipse(78, 84, 21, 18, 0.18, 0, Math.PI * 2);
    rfCtx.ellipse(178, 84, 21, 18, -0.18, 0, Math.PI * 2);
    rfCtx.fill();
    // worried brows
    rfCtx.lineWidth = 8;
    rfCtx.beginPath();
    rfCtx.moveTo(52, 60); rfCtx.lineTo(100, 50);
    rfCtx.moveTo(204, 60); rfCtx.lineTo(156, 50);
    rfCtx.stroke();
  } else if (mood === 'brave') {
    rfCtx.beginPath();
    rfCtx.roundRect(56, 66, 44, 34, 14);
    rfCtx.roundRect(156, 66, 44, 34, 14);
    rfCtx.fill();
    // determined V brows
    rfCtx.fillStyle = '#07131f';
    rfCtx.shadowBlur = 0;
    rfCtx.beginPath();
    rfCtx.moveTo(48, 56); rfCtx.lineTo(108, 74); rfCtx.lineTo(108, 48); rfCtx.fill();
    rfCtx.beginPath();
    rfCtx.moveTo(208, 56); rfCtx.lineTo(148, 74); rfCtx.lineTo(148, 48); rfCtx.fill();
  } else if (mood === 'sleepy') {
    rfCtx.beginPath();
    rfCtx.arc(78, 82, 22, 0.12 * Math.PI, 0.88 * Math.PI);
    rfCtx.stroke();
    rfCtx.beginPath();
    rfCtx.arc(178, 82, 22, 0.12 * Math.PI, 0.88 * Math.PI);
    rfCtx.stroke();
  } else {
    // normal cute rounded LED eyes
    rfCtx.beginPath();
    rfCtx.roundRect(56, 58, 44, 48, 18);
    rfCtx.roundRect(156, 58, 44, 48, 18);
    rfCtx.fill();
    rfCtx.fillStyle = '#ffffff';
    rfCtx.shadowBlur = 0;
    rfCtx.beginPath();
    rfCtx.arc(69, 71, 6, 0, Math.PI * 2);
    rfCtx.arc(169, 71, 6, 0, Math.PI * 2);
    rfCtx.fill();
  }
  rfCtx.restore();
  rubuFaceTex.needsUpdate = true;
}

const rubuGroup = new THREE.Group();
const rubuShadow = addShadow(scene, 0, 0, 0, 0.72, 0.72, 0.58);
const rubuBodyPivot = new THREE.Group();
rubuGroup.add(rubuBodyPivot);

const matCream = new THREE.MeshStandardMaterial({ color: 0xf4ead8, roughness: 0.42, metalness: 0.12 });
const matTeal = new THREE.MeshStandardMaterial({ color: 0x359ea8, roughness: 0.36, metalness: 0.25 });
const matBrass = new THREE.MeshStandardMaterial({ color: 0xd9a84c, roughness: 0.32, metalness: 0.78 });
const matDarkMetal = new THREE.MeshStandardMaterial({ color: 0x262e3d, roughness: 0.48, metalness: 0.6 });
const matScarf = new THREE.MeshStandardMaterial({ color: 0xe65c4d, roughness: 0.86 });

// Torso
const rubuTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.54, 0.78, 22), matCream);
rubuTorso.position.y = 0.78;
rubuBodyPivot.add(rubuTorso);
const torsoBelt = new THREE.Mesh(new THREE.TorusGeometry(0.51, 0.06, 10, 24), matTeal);
torsoBelt.rotation.x = Math.PI / 2;
torsoBelt.position.y = 0.48;
rubuBodyPivot.add(torsoBelt);

// Chest glowing battery core
const coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.042, 12, 24), matBrass);
coreRing.position.set(0, 0.82, 0.49);
rubuBodyPivot.add(coreRing);
const coreGlowMat = new THREE.MeshBasicMaterial({ color: 0x5ff7ec });
const coreSphere = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 16), coreGlowMat);
coreSphere.scale.set(1, 1, 0.45);
coreSphere.position.set(0, 0.82, 0.48);
rubuBodyPivot.add(coreSphere);
const coreHalo = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: texGlowTeal,
    transparent: true,
    opacity: 0.75,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
);
coreHalo.position.set(0, 0.82, 0.62);
coreHalo.scale.set(1.05, 1.05, 1);
rubuBodyPivot.add(coreHalo);

// Scarf around neck + swaying tail
const scarfCollar = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.085, 10, 22), matScarf);
scarfCollar.rotation.x = Math.PI / 2;
scarfCollar.position.y = 1.18;
rubuBodyPivot.add(scarfCollar);
const scarfTail1 = new THREE.Group();
scarfTail1.position.set(-0.28, 1.14, -0.32);
const stMesh1 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.36, 0.07), matScarf);
stMesh1.position.set(0, -0.15, -0.05);
scarfTail1.add(stMesh1);
const scarfTail2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.32, 0.07), matScarf);
scarfTail2.position.set(0, -0.44, -0.14);
scarfTail1.add(scarfTail2);
rubuBodyPivot.add(scarfTail1);

// Backpack lantern canister
const pack = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 0.28), matTeal);
pack.position.set(0, 0.82, -0.48);
rubuBodyPivot.add(pack);

// Head group
const rubuHead = new THREE.Group();
rubuHead.position.y = 1.48;
rubuBodyPivot.add(rubuHead);
const headShell = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.66, 0.78), matCream);
rubuHead.add(headShell);
// Rounded side ear-bolts
for (const s of [-1, 1]) {
  const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.12, 14), matBrass);
  ear.rotation.z = Math.PI / 2;
  ear.position.set(s * 0.51, 0, 0);
  rubuHead.add(ear);
}
// LED Screen Visor
const screenMat = new THREE.MeshBasicMaterial({ map: rubuFaceTex });
const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.48), screenMat);
screenMesh.position.set(0, 0.0, 0.398);
rubuHead.add(screenMesh);

// Tilted brass explorer cap + glowing bobbing antenna
const capGroup = new THREE.Group();
capGroup.position.set(0.06, 0.35, 0.02);
capGroup.rotation.z = -0.12;
const capBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.44, 0.1, 16), matTeal);
capGroup.add(capBrim);
const capDome = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), matBrass);
capDome.position.y = 0.02;
capGroup.add(capDome);
const antStem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.34, 8), matDarkMetal);
antStem.position.set(-0.08, 0.44, 0);
capGroup.add(antStem);
const antBulbMat = new THREE.MeshBasicMaterial({ color: 0xffde7d });
const antBulb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 12), antBulbMat);
antBulb.position.set(-0.08, 0.63, 0);
capGroup.add(antBulb);
const antHalo = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: texGlowWarm,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
);
antHalo.position.set(-0.08, 0.63, 0);
antHalo.scale.set(0.55, 0.55, 1);
capGroup.add(antHalo);
rubuHead.add(capGroup);

// Arms
const rubuArmL = new THREE.Group();
rubuArmL.position.set(-0.56, 1.0, 0);
const armLMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.36, 6, 10), matTeal);
armLMesh.position.y = -0.22;
rubuArmL.add(armLMesh);
const handL = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), matBrass);
handL.position.y = -0.46;
rubuArmL.add(handL);
rubuBodyPivot.add(rubuArmL);

const rubuArmR = new THREE.Group();
rubuArmR.position.set(0.56, 1.0, 0);
const armRMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.36, 6, 10), matTeal);
armRMesh.position.y = -0.22;
rubuArmR.add(armRMesh);
const handR = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), matBrass);
handR.position.y = -0.46;
rubuArmR.add(handR);
// Handheld Brass Lantern on right hand!
const lanternPivot = new THREE.Group();
lanternPivot.position.set(0, -0.5, 0.08);
const lantTop = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.14, 8), matBrass);
lantTop.position.y = -0.06;
lanternPivot.add(lantTop);
const lantGlassMat = new THREE.MeshBasicMaterial({ color: 0xffe494 });
const lantGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.24, 8), lantGlassMat);
lantGlass.position.y = -0.24;
lanternPivot.add(lantGlass);
const lantBot = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.07, 8), matBrass);
lantBot.position.y = -0.38;
lanternPivot.add(lantBot);
const lantHalo = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: texGlowWarm,
    transparent: true,
    opacity: 0.6,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
);
lantHalo.position.y = -0.24;
lantHalo.scale.set(1.45, 1.45, 1);
lanternPivot.add(lantHalo);
const lanternPoint = new THREE.PointLight(0xffcb66, 0.95, 7, 1.8);
lanternPoint.position.y = -0.24;
lanternPivot.add(lanternPoint);
rubuArmR.add(lanternPivot);
rubuBodyPivot.add(rubuArmR);

// Cute stubby legs
const rubuLegL = new THREE.Group();
rubuLegL.position.set(-0.22, 0.4, 0);
const legLMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.3, 10), matDarkMetal);
legLMesh.position.y = -0.15;
rubuLegL.add(legLMesh);
const footL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.34), matBrass);
footL.position.set(0, -0.32, 0.06);
rubuLegL.add(footL);
rubuBodyPivot.add(rubuLegL);

const rubuLegR = new THREE.Group();
rubuLegR.position.set(0.22, 0.4, 0);
const legRMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.3, 10), matDarkMetal);
legRMesh.position.y = -0.15;
rubuLegR.add(legRMesh);
const footR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.34), matBrass);
footR.position.set(0, -0.32, 0.06);
rubuLegR.add(footR);
rubuBodyPivot.add(rubuLegR);

scene.add(rubuGroup);

// ---------- CHARACTER 2: তারা (Tara the Baby Fallen Star) ----------
const taraGroup = new THREE.Group();
const taraShadow = addShadow(scene, 0, 0, 0, 0.52, 0.52, 0.42);
const taraInner = new THREE.Group();
taraGroup.add(taraInner);

// Build chubby rounded 5-point 3D star shape
const starShape = new THREE.Shape();
const starPts = 5;
const outerR = 0.62;
const innerR = 0.3;
for (let i = 0; i < starPts * 2; i++) {
  const r = i % 2 === 0 ? outerR : innerR;
  const a = (i / (starPts * 2)) * Math.PI * 2 + Math.PI / 2;
  const x = Math.cos(a) * r;
  const y = Math.sin(a) * r;
  if (i === 0) starShape.moveTo(x, y);
  else starShape.lineTo(x, y);
}
starShape.closePath();

const taraGeo = new THREE.ExtrudeGeometry(starShape, {
  depth: 0.22,
  bevelEnabled: true,
  bevelThickness: 0.16,
  bevelSize: 0.11,
  bevelSegments: 5,
});
taraGeo.center();

const taraMat = new THREE.MeshStandardMaterial({
  color: 0xffe478,
  emissive: 0xffb830,
  emissiveIntensity: 1.05,
  roughness: 0.22,
  metalness: 0.15,
});
const taraBody = new THREE.Mesh(taraGeo, taraMat);
taraInner.add(taraBody);

// Cute face on Tara
const taraEyeMat = new THREE.MeshBasicMaterial({ color: 0x1e1828 });
const taraEyeL = new THREE.Group();
taraEyeL.position.set(-0.14, 0.04, 0.27);
taraEyeL.add(new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 12), taraEyeMat));
const tGlintL = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
tGlintL.position.set(-0.022, 0.028, 0.055);
taraEyeL.add(tGlintL);
taraInner.add(taraEyeL);

const taraEyeR = new THREE.Group();
taraEyeR.position.set(0.14, 0.04, 0.27);
taraEyeR.add(new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 12), taraEyeMat));
const tGlintR = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
tGlintR.position.set(-0.022, 0.028, 0.055);
taraEyeR.add(tGlintR);
taraInner.add(taraEyeR);

// Rosy cheeks
const cheekMat = new THREE.MeshBasicMaterial({ color: 0xff7da8, transparent: true, opacity: 0.85 });
const cheekL = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), cheekMat);
cheekL.scale.set(1.2, 0.72, 0.35);
cheekL.position.set(-0.24, -0.06, 0.25);
taraInner.add(cheekL);
const cheekR = cheekL.clone();
cheekR.position.x = 0.24;
taraInner.add(cheekR);

// Tiny smile / mouth
const mouthSmile = new THREE.Mesh(
  new THREE.TorusGeometry(0.065, 0.017, 8, 14, Math.PI),
  taraEyeMat
);
mouthSmile.rotation.z = Math.PI;
mouthSmile.position.set(0, -0.075, 0.27);
taraInner.add(mouthSmile);

// Outer glow aura sprite + point light
const taraHaloMat = new THREE.SpriteMaterial({
  map: texGlowWarm,
  transparent: true,
  opacity: 0.9,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});
const taraHalo = new THREE.Sprite(taraHaloMat);
taraHalo.scale.set(2.9, 2.9, 1);
taraInner.add(taraHalo);

const taraLight = new THREE.PointLight(0xffd66b, 3.0, 11, 1.4);
taraInner.add(taraLight);

// Dizzy orbit mini-stars (Scene 2 gag)
const dizzyGroup = new THREE.Group();
for (let i = 0; i < 4; i++) {
  const ds = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texStarSpark, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  const a = (i / 4) * Math.PI * 2;
  ds.position.set(Math.cos(a) * 0.65, 0.72, Math.sin(a) * 0.65);
  ds.scale.set(0.36, 0.36, 1);
  dizzyGroup.add(ds);
}
dizzyGroup.visible = false;
taraGroup.add(dizzyGroup);

// Orbiting sparkle trail sprites around Tara
const taraSparkles = [];
for (let i = 0; i < 16; i++) {
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: i % 2 === 0 ? texStarSpark : texGlowWarm,
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const sz = 0.22 + rand() * 0.2;
  sp.scale.set(sz, sz, 1);
  scene.add(sp);
  taraSparkles.push({ sprite: sp, ang: (i / 16) * Math.PI * 2, rad: 0.6 + rand() * 0.7, yOff: (rand() - 0.5) * 0.9, spd: 1.5 + rand() * 1.4, baseScale: sz });
}

scene.add(taraGroup);

// ---------- CHARACTER 3: ঝড়ু মেঘ (Grumpy Storm Cloud -> Pastel Aurora Cloud) ----------
const cloudGroup = new THREE.Group();
const cloudMat = new THREE.MeshStandardMaterial({
  color: 0x262945,
  emissive: 0x181430,
  emissiveIntensity: 0.45,
  roughness: 0.92,
  flatShading: true,
  transparent: true,
  opacity: 0.0,
});
const puffLayout = [
  [0, 0, 0, 1.9],
  [-1.75, -0.35, 0.2, 1.45],
  [1.7, -0.25, 0.15, 1.55],
  [-0.95, 0.9, -0.25, 1.35],
  [0.95, 0.85, -0.2, 1.42],
  [-2.75, -0.7, -0.3, 1.05],
  [2.75, -0.65, -0.25, 1.1],
  [0, -0.65, 0.95, 1.25],
];
for (const [px, py, pz, pr] of puffLayout) {
  const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(pr, 1), cloudMat);
  puff.position.set(px, py, pz);
  cloudGroup.add(puff);
}
// Glowing cloud eyes
const cloudEyeMat = new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0 });
const cEyeL = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.24, 0.12), cloudEyeMat);
cEyeL.position.set(-0.78, -0.15, 1.85);
cEyeL.rotation.z = -0.28;
cloudGroup.add(cEyeL);
const cEyeR = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.24, 0.12), cloudEyeMat);
cEyeR.position.set(0.78, -0.15, 1.85);
cEyeR.rotation.z = 0.28;
cloudGroup.add(cEyeR);

// Cloud underside glow halo (when transformed in Scene 6!)
const cloudAuroraGlow = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: texGlowPink,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
);
cloudAuroraGlow.scale.set(12, 8, 1);
cloudAuroraGlow.position.set(0, -0.3, 0.2);
cloudGroup.add(cloudAuroraGlow);

scene.add(cloudGroup);

// Forked Lightning Bolt Mesh
const boltCurve = new THREE.CatmullRomCurve3([
  new THREE.Vector3(0, 0, 0),
  new THREE.Vector3(-0.7, -2.0, 0.3),
  new THREE.Vector3(0.6, -4.1, -0.2),
  new THREE.Vector3(-0.5, -6.2, 0.2),
  new THREE.Vector3(0.3, -8.3, 0),
]);
const lightningMat = new THREE.MeshBasicMaterial({ color: 0xe6f8ff, transparent: true, opacity: 0 });
const lightningBolt = new THREE.Mesh(new THREE.TubeGeometry(boltCurve, 16, 0.11, 6, false), lightningMat);
scene.add(lightningBolt);

// Slanted Rain / Falling Star-Petals System
const precipCount = 150;
const precipGeo = new THREE.BufferGeometry();
const precipPos = new Float32Array(precipCount * 3);
const precipMeta = [];
for (let i = 0; i < precipCount; i++) {
  precipMeta.push({
    x: (rand() - 0.5) * 18,
    y: rand() * 18,
    z: (rand() - 0.5) * 14,
    spd: 8 + rand() * 6,
  });
}
precipGeo.setAttribute('position', new THREE.BufferAttribute(precipPos, 3));
const precipMat = new THREE.PointsMaterial({
  size: 0.24,
  color: 0xaad4ff,
  map: texGlowBlue,
  transparent: true,
  opacity: 0,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});
const precipPoints = new THREE.Points(precipGeo, precipMat);
scene.add(precipPoints);

// ---------- Special Effects ----------
// 1. Meteor Streak (Scene 1 -> Scene 2)
const meteorGroup = new THREE.Group();
const meteorHead = new THREE.Mesh(
  new THREE.SphereGeometry(0.45, 14, 14),
  new THREE.MeshBasicMaterial({ color: 0xfff8d6 })
);
meteorGroup.add(meteorHead);
const meteorHalo = new THREE.Sprite(
  new THREE.SpriteMaterial({ map: texGlowWarm, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })
);
meteorHalo.scale.set(3.8, 3.8, 1);
meteorGroup.add(meteorHalo);
const meteorTail = new THREE.Mesh(
  new THREE.ConeGeometry(0.42, 7.5, 10, 1, true),
  new THREE.MeshBasicMaterial({ color: 0xff9ec8, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
);
meteorTail.position.set(0, 3.9, 0);
meteorTail.rotation.x = Math.PI;
meteorGroup.add(meteorTail);
meteorGroup.visible = false;
scene.add(meteorGroup);

// 2. Crash Shockwave Ring & Spark Burst
const shockRingMat = new THREE.MeshBasicMaterial({
  color: 0xffe280,
  transparent: true,
  opacity: 0,
  side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});
const shockRing = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.92, 36), shockRingMat);
shockRing.rotation.x = -Math.PI / 2;
scene.add(shockRing);

const burstCount = 44;
const burstSprites = [];
for (let i = 0; i < burstCount; i++) {
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: i % 3 === 0 ? texGlowPink : i % 3 === 1 ? texStarSpark : texGlowWarm,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  scene.add(sp);
  const a = rand() * Math.PI * 2;
  const el = rand() * 0.85 + 0.15;
  burstSprites.push({
    sprite: sp,
    dir: new THREE.Vector3(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)).normalize(),
    spd: 2.2 + rand() * 4.8,
    sz: 0.35 + rand() * 0.45,
  });
}

// 3. Energy Transfer Beam (Scene 5: Rubu -> Tara)
const beamCylMat = new THREE.MeshBasicMaterial({
  color: 0x7efcf2,
  transparent: true,
  opacity: 0,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});
const energyBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.08, 1, 16, 1, true), beamCylMat);
scene.add(energyBeam);
const energyOrbs = [];
for (let i = 0; i < 12; i++) {
  const orb = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: i % 2 === 0 ? texGlowTeal : texGlowWarm,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  scene.add(orb);
  energyOrbs.push(orb);
}

// 4. Sky Star-Portal Ring (above lighthouse in Scene 5–6)
const portalGroup = new THREE.Group();
portalGroup.position.set(-2.5, 16.5, -10.5);
const portalMat = new THREE.MeshBasicMaterial({
  color: 0xffe49c,
  transparent: true,
  opacity: 0,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  side: THREE.DoubleSide,
});
const portalRing1 = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.14, 12, 48), portalMat);
portalGroup.add(portalRing1);
const portalRing2 = new THREE.Mesh(
  new THREE.TorusGeometry(1.75, 0.08, 10, 40),
  new THREE.MeshBasicMaterial({ color: 0x8ef5ee, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
);
portalGroup.add(portalRing2);
const portalGlow = new THREE.Sprite(
  new THREE.SpriteMaterial({ map: texGlowWarm, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
);
portalGlow.scale.set(9.5, 9.5, 1);
portalGroup.add(portalGlow);
scene.add(portalGroup);

// 5. Heart Constellation Burst in Finale (Scene 7)
const heartConstGroup = new THREE.Group();
heartConstGroup.position.set(1.2, 13.8, -14);
const heartSprites = [];
for (let i = 0; i < 22; i++) {
  const u = (i / 22) * Math.PI * 2;
  const hx = 16 * Math.pow(Math.sin(u), 3) * 0.18;
  const hy = (13 * Math.cos(u) - 5 * Math.cos(2 * u) - 2 * Math.cos(3 * u) - Math.cos(4 * u)) * 0.18;
  const hs = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: i % 2 === 0 ? texStarSpark : texGlowPink,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  hs.position.set(hx, hy, 0);
  hs.scale.set(0.75, 0.75, 1);
  heartConstGroup.add(hs);
  heartSprites.push(hs);
}
scene.add(heartConstGroup);

// ---------- DOM References ----------
const elSubBox = document.getElementById('subtitle-box');
const elSubText = document.getElementById('subtitle-text');
const elTitleCard = document.getElementById('title-card');
const elTitleKicker = document.getElementById('title-kicker');
const elTitleMain = document.getElementById('title-main');
const elTitleSub = document.getElementById('title-sub');
const elTopBadge = document.getElementById('top-badge');
const elFlash = document.getElementById('flash-overlay');
const elFade = document.getElementById('fade-overlay');
const elProgress = document.getElementById('progress-fill');

// ---------- Main Deterministic Render Function ----------
const tmpV1 = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();
const tmpCamPos = new THREE.Vector3();
const tmpCamLook = new THREE.Vector3();
const colMidnightTop = new THREE.Color(0x05081f);
const colMidnightMid = new THREE.Color(0x132256);
const colMidnightBot = new THREE.Color(0x283668);
const colStormTop = new THREE.Color(0x0c0a1d);
const colStormMid = new THREE.Color(0x241d42);
const colStormBot = new THREE.Color(0x3a2e52);
const colAuroraTop = new THREE.Color(0x0b1538);
const colAuroraMid = new THREE.Color(0x22386e);
const colAuroraBot = new THREE.Color(0x553f74);

const colGold = new THREE.Color(0xffe478);
const colGoldEmissive = new THREE.Color(0xffb830);
const colWeakBlue = new THREE.Color(0x9bd0ff);
const colWeakEmissive = new THREE.Color(0x3e78d4);
const colSuper = new THREE.Color(0xfff5d4);
const colCloudDark = new THREE.Color(0x3f386b);
const colCloudAurora = new THREE.Color(0xf7b2d9);
const colTeal = new THREE.Color(0x5ff7ec);
const colOff = new THREE.Color(0x28343d);

function renderAt(tRaw) {
  const t = clamp(tRaw, 0, DURATION);

  // Progress bar
  elProgress.style.width = `${(t / DURATION) * 100}%`;

  // Global fades
  let fadeOp = 0;
  if (t < 1.2) fadeOp = 1 - smoothstep(0.0, 1.2, t);
  else if (t > 118.0) fadeOp = smoothstep(118.0, 119.9, t);
  elFade.style.opacity = fadeOp.toFixed(3);

  // Sky mood transitions
  const stormIn = smoothstep(53.0, 58.0, t) * (1 - smoothstep(90.5, 95.5, t));
  const auroraIn = smoothstep(90.5, 96.5, t);
  skyUniforms.uTime.value = t;
  skyUniforms.uAuroraMix.value = auroraIn;

  skyUniforms.uTopColor.value.copy(colMidnightTop).lerp(colStormTop, stormIn).lerp(colAuroraTop, auroraIn);
  skyUniforms.uMidColor.value.copy(colMidnightMid).lerp(colStormMid, stormIn).lerp(colAuroraMid, auroraIn);
  skyUniforms.uBottomColor.value.copy(colMidnightBot).lerp(colStormBot, stormIn).lerp(colAuroraBot, auroraIn);
  scene.fog.color.copy(skyUniforms.uMidColor.value).multiplyScalar(0.75);

  // Floating island subtle magical hover
  const islandBob = Math.sin(t * 0.45) * 0.08;
  worldGroup.position.y = islandBob;
  for (const r of miniRocks) {
    r.group.position.y = r.baseY + Math.sin(t * r.spd + r.phase) * 0.35;
    r.group.rotation.y = t * 0.12 + r.phase;
  }

  // Rotate lighthouse beam gently
  lhBeamPivot.rotation.y = t * 0.55;
  const lhBright = 0.65 + auroraIn * 0.25 - stormIn * 0.22;
  lhHalo.material.opacity = lhBright;
  beamMat.opacity = 0.11 + auroraIn * 0.07 - stormIn * 0.04;

  // Trees sway more during storm!
  const windAmt = 0.025 + stormIn * 0.12;
  for (const tr of trees) {
    tr.group.rotation.z = Math.sin(t * (1.2 + stormIn * 4.2) + tr.phase) * windAmt;
    tr.group.rotation.x = Math.cos(t * (0.9 + stormIn * 3.1) + tr.phase) * windAmt * 0.6;
  }

  // Pond ripples
  for (const rp of rippleRings) {
    const p = ((t * 0.42 + rp.phase) % 1);
    const sc = 0.4 + p * 2.8;
    rp.mesh.scale.set(sc, sc, 1);
    rp.mesh.material.opacity = (1 - p) * 0.38;
  }

  // Fireflies dance (calm in night/aurora, scatter/hide in storm)
  for (const f of fireflies) {
    const a = t * f.spd + f.phase;
    f.sprite.position.set(
      f.cx + Math.cos(a) * f.rad + stormIn * 3.5,
      f.cy + Math.sin(a * 1.4) * 0.55,
      f.cz + Math.sin(a * 0.85) * f.rad
    );
    const tw = 0.55 + 0.45 * Math.sin(t * 4.2 + f.phase);
    f.sprite.material.opacity = tw * (1 - stormIn * 0.72) * (0.68 + auroraIn * 0.22);
    const s = f.baseScale * (0.8 + tw * 0.35);
    f.sprite.scale.set(s, s, 1);
  }

  // Streetlamps light up progressively (Lamp 0 & 1 lit in Scene 1, Lamp 2 bursts on with Tara in Scene 3!)
  const lampStates = [
    smoothstep(1.5, 3.0, t),
    smoothstep(6.2, 7.6, t),
    smoothstep(43.8, 44.8, t),
  ];
  lamps.forEach((l, i) => {
    const on = lampStates[i] * (1 - stormIn * 0.25 * (0.5 + 0.5 * Math.sin(t * 14 + i)));
    l.halo.material.opacity = on * 0.65;
    l.bulbMat.color.setHex(on > 0.15 ? 0xffe490 : 0x4b556e);
    if (i === 2 && t >= 43.8 && t <= 92.0) {
      l.bulbMat.color.setHSL(((t - 43.8) * 0.12) % 1, 0.8, 0.78);
    }
  });

  // Flowers bloom dramatically in Scene 3 when Tara plays (t ~ 44..49)
  const bloomGlobal = smoothstep(43.6, 48.0, t);
  for (const fl of flowers) {
    const b = clamp((bloomGlobal - fl.delay * 0.35) / 0.65, 0, 1);
    const s = 0.42 + easeOutBack(b) * 0.78;
    fl.head.scale.setScalar(s);
    fl.group.rotation.z = Math.sin(t * (1.5 + stormIn * 3.5) + fl.phase) * (0.05 + stormIn * 0.15);
  }

  // Ambient star twinkling
  starMat.opacity = (0.88 - stormIn * 0.58) * (0.9 + 0.1 * Math.sin(t * 2.5));
  moonHalo.material.opacity = 0.32 - stormIn * 0.22 + auroraIn * 0.16;

  // ---------- Default Character States ----------
  let rubuX = -1.2, rubuZ = 2.0, rubuYOff = 0, rubuYaw = 0.25, rubuPitch = 0, rubuRoll = 0;
  let rubuScaleY = 1, rubuScaleXZ = 1;
  let rubuMood = 'normal';
  let rubuPower = 1.0;
  let rubuArmLAng = 0.15, rubuArmRAng = -0.35;
  let rubuLegSwing = 0;
  let rubuHeadPitch = 0, rubuHeadYaw = 0, rubuHeadRoll = 0;
  let lanternHold = 1;

  let taraVisible = true;
  let taraPos = new THREE.Vector3(0, 1.8, 1.0);
  let taraScale = 1.0;
  let taraRotZ = 0, taraRotY = 0;
  let taraGlowLevel = 1.0;
  let taraMoodColor = 'gold'; // 'gold' | 'weak' | 'super' | 'rainbow'
  let dizzyShow = false;
  let flashOp = 0;

  let cloudOp = 0;
  let cloudPos = new THREE.Vector3(-1.8, 12.0, -5.2);
  let cloudMood = 'storm'; // 'storm' | 'aurora'
  let lightningOp = 0;
  let rainOp = 0;
  let portalOp = 0;
  let energyBeamOp = 0;

  // Blinking cadence
  const rubuBlink = Math.sin(t * 1.9 + 0.3) > 0.965 || Math.sin(t * 0.72) > 0.99;

  // ---------- STORY CHOREOGRAPHY BY SCENE ----------

  // == SCENE 1 (0 - 16.5s): Quiet Floating Island & Meteor ==
  if (t < 16.5) {
    taraVisible = false;
    // Rubu walks cheerfully between lamp 0 and lamp 1
    const walkP = smoothstep(2.0, 9.2, t);
    rubuX = lerp(-2.3, -0.5, walkP);
    rubuZ = lerp(2.8, 0.2, walkP);
    rubuYaw = lerp(0.85, 0.18, walkP);
    const walking = t > 2.0 && t < 9.2 ? 1 : 0;
    rubuLegSwing = Math.sin(t * 7.5) * 0.42 * walking;
    rubuYOff = Math.abs(Math.sin(t * 7.5)) * 0.08 * walking;
    rubuArmRAng = -0.78 + Math.sin(t * 2.2) * 0.08;
    rubuArmLAng = 0.22 - rubuLegSwing * 0.5;
    rubuMood = t < 9.0 ? 'happy' : 'normal';

    if (t > 9.5 && t < 12.6) {
      // Looks up at moon thoughtfully
      rubuHeadPitch = -0.35;
      rubuHeadRoll = Math.sin(t * 1.1) * 0.12;
      rubuMood = 'normal';
    }
    if (t >= 12.6) {
      // Meteor streaks across sky!
      const mP = invLerp(12.8, 16.4, t);
      meteorGroup.visible = true;
      meteorGroup.position.set(
        lerp(-14, 0.95, easeInCubic(mP)),
        lerp(24, 1.5, easeInCubic(mP)),
        lerp(-22, 1.85, easeInCubic(mP))
      );
      meteorGroup.rotation.z = 0.58;
      meteorGroup.rotation.x = 0.52;
      rubuHeadPitch = -0.42;
      rubuHeadYaw = lerp(-0.4, 0.55, mP);
      rubuMood = 'surprise';
      rubuArmLAng = -0.9;
      rubuArmRAng = -1.2;
      rubuScaleY = 1.0 + Math.sin(mP * Math.PI) * 0.08;
    } else {
      meteorGroup.visible = false;
    }

    // Camera: majestic vertical establish -> gentle push toward Rubu -> tilt up to catch meteor
    if (t < 8.0) {
      const p = easeInOutCubic(t / 8.0);
      tmpCamPos.set(lerp(5.2, 2.2, p), lerp(8.8, 3.6, p), lerp(16.8, 9.6, p));
      tmpCamLook.set(lerp(-0.9, -1.0, p), lerp(3.6, 1.5, p), lerp(-2.5, 0.4, p));
    } else {
      const p = easeInOutCubic((t - 8.0) / 8.5);
      tmpCamPos.set(lerp(2.2, 1.8, p), lerp(3.6, 2.9, p), lerp(9.6, 8.8, p));
      tmpCamLook.set(lerp(-1.0, -0.5, p), lerp(1.5, 4.4, p * smoothstep(11.8, 15.0, t)), lerp(0.4, -2.5, p));
    }
  }

  // == SCENE 2 (16.5 - 34.0s): The Crash & Comedy Sneeze (Open Mossy Clearing!) ==
  else if (t < 34.0) {
    meteorGroup.visible = false;
    const ct = t - 16.5;
    const crashX = -0.35;
    const crashZ = 2.95;

    // Impact shockwave at t = 16.5..18.5
    if (ct < 2.2) {
      const bp = ct / 2.2;
      const gY = islandHeight(crashX, crashZ);
      shockRing.position.set(crashX, gY + 0.12, crashZ);
      shockRing.scale.setScalar(0.5 + easeOutCubic(bp) * 5.8);
      shockRingMat.opacity = (1 - bp) * 0.72;
      flashOp = Math.max(0, 1 - ct * 2.8) * 0.28;
      for (const b of burstSprites) {
        b.sprite.position.set(
          crashX + b.dir.x * b.spd * easeOutCubic(bp),
          gY + 0.5 + b.dir.y * b.spd * easeOutCubic(bp) - bp * bp * 2.0,
          crashZ + b.dir.z * b.spd * easeOutCubic(bp)
        );
        b.sprite.material.opacity = (1 - bp) * 0.78;
        b.sprite.scale.setScalar(b.sz * (1.0 - bp * 0.45));
      }
    } else {
      shockRingMat.opacity = 0;
      for (const b of burstSprites) b.sprite.material.opacity = 0;
    }

    // Tara pops up dizzy on the clean open clearing!
    const gY = islandHeight(crashX, crashZ);
    const bounce = ct < 1.2 ? easeOutBack(ct / 1.2) : 1;
    taraScale = 0.2 + bounce * 0.82;
    taraPos.set(crashX, gY + 0.88 + Math.abs(Math.sin(ct * 2.6)) * 0.15, crashZ);
    taraRotZ = Math.sin(ct * 4.5) * 0.18;
    dizzyShow = ct > 0.6 && ct < 7.5;

    // Rubu creeps closer cautiously (18.5..24.8)
    if (t < 25.0) {
      const creep = smoothstep(18.0, 24.5, t);
      rubuX = lerp(-2.65, -1.65, creep);
      rubuZ = lerp(2.1, 2.85, creep);
      rubuYaw = 1.15;
      rubuArmRAng = -1.05;
      rubuLegSwing = Math.sin(t * 5.2) * 0.26 * (creep > 0 && creep < 1 ? 1 : 0);
      rubuMood = t < 21.5 ? 'surprise' : 'normal';
      rubuHeadPitch = 0.1;
    }
    // COMEDY BEAT: Tara sneezes glitter -> blasts Rubu back onto his bottom! (25.0..29.6)
    else if (t < 29.6) {
      const st = t - 25.0;
      if (st < 0.8) {
        taraScale = 1.02 + (st / 0.8) * 0.26;
        taraRotZ = -(st / 0.8) * 0.3;
        rubuX = -1.65; rubuZ = 2.85; rubuYaw = 1.15;
        rubuMood = 'normal';
      } else {
        const flyP = clamp((st - 0.8) / 0.75, 0, 1);
        taraScale = 1.02 + Math.max(0, 1 - (st - 0.8) * 3) * 0.14;
        taraRotZ = Math.sin(st * 12) * 0.15 * Math.max(0, 1 - (st - 0.8));
        const spP = clamp((st - 0.8) / 1.6, 0, 1);
        if (spP < 1) {
          flashOp = Math.max(0, 1 - (st - 0.8) * 4.0) * 0.2;
          for (const b of burstSprites) {
            b.sprite.position.set(
              crashX - 0.3 - Math.abs(b.dir.x) * b.spd * 0.95 * easeOutCubic(spP),
              gY + 1.0 + (b.dir.y - 0.35) * b.spd * 0.48 * easeOutCubic(spP),
              crashZ + b.dir.z * b.spd * 0.48 * easeOutCubic(spP)
            );
            b.sprite.material.opacity = (1 - spP) * 0.72;
            b.sprite.scale.setScalar(b.sz * 0.82);
          }
        }
        rubuX = lerp(-1.65, -2.65, easeOutCubic(flyP));
        rubuZ = 2.85;
        rubuYaw = 1.05;
        rubuPitch = -lerp(0, 1.1, easeOutCubic(flyP));
        rubuYOff = Math.sin(flyP * Math.PI) * 0.58 - flyP * 0.12;
        rubuArmLAng = -1.6;
        rubuArmRAng = -1.5;
        rubuMood = 'surprise';
        rubuHeadRoll = Math.sin(st * 18) * 0.16 * Math.max(0, 1 - (st - 0.8) * 0.4);
      }
    }
    // Heartwarming giggle & Rubu heart eyes! (29.6..34.0)
    else {
      const rt = (t - 29.6) / 4.4;
      rubuX = -2.35; rubuZ = 2.85; rubuYaw = 0.82;
      rubuPitch = lerp(-1.1, 0.0, easeOutBack(clamp(rt * 2.2, 0, 1)));
      rubuYOff = lerp(-0.12, 0, clamp(rt * 2.2, 0, 1));
      rubuMood = rt > 0.35 ? 'heart' : 'happy';
      rubuArmLAng = -0.35;
      rubuArmRAng = -0.75;
      taraPos.set(-0.55, gY + 1.0 + Math.abs(Math.sin(t * 6.5)) * 0.32, 2.85);
      taraRotZ = Math.sin(t * 8.0) * 0.16;
    }

    // Wide balanced framing keeping BOTH Rubu & Tara clearly above subtitles!
    const shake = ct < 0.7 ? (1 - ct / 0.7) * 0.22 : 0;
    const sneezeShake = t > 25.8 && t < 26.3 ? (1 - (t - 25.8) / 0.5) * 0.18 : 0;
    const totShake = shake + sneezeShake;
    tmpCamPos.set(
      lerp(-0.9, -1.25, easeInOutCubic(ct / 17.5)) + Math.sin(t * 48) * totShake,
      lerp(3.25, 2.75, easeInOutCubic(ct / 17.5)) + Math.cos(t * 53) * totShake,
      lerp(10.6, 9.4, easeInOutCubic(ct / 17.5))
    );
    tmpCamLook.set(-1.35, 0.95, 2.85);
  }

  // == SCENE 3 (34.0 - 54.0s): Bond, Failed Jump, Fireflies & Blooming Island ==
  else if (t < 54.0) {
    const st = t - 34.0;
    // Beat 1 (34-39): Tara tries to fly up -> flops weakly into soft meadow!
    if (st < 5.4) {
      const f = st / 5.4;
      const gY = islandHeight(-0.55, 2.2);
      let ty = gY + 0.9;
      if (f < 0.38) ty = gY + 0.9 + Math.sin((f / 0.38) * Math.PI * 0.5) * 2.1;
      else if (f < 0.65) ty = gY + 3.0 - Math.pow((f - 0.38) / 0.27, 2) * 2.25;
      else ty = gY + 0.75;
      taraPos.set(-0.55, ty, 2.2);
      taraRotZ = f < 0.65 ? Math.sin(st * 16) * 0.3 : 0.28;
      taraMoodColor = f > 0.6 ? 'weak' : 'gold';
      taraGlowLevel = f > 0.6 ? 0.55 : 0.95;

      rubuX = -2.15; rubuZ = 2.2; rubuYaw = 0.85;
      rubuHeadPitch = f < 0.4 ? -0.35 : 0.14;
      rubuMood = f > 0.55 ? 'worried' : 'normal';
    }
    // Beat 2 (39-44.5): Playful circle chase near bridge!
    else if (st < 10.5) {
      const p = (st - 5.4) / 5.1;
      const ang = p * Math.PI * 1.4 - 0.5;
      rubuX = -1.2 + Math.cos(ang) * 1.45;
      rubuZ = 0.35 + Math.sin(ang) * 1.45;
      rubuYaw = -ang + Math.PI;
      rubuLegSwing = Math.sin(t * 9.0) * 0.48;
      rubuYOff = Math.abs(Math.sin(t * 9.0)) * 0.12;
      rubuArmLAng = -0.7 + Math.sin(t * 9.0) * 0.3;
      rubuArmRAng = -1.0;
      rubuMood = 'happy';

      taraPos.set(
        rubuX + Math.cos(t * 3.1) * 1.05,
        islandHeight(rubuX, rubuZ) + 1.55 + Math.sin(t * 5.0) * 0.35,
        rubuZ + Math.sin(t * 3.1) * 1.05
      );
      taraRotY = Math.sin(t * 3.2) * 0.4;
      taraMoodColor = 'gold';
    }
    // Beat 3 (44.5-54.0): Tara touches streetlamp #2 -> rainbow blooms & Rubu dances!
    else {
      const p = (st - 10.5) / 9.5;
      rubuX = lerp(-1.55, -2.0, p);
      rubuZ = lerp(-1.6, -2.05, p);
      rubuYaw = 0.25 + Math.sin(t * 3.8) * 0.28;
      rubuYOff = Math.abs(Math.sin(t * 6.8)) * 0.14;
      rubuRoll = Math.sin(t * 6.8) * 0.08;
      rubuArmLAng = -0.6 - Math.sin(t * 6.8) * 0.65;
      rubuArmRAng = -0.6 + Math.sin(t * 6.8) * 0.65;
      rubuMood = p > 0.5 ? 'heart' : 'happy';

      const lampPos = lamps[2].pos;
      taraPos.set(
        lerp(lampPos.x + 0.5, rubuX + 1.15, smoothstep(0.08, 0.68, p)),
        lerp(lampPos.y + 0.1, islandHeight(rubuX, rubuZ) + 1.95, smoothstep(0.08, 0.68, p)) + Math.sin(t * 4.5) * 0.18,
        lerp(lampPos.z + 0.4, rubuZ + 0.25, smoothstep(0.08, 0.68, p))
      );
      taraMoodColor = p < 0.45 ? 'rainbow' : 'gold';
      taraGlowLevel = 1.05;

      // Lamp ripple burst
      if (st > 9.8 && st < 12.2) {
        const rp = (st - 9.8) / 2.4;
        shockRing.position.set(rubuX + 0.5, islandHeight(rubuX, rubuZ) + 0.15, rubuZ);
        shockRing.scale.setScalar(0.5 + easeOutCubic(rp) * 7.2);
        shockRingMat.color.setHex(0x88f5ee);
        shockRingMat.opacity = (1 - rp) * 0.62;
      } else {
        shockRingMat.opacity = 0;
        shockRingMat.color.setHex(0xffe280);
      }
    }

    tmpCamPos.set(
      lerp(-1.1, 1.4, easeInOutCubic(st / 20.0)),
      lerp(3.15, 4.35, easeInOutCubic(st / 20.0)),
      lerp(9.2, 6.8, easeInOutCubic(st / 20.0))
    );
    tmpCamLook.set(lerp(-1.2, -1.6, smoothstep(8, 16, st)), 1.6, lerp(1.2, -2.0, smoothstep(8, 16, st)));
  }

  // == SCENE 4 (54.0 - 72.0s): The Storm Cloud & Brave Rubu ==
  else if (t < 72.0) {
    const st = t - 54.0;
    cloudOp = smoothstep(0, 3.2, st);
    cloudMood = 'storm';
    cloudPos.set(
      lerp(-5.8, -2.2, easeOutCubic(clamp(st / 5.5, 0, 1))) + Math.sin(t * 1.1) * 0.35,
      lerp(13.2, 8.9, easeOutCubic(clamp(st / 5.5, 0, 1))) + Math.cos(t * 1.4) * 0.2,
      -4.6
    );
    rainOp = smoothstep(1.8, 4.2, st) * 0.72;

    const lPulse =
      (t > 56.5 && t < 56.85) ||
      (t > 62.2 && t < 62.55) ||
      (t > 68.1 && t < 68.5)
        ? 1
        : 0;
    lightningOp = lPulse * (0.75 + 0.25 * Math.sin(t * 90));
    lightningBolt.position.set(cloudPos.x + Math.sin(Math.floor(t)) * 1.4, cloudPos.y - 0.5, cloudPos.z + 0.4);
    flashOp = lPulse * 0.24;

    // Position Tara slightly right/behind Rubu so BOTH are vividly visible!
    const gY = islandHeight(-1.45, -3.2);
    taraPos.set(
      -1.35 + Math.sin(t * 18) * 0.04,
      gY + 1.0 + Math.sin(t * 3.8) * 0.08,
      -3.2
    );
    taraMoodColor = 'weak';
    taraGlowLevel = 0.65 + 0.2 * Math.sin(t * 19);
    taraScale = 0.88;

    const shieldP = smoothstep(10.5, 14.0, st);
    rubuX = lerp(-2.7, -2.45, shieldP);
    rubuZ = lerp(-2.85, -2.45, shieldP);
    rubuYaw = 0.35;
    rubuPitch = -0.1 * shieldP;
    rubuArmLAng = lerp(-0.3, -1.1, shieldP);
    rubuArmRAng = lerp(-0.85, -1.3, shieldP);
    rubuMood = shieldP > 0.35 ? 'brave' : 'worried';
    rubuLegSwing = Math.sin(t * 6.5) * 0.22 * (shieldP > 0 && shieldP < 1 ? 1 : 0);

    const sway = Math.sin(t * 3.8) * 0.12;
    tmpCamPos.set(lerp(0.6, -0.6, st / 18) + sway, lerp(4.2, 3.8, st / 18), lerp(6.8, 5.8, st / 18));
    tmpCamLook.set(-1.95, lerp(4.4, 4.9, smoothstep(2, 14, st)), -3.8);
  }

  // == SCENE 5 (72.0 - 90.5s): Climax & Sacrifice (Rubu gives ALL his light!) ==
  else if (t < 90.5) {
    const st = t - 72.0;
    cloudOp = 1.0;
    cloudMood = 'storm';
    cloudPos.set(-2.4 + Math.sin(t * 1.3) * 0.25, 10.6, -6.2);
    rainOp = 0.6 * (1 - smoothstep(12.5, 18.0, st));
    portalOp = smoothstep(0.0, 4.5, st) * 0.4 + smoothstep(10.0, 15.5, st) * 0.45;

    const topY = islandHeight(-2.4, -3.9);
    // Rubu facing 3/4 toward camera so we clearly see his eyes + energy beam!
    rubuX = -2.7;
    rubuZ = -3.75;
    rubuYaw = 0.58;

    const pour = smoothstep(8.2, 16.2, st);
    rubuPower = 1.0 - pour * 0.96;
    lanternHold = 1.0 - pour * 0.85;

    if (st < 6.0) {
      rubuHeadPitch = st < 3.0 ? -0.36 : 0.28;
      rubuMood = 'worried';
      taraPos.set(-1.55, topY + 1.05, -3.95);
      taraMoodColor = 'weak';
      taraGlowLevel = 0.55 + 0.12 * Math.sin(t * 16);
      taraScale = 0.88;
    } else if (st < 8.2) {
      rubuHeadPitch = -0.1 + Math.sin((st - 6.0) * 4.5) * 0.12;
      rubuMood = 'brave';
      rubuArmLAng = -1.2;
      rubuArmRAng = -1.2;
      taraPos.set(-1.55, topY + 1.15, -3.95);
      taraMoodColor = 'weak';
      taraGlowLevel = 0.58;
    } else {
      energyBeamOp = Math.sin(clamp((st - 8.2) / 8.0, 0, 1) * Math.PI);
      rubuArmLAng = -1.35;
      rubuArmRAng = -1.35;
      rubuYOff = -pour * 0.28;
      rubuPitch = pour * 0.35;
      rubuHeadPitch = pour * 0.22;
      rubuMood = pour > 0.72 ? 'sleepy' : 'brave';
      if (pour > 0.92) rubuMood = 'off';

      taraPos.set(-1.55, topY + 1.25 + pour * 2.1, -3.95);
      taraMoodColor = pour > 0.45 ? 'super' : 'gold';
      taraGlowLevel = 0.6 + pour * 0.95;
      taraScale = 0.88 + pour * 0.35;
      taraRotZ = pour * Math.sin(t * 9) * 0.18;

      if (st > 14.5 && st < 16.5) {
        flashOp = Math.sin(((st - 14.5) / 2.0) * Math.PI) * 0.22;
      }
    }

    const p = easeInOutCubic(st / 18.5);
    tmpCamPos.set(lerp(1.4, 0.2, p), lerp(4.0, 4.2, p), lerp(2.8, 3.6, p));
    tmpCamLook.set(-2.2, lerp(4.8, 5.5, p), -4.1);
  }

  // == SCENE 6 (90.5 - 108.5s): Miracle! Storm -> Aurora & Revival! ==
  else if (t < 108.5) {
    const st = t - 90.5;
    const topY = islandHeight(-2.4, -3.9);
    rubuX = -2.7; rubuZ = -3.75; rubuYaw = 0.45;
    portalOp = (1 - smoothstep(10.0, 17.5, st)) * 0.68;

    const healP = smoothstep(2.0, 5.2, st);
    cloudOp = 0.88 - smoothstep(13.5, 18.0, st) * 0.22;
    cloudMood = healP > 0.35 ? 'aurora' : 'storm';
    cloudPos.set(-2.2, lerp(10.6, 12.2, healP) + Math.sin(t * 0.8) * 0.25, -6.2);
    rainOp = healP > 0.3 ? 0.5 : 0.2;

    if (st < 5.5) {
      const rise = easeInOutCubic(st / 4.2);
      taraPos.set(
        -1.55 + Math.sin(st * 6.5) * 0.8 * (1 - rise * 0.4),
        topY + 3.4 + rise * 9.5,
        -4.1 - rise * 1.8
      );
      taraMoodColor = 'rainbow';
      taraGlowLevel = 1.25;
      taraScale = 1.15;
      taraRotY = st * 6.0;
      if (st > 2.0 && st < 3.8) {
        flashOp = Math.sin(((st - 2.0) / 1.8) * Math.PI) * 0.22;
      }
      rubuPower = 0.02;
      lanternHold = 0.08;
      rubuYOff = -0.28;
      rubuPitch = 0.35;
      rubuHeadPitch = 0.22;
      rubuMood = 'off';
    } else if (st < 13.0) {
      const dp = (st - 5.5) / 7.5;
      if (dp < 0.48) {
        const q = easeInOutCubic(dp / 0.48);
        taraPos.set(lerp(-1.8, -1.65, q), lerp(topY + 12.6, topY + 1.5, q), lerp(-5.8, -3.4, q));
      } else {
        const q = (dp - 0.48) / 0.52;
        const ang = q * Math.PI * 5.0;
        const rad = lerp(1.3, 0.3, easeInCubic(q));
        taraPos.set(
          rubuX + Math.cos(ang) * rad,
          topY + 1.2 + Math.sin(q * Math.PI) * 0.45,
          rubuZ + Math.sin(ang) * rad + 0.55
        );
      }
      taraMoodColor = 'super';
      taraGlowLevel = 1.15;
      taraScale = 1.0;
      rubuPower = 0.02;
      lanternHold = 0.08;
      rubuYOff = -0.28;
      rubuPitch = 0.35;
      rubuHeadPitch = 0.22;
      rubuMood = 'off';
    } else {
      // REVIVAL! Clean golden burst without blowing out the screen!
      const rp = clamp((st - 13.0) / 5.0, 0, 1);
      if (st < 15.2) {
        const bp = (st - 13.0) / 2.2;
        flashOp = Math.max(0, 1 - bp * 3.0) * 0.26;
        shockRing.position.set(rubuX + 0.2, topY + 0.85, rubuZ + 0.55);
        shockRing.scale.setScalar(0.4 + easeOutCubic(bp) * 6.0);
        shockRingMat.color.setHex(0xffe490);
        shockRingMat.opacity = (1 - bp) * 0.68;
        for (const b of burstSprites) {
          b.sprite.position.set(
            rubuX + b.dir.x * b.spd * 0.9 * easeOutCubic(bp),
            topY + 1.1 + b.dir.y * b.spd * 0.72 * easeOutCubic(bp),
            rubuZ + 0.5 + b.dir.z * b.spd * 0.72 * easeOutCubic(bp)
          );
          b.sprite.material.opacity = (1 - bp) * 0.72;
          b.sprite.scale.setScalar(b.sz * 0.82);
        }
      } else {
        shockRingMat.opacity = 0;
        for (const b of burstSprites) b.sprite.material.opacity = 0;
      }

      rubuPower = 1.15;
      lanternHold = 1.1;
      rubuYOff = lerp(-0.28, 0, easeOutBack(clamp(rp * 2.4, 0, 1))) + Math.abs(Math.sin(rp * Math.PI * 3)) * 0.14;
      rubuPitch = lerp(0.35, 0, easeOutCubic(clamp(rp * 2.5, 0, 1)));
      rubuHeadPitch = -0.06;
      rubuMood = rp > 0.3 ? 'heart' : 'super';
      rubuArmLAng = -0.85 + Math.sin(t * 5) * 0.18;
      rubuArmRAng = -0.85 - Math.sin(t * 5) * 0.18;

      taraPos.set(rubuX + 1.15, topY + 1.38 + Math.sin(t * 6) * 0.18, rubuZ + 0.4);
      taraMoodColor = 'super';
      taraGlowLevel = 1.05;
      taraScale = 0.94;
    }

    if (st < 6.0) {
      const q = easeInOutCubic(st / 4.2);
      tmpCamPos.set(1.2, lerp(4.2, 8.2, q), lerp(3.4, 6.2, q));
      tmpCamLook.set(-2.2, lerp(5.6, 11.4, q), -5.0);
    } else if (st < 13.0) {
      const q = easeInOutCubic((st - 6.0) / 6.0);
      tmpCamPos.set(lerp(1.2, -0.3, q), lerp(8.2, 4.3, q), lerp(6.2, 3.4, q));
      tmpCamLook.set(-2.1, lerp(10.5, 5.2, q), -4.1);
    } else {
      const q = easeInOutCubic((st - 13.0) / 5.0);
      tmpCamPos.set(lerp(-0.3, 0.5, q), lerp(4.3, 4.8, q), lerp(3.4, 4.6, q));
      tmpCamLook.set(-2.0, lerp(5.2, 5.6, q), -3.9);
    }
  }

  // == SCENE 7 (108.5 - 120.0s): Heartwarming Finale & Constellation ==
  else {
    const st = t - 108.5;
    const topY = islandHeight(-2.4, -3.9);
    rubuX = -2.4; rubuZ = -3.75; rubuYaw = 0.25;
    rubuPower = 1.1;
    lanternHold = 1.05;
    rubuMood = 'happy';
    rubuHeadPitch = -0.32;
    rubuArmRAng = -1.65 + Math.sin(t * 5.2) * 0.28;
    rubuArmLAng = -0.25;

    cloudOp = 0.62;
    cloudMood = 'aurora';
    cloudPos.set(-6.5, 13.2, -14.0);
    rainOp = 0.35;

    const climb = easeInOutCubic(clamp(st / 5.5, 0, 1));
    taraPos.set(
      lerp(rubuX + 1.0, 2.2, climb),
      lerp(topY + 1.4, 14.2, climb) + Math.sin(t * 3.0) * 0.22,
      lerp(rubuZ + 0.55, -13.6, climb)
    );
    taraMoodColor = 'super';
    taraGlowLevel = 1.15 + Math.sin(t * 4.5) * 0.2;
    taraScale = lerp(0.92, 1.32, climb);

    const hOp = smoothstep(4.2, 6.8, st) * (1 - smoothstep(10.0, 11.5, st) * 0.25);
    for (let i = 0; i < heartSprites.length; i++) {
      const hs = heartSprites[i];
      hs.material.opacity = hOp * (0.65 + 0.25 * Math.sin(t * 4.0 + i * 0.5));
      const pulse = 0.68 + hOp * 0.28 + Math.sin(t * 3.5 + i) * 0.08;
      hs.scale.set(pulse, pulse, 1);
    }

    const p = easeInOutCubic(st / 11.5);
    tmpCamPos.set(lerp(0.6, 4.6, p), lerp(4.8, 9.2, p), lerp(4.6, 19.6, p));
    tmpCamLook.set(lerp(-2.0, -0.5, p), lerp(5.6, 6.8, p), lerp(-3.9, -5.0, p));
  }

  // ---------- Apply Character Transforms ----------
  const rGroundY = islandHeight(rubuX, rubuZ) + islandBob;
  rubuGroup.position.set(rubuX, rGroundY + rubuYOff, rubuZ);
  rubuGroup.rotation.set(0, rubuYaw, 0);
  rubuBodyPivot.rotation.set(rubuPitch, 0, rubuRoll);
  const breathe = 1 + Math.sin(t * 2.6) * 0.025 * (rubuPower > 0.1 ? 1 : 0.1);
  rubuBodyPivot.scale.set(rubuScaleXZ, rubuScaleY * breathe, rubuScaleXZ);
  rubuHead.rotation.set(rubuHeadPitch, rubuHeadYaw, rubuHeadRoll);
  rubuArmL.rotation.x = rubuArmLAng;
  rubuArmR.rotation.x = rubuArmRAng;
  lanternPivot.rotation.x = -rubuArmRAng * 0.85 + Math.sin(t * 3.2) * 0.08;
  rubuLegL.rotation.x = rubuLegSwing;
  rubuLegR.rotation.x = -rubuLegSwing;
  scarfTail1.rotation.x = 0.25 + stormIn * 0.85 + Math.sin(t * (3.5 + stormIn * 9.0)) * (0.14 + stormIn * 0.28);
  scarfTail1.rotation.z = stormIn * 0.35 + Math.cos(t * 2.8) * 0.08;

  rubuShadow.position.set(rubuX, rGroundY + 0.03, rubuZ);

  // Rubu LED Face & Core Power visuals
  drawRubuFace(rubuMood, rubuBlink && rubuMood !== 'off', rubuPower);
  const coreCol = new THREE.Color().copy(colOff).lerp(colTeal, clamp(rubuPower, 0, 1));
  if (rubuPower > 1.05) coreCol.lerp(colGold, 0.65);
  coreGlowMat.color.copy(coreCol);
  coreHalo.material.map = rubuPower > 1.05 ? texGlowWarm : texGlowTeal;
  coreHalo.material.opacity = clamp(rubuPower, 0, 1.1) * 0.48;
  antBulbMat.color.copy(rubuPower > 0.1 ? (rubuPower > 1.05 ? colSuper : colGold) : colOff);
  antHalo.material.opacity = clamp(rubuPower, 0, 1) * 0.52;
  lantGlassMat.color.copy(lanternHold > 0.15 ? colGold : colOff);
  lantHalo.material.opacity = clamp(lanternHold, 0, 1.1) * 0.52;
  lanternPoint.intensity = clamp(lanternHold, 0, 1.15) * 0.95;

  // Tara transforms
  taraGroup.visible = taraVisible;
  taraShadow.visible = taraVisible;
  if (taraVisible) {
    taraGroup.position.copy(taraPos);
    taraInner.scale.setScalar(taraScale);
    taraInner.rotation.set(0, taraRotY, taraRotZ);
    dizzyGroup.visible = dizzyShow;
    dizzyGroup.rotation.y = t * 5.2;

    if (taraMoodColor === 'weak') {
      taraMat.color.copy(colWeakBlue);
      taraMat.emissive.copy(colWeakEmissive);
      taraHaloMat.map = texGlowBlue;
      taraLight.color.copy(colWeakBlue);
    } else if (taraMoodColor === 'rainbow') {
      taraMat.color.setHSL((t * 0.45) % 1, 0.88, 0.72);
      taraMat.emissive.setHSL((t * 0.45 + 0.12) % 1, 0.9, 0.48);
      taraHaloMat.map = texGlowPink;
      taraLight.color.copy(taraMat.color);
    } else if (taraMoodColor === 'super') {
      taraMat.color.copy(colSuper);
      taraMat.emissive.copy(colGold);
      taraHaloMat.map = texGlowWarm;
      taraLight.color.copy(colGold);
    } else {
      taraMat.color.copy(colGold);
      taraMat.emissive.copy(colGoldEmissive);
      taraHaloMat.map = texGlowWarm;
      taraLight.color.copy(colGold);
    }
    taraMat.emissiveIntensity = clamp(taraGlowLevel * 0.68, 0.2, 0.95);
    taraHaloMat.opacity = clamp(taraGlowLevel * 0.42, 0.18, 0.56);
    const haloSz = 2.0 + clamp(taraGlowLevel, 0.5, 1.4) * 0.72;
    taraHalo.scale.set(haloSz, haloSz, 1);
    taraLight.intensity = clamp(taraGlowLevel * 0.85, 0.3, 1.35);

    const tgY = islandHeight(taraPos.x, taraPos.z) + islandBob;
    taraShadow.position.set(taraPos.x, tgY + 0.03, taraPos.z);
    taraShadow.material.opacity = clamp(0.45 - (taraPos.y - tgY) * 0.07, 0.06, 0.45);

    // Tara blinking
    const tBlink = Math.sin(t * 2.1 + 1.2) > 0.97;
    taraEyeL.scale.y = tBlink ? 0.15 : 1;
    taraEyeR.scale.y = tBlink ? 0.15 : 1;
  }

  // Tara orbiting sparkles
  for (const sp of taraSparkles) {
    sp.sprite.visible = taraVisible;
    if (!taraVisible) continue;
    const a = t * sp.spd + sp.ang;
    sp.sprite.position.set(
      taraPos.x + Math.cos(a) * sp.rad * taraScale,
      taraPos.y + sp.yOff * taraScale + Math.sin(a * 1.8) * 0.2,
      taraPos.z + Math.sin(a) * sp.rad * taraScale
    );
    sp.sprite.material.opacity = clamp(taraGlowLevel * 0.5, 0, 0.72) * (0.5 + 0.5 * Math.sin(t * 5 + sp.ang));
  }

  // Storm / Aurora Cloud
  cloudGroup.visible = cloudOp > 0.01;
  cloudGroup.position.copy(cloudPos);
  cloudMat.opacity = cloudOp * 0.94;
  if (cloudMood === 'aurora') {
    cloudMat.color.copy(colCloudAurora);
    cloudMat.emissive.setHex(0x6d3588);
    cloudMat.emissiveIntensity = 0.45;
    cloudEyeMat.color.setHex(0xfff4c2);
    cloudEyeMat.opacity = cloudOp * 0.85;
    cEyeL.rotation.z = 0.0;
    cEyeR.rotation.z = 0.0;
    cEyeL.scale.y = 0.55;
    cEyeR.scale.y = 0.55;
    cloudAuroraGlow.material.opacity = cloudOp * 0.38;
  } else {
    cloudMat.color.copy(colCloudDark);
    cloudMat.emissive.setHex(0x2a1f4a);
    cloudMat.emissiveIntensity = 0.55;
    cloudEyeMat.color.setHex(0xffb84d);
    cloudEyeMat.opacity = cloudOp * (0.9 + 0.1 * Math.sin(t * 8));
    cEyeL.rotation.z = -0.32;
    cEyeR.rotation.z = 0.32;
    cEyeL.scale.y = 1;
    cEyeR.scale.y = 1;
    cloudAuroraGlow.material.opacity = 0;
  }

  lightningMat.opacity = lightningOp;

  // Rain OR Falling Glowing Star-Petals!
  precipPoints.visible = rainOp > 0.01;
  if (rainOp > 0.01) {
    precipMat.opacity = rainOp;
    const isPetals = cloudMood === 'aurora';
    precipMat.color.setHex(isPetals ? 0xffe49e : 0xaad4ff);
    precipMat.map = isPetals ? texStarSpark : texGlowBlue;
    precipMat.size = isPetals ? 0.36 : 0.24;
    const pa = precipGeo.attributes.position;
    const fallSpd = isPetals ? 0.22 : 1.0;
    const slant = isPetals ? 0.15 : 2.8;
    for (let i = 0; i < precipCount; i++) {
      const m = precipMeta[i];
      const y = ((m.y - t * m.spd * fallSpd) % 18 + 18) % 18 - 1;
      const x = ((m.x - t * slant + Math.sin(t * 1.4 + i) * (isPetals ? 0.6 : 0.1)) % 18 + 27) % 18 - 9;
      pa.setXYZ(i, x, y, m.z);
    }
    pa.needsUpdate = true;
  }

  // Energy Beam (Rubu chest -> Tara)
  energyBeam.visible = energyBeamOp > 0.01;
  if (energyBeamOp > 0.01) {
    tmpV1.set(rubuX + 0.25, rGroundY + rubuYOff + 0.85, rubuZ + 0.35);
    tmpV2.copy(taraPos);
    const dist = tmpV1.distanceTo(tmpV2);
    energyBeam.position.copy(tmpV1).lerp(tmpV2, 0.5);
    energyBeam.scale.set(1.0 + Math.sin(t * 22) * 0.22, dist, 1.0 + Math.sin(t * 22) * 0.22);
    energyBeam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tmpV2.clone().sub(tmpV1).normalize());
    beamCylMat.opacity = energyBeamOp * 0.68;
    for (let i = 0; i < energyOrbs.length; i++) {
      const u = ((t * 1.65 + i / energyOrbs.length) % 1);
      energyOrbs[i].position.copy(tmpV1).lerp(tmpV2, u);
      energyOrbs[i].position.x += Math.sin(u * Math.PI * 4 + t * 8) * 0.16;
      energyOrbs[i].material.opacity = energyBeamOp * Math.sin(u * Math.PI) * 0.82;
      energyOrbs[i].scale.setScalar(0.28 + Math.sin(u * Math.PI) * 0.2);
    }
  } else {
    for (const o of energyOrbs) o.material.opacity = 0;
  }

  // Sky Star-Portal
  portalGroup.visible = portalOp > 0.01;
  if (portalOp > 0.01) {
    portalMat.opacity = portalOp * 0.72;
    portalRing2.material.opacity = portalOp * 0.58;
    portalGlow.material.opacity = portalOp * 0.26;
    portalRing1.rotation.z = t * 1.2;
    portalRing2.rotation.z = -t * 1.9;
    portalRing2.rotation.x = Math.sin(t * 1.5) * 0.35;
    portalGroup.scale.setScalar(0.65 + portalOp * 0.65);
  }
  heartConstGroup.position.set(2.2, 14.2, -14);

  // Clear burst sprites when not in burst scenes
  if (!(t >= 16.5 && t < 18.8) && !(t >= 25.8 && t < 27.6) && !(t >= 103.5 && t < 105.8)) {
    for (const b of burstSprites) b.sprite.material.opacity = 0;
  }
  if (!(t >= 16.5 && t < 18.8) && !(t >= 43.8 && t < 46.3) && !(t >= 103.5 && t < 105.8)) {
    shockRingMat.opacity = 0;
  }

  // Camera apply
  camera.position.copy(tmpCamPos);
  camera.lookAt(tmpCamLook);

  // Flash overlay
  elFlash.style.opacity = flashOp.toFixed(3);

  // ---------- Title Cards & Top Badge ----------
  if (t >= 0.4 && t <= 4.5) {
    const op = smoothstep(0.4, 1.1, t) * (1 - smoothstep(3.6, 4.5, t));
    elTitleCard.className = '';
    elTitleKicker.textContent = '✦ একটি ছোট্ট থ্রিডি গল্প ✦';
    elTitleMain.innerHTML = 'রাতচরা ও<br />হারানো তারা';
    elTitleSub.textContent = 'আলো ভাগ করলে কখনো কমে না';
    elTitleCard.style.opacity = op.toFixed(3);
  } else if (t >= 113.2 && t <= 119.5) {
    const op = smoothstep(113.2, 114.2, t) * (1 - smoothstep(118.4, 119.5, t));
    elTitleCard.className = 'ending';
    elTitleKicker.textContent = '✦ রাতচরা ও হারানো তারা ✦';
    elTitleMain.innerHTML = 'সত্যিকারের আলো<br />ভাগ করলে কখনো কমে না।';
    elTitleSub.textContent = '— সমাপ্ত —';
    elTitleCard.style.opacity = op.toFixed(3);
  } else {
    elTitleCard.style.opacity = '0';
  }

  // Top subtle badge during main story
  const badgeOp = smoothstep(4.6, 5.5, t) * (1 - smoothstep(112.5, 113.5, t));
  elTopBadge.style.opacity = badgeOp.toFixed(3);

  // ---------- Bengali Subtitle Timing ----------
  let activeSub = null;
  for (const s of SUBTITLES) {
    if (t >= s.s && t <= s.e) {
      activeSub = s;
      break;
    }
  }
  if (activeSub) {
    const inOp = smoothstep(activeSub.s, activeSub.s + 0.28, t);
    const outOp = 1 - smoothstep(activeSub.e - 0.28, activeSub.e, t);
    const op = inOp * outOp;
    elSubText.textContent = activeSub.text;
    elSubBox.style.opacity = op.toFixed(3);
    elSubBox.style.transform = `translateY(${(1 - inOp) * 10}px)`;
  } else {
    elSubBox.style.opacity = '0';
  }

  // Render!
  renderer.render(scene, camera);
}

// Expose deterministic API for headless renderer
window.renderAt = renderAt;
window.DURATION = DURATION;
window.READY = true;

// Render initial frame for preview
renderAt(1.8);
