const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// Set canvas size
canvas.width = window.innerWidth;
canvas.height = window.innerHeight;

// Game Config
const CONFIG = {
    playerSpeed: 300,
    bulletSpeed: 800,
    enemySpeed: 100,
    fireRate: 0.1, // seconds between shots
    zoneShrinkRate: 5, // pixels per second
    initialZoneSize: Math.min(canvas.width, canvas.height) * 0.9,
    damagePerSecondInZone: 10
};

// Game State
const gameState = {
    lastTime: 0,
    gameOver: false,
    camera: { x: 0, y: 0 },
    player: {
        x: 0, // World coordinates
        y: 0,
        size: 20,
        angle: 0,
        health: 100,
        maxHealth: 100,
        ammo: 30,
        lastShotTime: 0
    },
    bullets: [],
    enemies: [],
    zone: {
        radius: CONFIG.initialZoneSize,
        x: 0,
        y: 0
    },
    score: 0,
    alive: 50
};

function resetGame() {
    gameState.gameOver = false;
    gameState.player.x = 0;
    gameState.player.y = 0;
    gameState.player.health = gameState.player.maxHealth;
    gameState.player.ammo = 30;
    gameState.player.lastShotTime = 0;
    gameState.bullets = [];
    gameState.enemies = [];
    gameState.zone.radius = CONFIG.initialZoneSize;
    gameState.zone.x = 0;
    gameState.zone.y = 0;
    gameState.score = 0;
    gameState.alive = 50;

    // Initial spawn
    for (let i = 0; i < 20; i++) spawnEnemy();

    // Hide reset button
    document.getElementById('resetBtn').style.display = 'none';
}

document.getElementById('resetBtn').addEventListener('click', resetGame);

// Initialize world center
gameState.player.x = 0;
gameState.player.y = 0;

// Input handling
const keys = {};
const mouse = { x: 0, y: 0, down: false };

window.addEventListener('keydown', (e) => keys[e.code] = true);
window.addEventListener('keyup', (e) => keys[e.code] = false);
window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
});
window.addEventListener('mousedown', () => mouse.down = true);
window.addEventListener('mouseup', () => mouse.down = false);
window.addEventListener('resize', () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
});

// Helper: Spawn Enemy
function spawnEnemy() {
    const angle = Math.random() * Math.PI * 2;
    const dist = gameState.zone.radius + 200 + Math.random() * 500;
    gameState.enemies.push({
        x: Math.cos(angle) * dist,
        y: Math.sin(angle) * dist,
        size: 20,
        health: 50,
        speed: CONFIG.enemySpeed * (0.8 + Math.random() * 0.4)
    });
}

// Initial spawn
for (let i = 0; i < 20; i++) spawnEnemy();

