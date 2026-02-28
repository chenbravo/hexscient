// ============================================================
// Snake Eyes Skating — Prototype
// A physics-based dice skateboarding game
// ============================================================

(function () {
    "use strict";

    // ---- Canvas Setup ----
    const canvas = document.getElementById("game-canvas");
    const ctx = canvas.getContext("2d");

    function resizeCanvas() {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
    }
    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);

    // ---- Constants ----
    const GRAVITY = 0.6;
    const GROUND_FRICTION = 0.92;
    const AIR_FRICTION = 0.995;
    const MAX_SPEED = 12;
    const PUSH_FORCE = 0.8;
    const JUMP_FORCE = -14;
    const CHARGED_JUMP_FORCE = -19;
    const BAIL_ANGLE_THRESHOLD = Math.PI / 3; // 60 degrees
    const DIE_SIZE = 30;
    const BOARD_WIDTH = 60;
    const BOARD_HEIGHT = 8;

    // ---- Game State ----
    const game = {
        running: false,
        score: 0,
        multiplier: 1.0,
        multiplierDecay: 0,
        combo: 0,
        comboTimer: 0,
        bailing: false,
        bailTimer: 0,
        bailPhase: "none", // none, tumble, rolling, showResult, recover
        activeEffect: null,
        effectTimer: 0,
        camera: { x: 0, y: 0, targetX: 0, targetY: 0 },
        particles: [],
        trickPopup: { text: "", timer: 0 },
        time: 0,
        grinding: false,
        grindRail: null,
        crouching: false,
        crouchTimer: 0,
        airborne: false,
        spinning: false,
        spinAngle: 0,
        spinCount: 0,
        flipping: false,
        flipAngle: 0,
        flipCount: 0,
        trickBuffer: [],
        lastGroundTime: 0,
    };

    // ---- Audio System (Web Audio API) ----
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    let audioCtx = null;

    function ensureAudio() {
        if (!audioCtx) audioCtx = new AudioCtx();
    }

    function playSound(type) {
        try { ensureAudio(); } catch (_) { return; }
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        const now = audioCtx.currentTime;

        switch (type) {
            case "jump":
                osc.type = "square";
                osc.frequency.setValueAtTime(300, now);
                osc.frequency.exponentialRampToValueAtTime(600, now + 0.1);
                gain.gain.setValueAtTime(0.15, now);
                gain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);
                osc.start(now);
                osc.stop(now + 0.15);
                break;
            case "land":
                osc.type = "triangle";
                osc.frequency.setValueAtTime(150, now);
                osc.frequency.exponentialRampToValueAtTime(80, now + 0.1);
                gain.gain.setValueAtTime(0.2, now);
                gain.gain.exponentialRampToValueAtTime(0.01, now + 0.12);
                osc.start(now);
                osc.stop(now + 0.12);
                break;
            case "grind":
                osc.type = "sawtooth";
                osc.frequency.setValueAtTime(100 + Math.random() * 50, now);
                gain.gain.setValueAtTime(0.08, now);
                gain.gain.exponentialRampToValueAtTime(0.01, now + 0.05);
                osc.start(now);
                osc.stop(now + 0.05);
                break;
            case "trick":
                osc.type = "sine";
                osc.frequency.setValueAtTime(500, now);
                osc.frequency.exponentialRampToValueAtTime(900, now + 0.15);
                gain.gain.setValueAtTime(0.15, now);
                gain.gain.exponentialRampToValueAtTime(0.01, now + 0.2);
                osc.start(now);
                osc.stop(now + 0.2);
                break;
            case "bail":
                osc.type = "sawtooth";
                osc.frequency.setValueAtTime(400, now);
                osc.frequency.exponentialRampToValueAtTime(50, now + 0.5);
                gain.gain.setValueAtTime(0.25, now);
                gain.gain.exponentialRampToValueAtTime(0.01, now + 0.5);
                osc.start(now);
                osc.stop(now + 0.5);
                break;
            case "diceClack": {
                osc.type = "square";
                osc.frequency.setValueAtTime(800 + Math.random() * 400, now);
                osc.frequency.exponentialRampToValueAtTime(200, now + 0.05);
                gain.gain.setValueAtTime(0.2, now);
                gain.gain.exponentialRampToValueAtTime(0.01, now + 0.08);
                osc.start(now);
                osc.stop(now + 0.08);
                break;
            }
            case "effectGood":
                osc.type = "sine";
                osc.frequency.setValueAtTime(400, now);
                osc.frequency.setValueAtTime(500, now + 0.1);
                osc.frequency.setValueAtTime(700, now + 0.2);
                gain.gain.setValueAtTime(0.2, now);
                gain.gain.exponentialRampToValueAtTime(0.01, now + 0.4);
                osc.start(now);
                osc.stop(now + 0.4);
                break;
            case "effectBad":
                osc.type = "sawtooth";
                osc.frequency.setValueAtTime(300, now);
                osc.frequency.setValueAtTime(200, now + 0.15);
                osc.frequency.setValueAtTime(100, now + 0.3);
                gain.gain.setValueAtTime(0.15, now);
                gain.gain.exponentialRampToValueAtTime(0.01, now + 0.4);
                osc.start(now);
                osc.stop(now + 0.4);
                break;
            case "push":
                osc.type = "triangle";
                osc.frequency.setValueAtTime(120, now);
                osc.frequency.exponentialRampToValueAtTime(80, now + 0.08);
                gain.gain.setValueAtTime(0.1, now);
                gain.gain.exponentialRampToValueAtTime(0.01, now + 0.08);
                osc.start(now);
                osc.stop(now + 0.08);
                break;
            default:
                gain.disconnect();
                osc.disconnect();
                return;
        }
    }

    // ---- Skater (Dice Stack + Board) ----
    const skater = {
        x: 300,
        y: 0,
        vx: 3,
        vy: 0,
        angle: 0, // lean angle
        angularVel: 0,
        onGround: false,
        diceCount: 3,
        boardAngle: 0,
    };

    // ---- Dice for bail animation ----
    const bailDice = [];

    function createBailDice() {
        bailDice.length = 0;
        for (let i = 0; i < skater.diceCount; i++) {
            bailDice.push({
                x: skater.x + (Math.random() - 0.5) * 10,
                y: skater.y - (i + 1) * DIE_SIZE + (Math.random() - 0.5) * 5,
                vx: skater.vx * (0.5 + Math.random()) + (Math.random() - 0.5) * 8,
                vy: -5 - Math.random() * 8,
                angle: Math.random() * Math.PI * 2,
                angularVel: (Math.random() - 0.5) * 0.4,
                size: DIE_SIZE,
                face: Math.floor(Math.random() * 6) + 1,
                settled: false,
                settleTimer: 0,
                bounceCount: 0,
                color: ["#e94560", "#4ecdc4", "#ffe66d"][i % 3],
            });
        }
    }

    // ---- Level / Terrain ----
    // Terrain is defined as segments with different types
    const terrain = {
        segments: [],
        rails: [],
        decorations: [],
    };

    function buildLevel() {
        terrain.segments = [];
        terrain.rails = [];
        terrain.decorations = [];

        const groundY = canvas.height * 0.75;

        // Flat starting area
        addFlat(0, groundY, 600);

        // Small ramp up
        addRamp(600, groundY, 200, -60);

        // Flat section after ramp
        addFlat(800, groundY - 60, 200);

        // Rail
        addRail(850, groundY - 75, 150);

        // Downhill
        addRamp(1000, groundY - 60, 200, 60);

        // Flat with quarter pipe
        addFlat(1200, groundY, 300);

        // Quarter pipe
        addQuarterPipe(1500, groundY, 150, 120);

        // Flat
        addFlat(1650, groundY, 200);

        // Long rail section
        addFlat(1850, groundY, 100);
        addRamp(1850, groundY, 100, -40);
        addRail(1950, groundY - 55, 250);
        addRamp(2200, groundY - 40, 100, 40);

        // Flat
        addFlat(2300, groundY, 300);

        // Double ramp (gap)
        addRamp(2600, groundY, 150, -80);
        // Gap (no ground for 120px)
        addRamp(2870, groundY - 10, 150, 10); // landing ramp

        // Flat
        addFlat(3020, groundY, 200);

        // Halfpipe
        addHalfPipe(3220, groundY, 200, 130);

        // Flat with rails and ramps
        addFlat(3420, groundY, 300);
        addRail(3450, groundY - 15, 200);

        addRamp(3720, groundY, 200, -70);
        addFlat(3920, groundY - 70, 300);
        addRail(3950, groundY - 85, 250);
        addRamp(4220, groundY - 70, 200, 70);

        addFlat(4420, groundY, 400);

        // Staircase with rail
        for (let i = 0; i < 6; i++) {
            addFlat(4820 + i * 60, groundY - i * 20, 60);
        }
        addRail(4820, groundY - 130, 360);

        // Flat ending
        addFlat(5180, groundY - 120, 200);
        addRamp(5380, groundY - 120, 200, 120);
        addFlat(5580, groundY, 800);

        // Extended flat for looping feel
        addFlat(6380, groundY, 1000);

        // Add decorations
        addDecoration(200, groundY, "cone");
        addDecoration(450, groundY, "cone");
        addDecoration(1300, groundY, "bench");
        addDecoration(2400, groundY, "cone");
        addDecoration(2500, groundY, "cone");
        addDecoration(3500, groundY, "bench");
        addDecoration(4500, groundY, "hydrant");
        addDecoration(5700, groundY, "bench");
    }

    function addFlat(x, y, width) {
        terrain.segments.push({ x1: x, y1: y, x2: x + width, y2: y, type: "ground" });
    }

    function addRamp(x, y, width, heightDiff) {
        terrain.segments.push({ x1: x, y1: y, x2: x + width, y2: y + heightDiff, type: "ramp" });
    }

    function addRail(x, y, width) {
        terrain.rails.push({ x1: x, y1: y, x2: x + width, y2: y });
    }

    function addQuarterPipe(x, y, width, height) {
        const steps = 10;
        for (let i = 0; i < steps; i++) {
            const t1 = i / steps;
            const t2 = (i + 1) / steps;
            const x1 = x + t1 * width;
            const x2 = x + t2 * width;
            const y1 = y - Math.sin(t1 * Math.PI / 2) * height;
            const y2 = y - Math.sin(t2 * Math.PI / 2) * height;
            terrain.segments.push({ x1, y1, x2, y2, type: "ramp" });
        }
    }

    function addHalfPipe(x, y, width, height) {
        // Left wall
        addQuarterPipe(x, y, width / 2, height);
        // Right wall (mirrored)
        const steps = 10;
        const halfW = width / 2;
        for (let i = 0; i < steps; i++) {
            const t1 = i / steps;
            const t2 = (i + 1) / steps;
            const x1 = x + halfW + t1 * halfW;
            const x2 = x + halfW + t2 * halfW;
            const y1 = y - Math.cos(t1 * Math.PI / 2) * height;
            const y2 = y - Math.cos(t2 * Math.PI / 2) * height;
            terrain.segments.push({ x1, y1, x2, y2, type: "ramp" });
        }
    }

    function addDecoration(x, y, type) {
        terrain.decorations.push({ x, y, type });
    }

    // ---- Terrain Collision ----
    function getGroundAt(px) {
        let bestY = Infinity;
        let bestSeg = null;

        for (const seg of terrain.segments) {
            if (px >= seg.x1 && px <= seg.x2) {
                const t = (px - seg.x1) / (seg.x2 - seg.x1);
                const segY = seg.y1 + t * (seg.y2 - seg.y1);
                if (segY < bestY) {
                    bestY = segY;
                    bestSeg = seg;
                }
            }
        }

        return { y: bestY, segment: bestSeg };
    }

    function getSegmentAngle(seg) {
        if (!seg) return 0;
        return Math.atan2(seg.y2 - seg.y1, seg.x2 - seg.x1);
    }

    // ---- Rail Detection ----
    function getNearestRail(px, py, range) {
        let best = null;
        let bestDist = range;

        for (const rail of terrain.rails) {
            if (px >= rail.x1 - 20 && px <= rail.x2 + 20) {
                const t = Math.max(0, Math.min(1, (px - rail.x1) / (rail.x2 - rail.x1)));
                const ry = rail.y1 + t * (rail.y2 - rail.y1);
                const dist = Math.abs(py - ry);
                if (dist < bestDist) {
                    bestDist = dist;
                    best = rail;
                }
            }
        }

        return best;
    }

    // ---- Particles ----
    function spawnParticles(x, y, count, color, options = {}) {
        for (let i = 0; i < count; i++) {
            game.particles.push({
                x,
                y,
                vx: (Math.random() - 0.5) * (options.spread || 6),
                vy: -Math.random() * (options.upward || 4) - 1,
                life: 1.0,
                decay: 0.02 + Math.random() * 0.03,
                size: options.size || (2 + Math.random() * 3),
                color,
            });
        }
    }

    function updateParticles() {
        for (let i = game.particles.length - 1; i >= 0; i--) {
            const p = game.particles[i];
            p.x += p.vx;
            p.y += p.vy;
            p.vy += 0.1;
            p.life -= p.decay;
            if (p.life <= 0) game.particles.splice(i, 1);
        }
    }

    function drawParticles() {
        for (const p of game.particles) {
            ctx.globalAlpha = p.life;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(
                p.x - game.camera.x,
                p.y - game.camera.y,
                p.size,
                0,
                Math.PI * 2
            );
            ctx.fill();
        }
        ctx.globalAlpha = 1;
    }

    // ---- Dice Drawing ----
    function drawDieFace(cx, cy, size, face, color, angle, alpha) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(angle || 0);
        ctx.globalAlpha = alpha || 1;

        // Die body
        const half = size / 2;
        const radius = 4;
        ctx.fillStyle = color || "#fff";
        ctx.beginPath();
        ctx.moveTo(-half + radius, -half);
        ctx.lineTo(half - radius, -half);
        ctx.quadraticCurveTo(half, -half, half, -half + radius);
        ctx.lineTo(half, half - radius);
        ctx.quadraticCurveTo(half, half, half - radius, half);
        ctx.lineTo(-half + radius, half);
        ctx.quadraticCurveTo(-half, half, -half, half - radius);
        ctx.lineTo(-half, -half + radius);
        ctx.quadraticCurveTo(-half, -half, -half + radius, -half);
        ctx.closePath();
        ctx.fill();

        // Border
        ctx.strokeStyle = "rgba(0,0,0,0.3)";
        ctx.lineWidth = 2;
        ctx.stroke();

        // Pips
        ctx.fillStyle = "#1a1a2e";
        const pip = size * 0.1;
        const off = size * 0.25;

        const pipPositions = {
            1: [[0, 0]],
            2: [[-off, -off], [off, off]],
            3: [[-off, -off], [0, 0], [off, off]],
            4: [[-off, -off], [off, -off], [-off, off], [off, off]],
            5: [[-off, -off], [off, -off], [0, 0], [-off, off], [off, off]],
            6: [[-off, -off], [off, -off], [-off, 0], [off, 0], [-off, off], [off, off]],
        };

        const pips = pipPositions[face] || pipPositions[1];
        for (const [px, py] of pips) {
            ctx.beginPath();
            ctx.arc(px, py, pip, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.globalAlpha = 1;
        ctx.restore();
    }

    // ---- Skateboard Drawing ----
    function drawBoard(x, y, angle, width) {
        ctx.save();
        ctx.translate(x - game.camera.x, y - game.camera.y);
        ctx.rotate(angle);

        const bw = width || BOARD_WIDTH;
        const bh = BOARD_HEIGHT;

        // Board deck
        ctx.fillStyle = "#8B4513";
        ctx.beginPath();
        ctx.moveTo(-bw / 2, -bh / 2);
        // Nose kick
        ctx.quadraticCurveTo(-bw / 2 - 8, -bh, -bw / 2 + 5, -bh);
        ctx.lineTo(bw / 2 - 5, -bh / 2);
        // Tail kick
        ctx.quadraticCurveTo(bw / 2 + 8, -bh, bw / 2 - 3, bh / 2);
        ctx.lineTo(-bw / 2 + 3, bh / 2);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "#654321";
        ctx.lineWidth = 1;
        ctx.stroke();

        // Grip tape
        ctx.fillStyle = "#333";
        ctx.fillRect(-bw / 2 + 8, -bh / 2, bw - 16, bh / 2);

        // Wheels
        ctx.fillStyle = "#ddd";
        const wheelY = bh / 2 + 3;
        const wheelR = 5;
        for (const wx of [-bw / 2 + 10, bw / 2 - 10]) {
            ctx.beginPath();
            ctx.arc(wx, wheelY, wheelR, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = "#999";
            ctx.lineWidth = 1;
            ctx.stroke();
        }

        // Trucks
        ctx.fillStyle = "#999";
        ctx.fillRect(-bw / 2 + 5, bh / 2 - 1, 12, 3);
        ctx.fillRect(bw / 2 - 17, bh / 2 - 1, 12, 3);

        ctx.restore();
    }

    // ---- Draw Skater (Dice Stack) ----
    function drawSkater() {
        if (game.bailing) return; // Draw bail dice instead

        const screenX = skater.x - game.camera.x;
        const screenY = skater.y - game.camera.y;

        // Apply effect visuals
        let alpha = 1;
        if (game.activeEffect && game.activeEffect.id === "ghost") {
            alpha = 0.4;
        }

        ctx.save();

        // Board
        const boardW = game.activeEffect && game.activeEffect.id === "snakeEyes" ? BOARD_WIDTH * 0.5 : BOARD_WIDTH;
        drawBoard(skater.x, skater.y, skater.boardAngle, boardW);

        // Dice stack with wobble
        const wobbleBase = game.activeEffect && game.activeEffect.id === "wobble" ? 0.15 : 0.03;
        const wobble = Math.sin(game.time * 3) * wobbleBase;

        for (let i = 0; i < skater.diceCount; i++) {
            const dieX = screenX + Math.sin(game.time * 2.5 + i * 0.5) * (2 + wobbleBase * 30);
            const dieY = screenY - BOARD_HEIGHT - DIE_SIZE * 0.5 - i * (DIE_SIZE + 2);

            // Compress on crouch
            const scaleY = game.crouching ? 0.7 : 1.0;
            const offsetY = game.crouching ? (1 - scaleY) * DIE_SIZE * i * 0.3 : 0;

            const dieAngle = skater.angle * 0.3 + wobble + Math.sin(game.time * 1.5 + i) * 0.02;

            let color;
            if (game.activeEffect && game.activeEffect.id === "fireTrail") {
                color = ["#ff4500", "#ff6347", "#ffa500"][i % 3];
            } else {
                color = ["#e94560", "#4ecdc4", "#ffe66d"][i % 3];
            }

            // Spin animation
            let renderAngle = dieAngle;
            if (game.spinning) {
                renderAngle += game.spinAngle;
            }
            if (game.flipping) {
                renderAngle += game.flipAngle;
            }

            ctx.save();
            if (game.crouching) {
                ctx.translate(0, offsetY);
                ctx.scale(1, scaleY);
            }
            drawDieFace(dieX, dieY, DIE_SIZE, (i % 6) + 1, color, renderAngle, alpha);
            ctx.restore();

            // Hat on top die
            if (i === skater.diceCount - 1) {
                ctx.save();
                ctx.translate(dieX, dieY - DIE_SIZE / 2 - 5);
                ctx.rotate(renderAngle * 0.5);
                // Little beanie
                ctx.fillStyle = "#e94560";
                ctx.beginPath();
                ctx.ellipse(0, 0, DIE_SIZE * 0.45, 8, 0, Math.PI, 0);
                ctx.fill();
                ctx.fillStyle = "#c23050";
                ctx.fillRect(-DIE_SIZE * 0.45, -1, DIE_SIZE * 0.9, 4);
                // Pom pom
                ctx.fillStyle = "#fff";
                ctx.beginPath();
                ctx.arc(0, -8, 4, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }
        }

        // Fire trail effect
        if (game.activeEffect && game.activeEffect.id === "fireTrail") {
            spawnParticles(skater.x - skater.vx * 3, skater.y - 5, 2, "#ff4500", { spread: 3, upward: 3 });
            spawnParticles(skater.x - skater.vx * 3, skater.y - 5, 1, "#ffa500", { spread: 2, upward: 5 });
        }

        // Rocket trail
        if (game.activeEffect && game.activeEffect.id === "rocket") {
            spawnParticles(skater.x - 20, skater.y - 10, 3, "#ff6b6b", { spread: 2, upward: 2 });
            spawnParticles(skater.x - 20, skater.y - 10, 2, "#ffd700", { spread: 1, upward: 3 });
        }

        ctx.restore();
    }

    // ---- Draw Bail Dice ----
    function drawBailDice() {
        for (const die of bailDice) {
            const screenX = die.x - game.camera.x;
            const screenY = die.y - game.camera.y;
            drawDieFace(screenX, screenY, die.size, die.face, die.color, die.angle, 1);

            // Glow when settled
            if (die.settled) {
                ctx.save();
                ctx.translate(screenX, screenY);
                ctx.shadowColor = "#ffd700";
                ctx.shadowBlur = 15;
                ctx.fillStyle = "rgba(255,215,0,0.15)";
                ctx.fillRect(-die.size / 2, -die.size / 2, die.size, die.size);
                ctx.restore();
            }
        }
    }

    // ---- Terrain Drawing ----
    function drawTerrain() {
        // Sky gradient
        const skyGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
        skyGrad.addColorStop(0, "#16213e");
        skyGrad.addColorStop(0.6, "#1a1a2e");
        skyGrad.addColorStop(1, "#0f3460");
        ctx.fillStyle = skyGrad;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Parallax background
        drawBackground();

        // Ground segments
        for (const seg of terrain.segments) {
            const x1 = seg.x1 - game.camera.x;
            const y1 = seg.y1 - game.camera.y;
            const x2 = seg.x2 - game.camera.x;
            const y2 = seg.y2 - game.camera.y;

            // Skip if off screen
            if (x2 < -50 || x1 > canvas.width + 50) continue;

            // Surface
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.lineTo(x2, canvas.height + 50);
            ctx.lineTo(x1, canvas.height + 50);
            ctx.closePath();

            const groundGrad = ctx.createLinearGradient(0, Math.min(y1, y2), 0, canvas.height);
            groundGrad.addColorStop(0, "#3a3a5c");
            groundGrad.addColorStop(0.1, "#2a2a4c");
            groundGrad.addColorStop(1, "#1a1a3c");
            ctx.fillStyle = groundGrad;
            ctx.fill();

            // Surface line
            ctx.strokeStyle = "#6c6c9c";
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();

            // Surface highlight
            ctx.strokeStyle = "rgba(150,150,200,0.3)";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(x1, y1 - 1);
            ctx.lineTo(x2, y2 - 1);
            ctx.stroke();
        }

        // Rails
        for (const rail of terrain.rails) {
            const x1 = rail.x1 - game.camera.x;
            const y1 = rail.y1 - game.camera.y;
            const x2 = rail.x2 - game.camera.x;
            const y2 = rail.y2 - game.camera.y;

            if (x2 < -50 || x1 > canvas.width + 50) continue;

            // Rail shadow
            ctx.strokeStyle = "rgba(0,0,0,0.3)";
            ctx.lineWidth = 8;
            ctx.beginPath();
            ctx.moveTo(x1, y1 + 3);
            ctx.lineTo(x2, y2 + 3);
            ctx.stroke();

            // Rail body
            ctx.strokeStyle = "#c0c0c0";
            ctx.lineWidth = 5;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();

            // Rail highlight
            ctx.strokeStyle = "#fff";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(x1, y1 - 2);
            ctx.lineTo(x2, y2 - 2);
            ctx.stroke();

            // Support posts
            const posts = 3;
            for (let i = 0; i <= posts; i++) {
                const t = i / posts;
                const px = x1 + t * (x2 - x1);
                const py = y1 + t * (y2 - y1);
                ctx.fillStyle = "#888";
                ctx.fillRect(px - 2, py, 4, 40);
            }
        }

        // Decorations
        for (const dec of terrain.decorations) {
            const dx = dec.x - game.camera.x;
            const dy = dec.y - game.camera.y;
            if (dx < -50 || dx > canvas.width + 50) continue;
            drawDecoration(dx, dy, dec.type);
        }
    }

    function drawBackground() {
        // Parallax city silhouette
        const parallax = 0.2;
        const bgX = -game.camera.x * parallax;

        ctx.fillStyle = "#1e1e3a";
        // Buildings
        for (let i = 0; i < 20; i++) {
            const bx = (i * 180 + bgX) % (canvas.width + 400) - 200;
            const bw = 40 + (i * 37) % 60;
            const bh = 80 + (i * 53) % 150;
            ctx.fillRect(bx, canvas.height * 0.75 - bh - game.camera.y * parallax, bw, bh);

            // Windows
            ctx.fillStyle = "rgba(255,200,100,0.15)";
            for (let wy = 0; wy < bh - 20; wy += 20) {
                for (let wx = 5; wx < bw - 10; wx += 15) {
                    if (Math.sin(i * 7 + wx + wy) > 0) {
                        ctx.fillRect(
                            bx + wx,
                            canvas.height * 0.75 - bh + wy - game.camera.y * parallax,
                            8,
                            12
                        );
                    }
                }
            }
            ctx.fillStyle = "#1e1e3a";
        }

        // Stars
        ctx.fillStyle = "rgba(255,255,255,0.5)";
        for (let i = 0; i < 50; i++) {
            const sx = (i * 97 + bgX * 0.1) % canvas.width;
            const sy = (i * 137) % (canvas.height * 0.5);
            const ss = 1 + Math.sin(game.time + i) * 0.5;
            ctx.beginPath();
            ctx.arc(sx, sy, ss, 0, Math.PI * 2);
            ctx.fill();
        }

        // Moon
        ctx.fillStyle = "rgba(255,255,220,0.8)";
        ctx.beginPath();
        ctx.arc(canvas.width * 0.8, 80, 30, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#16213e";
        ctx.beginPath();
        ctx.arc(canvas.width * 0.8 + 10, 75, 25, 0, Math.PI * 2);
        ctx.fill();
    }

    function drawDecoration(x, y, type) {
        switch (type) {
            case "cone":
                ctx.fillStyle = "#ff6b35";
                ctx.beginPath();
                ctx.moveTo(x, y);
                ctx.lineTo(x - 10, y);
                ctx.lineTo(x - 5, y - 25);
                ctx.lineTo(x + 5, y - 25);
                ctx.lineTo(x + 10, y);
                ctx.closePath();
                ctx.fill();
                ctx.fillStyle = "#fff";
                ctx.fillRect(x - 7, y - 10, 14, 4);
                ctx.fillRect(x - 6, y - 20, 12, 4);
                break;
            case "bench":
                ctx.fillStyle = "#8B6914";
                ctx.fillRect(x - 25, y - 18, 50, 6);
                ctx.fillStyle = "#654321";
                ctx.fillRect(x - 22, y - 18, 4, 18);
                ctx.fillRect(x + 18, y - 18, 4, 18);
                break;
            case "hydrant":
                ctx.fillStyle = "#cc0000";
                ctx.fillRect(x - 6, y - 25, 12, 25);
                ctx.fillRect(x - 9, y - 20, 18, 6);
                ctx.beginPath();
                ctx.arc(x, y - 25, 7, 0, Math.PI * 2);
                ctx.fill();
                break;
        }
    }

    // ---- Dice Effect System ----
    const EFFECTS = [
        // Bad Luck (3-5)
        { id: "snakeEyes", name: "Snake Eyes Plus", desc: "Board shrinks to half size!", tier: "bad", minSum: 3, maxSum: 3 },
        { id: "butterFeet", name: "Butter Feet", desc: "Friction drops - you slide everywhere!", tier: "bad", minSum: 4, maxSum: 4 },
        { id: "leadDice", name: "Lead Dice", desc: "Gravity up 50%. Lower jumps!", tier: "bad", minSum: 5, maxSum: 5 },
        // Mild Chaos (6-8)
        { id: "reverse", name: "Reverse!", desc: "Controls are mirrored!", tier: "chaos", minSum: 6, maxSum: 6 },
        { id: "wobble", name: "Wobble", desc: "Your dice stack sways constantly!", tier: "chaos", minSum: 7, maxSum: 7 },
        { id: "bouncy", name: "Bouncy", desc: "Extreme bounciness - boing!", tier: "chaos", minSum: 8, maxSum: 8 },
        // Neutral (9-12)
        { id: "magnetGrind", name: "Magnet Grind", desc: "Auto-lock onto nearby rails!", tier: "neutral", minSum: 9, maxSum: 9 },
        { id: "doubleOrNothing", name: "Double or Nothing", desc: "2x trick score OR auto-bail!", tier: "neutral", minSum: 10, maxSum: 10 },
        { id: "diceSwap", name: "Dice Swap", desc: "Dice restack randomly!", tier: "neutral", minSum: 11, maxSum: 11 },
        { id: "ghost", name: "Ghost Mode", desc: "Semi-transparent - phase through one obstacle!", tier: "neutral", minSum: 12, maxSum: 12 },
        // Good Vibes (13-15)
        { id: "rocket", name: "Rocket Push", desc: "Constant speed boost for 10 seconds!", tier: "good", minSum: 13, maxSum: 13 },
        { id: "stickyFeet", name: "Sticky Feet", desc: "Can't bail for 5 seconds!", tier: "good", minSum: 14, maxSum: 14 },
        { id: "extraDie", name: "Extra Die", desc: "A 4th die joins your stack!", tier: "good", minSum: 15, maxSum: 15 },
        // Jackpot (16-18)
        { id: "slowMo", name: "Slow Motion", desc: "Time slows - land bigger combos!", tier: "jackpot", minSum: 16, maxSum: 16 },
        { id: "fireTrail", name: "Fire Trail", desc: "Blaze a trail! Score bonus!", tier: "jackpot", minSum: 17, maxSum: 17 },
        { id: "yahtzee", name: "YAHTZEE!", desc: "10x multiplier for 10 seconds!", tier: "jackpot", minSum: 18, maxSum: 18 },
    ];

    function getEffectForSum(sum) {
        for (const eff of EFFECTS) {
            if (sum >= eff.minSum && sum <= eff.maxSum) return eff;
        }
        return EFFECTS[8]; // fallback to dice swap
    }

    function applyEffect(effect) {
        game.activeEffect = { ...effect };
        const baseDuration = {
            bad: 480,
            chaos: 420,
            neutral: 360,
            good: 300,
            jackpot: 600,
        };
        game.effectTimer = baseDuration[effect.tier] || 360;

        // Check for doubles — 50% longer
        const faces = bailDice.map((d) => d.face);
        const hasDupes = faces.some((f, i) => faces.indexOf(f) !== i);
        if (hasDupes) {
            game.effectTimer = Math.floor(game.effectTimer * 1.5);
        }

        // Apply immediate effects
        switch (effect.id) {
            case "extraDie":
                skater.diceCount = 4;
                break;
            case "leadDice":
                // Handled in physics
                break;
            case "rocket":
                skater.vx = Math.max(skater.vx, 8);
                break;
            case "yahtzee":
                game.multiplier = 10;
                break;
        }

        // Sound
        if (effect.tier === "good" || effect.tier === "jackpot") {
            playSound("effectGood");
        } else {
            playSound("effectBad");
        }
    }

    // ---- Input ----
    const keys = {};
    window.addEventListener("keydown", (e) => {
        keys[e.key.toLowerCase()] = true;
        keys[e.code] = true;
        if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
            e.preventDefault();
        }
    });
    window.addEventListener("keyup", (e) => {
        keys[e.key.toLowerCase()] = false;
        keys[e.code] = false;
    });

    // Touch controls
    const touch = { left: false, right: false, jumpTap: false, swipeUp: false, swipeDown: false };
    let touchStartY = 0;
    let touchStartX = 0;

    canvas.addEventListener("touchstart", (e) => {
        e.preventDefault();
        for (const t of e.changedTouches) {
            if (t.clientX < canvas.width / 2) {
                touch.left = true;
                touch.jumpTap = true;
            } else {
                touch.right = true;
                touchStartY = t.clientY;
                touchStartX = t.clientX;
            }
        }
    });
    canvas.addEventListener("touchmove", (e) => {
        e.preventDefault();
        for (const t of e.changedTouches) {
            if (t.clientX >= canvas.width / 2) {
                const dy = t.clientY - touchStartY;
                if (dy < -30) touch.swipeUp = true;
                if (dy > 30) touch.swipeDown = true;
            }
        }
    });
    canvas.addEventListener("touchend", (e) => {
        e.preventDefault();
        for (const t of e.changedTouches) {
            if (t.clientX < canvas.width / 2) {
                touch.left = false;
            } else {
                touch.right = false;
                touch.swipeUp = false;
                touch.swipeDown = false;
            }
        }
    });

    // ---- Input Helpers ----
    function isLeft() {
        const base = keys["arrowleft"] || keys["a"] || false;
        return game.activeEffect && game.activeEffect.id === "reverse" ? !base : base;
    }
    function isRight() {
        const base = keys["arrowright"] || keys["d"] || touch.right || false;
        return game.activeEffect && game.activeEffect.id === "reverse" ? !base : base;
    }
    function isJump() {
        return keys[" "] || keys["Space"] || keys["arrowup"] || keys["w"] || touch.jumpTap || false;
    }
    function isCrouch() {
        return keys["arrowdown"] || keys["s"] || false;
    }
    function isKickflip() {
        return keys["f"] || touch.swipeUp || false;
    }
    function isGrind() {
        return keys["g"] || touch.swipeDown || false;
    }

    // ---- Trick System ----
    function showTrickPopup(text, points) {
        game.trickPopup = { text: `${text} +${points}`, timer: 90 };
        const popup = document.getElementById("trick-popup");
        popup.textContent = `${text} +${points}`;
        popup.classList.add("visible");
    }

    function completeTrick(name, basePoints) {
        let points = basePoints;

        // Double or Nothing effect
        if (game.activeEffect && game.activeEffect.id === "doubleOrNothing") {
            if (Math.random() < 0.5) {
                points *= 2;
                name += " (2x!)";
            } else {
                triggerBail();
                return;
            }
        }

        // Fire trail bonus
        if (game.activeEffect && game.activeEffect.id === "fireTrail") {
            points = Math.floor(points * 1.5);
        }

        points = Math.floor(points * game.multiplier);
        game.score += points;
        game.combo++;
        game.comboTimer = 120;
        game.multiplier = Math.min(game.multiplier + 0.2, 10);
        showTrickPopup(name, points);
        playSound("trick");
    }

    // ---- Physics Update ----
    function updateSkater() {
        if (game.bailing) {
            updateBail();
            return;
        }

        const gravity = game.activeEffect && game.activeEffect.id === "leadDice"
            ? GRAVITY * 1.5
            : GRAVITY;

        const friction = game.activeEffect && game.activeEffect.id === "butterFeet"
            ? 0.99
            : GROUND_FRICTION;

        // Rocket boost
        if (game.activeEffect && game.activeEffect.id === "rocket") {
            skater.vx += 0.15;
        }

        // Horizontal movement
        if (isRight()) {
            skater.vx += PUSH_FORCE;
            if (skater.onGround && Math.abs(skater.vx) > 2 && game.time % 15 === 0) {
                playSound("push");
            }
        }
        if (isLeft()) {
            skater.vx -= PUSH_FORCE * 0.7;
        }

        // Speed cap
        const maxSpd = game.activeEffect && game.activeEffect.id === "rocket" ? MAX_SPEED * 1.5 : MAX_SPEED;
        skater.vx = Math.max(-maxSpd * 0.5, Math.min(maxSpd, skater.vx));

        // Crouch
        if (isCrouch() && skater.onGround) {
            game.crouching = true;
            game.crouchTimer = Math.min(game.crouchTimer + 1, 30);
        } else {
            game.crouching = false;
        }

        // Jump
        if (isJump() && skater.onGround && !game.grinding) {
            const jumpPower = game.crouchTimer > 15 ? CHARGED_JUMP_FORCE : JUMP_FORCE;
            skater.vy = jumpPower;
            skater.onGround = false;
            game.crouchTimer = 0;
            game.crouching = false;
            playSound("jump");

            // Leave ramp boost
            const ground = getGroundAt(skater.x);
            if (ground.segment) {
                const angle = getSegmentAngle(ground.segment);
                if (angle < -0.1) {
                    skater.vy += angle * skater.vx * 0.5;
                }
            }
        }

        // Grinding
        if (game.grinding) {
            const rail = game.grindRail;
            if (rail && skater.x >= rail.x1 && skater.x <= rail.x2) {
                const t = (skater.x - rail.x1) / (rail.x2 - rail.x1);
                const railY = rail.y1 + t * (rail.y2 - rail.y1);
                skater.y = railY;
                skater.vy = 0;
                skater.onGround = true;
                skater.vx *= 0.998; // Rail friction is low

                // Grind sparks
                if (game.time % 3 === 0) {
                    spawnParticles(skater.x, skater.y + 5, 2, "#ffd700", { spread: 4, upward: 2, size: 2 });
                    playSound("grind");
                }

                // Grind score
                if (game.time % 30 === 0) {
                    completeTrick("Grind", 50);
                }

                // End grind
                if (isJump()) {
                    game.grinding = false;
                    game.grindRail = null;
                    skater.vy = JUMP_FORCE * 0.8;
                    skater.onGround = false;
                    completeTrick("Grind Jump", 100);
                    playSound("jump");
                }
            } else {
                game.grinding = false;
                game.grindRail = null;
            }
        } else if (isGrind() || (game.activeEffect && game.activeEffect.id === "magnetGrind")) {
            const range = game.activeEffect && game.activeEffect.id === "magnetGrind" ? 60 : 30;
            const rail = getNearestRail(skater.x, skater.y, range);
            if (rail && !skater.onGround) {
                game.grinding = true;
                game.grindRail = rail;
                playSound("land");
            }
        }

        // Apply gravity
        if (!skater.onGround) {
            skater.vy += gravity;
            skater.vx *= AIR_FRICTION;
        } else {
            skater.vx *= friction;
        }

        // Spin trick in air
        if (!skater.onGround && (keys["arrowleft"] || keys["a"])) {
            if (!game.spinning) {
                game.spinning = true;
                game.spinAngle = 0;
                game.spinCount = 0;
            }
            game.spinAngle += 0.15;
            if (game.spinAngle >= Math.PI * 2) {
                game.spinCount++;
                game.spinAngle -= Math.PI * 2;
                const names = ["180", "360", "540", "720"];
                completeTrick(names[Math.min(game.spinCount - 1, 3)], 100 * game.spinCount);
            }
        }

        // Kickflip
        if (isKickflip() && !skater.onGround && !game.flipping) {
            game.flipping = true;
            game.flipAngle = 0;
            game.flipCount = 0;
        }
        if (game.flipping) {
            game.flipAngle += 0.2;
            if (game.flipAngle >= Math.PI * 2) {
                game.flipCount++;
                game.flipAngle -= Math.PI * 2;
                const names = ["Kickflip", "Double Kickflip", "Triple Kickflip"];
                completeTrick(names[Math.min(game.flipCount - 1, 2)], 150 * game.flipCount);
            }
        }

        // Bouncy effect
        const bounceRestitution = game.activeEffect && game.activeEffect.id === "bouncy" ? 0.7 : 0;

        // Move
        skater.x += skater.vx;
        skater.y += skater.vy;

        // Ground collision
        if (!game.grinding) {
            const ground = getGroundAt(skater.x);
            if (ground.y < Infinity && skater.y >= ground.y) {
                const wasAirborne = !skater.onGround;
                skater.y = ground.y;

                if (bounceRestitution > 0 && skater.vy > 3) {
                    skater.vy = -skater.vy * bounceRestitution;
                    spawnParticles(skater.x, skater.y, 5, "#4ecdc4", { spread: 4, upward: 3 });
                } else {
                    skater.vy = 0;
                    skater.onGround = true;
                }

                // Landing
                if (wasAirborne) {
                    // End tricks
                    if (game.spinning) {
                        game.spinning = false;
                        game.spinAngle = 0;
                    }
                    if (game.flipping) {
                        game.flipping = false;
                        game.flipAngle = 0;
                    }

                    playSound("land");
                    spawnParticles(skater.x, skater.y, 8, "#aaa", { spread: 5, upward: 2 });
                    game.lastGroundTime = game.time;
                }

                // Ramp physics — adjust velocity along surface
                if (ground.segment) {
                    const segAngle = getSegmentAngle(ground.segment);
                    skater.boardAngle = segAngle;

                    // Going downhill boosts speed
                    if (segAngle > 0.05) {
                        skater.vx += Math.sin(segAngle) * 0.3;
                    }
                    // Going uphill launches
                    if (segAngle < -0.1 && skater.vx > 3) {
                        // Ramp launch
                    }
                } else {
                    skater.boardAngle *= 0.9;
                }
            } else {
                skater.onGround = false;
                skater.boardAngle *= 0.95;
            }
        }

        // Lean angle
        const targetAngle = skater.onGround ? skater.boardAngle * 0.3 : Math.atan2(skater.vy, Math.max(skater.vx, 1)) * 0.3;
        skater.angle += (targetAngle - skater.angle) * 0.1;

        // Bail check
        if (!game.bailing) {
            const canBail = !(game.activeEffect && game.activeEffect.id === "stickyFeet");
            if (canBail) {
                // Check if falling into void
                if (skater.y > canvas.height + 100 + game.camera.y) {
                    triggerBail();
                }
                // Check extreme lean
                if (Math.abs(skater.angle) > BAIL_ANGLE_THRESHOLD && skater.onGround) {
                    triggerBail();
                }
            }
        }

        // Combo decay
        if (game.comboTimer > 0) {
            game.comboTimer--;
            if (game.comboTimer === 0) {
                game.combo = 0;
                game.multiplier = Math.max(1, game.multiplier - 0.5);
            }
        }

        // Effect timer
        if (game.activeEffect) {
            game.effectTimer--;
            if (game.effectTimer <= 0) {
                // Remove effect
                if (game.activeEffect.id === "extraDie") {
                    skater.diceCount = 3;
                }
                game.activeEffect = null;
            }
        }

        // Keep minimum speed (so player doesn't get stuck)
        if (skater.onGround && skater.vx < 1) {
            skater.vx = 1;
        }

        // Wrap level (loop back after end)
        const levelEnd = 7000;
        if (skater.x > levelEnd) {
            skater.x = 200;
        }
    }

    // ---- Bail System ----
    function triggerBail() {
        if (game.bailing) return;

        game.bailing = true;
        game.bailPhase = "tumble";
        game.bailTimer = 0;
        game.multiplier = Math.max(1, game.multiplier * 0.5);
        game.grinding = false;
        game.grindRail = null;
        game.spinning = false;
        game.flipping = false;

        createBailDice();
        playSound("bail");

        // Clear previous effect
        if (game.activeEffect && game.activeEffect.id === "extraDie") {
            skater.diceCount = 3;
        }
        game.activeEffect = null;
    }

    function updateBail() {
        game.bailTimer++;

        switch (game.bailPhase) {
            case "tumble":
                // Physics for each die
                for (const die of bailDice) {
                    if (die.settled) continue;

                    die.vy += GRAVITY;
                    die.x += die.vx;
                    die.y += die.vy;
                    die.angle += die.angularVel;

                    // Ground collision for dice
                    const ground = getGroundAt(die.x);
                    if (ground.y < Infinity && die.y + die.size / 2 >= ground.y) {
                        die.y = ground.y - die.size / 2;
                        die.vy = -die.vy * 0.4;
                        die.vx *= 0.7;
                        die.angularVel *= 0.6;
                        die.bounceCount++;

                        if (Math.abs(die.vy) > 1) {
                            playSound("diceClack");
                        }

                        if (die.bounceCount > 3 || Math.abs(die.vy) < 1) {
                            die.settled = true;
                            die.vy = 0;
                            die.vx = 0;
                            die.angularVel = 0;
                            // Snap angle to nearest 90 degrees
                            die.angle = Math.round(die.angle / (Math.PI / 2)) * (Math.PI / 2);
                            // Determine face
                            die.face = Math.floor(Math.random() * 6) + 1;
                        }
                    }
                }

                // Check if all dice settled
                if (bailDice.every((d) => d.settled)) {
                    game.bailPhase = "rolling";
                    game.bailTimer = 0;
                }

                // Timeout
                if (game.bailTimer > 180) {
                    bailDice.forEach((d) => {
                        d.settled = true;
                        d.face = Math.floor(Math.random() * 6) + 1;
                    });
                    game.bailPhase = "rolling";
                    game.bailTimer = 0;
                }
                break;

            case "rolling":
                // Brief pause while dice glow
                if (game.bailTimer > 40) {
                    game.bailPhase = "showResult";
                    game.bailTimer = 0;
                    showBailResult();
                }
                break;

            case "showResult":
                if (game.bailTimer > 180) {
                    game.bailPhase = "recover";
                    game.bailTimer = 0;
                    document.getElementById("bail-overlay").classList.remove("active");
                }
                break;

            case "recover":
                // Reset skater position
                game.bailing = false;
                game.bailPhase = "none";
                skater.vy = 0;
                skater.angle = 0;
                skater.vx = 3;
                skater.onGround = false;

                // Find safe ground
                let safeX = skater.x + 50;
                for (let testX = safeX; testX < safeX + 500; testX += 20) {
                    const g = getGroundAt(testX);
                    if (g.y < Infinity) {
                        skater.x = testX;
                        skater.y = g.y - 20;
                        break;
                    }
                }
                break;
        }
    }

    function showBailResult() {
        const faces = bailDice.map((d) => d.face);
        const sum = faces.reduce((a, b) => a + b, 0);

        const overlay = document.getElementById("bail-overlay");
        const resultEl = document.getElementById("bail-result");
        const nameEl = document.getElementById("bail-effect-name");
        const descEl = document.getElementById("bail-effect-desc");

        // Draw dice faces as text
        const diceStr = faces.map((f) => `[${f}]`).join(" ");
        resultEl.textContent = `${diceStr} = ${sum}`;

        const effect = getEffectForSum(sum);
        const tierColors = {
            bad: "#ff4444",
            chaos: "#ff8800",
            neutral: "#44aaff",
            good: "#44ff44",
            jackpot: "#ffd700",
        };
        nameEl.textContent = effect.name;
        nameEl.style.color = tierColors[effect.tier] || "#ffd700";
        descEl.textContent = effect.desc;

        // Check for doubles/triples
        const hasDupes = faces.some((f, i) => faces.indexOf(f) !== i);
        const allSame = faces.every((f) => f === faces[0]);
        if (allSame) {
            descEl.textContent += " TRIPLES! Maximum power!";
        } else if (hasDupes) {
            descEl.textContent += " Doubles! Effect lasts 50% longer!";
        }

        overlay.classList.add("active");
        applyEffect(effect);
    }

    // ---- Camera ----
    function updateCamera() {
        const targetX = skater.x - canvas.width * 0.35;
        const targetY = Math.min(0, skater.y - canvas.height * 0.6);

        // Smooth follow
        game.camera.x += (targetX - game.camera.x) * 0.08;
        game.camera.y += (targetY - game.camera.y) * 0.05;
    }

    // ---- UI ----
    function updateUI() {
        document.getElementById("score-display").textContent = `Score: ${game.score.toLocaleString()}`;

        const multEl = document.getElementById("multiplier-display");
        multEl.textContent = `x${game.multiplier.toFixed(1)}`;
        if (game.combo > 0) {
            multEl.textContent += ` (${game.combo} combo)`;
        }

        const effectEl = document.getElementById("effect-display");
        if (game.activeEffect) {
            const tierColors = {
                bad: "#ff4444",
                chaos: "#ff8800",
                neutral: "#44aaff",
                good: "#44ff44",
                jackpot: "#ffd700",
            };
            effectEl.style.color = tierColors[game.activeEffect.tier];
            const remaining = Math.ceil(game.effectTimer / 60);
            effectEl.textContent = `${game.activeEffect.name} (${remaining}s)`;
        } else {
            effectEl.textContent = "";
        }

        // Trick popup
        if (game.trickPopup.timer > 0) {
            game.trickPopup.timer--;
            if (game.trickPopup.timer === 0) {
                document.getElementById("trick-popup").classList.remove("visible");
            }
        }
    }

    // ---- Speed Lines & Effects ----
    function drawSpeedLines() {
        if (Math.abs(skater.vx) < 5) return;

        const intensity = Math.min(1, (Math.abs(skater.vx) - 5) / 7);
        ctx.strokeStyle = `rgba(255,255,255,${intensity * 0.15})`;
        ctx.lineWidth = 1;

        for (let i = 0; i < 10; i++) {
            const lx = Math.random() * canvas.width;
            const ly = Math.random() * canvas.height;
            const len = 20 + Math.random() * 40;
            ctx.beginPath();
            ctx.moveTo(lx, ly);
            ctx.lineTo(lx - len, ly);
            ctx.stroke();
        }
    }

    // ---- Slow Motion Effect ----
    function getTimeScale() {
        if (game.activeEffect && game.activeEffect.id === "slowMo") {
            return 0.5;
        }
        return 1;
    }

    // ---- Balance Indicator (for grinding) ----
    function drawBalanceIndicator() {
        if (!game.grinding) return;

        const cx = canvas.width / 2;
        const cy = 50;
        const barWidth = 120;
        const barHeight = 8;

        // Background
        ctx.fillStyle = "rgba(0,0,0,0.5)";
        ctx.fillRect(cx - barWidth / 2, cy, barWidth, barHeight);

        // Balance position (based on lean angle)
        const balancePos = (Math.sin(game.time * 0.05) * 0.5 + skater.angle * 5);
        const indicatorX = cx + balancePos * (barWidth / 2) * 0.8;

        // Indicator
        ctx.fillStyle = Math.abs(balancePos) < 0.5 ? "#4ecdc4" : "#e94560";
        ctx.fillRect(indicatorX - 3, cy - 2, 6, barHeight + 4);

        // Center mark
        ctx.fillStyle = "#fff";
        ctx.fillRect(cx - 1, cy - 1, 2, barHeight + 2);

        // Label
        ctx.fillStyle = "#fff";
        ctx.font = "12px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("BALANCE", cx, cy - 5);
    }

    // ---- Main Game Loop ----
    function gameLoop() {
        if (!game.running) return;

        const timeScale = getTimeScale();

        // Update (with time scaling for slow-mo)
        for (let step = 0; step < (timeScale < 1 ? 1 : 1); step++) {
            game.time++;
            updateSkater();
            updateParticles();
            updateCamera();
        }

        // If in slow-mo, skip every other physics update
        if (timeScale < 1 && game.time % 2 === 0) {
            // Skip update on even frames during slow-mo for visual effect
        }

        // Draw
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        drawTerrain();
        drawSpeedLines();
        drawParticles();

        if (game.bailing) {
            drawBailDice();
            // Also draw the board tumbling
            drawBoard(
                bailDice[0] ? bailDice[0].x : skater.x,
                bailDice[0] ? bailDice[0].y + 30 : skater.y,
                game.time * 0.1,
                BOARD_WIDTH
            );
        } else {
            drawSkater();
        }

        drawBalanceIndicator();
        updateUI();

        // Slow-mo visual tint
        if (game.activeEffect && game.activeEffect.id === "slowMo") {
            ctx.fillStyle = "rgba(100,100,255,0.05)";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
        }

        requestAnimationFrame(gameLoop);
    }

    // ---- Start Game ----
    function startGame() {
        document.getElementById("start-screen").style.display = "none";
        game.running = true;
        game.score = 0;
        game.multiplier = 1;
        game.combo = 0;
        game.time = 0;
        game.bailing = false;
        game.activeEffect = null;
        game.particles = [];

        skater.x = 300;
        skater.y = canvas.height * 0.5;
        skater.vx = 3;
        skater.vy = 0;
        skater.angle = 0;
        skater.diceCount = 3;

        buildLevel();
        ensureAudio();
        gameLoop();
    }

    document.getElementById("start-btn").addEventListener("click", startGame);

    // Also allow Enter to start
    window.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !game.running) {
            startGame();
        }
    });
})();
