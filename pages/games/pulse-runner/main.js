const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const immersiveBtn = document.getElementById("immersive-btn");
const shell = document.querySelector(".game-shell");
const actions = shell.querySelector(".shell-actions");
const pauseBtn = document.querySelector("#pause-btn");
const pauseActions = document.querySelector("#pause-actions");
const beamBtn = document.querySelector("#beam-btn");
const beamLabel = document.querySelector("#beam-label");
const beamCharge = document.querySelector("#beam-charge");
const thumbControls = matchMedia("(pointer: coarse), (max-width: 600px)");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

const WORLD = { width: 540, height: 860 };
// Each tier widens the volley or reduces the delay between volleys.
const WEAPONS = [
  { lanes: [0],                  interval: 0.152 },
  { lanes: [-14, 14],            interval: 0.134 },
  { lanes: [-21, 0, 21],         interval: 0.116 },
  { lanes: [-21, 0, 21],         interval: 0.098 },
  { lanes: [-30, -9, 9, 30],     interval: 0.098 },
  { lanes: [-30, -9, 9, 30],     interval: 0.082 },
  { lanes: [-36, -16, 0, 16, 36], interval: 0.082 },
  { lanes: [-36, -16, 0, 16, 36], interval: 0.066 }
];
const WAVE_SECONDS = 22;
const keys = Object.create(null);
const pointer = { active: false, id: null, tap: null, x: WORLD.width / 2, y: WORLD.height - 120 };
// Gesture tolerances are in CSS pixels, independent of canvas zoom and pixel density.
const TAP = { holdMs: 220, gapMs: 280, drift: 12, radius: 32 };
let lastTap = null;

let lastFrame = 0;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function rand(min, max) {
  return Math.random() * (max - min) + min;
}