function update(deltaTime) {
    if (gameState.gameOver) return;

    const seconds = deltaTime / 1000;
    const now = Date.now() / 1000;

    // --- Player Movement ---
    let dx = 0;
    let dy = 0;
    if (keys['ArrowUp'] || keys['KeyW']) dy -= 1;
    if (keys['ArrowDown'] || keys['KeyS']) dy += 1;
    if (keys['ArrowLeft'] || keys['KeyA']) dx -= 1;
    if (keys['ArrowRight'] || keys['KeyD']) dx += 1;

    // Normalize diagonal movement
    if (dx !== 0 || dy !== 0) {
        const len = Math.sqrt(dx * dx + dy * dy);
        gameState.player.x += (dx / len) * CONFIG.playerSpeed * seconds;
        gameState.player.y += (dy / len) * CONFIG.playerSpeed * seconds;
    }

    // --- Camera Follow ---
    gameState.camera.x = gameState.player.x - canvas.width / 2;
    gameState.camera.y = gameState.player.y - canvas.height / 2;

    // --- Player Rotation ---
    // Calculate angle to mouse (mouse is in screen space, player is in world space relative to camera)
    const screenPlayerX = gameState.player.x - gameState.camera.x;
    const screenPlayerY = gameState.player.y - gameState.camera.y;
    gameState.player.angle = Math.atan2(mouse.y - screenPlayerY, mouse.x - screenPlayerX);

    // --- Shooting ---
    if (mouse.down && now - gameState.player.lastShotTime > CONFIG.fireRate) {
        gameState.bullets.push({
            x: gameState.player.x,
            y: gameState.player.y,
            vx: Math.cos(gameState.player.angle) * CONFIG.bulletSpeed,
            vy: Math.sin(gameState.player.angle) * CONFIG.bulletSpeed,
            life: 2 // seconds
        });
        gameState.player.lastShotTime = now;
    }

    // --- Bullets ---
    for (let i = gameState.bullets.length - 1; i >= 0; i--) {
        const b = gameState.bullets[i];
        b.x += b.vx * seconds;
        b.y += b.vy * seconds;
        b.life -= seconds;
        if (b.life <= 0) gameState.bullets.splice(i, 1);
    }

    // --- Enemies ---
    // Spawn more if low
    if (gameState.enemies.length < 10 && Math.random() < 0.05) spawnEnemy();

    for (let i = gameState.enemies.length - 1; i >= 0; i--) {
        const e = gameState.enemies[i];
        // Move towards player
        const angleToPlayer = Math.atan2(gameState.player.y - e.y, gameState.player.x - e.x);
        e.x += Math.cos(angleToPlayer) * e.speed * seconds;
        e.y += Math.sin(angleToPlayer) * e.speed * seconds;

        // Collision with bullets
        for (let j = gameState.bullets.length - 1; j >= 0; j--) {
            const b = gameState.bullets[j];
            const dist = Math.hypot(b.x - e.x, b.y - e.y);
            if (dist < e.size + 5) { // 5 is approx bullet radius
                e.health -= 25;
                gameState.bullets.splice(j, 1);
                if (e.health <= 0) {
                    gameState.enemies.splice(i, 1);
                    gameState.score += 1;
                    gameState.alive = Math.max(1, gameState.alive - 1);
                }
                break; // Bullet hit this enemy, stop checking other bullets for this enemy
            }
        }

        // Collision with player
        const distToPlayer = Math.hypot(gameState.player.x - e.x, gameState.player.y - e.y);
        if (distToPlayer < gameState.player.size + e.size) {
            gameState.player.health -= 20 * seconds;
        }
    }

    // --- Zone ---
    gameState.zone.radius = Math.max(0, gameState.zone.radius - CONFIG.zoneShrinkRate * seconds);
    const distToCenter = Math.hypot(gameState.player.x - gameState.zone.x, gameState.player.y - gameState.zone.y);
    if (distToCenter > gameState.zone.radius) {
        gameState.player.health -= CONFIG.damagePerSecondInZone * seconds;
    }

    // --- Game Over Check ---
    if (gameState.player.health <= 0) {
        gameState.gameOver = true;
    }
}

function draw() {
    // Clear screen
    ctx.fillStyle = '#1a1a1a'; // Background color
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    // Apply camera transform
    ctx.translate(-gameState.camera.x, -gameState.camera.y);

    // Draw Grid
    ctx.strokeStyle = '#2a2a2a';
    ctx.lineWidth = 2;
    const gridSize = 100;
    const startX = Math.floor(gameState.camera.x / gridSize) * gridSize;
    const startY = Math.floor(gameState.camera.y / gridSize) * gridSize;
    for (let x = startX; x < startX + canvas.width + gridSize; x += gridSize) {
        ctx.beginPath(); ctx.moveTo(x, gameState.camera.y); ctx.lineTo(x, gameState.camera.y + canvas.height); ctx.stroke();
    }
    for (let y = startY; y < startY + canvas.height + gridSize; y += gridSize) {
        ctx.beginPath(); ctx.moveTo(gameState.camera.x, y); ctx.lineTo(gameState.camera.x + canvas.width, y); ctx.stroke();
    }

    // Draw Zone
    ctx.strokeStyle = '#00ffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(gameState.zone.x, gameState.zone.y, gameState.zone.radius, 0, Math.PI * 2);
    ctx.stroke();
    // Draw "Danger" area outside zone (faded red overlay) - simplified as just the line for performance

    // Draw Bullets
    ctx.fillStyle = '#ff0';
    for (const b of gameState.bullets) {
        ctx.beginPath();
        ctx.arc(b.x, b.y, 5, 0, Math.PI * 2);
        ctx.fill();
    }

    // Draw Enemies
    ctx.fillStyle = '#ff4444';
    for (const e of gameState.enemies) {
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.size, 0, Math.PI * 2);
        ctx.fill();
        // Enemy Health Bar
        ctx.fillStyle = 'red';
        ctx.fillRect(e.x - 15, e.y - 30, 30, 5);
        ctx.fillStyle = 'green';
        ctx.fillRect(e.x - 15, e.y - 30, 30 * (e.health / 50), 5);
        ctx.fillStyle = '#ff4444'; // Reset for next enemy
    }

    // Draw Player
    ctx.save();
    ctx.translate(gameState.player.x, gameState.player.y);
    ctx.rotate(gameState.player.angle);

    // Body
    ctx.fillStyle = '#44ff44';
    ctx.beginPath();
    ctx.arc(0, 0, gameState.player.size, 0, Math.PI * 2);
    ctx.fill();

    // Gun/Hands
    ctx.fillStyle = '#222';
    ctx.fillRect(0, -5, 35, 10); // Gun barrel

    ctx.restore();

    ctx.restore(); // Restore camera transform

    // --- UI (Screen Space) ---
    // Health Bar
    ctx.fillStyle = '#333';
    ctx.fillRect(20, canvas.height - 40, 200, 20);
    ctx.fillStyle = gameState.player.health > 30 ? '#0f0' : '#f00';
    ctx.fillRect(20, canvas.height - 40, 200 * (Math.max(0, gameState.player.health) / gameState.player.maxHealth), 20);
    ctx.strokeStyle = '#fff';
    ctx.strokeRect(20, canvas.height - 40, 200, 20);
    ctx.fillStyle = '#fff';
    ctx.font = '14px Arial';
    ctx.fillText(`HP: ${Math.ceil(gameState.player.health)}`, 25, canvas.height - 25);

    // Stats
    ctx.font = '20px Arial';
    ctx.fillText(`Alive: ${gameState.alive}`, 20, 40);
    ctx.fillText(`Kills: ${gameState.score}`, 20, 70);

    // Zone Warning
    const distToZone = Math.hypot(gameState.player.x - gameState.zone.x, gameState.player.y - gameState.zone.y);
    if (distToZone > gameState.zone.radius) {
        ctx.fillStyle = 'rgba(255, 0, 0, 0.3)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#f00';
        ctx.font = 'bold 30px Arial';
        ctx.textAlign = 'center';
        ctx.fillText("OUTSIDE SAFE ZONE!", canvas.width / 2, 100);
        ctx.textAlign = 'left';
    }

    // Game Over Screen
    if (gameState.gameOver) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 50px Arial';
        ctx.textAlign = 'center';
        ctx.fillText("GAME OVER", canvas.width / 2, canvas.height / 2);
        ctx.font = '20px Arial';
        ctx.fillText(`Kills: ${gameState.score}`, canvas.width / 2, canvas.height / 2 + 40);
        // Show reset button
        document.getElementById('resetBtn').style.display = 'block';
    }
}

function gameLoop(timestamp) {
    if (!gameState.lastTime) gameState.lastTime = timestamp;
    const deltaTime = timestamp - gameState.lastTime;
    gameState.lastTime = timestamp;

    update(deltaTime);
    draw();

    requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);