function randInt(min, max) {
  return Math.floor(rand(min, max + 1));
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function makePlayer() {
  return {
    x: WORLD.width / 2,
    y: WORLD.height - 118,
    vx: 0,
    vy: 0,
    radius: 18,
    speed: 430,
    hp: 5,
    maxHp: 5,
    bomb: 1,
    charge: 0,
    power: 1,
    fireTimer: 0,
    beamTimer: 0,
    invulnerable: 1.6,
    trail: []
  };
}

const HIGH_SCORE_KEY = "thunder-wing-high-score";
let storedHighScore = 0;
try {
  storedHighScore = Number(localStorage.getItem(HIGH_SCORE_KEY) || 0) || 0;
} catch {}

const state = {
  mode: "start",
  endedEarly: false,
  score: 0,
  highScore: storedHighScore,
  wave: 1,
  combo: 0,
  bestCombo: 0,
  elapsed: 0,
  spawnTimer: 0,
  bossTimer: 28,
  shake: 0,
  message: "Press Enter or tap to launch.",
  player: makePlayer(),
  stars: [],
  bullets: [],
  enemyBullets: [],
  enemies: [],
  powerups: [],
  notices: [],
  particles: []
};

const sprites = {};

function makeSprite(width, height, draw) {
  const sprite = document.createElement("canvas");
  sprite.width = width;
  sprite.height = height;
  const spriteCtx = sprite.getContext("2d");
  spriteCtx.translate(width / 2, height / 2);
  draw(spriteCtx, width, height);
  return sprite;
}

function buildSprites() {
  // Mirror the swept wings, engine pods and cockpit along the fuselage.
  sprites.player = makeSprite(400, 480, g => {
    g.scale(4,4);
    function plate(fill, ...points) {
      g.fillStyle = fill;
      g.beginPath();
      for (let i=0; i<points.length; i+=2) g.lineTo(points[i], points[i+1]);
      g.closePath();
      g.fill();
    }
    for (const side of [-1,1]) {
      g.save();
      g.scale(side,1);
      plate("#29466d", 5,-22, 46,19, 46,33, 18,24, 14,43, 0,32);
      plate("#d6f4ff", 8,-19, 44,18, 44,29, 11,13);
      plate("#5583b9", 13,4, 44,29, 12,19);
      plate("#0d7192", 24,-3, 36,10, 36,24, 24,19);
      plate("#53ffe1", 25,1, 33,10, 33,15, 25,10);
      plate("#fc9757", 41,9, 44,6, 44,23, 41,21);
      plate("#133857", 10,-8, 18,-16, 20,28, 13,40, 6,34);
      plate("#87bbde", 12,-6, 17,-12, 18,18, 11,27);
      plate("#fafcff", 12,-4, 14,-6, 14,15, 11,20);
      plate("#3964a5", 6,8, 25,32, 26,41, 4,31);
      plate("#b8f6ff", 7,12, 24,33, 23,36, 7,27);
      plate(side===1?"#91badd":"#f0ffff", 0,-57, 7,-30, 11,15, 5,35, 0,37);
      plate("#133857", 0,-34, 5,-21, 5,-6, 0,0);
      plate(side===1?"#15b6cc":"#8bfff3", 0,-30, 3,-19, 3,-10, 0,-6);
      plate("#375b90", 0,3, 5,12, 4,31, 0,34);
      plate("#75fbe4", 0,7, 2,12, 1,25, 0,27);
      g.restore();
    }
  });

  sprites.scout = makeSprite(76, 64, (g) => {
    const shell = g.createLinearGradient(0, -30, 0, 30);
    shell.addColorStop(0, "#ffd0a4");
    shell.addColorStop(0.5, "#ff633d");
    shell.addColorStop(1, "#851a2d");
    g.shadowColor = "rgba(255, 110, 82, 0.5)";
    g.shadowBlur = 12;
    g.fillStyle = shell;
    g.beginPath();
    g.moveTo(0, 30);
    g.lineTo(32, -16);
    g.lineTo(11, -6);
    g.lineTo(0, -28);
    g.lineTo(-11, -6);
    g.lineTo(-32, -16);
    g.closePath();
    g.fill();
    g.shadowBlur = 0;
    g.strokeStyle = "rgba(255,255,255,0.42)";
    g.stroke();
    g.fillStyle = "rgba(35, 6, 24, 0.52)";
    g.fillRect(-13, -2, 26, 7);
  });

  sprites.fighter = makeSprite(94, 78, (g) => {
    const shell = g.createLinearGradient(0, -34, 0, 34);
    shell.addColorStop(0, "#ffe4b0");
    shell.addColorStop(0.45, "#ff764d");
    shell.addColorStop(1, "#7e1f3c");
    g.shadowColor = "rgba(255, 150, 86, 0.58)";
    g.shadowBlur = 15;
    g.fillStyle = shell;
    g.beginPath();
    g.moveTo(0, 36);
    g.lineTo(43, -7);
    g.lineTo(18, -13);
    g.lineTo(8, -34);
    g.lineTo(0, -20);
    g.lineTo(-8, -34);
    g.lineTo(-18, -13);
    g.lineTo(-43, -7);
    g.closePath();
    g.fill();
    g.shadowBlur = 0;
    g.strokeStyle = "rgba(255,255,255,0.38)";
    g.lineWidth = 2;
    g.stroke();
    g.fillStyle = "rgba(255, 239, 190, 0.78)";
    g.fillRect(-28, 6, 56, 5);
  });

  sprites.bomber = makeSprite(112, 92, (g) => {
    const shell = g.createLinearGradient(0, -42, 0, 44);
    shell.addColorStop(0, "#ffd59b");
    shell.addColorStop(0.38, "#e84f3d");
    shell.addColorStop(1, "#4f1d4f");
    g.shadowColor = "rgba(255, 108, 76, 0.55)";
    g.shadowBlur = 18;
    g.fillStyle = shell;
    g.beginPath();
    g.moveTo(0, 43);
    g.lineTo(51, 0);
    g.lineTo(28, -10);
    g.lineTo(19, -38);
    g.lineTo(0, -22);
    g.lineTo(-19, -38);
    g.lineTo(-28, -10);
    g.lineTo(-51, 0);
    g.closePath();
    g.fill();
    g.shadowBlur = 0;
    g.strokeStyle = "rgba(255,255,255,0.32)";
    g.lineWidth = 2;
    g.stroke();
    g.fillStyle = "rgba(20, 8, 28, 0.48)";
    g.beginPath();
    g.ellipse(0, 2, 14, 24, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#79f0ff";
    g.fillRect(-34, 18, 68, 5);
  });

  sprites.boss = makeSprite(176, 136, (g) => {
    const shell = g.createLinearGradient(0, -64, 0, 66);
    shell.addColorStop(0, "#ffe78c");
    shell.addColorStop(0.42, "#9449ff");
    shell.addColorStop(1, "#26115e");
    g.shadowColor = "rgba(178, 109, 255, 0.7)";
    g.shadowBlur = 24;
    g.fillStyle = shell;
    g.beginPath();
    g.moveTo(0, 66);
    g.lineTo(82, 8);
    g.lineTo(45, -10);
    g.lineTo(25, -58);
    g.lineTo(0, -33);
    g.lineTo(-25, -58);
    g.lineTo(-45, -10);
    g.lineTo(-82, 8);
    g.closePath();
    g.fill();
    g.shadowBlur = 0;
    g.strokeStyle = "rgba(255,255,255,0.42)";
    g.lineWidth = 3;
    g.stroke();
    g.fillStyle = "rgba(255, 231, 140, 0.88)";
    g.fillRect(-58, 20, 116, 8);
    g.fillStyle = "rgba(5, 8, 32, 0.46)";
    g.fillRect(-22, -14, 44, 48);
  });
}

function resizeCanvas() {
  const style = getComputedStyle(shell);
  const side = style.flexDirection === "row";
  const gap = parseFloat(style.gap);
  const spaceX = shell.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  const spaceY = shell.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
  // Reserve space outside the playfield, including when the phone rotates.
  const beamSpace = thumbControls.matches ? (side ? beamBtn.offsetWidth : beamBtn.offsetHeight) + gap : 0;
  const w = spaceX - (side ? actions.offsetWidth + gap + beamSpace : 0);
  const h = spaceY - (side ? 0 : actions.offsetHeight + gap + beamSpace);
  const scale = Math.min(w / WORLD.width, h / WORLD.height, 1.04);
  canvas.style.width = WORLD.width * scale + "px";
  canvas.style.height = WORLD.height * scale + "px";
  const resolution = clamp(devicePixelRatio * scale, 1, 2);
  canvas.width = Math.round(WORLD.width * resolution);
  canvas.height = Math.round(WORLD.height * resolution);
  ctx.setTransform(canvas.width / WORLD.width, 0, 0, canvas.height / WORLD.height, 0, 0);
  render();
}

function fullscreenElementActive() {
  return document.fullscreenElement || document.webkitFullscreenElement || document.webkitCurrentFullScreenElement;
}

async function requestAnyFullscreen(target) {
  const node = target || canvas;
  if (node.requestFullscreen) return node.requestFullscreen();
  if (node.webkitRequestFullscreen) return node.webkitRequestFullscreen();
  if (document.documentElement.requestFullscreen) return document.documentElement.requestFullscreen();
  return Promise.reject(new Error("fullscreen unsupported"));
}

async function exitAnyFullscreen() {
  if (document.exitFullscreen) return document.exitFullscreen();
  if (document.webkitExitFullscreen) return document.webkitExitFullscreen();
  return Promise.resolve();
}

function updateOrientationUI() {
  immersiveBtn.hidden = !(shell.requestFullscreen || shell.webkitRequestFullscreen);
  immersiveBtn.textContent = fullscreenElementActive() ? "Exit full" : "Fullscreen";
  if (thumbControls.matches && beamBtn.parentElement !== shell) canvas.parentElement.after(beamBtn);
  if (!thumbControls.matches && beamBtn.parentElement !== actions) immersiveBtn.before(beamBtn);
  resizeCanvas();
}

function seedStars() {
  state.stars = Array.from({ length: 95 }, () => ({
    x: rand(0, WORLD.width),
    y: rand(0, WORLD.height),
    r: rand(0.7, 2.4),
    speed: rand(60, 250),
    alpha: rand(0.28, 0.95)
  }));
}

function resetGame() {
  releaseControls();
  lastFrame = 0;
  accumulator = 0;
  state.mode = "playing";
  state.endedEarly = false;
  state.score = 0;
  state.wave = 1;
  state.combo = 0;
  state.bestCombo = 0;
  state.elapsed = 0;
  state.spawnTimer = 0.45;
  state.bossTimer = 26;
  state.shake = 0;
  state.message = "Thunder Wing launched.";
  state.player = makePlayer();
  state.bullets = [];
  state.enemyBullets = [];
  state.enemies = [];
  state.powerups = [];
  state.notices = [];
  state.particles = [];
  pointer.x = state.player.x;
  pointer.y = state.player.y;
  seedStars();
}

// Keep increasing pressure after the spawn interval reaches its minimum.
// Logarithmic growth leaves time to dodge even on long runs.
function wavePressure() {
  return Math.log2(1 + (state.wave - 1) / 5);
}

function spawnEnemy(kind = "scout") {
  const pressure = wavePressure();
  const base = {
    kind,
    x: rand(44, WORLD.width - 44),
    y: -42,
    vx: rand(-38, 38),
    vy: 132,
    radius: 18,
    hp: 2,
    fireTimer: rand(0.7, 1.8) / (1 + 0.38 * pressure),
    volley: 0,
    phase: rand(0, Math.PI * 2),
    value: 80
  };
  if (kind === "fighter") {
    Object.assign(base, { radius: 22, hp: 4, vy: 104, value: 160 });
  }
  if (kind === "bomber") {
    Object.assign(base, { radius: 28, hp: 8, vx: rand(-18, 18), vy: 80, value: 320 });
  }
  if (kind === "boss") {
    Object.assign(base, {
      x: WORLD.width / 2,
      y: -86,
      vx: 90 + 24 * pressure,
      vy: 38 + 12 * pressure,
      radius: 58,
      hp: 46 + state.wave * 14,
      fireTimer: 0.6,
      value: 1500
    });
  } else {
    base.vy *= 1 + 0.34 * pressure;
    base.hp *= 1 + 0.48 * pressure;
  }
  base.maxHp = base.hp;
  state.enemies.push(base);
}

function addParticle(x, y, color, count = 14, speed = 190) {
  for (let i = 0; i < count && state.particles.length < 260; i += 1) {
    const angle = rand(0, Math.PI * 2);
    const velocity = rand(speed * 0.25, speed);
    state.particles.push({
      x,
      y,
      vx: Math.cos(angle) * velocity,
      vy: Math.sin(angle) * velocity,
      r: rand(1.6, 4.6),
      life: rand(0.35, 0.9),
      maxLife: 0.9,
      color
    });
  }
}

function notifyAt(entity, label, color) {
  state.notices.push({x:clamp(entity.x,70,470), y:Math.max(150,entity.y-28), label, color, life:0.8});
}

function shootPlayer() {
  const p = state.player;
  const weapon = WEAPONS[p.power - 1];
  p.fireTimer = weapon.interval;
  weapon.lanes.forEach((offset) => {
    state.bullets.push({
      x: p.x + offset,
      y: p.y - 28,
      vx: offset * 1.8,
      vy: -720,
      radius: 5,
      damage: 1.15,
      color: Math.abs(offset) >= 30 ? "#78ffcc" : offset === 0 ? "#dff8ff" : "#80e7ff"
    });
  });
}

function fireEnemy(enemy) {
  const pressure = wavePressure();
  const boss = enemy.kind === "boss";
  const bomber = enemy.kind === "bomber";
  enemy.volley++;
  enemy.fireTimer = boss ? 0.66 / (1 + 0.25 * pressure) : rand(1, 2.1) / (1 + 0.38 * pressure);
  // Later flagships alternate sweeping fire with aimed bursts, even if the
  // player waits out several waves at the edge of the screen.
  const aimedBurst = boss && state.wave >= 3 && enemy.volley % 3 === 0;
  if (boss && !aimedBurst) {
    const spread = enemy.hp < enemy.maxHp / 2 ? 3 : 2;
    const speed = 1 + 0.2 * pressure;
    for (let i = -spread; i <= spread; i += 1) {
      state.enemyBullets.push({
        x: enemy.x,
        y: enemy.y + 48,
        vx: (i * 64 + 42 * Math.sin(enemy.phase)) * speed,
        vy: 235 * speed,
        radius: 7,
        color: "#ffcf6e"
      });
    }
    return;
  }

  const y = enemy.y + enemy.radius;
  const aim = Math.atan2(state.player.x - enemy.x, state.player.y - y);
  const speed = (bomber ? 210 : 260) + 46 * pressure;
  const fan = bomber && state.wave >= 5 && enemy.volley % 2 === 1;
  const spread = aimedBurst ? (enemy.hp < enemy.maxHp / 2 ? 2 : 1) : fan ? 1 : 0;
  for (let i = -spread; i <= spread; i++) {
    const angle = aim + i * 0.26;
    state.enemyBullets.push({
      x: enemy.x, y,
      vx: Math.sin(angle) * speed,
      vy: Math.cos(angle) * speed,
      radius: bomber ? 8 : 6,
      color: bomber ? "#ff8f7a" : "#ffd36b"
    });
  }
}

function dropPowerup(enemy) {
  const roll = Math.random();
  if (roll > 0.18 && enemy.kind !== "boss") return;
  state.powerups.push({
    x: enemy.x,
    y: enemy.y,
    vy: 130,
    radius: 18,
    kind: roll < 0.08 || enemy.kind === "boss" ? "power" : "repair"
  });
}

function useBomb() {
  pointer.tap = lastTap = null;
  const p = state.player;
  if (state.mode !== "playing" || p.bomb <= 0 || p.beamTimer > 0) return;
  p.bomb -= 1;
  p.beamTimer = 0.95;
  p.invulnerable = Math.max(p.invulnerable, 1.0);
  state.shake = 5;
  state.message = "Thunder beam!";
  state.enemyBullets = [];
  state.enemies.forEach((enemy) => {
    enemy.hp -= enemy.kind === "boss" ? 18 : 999;
    addParticle(enemy.x, enemy.y, "#80e7ff", 12, 160);
  });
}

function damagePlayer(amount = 1) {
  const p = state.player;
  if (p.invulnerable > 0 || state.mode !== "playing") return;
  p.hp = Math.max(0, p.hp - amount);
  p.invulnerable = 1.25;
  state.combo = 0;
  state.shake = 5;
  state.message = "Hull hit!";
  addParticle(p.x, p.y, "#ff806e", 24, 260);
  if (p.hp <= 0) {
    state.mode = "gameover";
    state.message = "Mission failed. Press Enter or tap to retry.";
    addParticle(p.x, p.y, "#ffcf6e", 58, 360);
  }
}

function updatePlayer(dt) {
  const p = state.player;
  let ax = 0;
  let ay = 0;
  if (keys.arrowleft || keys.a) ax -= 1;
  if (keys.arrowright || keys.d) ax += 1;
  if (keys.arrowup || keys.w) ay -= 1;
  if (keys.arrowdown || keys.s) ay += 1;

  if (pointer.active) {
    const dx = pointer.x - p.x;
    const dy = pointer.y - p.y;
    p.vx = clamp(dx * 24, -p.speed, p.speed);
    p.vy = clamp(dy * 24, -p.speed, p.speed);
  } else if (ax || ay) {
    const len = Math.hypot(ax, ay) || 1;
    p.vx = (ax / len) * p.speed;
    p.vy = (ay / len) * p.speed;
  } else {
    p.vx *= Math.exp(-24 * dt);
    p.vy *= Math.exp(-24 * dt);
  }

  p.x = clamp(p.x + p.vx * dt, 30, WORLD.width - 30);
  p.y = clamp(p.y + p.vy * dt, 90, WORLD.height - 54);
  p.fireTimer -= dt;
  p.invulnerable = Math.max(0, p.invulnerable - dt);
  p.beamTimer = Math.max(0, p.beamTimer - dt);
  if (p.fireTimer <= 0) shootPlayer();

  p.trail.unshift({ x: p.x, y: p.y + 20, life: 0.24 });
  p.trail = p.trail.filter((trail) => {
    trail.life -= dt;
    return trail.life > 0;
  }).slice(0, 14);
}

function updateSpawns(dt) {
  state.spawnTimer -= dt;
  if (state.enemies.some(enemy => enemy.kind === "boss")) return;
  state.bossTimer -= dt;
  if (state.bossTimer <= 0) {
    spawnEnemy("boss");
    state.bossTimer = 38;
    state.message = `Wave ${state.wave} flagship incoming.`;
    return;
  }

  if (state.spawnTimer <= 0) {
    // Keep the spawn and bonus-scout limits used by thunder_submit.
    const intensity = (state.wave - 1) / (state.wave + 9);
    const roll = Math.random();
    spawnEnemy(roll > 0.86 - 0.18 * intensity ? "bomber" : roll > 0.48 ? "fighter" : "scout");
    if (state.wave >= 3 && Math.random() < 0.35 + 0.25 * intensity) spawnEnemy("scout");
    state.spawnTimer = Math.max(0.34, 1.08 - state.wave * 0.055);
  }
}

function updateObjects(dt) {
  const p = state.player;
  state.elapsed += dt;
  state.wave = 1 + Math.floor(state.elapsed / WAVE_SECONDS);
  state.shake = Math.max(0, state.shake - dt * 18);

  state.stars.forEach((star) => {
    star.y += star.speed * dt;
    if (star.y > WORLD.height + 8) {
      star.y = -8;
      star.x = rand(0, WORLD.width);
    }
  });

  state.bullets.forEach((bullet) => {
    bullet.x += bullet.vx * dt;
    bullet.y += bullet.vy * dt;
  });
  state.enemyBullets.forEach((bullet) => {
    bullet.x += bullet.vx * dt;
    bullet.y += bullet.vy * dt;
  });

  state.enemies.forEach((enemy) => {
    if (enemy.hp <= 0) return;
    enemy.hit = Math.max(0, (enemy.hit || 0) - dt);
    enemy.phase += dt * 2.2;
    enemy.x += (enemy.vx + Math.sin(enemy.phase) * (enemy.kind === "scout" ? 54 : 18)) * dt;
    enemy.y += enemy.vy * dt;
    if (enemy.kind === "boss" && enemy.y > 164) {
      enemy.y = 164;
      if (enemy.x < 90) enemy.vx = Math.abs(enemy.vx);
      if (enemy.x > WORLD.width - 90) enemy.vx = -Math.abs(enemy.vx);
    }
    if (enemy.x < enemy.radius || enemy.x > WORLD.width - enemy.radius) {
      enemy.vx *= -1;
      enemy.x = clamp(enemy.x, enemy.radius, WORLD.width - enemy.radius);
    }
    enemy.fireTimer -= dt;
    if (enemy.y > 68 && enemy.fireTimer <= 0) {
      fireEnemy(enemy);
    }
  });

  state.powerups.forEach((item) => {
    item.y += item.vy * dt;
  });

  state.particles.forEach((particle) => {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vx *= Math.pow(0.04, dt);
    particle.vy *= Math.pow(0.04, dt);
    particle.life -= dt;
  });

  state.bullets.forEach((bullet) => {
    state.enemies.forEach((enemy) => {
      if (enemy.hp > 0 && distance(bullet, enemy) < bullet.radius + enemy.radius) {
        enemy.hp -= bullet.damage;
        enemy.hit = 0.08;
        addParticle(bullet.x, bullet.y, bullet.color, 5, 90);
        bullet.y = -999;
      }
    });
  });

  if (p.beamTimer > 0) {
    state.enemies.forEach((enemy) => {
      if (enemy.y < p.y && Math.abs(enemy.x - p.x) < 56) {
        enemy.hp -= dt * 28;
        addParticle(enemy.x, enemy.y, "#bdf8ff", 2, 60);
      }
    });
  }

  state.enemyBullets.forEach((bullet) => {
    if (distance(bullet, p) < bullet.radius + p.radius) {
      bullet.y = WORLD.height + 999;
      damagePlayer(1);
    }
  });

  state.enemies.forEach((enemy) => {
    if (enemy.hp > 0 && distance(enemy, p) < enemy.radius + p.radius) {
      if (enemy.kind !== "boss") enemy.rammed = true;
      damagePlayer(enemy.kind === "boss" ? 2 : 1);
    }
  });

  state.powerups.forEach((item) => {
    if (p.hp > 0 && distance(item, p) < item.radius + p.radius + 4) {
      item.y = WORLD.height + 999;
      if (item.kind === "repair") {
        p.hp = Math.min(p.maxHp, p.hp + 1);
        state.message = "Repair drone collected.";
        notifyAt(p, "REPAIR", "#58ffd1");
      } else {
        const upgraded = p.power < WEAPONS.length;
        const recharged = p.bomb < 3;
        if (upgraded) p.power++;
        p.bomb = Math.min(3, p.bomb + 1);
        state.message = upgraded ? "Weapon level " + p.power : recharged ? "BEAM +1" : "MAX POWER";
        notifyAt(p, upgraded ? "LV " + p.power : state.message, "#75ddff");
      }
      addParticle(p.x, p.y, "#9affd4", 20, 170);
    }
  });

  state.enemies = state.enemies.filter((enemy) => {
    if (enemy.rammed) return false;
    if (enemy.hp <= 0) {
      if (enemy.kind === "boss") state.enemyBullets.length = 0;
      if (p.bomb < 3 && ++p.charge >= 8) {
        p.charge = 0;
        p.bomb += 1;
        notifyAt(p, "BEAM +1", "#ffda85");
      }
      const reward = enemy.value + state.combo * 8;
      state.score += reward;
      notifyAt(enemy, "+" + reward, "#ffdf94");
      state.combo += 1;
      state.bestCombo = Math.max(state.bestCombo, state.combo);
      dropPowerup(enemy);
      addParticle(enemy.x, enemy.y, enemy.kind === "boss" ? "#ffcf6e" : "#80e7ff", enemy.kind === "boss" ? 70 : 22, 260);
      state.message = enemy.kind === "boss" ? "Flagship destroyed!" : `${state.combo} chain`;
      return false;
    }
    return enemy.y < WORLD.height + 90;
  });
  state.bullets = state.bullets.filter((bullet) => bullet.y > -40 && bullet.x > -40 && bullet.x < WORLD.width + 40);
  state.enemyBullets = state.enemyBullets.filter((bullet) => bullet.y > -50 && bullet.y < WORLD.height + 50 && bullet.x > -50 && bullet.x < WORLD.width + 50);
  state.powerups = state.powerups.filter((item) => item.y < WORLD.height + 40);
  state.notices = state.notices.filter(note => {
    note.life -= dt;
    note.y -= dt * 58;
    return note.life > 0;
  });
  state.particles = state.particles.filter((particle) => particle.life > 0);
}

function update(dt) {
  if (state.mode !== "playing") {
    if (state.mode !== "start") return;
    state.stars.forEach((star) => {
      star.y += star.speed * dt * 0.35;
      if (star.y > WORLD.height + 8) star.y = -8;
    });
    return;
  }
  updatePlayer(dt);
  updateSpawns(dt);
  updateObjects(dt);
}

function drawShip(x, y, scale = 1, alpha = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.rotate(state.player.vx / state.player.speed * 0.15);
  ctx.globalAlpha *= alpha;
  const length = 64 + Math.sin(state.elapsed * 24) * 6;
  const jet = ctx.createLinearGradient(0, 30, 0, length);
  jet.addColorStop(0, "#ffffff");
  jet.addColorStop(0.4, "#43fce0");
  jet.addColorStop(1, "#168cff00");
  ctx.fillStyle = jet;
  for (const x of [-12,0,12]) {
    ctx.beginPath();
    ctx.moveTo(x-5,30);
    ctx.lineTo(x, x ? length-8 : length+9);
    ctx.lineTo(x+5,30);
    ctx.fill();
  }
  ctx.drawImage(sprites.player, -50, -60, 100, 120);
  ctx.restore();
}

function drawEnemy(enemy) {
  ctx.save();
  ctx.translate(enemy.x, enemy.y);
  const sprite = sprites[enemy.kind] || sprites.scout;
  const drawWidth = enemy.kind === "boss" ? 176 : enemy.kind === "bomber" ? 112 : enemy.kind === "fighter" ? 94 : 76;
  const drawHeight = enemy.kind === "boss" ? 136 : enemy.kind === "bomber" ? 92 : enemy.kind === "fighter" ? 78 : 64;
  ctx.drawImage(sprite, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);

  ctx.save();
  ctx.scale(drawWidth/100, drawHeight/90);
  for (const side of [1,-1]) {
    ctx.save();
    ctx.scale(side,1);
    ctx.fillStyle = "#291531";
    ctx.beginPath();
    ctx.moveTo(8,8);
    ctx.lineTo(37,-14);
    ctx.lineTo(19,10);
    ctx.lineTo(9,21);
    ctx.fill();
    ctx.fillStyle = enemy.kind === "boss" ? "#ffc876" : "#ffbc6c";
    ctx.fillRect(17,-6,4,11);
    ctx.restore();
  }
  ctx.fillStyle = "#fff4b3";
  ctx.beginPath();
  ctx.ellipse(0,5,4,9,0,0,Math.PI*2);
  ctx.fill();
  ctx.restore();
  if (enemy.hit > 0) {
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.65;
    ctx.drawImage(sprite,-drawWidth/2,-drawHeight/2,drawWidth,drawHeight);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
  }
  if (enemy.kind === "boss" || enemy.hp === enemy.maxHp) {
    ctx.restore();
    return;
  }
  const barWidth = enemy.kind === "boss" ? 112 : enemy.radius * 2;
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.fillRect(-barWidth / 2, enemy.radius + 12, barWidth, 5);
  ctx.fillStyle = enemy.kind === "boss" ? "#ffcf6e" : "#69f0ff";
  ctx.fillRect(-barWidth / 2, enemy.radius + 12, barWidth * clamp(enemy.hp / enemy.maxHp, 0, 1), 5);
  ctx.restore();
}

function buildOrbit() {
  const sky = document.createElement("canvas");
  sky.width = WORLD.width;
  sky.height = WORLD.height;
  const g = sky.getContext("2d");
  g.fillStyle = "#040e20";
  g.fillRect(0,0,540,860);
  const glow = g.createRadialGradient(90,260,0,90,260,430);
  glow.addColorStop(0,"#164969");
  glow.addColorStop(1,"#07193300");
  g.fillStyle = glow;
  g.fillRect(0,0,540,860);
  for (let i=0;i<680;i++) {
    g.fillStyle = i%3 ? "#97eaff60" : "#ffffff99";
    g.fillRect(rand(0,540),rand(0,860),rand(.3,1.6),1);
  }
  g.translate(650,1090);
  const planet = g.createRadialGradient(0,0,0,0,0,855);
  for (const [stop,color] of [[0,"#01091a"],[.71,"#08142e"],[.82,"#123766"],[.86,"#136d99"],[.873,"#56edff"],[.875,"#e3ffff"],[.879,"#3ecaffaa"],[.91,"#0a81ff44"],[1,"#0074ff00"]]) {
    planet.addColorStop(stop,color);
  }
  g.fillStyle = planet;
  g.fillRect(-650,-1090,540,860);
  for (let i=0;i<210;i++) {
    const angle = rand(3.5,4.6);
    const r = rand(530,744);
    g.save();
    g.rotate(angle);
    g.translate(r,0);
    g.fillStyle = i%4 ? "#afaafc19" : "#71c9eb22";
    g.beginPath();
    g.ellipse(0,0,rand(1,7),rand(8,58),-.25,0,Math.PI*2);
    g.fill();
    if (i%4===0) {
      g.fillStyle = "#ffc885ad";
      for (let k=0;k<36;k++) g.fillRect(rand(-6,6),rand(-21,21),1,1.6);
    }
    g.restore();
  }
  sprites.orbit = sky;
}

function drawBackground() {
  ctx.drawImage(sprites.orbit,0,0);
  if (state.mode !== "start") {
    ctx.fillStyle = "#03132abc";
    ctx.fillRect(0,0,540,860);
  }
  state.stars.forEach((star) => {
    ctx.globalAlpha = star.alpha * 0.68;
    ctx.fillStyle = "#dff8ff";
    ctx.fillRect(star.x, star.y, star.r, star.r * 3.4);
  });
  ctx.globalAlpha = 1;
}

function drawPowerup(item) {
  const isRepair = item.kind === "repair";
  const pulse = 1 + Math.sin(state.elapsed * 6 + item.x * 0.1) * 0.09;
  const r = item.radius * pulse;
  const primary = isRepair ? "#34d399" : "#38bdf8";
  const glow = isRepair ? "rgba(52, 211, 153, 0.35)" : "rgba(56, 189, 248, 0.38)";
  const deep = isRepair ? "#064e3b" : "#082f49";

  ctx.save();
  ctx.translate(item.x, item.y);

  // Outer expanding halo ring so buffs never look like bullets
  const halo = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 1.9);
  halo.addColorStop(0, glow);
  halo.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.9, 0, Math.PI * 2);
  ctx.fill();

  // Rotating dashed orbit ring
  ctx.save();
  ctx.rotate(state.elapsed * (isRepair ? 1.8 : -2.2));
  ctx.strokeStyle = primary;
  ctx.globalAlpha = 0.72;
  ctx.lineWidth = 1.6;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.25, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  if (isRepair) {
    // Rounded medkit shield badge
    ctx.fillStyle = deep;
    ctx.strokeStyle = primary;
    ctx.lineWidth = 2.4;
    roundRect(-r * 0.88, -r * 0.88, r * 1.76, r * 1.76, 8);
    ctx.fill();
    ctx.stroke();

    // Crisp white medical cross
    ctx.fillStyle = "#ecfdf5";
    const barW = r * 0.34;
    const barL = r * 1.05;
    ctx.fillRect(-barW / 2, -barL / 2, barW, barL);
    ctx.fillRect(-barL / 2, -barW / 2, barL, barW);
  } else {
    // Glowing diamond power-upgrade badge
    ctx.fillStyle = deep;
    ctx.strokeStyle = primary;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.05);
    ctx.lineTo(r * 1.05, 0);
    ctx.lineTo(0, r * 1.05);
    ctx.lineTo(-r * 1.05, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crisp double upward chevrons (weapon upgrade cue)
    ctx.strokeStyle = "#e0f2fe";
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const offset of [-3.5, 4]) {
      ctx.beginPath();
      ctx.moveTo(-6, offset + 4);
      ctx.lineTo(0, offset - 3);
      ctx.lineTo(6, offset + 4);
      ctx.stroke();
    }
  }

  // Tiny label pill underneath for instant readability
  ctx.font = '700 10px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
  ctx.textAlign = "center";
  ctx.fillStyle = primary;
  ctx.fillText(isRepair ? "HP +" : "PWR UP", 0, r * 1.72);
  ctx.textAlign = "left";

  ctx.restore();
}

function drawEnemyBullet(bullet) {
  ctx.save();
  ctx.translate(bullet.x, bullet.y);
  // Menacing crimson-amber outer ring so enemy shots clearly read as danger
  ctx.fillStyle = "rgba(255, 59, 48, 0.32)";
  ctx.beginPath();
  ctx.arc(0, 0, bullet.radius * 1.6, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#ff453a";
  ctx.beginPath();
  ctx.arc(0, 0, bullet.radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#fff1f0";
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(2, bullet.radius * 0.42), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function text(value,x,y,size,color="#edfcff",align="center",weight=700) {
  ctx.fillStyle = color;
  ctx.font = weight + " " + size + "px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.textAlign = align;
  ctx.fillText(value,x,y);
}

function drawHud() {
  ctx.save();
  const p = state.player;
  ctx.fillStyle = "#051323ee";
  ctx.fillRect(0,0,540,70);
  text("SCORE",20,24,14,"#90aec6","left");
  text(String(state.score).padStart(6,"0"),20,54,26,"#fff","left");
  text("WAVE " + state.wave,211,26,17);
  text("×" + state.combo + " CHAIN",211,52,16,"#71f4d9");
  text("HULL",350,24,14,"#90aec6");
  text("LV " + p.power,470,24,15,p.power === WEAPONS.length ? "#ffda89" : "#c4e7fa");
  for(let i=0;i<5;i++){
    ctx.fillStyle = i<p.hp ? (p.hp===1?"#ff795d":"#56e7ba") : "#243746";
    roundRect(294+i*23,36,19,14,4);
    ctx.fill();
  }
  text("⚡ " + p.bomb,468,50,21,"#ffce72");
  for (let i=0; i<8; i++) {
    ctx.fillStyle = p.bomb===3 || i<p.charge ? "#ffd975" : "#334450";
    ctx.fillRect(429+i*10,58,8,4);
  }
  const boss = state.enemies.find(e=>e.kind==="boss");
  if (boss) {
    ctx.fillStyle="#401b39";
    ctx.fillRect(0,71,540,8);
    ctx.fillStyle="#ff707b";
    ctx.fillRect(0,71,540*boss.hp/boss.maxHp,8);
  } else if(state.bossTimer < 3) {
    text("⚠  FLAGSHIP INBOUND",270,126,22,"#ffb17c");
  }
  ctx.restore();
}

function drawMenu() {
  ctx.save();
  const start = state.mode === "start";
  const paused = state.mode === "paused";
  if (start) {
    text("✦    O R B I T A L    P A T R O L    ✦",270,89,17,"#67f7d5");
    ctx.save();
    ctx.transform(1,0,-.16,1,30,0);
    text("THUNDER",270,184,83,"#ffffff","center",950);
    text("WING",270,266,98,"#62f4dd","center",950);
    ctx.restore();
    drawShip(270,415,2.1);
    drawShip(116,461,.78,.85);
    drawShip(424,461,.78,.85);
  } else {
    ctx.fillStyle="#021023dc";
    ctx.fillRect(0,0,540,860);
    text(paused ? "FLIGHT PAUSED" : state.endedEarly ? "RUN ENDED" : "GAME OVER",270,215,54);
    text("SCORE  " + state.score,270,304,36,"#6cf6dd");
    text("WAVE " + state.wave + "   /   LV " + state.player.power + "   /   BEST CHAIN " + state.bestCombo,270,363,21);
    if (paused) {
      ctx.fillStyle = "#62f4dd";
      roundRect(94,470,352,86,20);
      ctx.fill();
      text("RESUME  ›",270,523,28,"#032339");
      text("Restart clears this score.",270,752,20,"#c1d9e8");
      text("End run keeps it on this device.",270,783,20,"#c1d9e8");
      ctx.restore();
      return;
    }
    ctx.fillStyle = "#143044";
    roundRect(94,448,352,72,20);
    ctx.fill();
    text(leaderboard.canPost() && state.score > 0 ? "POST SCORE  ↗" : "LEADERBOARD  ›",270,492,23,"#70eed5");
  }
  const shade = ctx.createLinearGradient(0,520,0,740);
  shade.addColorStop(0,"#03122200");
  shade.addColorStop(1,"#031222ee");
  ctx.fillStyle = shade;
  ctx.fillRect(0,520,540,340);
  text("BEST   " + String(state.highScore).padStart(6,"0"),270,601,21,"#b7d4e9");
  ctx.fillStyle="#62f4dd";
  roundRect(94,633,352,74,20);
  ctx.fill();
  text(start?"LAUNCH  ›":"RETRY  ›",270,680,28,"#032339");
  if (thumbControls.matches) {
    text("Drag to steer   ·   Auto-fire",270,758,20,"#c1d9e8");
    text("Double-tap to fire a beam",270,800,21,"#ffda89");
  } else {
    text("Tap or press Enter",270,744,19);
    text("Drag or WASD to steer   ·   Auto-fire",270,791,18,"#abc7da");
    text("Beam or Space clears incoming fire",270,818,18,"#abc7da");
  }
  ctx.restore();
}

function roundRect(x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function render() {
  ctx.save();
  if (!reducedMotion.matches && state.mode === "playing" && state.shake > 0) {
    ctx.translate(rand(-state.shake, state.shake), rand(-state.shake, state.shake));
  }
  drawBackground();

  state.particles.forEach((particle) => {
    ctx.globalAlpha = clamp(particle.life / particle.maxLife, 0, 1);
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.r, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;

  ctx.save();
  ctx.shadowBlur = 4;
  ctx.shadowColor = "#061725";
  for (const note of state.notices) {
    ctx.globalAlpha = Math.min(1,note.life * 3);
    text(note.label,note.x,note.y,20,note.color);
  }
  ctx.restore();
  state.powerups.forEach(drawPowerup);

  state.bullets.forEach((bullet) => {
    ctx.strokeStyle = bullet.color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(bullet.x, bullet.y + 12);
    ctx.lineTo(bullet.x, bullet.y - 14);
    ctx.stroke();
  });

  state.enemyBullets.forEach(drawEnemyBullet);

  state.enemies.forEach(drawEnemy);

  if (state.mode === "playing" || state.mode === "paused" || state.mode === "gameover") {
    state.player.trail.forEach((trail) => {
      ctx.globalAlpha = clamp(trail.life / 0.24, 0, 1) * 0.55;
      ctx.fillStyle = "#47eddb";
      ctx.fillRect(trail.x-2,trail.y+18,4,10);
    });
    ctx.globalAlpha = state.player.invulnerable > 0 && Math.sin(state.elapsed * 28) > 0 ? 0.45 : 1;
    drawShip(state.player.x, state.player.y, .84);
    ctx.globalAlpha = 1;
    if (state.player.beamTimer > 0) {
      const beam = ctx.createLinearGradient(state.player.x - 42, 0, state.player.x + 42, 0);
      beam.addColorStop(0, "rgba(75, 210, 255, 0)");
      beam.addColorStop(0.5, "rgba(189, 248, 255, 0.72)");
      beam.addColorStop(1, "rgba(75, 210, 255, 0)");
      ctx.fillStyle = beam;
      ctx.fillRect(state.player.x - 48, 0, 96, state.player.y - 34);
    }
  }
  ctx.restore();

  const label = {start:"Play", playing:"Pause", paused:"Resume", gameover:"Retry"}[state.mode];
  if (pauseBtn.textContent !== label) pauseBtn.textContent = label;
  const hidePauseActions = state.mode !== "paused";
  if (pauseActions.hidden !== hidePauseActions) pauseActions.hidden = hidePauseActions;
  const { bomb, charge, beamTimer } = state.player;
  const count = "Beam ×" + bomb;
  const progress = (bomb === 3 ? 100 : charge / 8 * 100) + "%";
  if (beamLabel.textContent !== count) beamLabel.textContent = count;
  if (beamCharge.style.getPropertyValue("--charge") !== progress) beamCharge.style.setProperty("--charge", progress);
  const disabled = state.mode !== "playing" || !bomb || beamTimer > 0;
  if (beamBtn.disabled !== disabled) beamBtn.disabled = disabled;
  if (state.mode === "gameover" && state.score > state.highScore) {
    state.highScore = state.score;
    try { localStorage.setItem(HIGH_SCORE_KEY, String(state.highScore)); } catch {}
  }
  if (state.mode === "playing") drawHud();
  else drawMenu();
}

// Settle only after the last tick, including kills earned on the fatal frame.
function saveRun() {
  releaseControls();
  leaderboard.record(state.score, state.wave, state.elapsed);
}

let accumulator = 0;
const tick = 1 / 60;
function advance(seconds) {
  accumulator += seconds;
  while (accumulator + 1e-9 >= tick) {
    const wasPlaying = state.mode === "playing";
    update(tick);
    if (wasPlaying && state.mode === "gameover") saveRun();
    accumulator -= tick;
  }
}
function step(timestamp) {
  const dt = lastFrame ? Math.min(0.1, (timestamp - lastFrame) / 1000) : 0;
  lastFrame = timestamp;
  if (state.mode === "playing" || (state.mode === "start" && !reducedMotion.matches && !leaderboard.isOpen())) {
    const redraw = accumulator + dt >= tick;
    advance(dt);
    if (redraw || state.mode === "gameover") render();
  }
  requestAnimationFrame(step);
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * WORLD.width,
    y: ((event.clientY - rect.top) / rect.height) * WORLD.height
  };
}

function startFromInput() {
  if (state.mode === "start" || state.mode === "gameover") {
    resetGame();
  } else if (state.mode === "paused") {
    state.mode = "playing";
  }
}

function releaseControls() {
  pointer.active = false;
  pointer.id = null;
  pointer.tap = lastTap = null;
  for (const key of Object.keys(keys)) delete keys[key];
  state.player.vx = state.player.vy = 0;
}

function pause() {
  releaseControls();
  if (state.mode === "playing") state.mode = "paused";
  render();
}

function togglePlay() {
  if (state.mode === "playing") return pause();
  startFromInput();
  lastFrame = 0;
  render();
}

function tapDistance(tap, event) {
  return Math.hypot(event.clientX - tap.x, event.clientY - tap.y);
}

canvas.addEventListener("pointerdown", event => {
  if (event.button !== 0 || leaderboard.isOpen()) return;
  if (pointer.active || !event.isPrimary) {
    pointer.tap = lastTap = null;
    return;
  }
  const point = canvasPoint(event);
  if (state.mode === "gameover" && point.x >= 94 && point.x <= 446 && point.y >= 448 && point.y <= 520) {
    openScores();
    return;
  }
  canvas.focus({preventScroll:true});
  // Launch, resume and retry still allow steering, but never count as a tap.
  const playing = state.mode === "playing";
  if (!playing) togglePlay();
  const doubleTap = playing && lastTap && lastTap.type === event.pointerType &&
    event.timeStamp - lastTap.time <= TAP.gapMs && tapDistance(lastTap, event) <= TAP.radius;
  lastTap = null;
  const tap = playing && !doubleTap
    ? { x:event.clientX, y:event.clientY, time:event.timeStamp, type:event.pointerType }
    : null;
  Object.assign(pointer, { active:true, id:event.pointerId, last:point, tap,
    x:state.player.x, y:state.player.y });
  canvas.setPointerCapture(event.pointerId);
  // Fire on the second press so the same finger can immediately drag to dodge.
  if (doubleTap) useBomb();
});
canvas.addEventListener("pointermove", event => {
  if (pointer.id !== event.pointerId) return;
  if (pointer.tap && tapDistance(pointer.tap, event) > TAP.drift) pointer.tap = null;
  const point = canvasPoint(event);
  pointer.x = clamp(pointer.x + (point.x - pointer.last.x) * 1.18, 30, WORLD.width - 30);
  pointer.y = clamp(pointer.y + (point.y - pointer.last.y) * 1.18, 90, WORLD.height - 54);
  pointer.last = point;
});
canvas.addEventListener("pointerup", event => {
  if (pointer.id !== event.pointerId) return;
  const tap = pointer.tap;
  releaseControls();
  if (tap && state.mode === "playing" && event.timeStamp - tap.time <= TAP.holdMs &&
      tapDistance(tap, event) <= TAP.drift) {
    lastTap = { ...tap, time:event.timeStamp };
  }
});
function cancelPointer(event) {
  if (pointer.id === event.pointerId) releaseControls();
}
canvas.addEventListener("pointercancel", cancelPointer);
canvas.addEventListener("lostpointercapture", cancelPointer);
pauseBtn.onclick = () => { togglePlay(); canvas.focus({preventScroll:true}); };
document.querySelector("#restart-btn").onclick = () => {
  if (state.mode !== "paused" || leaderboard.isOpen()) return;
  resetGame();
  render();
  canvas.focus({preventScroll:true});
};
document.querySelector("#end-run-btn").onclick = () => {
  if (state.mode !== "paused" || leaderboard.isOpen()) return;
  state.mode = "gameover";
  state.endedEarly = true;
  state.message = "Flight ended. Press Enter or tap to retry.";
  saveRun();
  render();
  canvas.focus({preventScroll:true});
};
// Secondary touches do not reliably synthesize a click while steering.
beamBtn.addEventListener("pointerdown", event => {
  if (event.button !== 0 || beamBtn.disabled) return;
  event.preventDefault();
  useBomb();
  render();
});
beamBtn.onclick = event => {
  if (event.detail !== 0) return;
  useBomb();
  canvas.focus({preventScroll:true});
  render();
};
immersiveBtn.onclick = async () => {
  try {
    if (fullscreenElementActive()) await exitAnyFullscreen();
    else await requestAnyFullscreen(shell);
  } catch {
    immersiveBtn.title = "Fullscreen unavailable in this browser";
  }
  updateOrientationUI();
  canvas.focus({preventScroll:true});
};
function openScores() {
  pause();
  leaderboard.open(state.mode !== "gameover" || state.score > 0);
}
document.querySelector("#scores-btn").onclick = openScores;
window.addEventListener("keydown", event => {
  if (leaderboard.isOpen()) return;
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.target.closest("a,button") && ["Enter"," "].includes(event.key)) return;
  if (event.key.startsWith("Arrow") || event.key === " ") event.preventDefault();
  if (event.repeat) return;
  keys[event.key.toLowerCase()] = true;
  switch (event.key.toLowerCase()) {
    case "l": openScores(); break;
    case "enter": if (state.mode !== "playing") togglePlay(); break;
    case "p": case "escape":
      if (["playing","paused"].includes(state.mode)) togglePlay();
      break;
    case " ": useBomb(); break;
    case "f": immersiveBtn.click(); break;
  }
});
window.addEventListener("keyup", event => { delete keys[event.key.toLowerCase()]; });
window.addEventListener("blur", pause);
document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
new ResizeObserver(resizeCanvas).observe(shell);
thumbControls.addEventListener("change", updateOrientationUI);
document.addEventListener("fullscreenchange", updateOrientationUI);
document.addEventListener("webkitfullscreenchange", updateOrientationUI);

function renderGameToText() {
  return JSON.stringify({
    coordinateSystem: "origin top-left, x right, y down, world 540x860",
    mode: state.mode,
    endedEarly: state.endedEarly,
    leaderboard: leaderboard.isOpen(),
    score: state.score,
    highScore: state.highScore,
    elapsed: +state.elapsed.toFixed(2),
    bossIn: +state.bossTimer.toFixed(2),
    wave: state.wave,
    combo: state.combo,
    message: state.message,
    player: {
      x: Math.round(state.player.x),
      y: Math.round(state.player.y),
      hp: state.player.hp,
      vx: Math.round(state.player.vx), vy: Math.round(state.player.vy),
      beam: +state.player.beamTimer.toFixed(2),
      bomb: state.player.bomb,
      charge: state.player.charge,
      power: state.player.power,
      maxPower: WEAPONS.length,
      shotLanes: WEAPONS[state.player.power - 1].lanes.length,
      invulnerable: Number(state.player.invulnerable.toFixed(2))
    },
    enemies: state.enemies.map((enemy) => ({
      kind: enemy.kind,
      x: Math.round(enemy.x),
      y: Math.round(enemy.y),
      hp: Math.max(0, Number(enemy.hp.toFixed(1)))
    })),
    enemyBullets: state.enemyBullets.map((bullet) => ({
      x: Math.round(bullet.x),
      y: Math.round(bullet.y), vx: Math.round(bullet.vx), vy: Math.round(bullet.vy)
    })),
    powerups: state.powerups.map((item) => ({
      kind: item.kind,
      x: Math.round(item.x),
      y: Math.round(item.y)
    }))
  });
}

window.render_game_to_text = renderGameToText;
window.advanceTime = (ms) => {
  if (Number.isFinite(ms) && ms > 0) advance(ms / 1000);
  render();
};

seedStars();
buildSprites();
buildOrbit();
updateOrientationUI();
requestAnimationFrame(step);
