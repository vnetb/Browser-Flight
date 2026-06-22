class Game {
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.initThree();
        this.initWorld();
        this.initPlayer();
        this.initEnemy();
        this.initInput();
        this.initUI();
        
        this.bullets = [];
        this.enemyBullets = [];
        this.particles = [];
        
        this.lastTime = performance.now();
        this.gameState = 'menu'; // menu, playing, gameover, victory
        this.cameraMode = 'chase'; // 'chase' or 'cockpit'
        this.cameraTarget = 'player'; // 'player' or 'enemy' (debug track)
        this.difficulty = 'veteran'; // rookie, veteran, ace
        
        // Mouse deltas for pointer lock
        this.mouseDeltaX = 0;
        this.mouseDeltaY = 0;
        
        // Start loop
        this.animate = this.animate.bind(this);
        requestAnimationFrame(this.animate);
    }

    // --- 1. THREE.JS INITIALIZATION ---
    initThree() {
        this.scene = new THREE.Scene();
        this.scene.fog = new THREE.FogExp2(0x381c5a, 0.00025); // Vibrant purple/magenta fog for twilight horizon

        this.camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 1, 10000);
        this.pipCamera = new THREE.PerspectiveCamera(60, 320 / 180, 1, 10000);
        
        this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.setClearColor(0x180e29); // Twilight indigo background
        this.renderer.shadowMap.enabled = true;

        // Lights
        const ambientLight = new THREE.AmbientLight(0x0a1428, 1.5);
        this.scene.add(ambientLight);

        const dirLight = new THREE.DirectionalLight(0x00f0ff, 2);
        dirLight.position.set(100, 300, 100);
        this.scene.add(dirLight);

        // Resize Listener
        window.addEventListener('resize', () => {
            this.camera.aspect = window.innerWidth / window.innerHeight;
            this.camera.updateProjectionMatrix();
            this.renderer.setSize(window.innerWidth, window.innerHeight);
        });
    }

    // --- 2. WORLD BUILDER (Cyberpunk theme) ---
    initWorld() {
        // Deep space stars
        const starsGeo = new THREE.BufferGeometry();
        const starsCount = 3000;
        const starPositions = new Float32Array(starsCount * 3);
        for (let i = 0; i < starsCount * 3; i += 3) {
            starPositions[i] = (Math.random() - 0.5) * 8000;
            starPositions[i + 1] = Math.random() * 3000; // Sky only
            starPositions[i + 2] = (Math.random() - 0.5) * 8000;
        }
        starsGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
        const starsMat = new THREE.PointsMaterial({
            color: 0x00f0ff,
            size: 3.0,
            transparent: true,
            opacity: 0.8
        });
        const starField = new THREE.Points(starsGeo, starsMat);
        this.scene.add(starField);

        // Neon Grid Ground
        const gridSize = 10000;
        const gridDivisions = 100;
        this.grid = new THREE.GridHelper(gridSize, gridDivisions, 0x00f0ff, 0x0a1c3a);
        this.grid.position.y = 0;
        this.scene.add(this.grid);

        // Neon Grid Ceiling (Red/Magenta)
        this.ceilingGrid = new THREE.GridHelper(gridSize, gridDivisions, 0xff0055, 0x3d051a);
        this.ceilingGrid.position.y = CEILING_Y;
        this.scene.add(this.ceilingGrid);

        // --- CELESTIAL ALIGNMENT GUIDE (Neon Ringed Planet) ---
        const planetGroup = new THREE.Group();
        planetGroup.position.set(0, 1500, -3500); // 1500m high, 3500m North

        // Main planet sphere (wireframe)
        const planetGeo = new THREE.SphereGeometry(250, 16, 16);
        const planetMat = new THREE.MeshBasicMaterial({
            color: 0xff0055, // Hot magenta
            wireframe: true,
            transparent: true,
            opacity: 0.4
        });
        const planet = new THREE.Mesh(planetGeo, planetMat);
        planetGroup.add(planet);

        // Planet rings
        const ringGeo = new THREE.RingGeometry(350, 400, 32);
        ringGeo.rotateX(Math.PI / 2.5); // tilt rings
        const ringMat = new THREE.MeshBasicMaterial({
            color: 0x00f0ff, // Cyan
            side: THREE.DoubleSide,
            wireframe: true,
            transparent: true,
            opacity: 0.6
        });
        const rings = new THREE.Mesh(ringGeo, ringMat);
        planetGroup.add(rings);
        this.scene.add(planetGroup);

        // --- GROUND ORIENTATION TOWERS (Obelisks) ---
        const towerHeight = CEILING_Y;
        const towerGeo = new THREE.CylinderGeometry(0, 60, towerHeight, 4, 10, true); // Tall pyramid up to ceiling
        towerGeo.translate(0, towerHeight / 2, 0); // center vertically so base is on ground

        const towerPositions = [
            { x: 0, z: -2500, color: 0xff0055 },   // North (Magenta)
            { x: 0, z: 2500, color: 0x00ffcc },    // South (Teal)
            { x: 2500, z: 0, color: 0xffcc00 },    // East (Yellow)
            { x: -2500, z: 0, color: 0xff3300 }    // West (Orange/Red)
        ];

        towerPositions.forEach(pos => {
            const towerMat = new THREE.MeshBasicMaterial({
                color: pos.color,
                wireframe: true,
                transparent: true,
                opacity: 0.15
            });
            const towerMesh = new THREE.Mesh(towerGeo, towerMat);
            towerMesh.position.set(pos.x, 0, pos.z);

            // Bright core vertical line
            const spineGeo = new THREE.BufferGeometry().setFromPoints([
                new THREE.Vector3(0, 0, 0),
                new THREE.Vector3(0, towerHeight, 0)
            ]);
            const spineMat = new THREE.LineBasicMaterial({ color: pos.color, transparent: true, opacity: 0.8 });
            const spine = new THREE.Line(spineGeo, spineMat);
            towerMesh.add(spine);

            // Add outer wireframe edges
            const edges = new THREE.EdgesGeometry(towerGeo);
            const outlines = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: pos.color }));
            towerMesh.add(outlines);

            // Altitude marker rings (1500, 3000, 6000, 8000 ft)
            const ringAltitudes = [1500, 3000, 6000, 8000];
            ringAltitudes.forEach(alt => {
                const ringY = alt / 3.28;
                // Calculate pyramid radius at this altitude (y=0 is r=60, y=towerHeight is r=0)
                const ringRadius = 60 * (1 - ringY / towerHeight);
                // Align indicator rings with the 4-sided pyramid
                const indicatorGeo = new THREE.RingGeometry(ringRadius + 5, ringRadius + 10, 4);
                indicatorGeo.rotateX(-Math.PI / 2); // Lay flat
                indicatorGeo.rotateZ(Math.PI / 4);  // Align square orientation with cylinder
                const indicatorMat = new THREE.MeshBasicMaterial({
                    color: pos.color,
                    side: THREE.DoubleSide,
                    wireframe: true,
                    transparent: true,
                    opacity: 0.6
                });
                const indicator = new THREE.Mesh(indicatorGeo, indicatorMat);
                indicator.position.y = ringY;
                towerMesh.add(indicator);
            });

            this.scene.add(towerMesh);
        });
    }

    // --- 3. PLAYERS & ENEMIES CONFIG ---
    initPlayer() {
        this.player = new Aircraft(
            createFighterModel(false),
            new THREE.Vector3(0, 500, 0),
            new THREE.Vector3(0, 0, -315),
            true,
            0.12
        );
        this.scene.add(this.player.mesh);
    }

    initEnemy() {
        const startPos = new THREE.Vector3(100, 550, -800);
        const playerPos = new THREE.Vector3(0, 500, 0);
        const dirToPlayer = new THREE.Vector3().subVectors(playerPos, startPos).normalize();
        const startVel = dirToPlayer.multiplyScalar(315); // Cruise speed pointing at player

        this.enemy = new Aircraft(
            createFighterModel(true),
            startPos,
            startVel,
            false,
            0.25
        );
        this.scene.add(this.enemy.mesh);

        // Point enemy towards player at start
        const m = new THREE.Matrix4().lookAt(this.enemy.position, this.player.position, new THREE.Vector3(0, 1, 0));
        this.enemy.quaternion.setFromRotationMatrix(m);
        this.enemy.mesh.quaternion.copy(this.enemy.quaternion);
    }

    // --- 4. INPUT MANAGEMENT ---
    initInput() {
        this.keys = {};
        this.mouse = { x: 0, y: 0 };
        
        // Key Listeners
        window.addEventListener('keydown', (e) => {
            const k = e.key.toLowerCase();
            this.keys[k] = true;
            
            // Toggle Camera (Chase vs Cockpit)
            if (k === 'v' && this.gameState === 'playing') {
                this.cameraMode = this.cameraMode === 'chase' ? 'cockpit' : 'chase';
            }
            
            // Toggle PiP Viewport visibility (T key)
            if (k === 't' && this.gameState === 'playing') {
                const pipFrame = document.getElementById('pip-frame');
                if (pipFrame) {
                    pipFrame.classList.toggle('hidden');
                }
            }

            // Toggle Auto-throttle Corner Speed Lock (Q key)
            if (k === 'q' && this.gameState === 'playing') {
                this.player.speedLockActive = !this.player.speedLockActive;
            }
            
            // Escape key down to Pause/Resume
            if (e.key === 'Escape') {
                if (this.gameState === 'playing') {
                    e.preventDefault();
                    this.pauseGame();
                } else if (this.gameState === 'paused') {
                    e.preventDefault();
                    this.resumeGame();
                }
            }
            
            // Disable default scrolling behavior for game keys
            if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(e.key)) {
                e.preventDefault();
            }
        });

        window.addEventListener('keyup', (e) => {
            this.keys[e.key.toLowerCase()] = false;
        });

        // Pointer Lock listener to pause automatically on Esc or losing focus
        document.addEventListener('pointerlockchange', () => {
            if (document.pointerLockElement !== this.canvas && this.gameState === 'playing') {
                this.pauseGame();
            }
        });

        // Mouse Move listener
        window.addEventListener('mousemove', (e) => {
            if (this.gameState !== 'playing') return;
            
            // Accumulate movement deltas when pointer is locked
            if (document.pointerLockElement === this.canvas) {
                this.mouseDeltaX += e.movementX;
                this.mouseDeltaY += e.movementY;
            }
        });

        // Request Pointer Lock on Canvas click if game is active
        this.canvas.addEventListener('click', () => {
            if (this.gameState === 'playing' && document.pointerLockElement !== this.canvas) {
                this.canvas.requestPointerLock();
            }
        });

        // Mouse Down for Shooting
        window.addEventListener('mousedown', (e) => {
            if (this.gameState === 'playing' && e.button === 0) {
                this.keys['click'] = true;
            }
        });
        window.addEventListener('mouseup', (e) => {
            if (e.button === 0) {
                this.keys['click'] = false;
            }
        });
    }

    // --- 5. UI SYSTEM SETUP ---
    initUI() {
        document.getElementById('start-btn').addEventListener('click', () => {
            this.startGame();
        });
        document.getElementById('restart-btn').addEventListener('click', () => {
            this.resetGame();
            this.startGame();
        });
        document.getElementById('victory-btn').addEventListener('click', () => {
            this.resetGame();
            this.startGame();
        });

        // Difficulty Selection Buttons
        const diffButtons = document.querySelectorAll('.diff-btn');
        diffButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                diffButtons.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                this.difficulty = btn.getAttribute('data-level');
                this.applyDifficultySettings();
                btn.blur(); // Remove focus
            });
        });

        // Pause Menu Buttons
        document.getElementById('resume-btn').addEventListener('click', () => {
            this.resumeGame();
        });
        document.getElementById('pause-restart-btn').addEventListener('click', () => {
            this.resumeGame();
            this.resetGame();
            this.startGame();
        });
        document.getElementById('quit-btn').addEventListener('click', () => {
            document.getElementById('pause-overlay').classList.add('hidden');
            document.getElementById('overlay').classList.remove('hidden');
            this.resetGame();
            this.gameState = 'menu';
        });
    }

    applyDifficultySettings() {
        if (!this.enemy) return;
        if (this.difficulty === 'rookie') {
            this.enemy.fireCooldown = 0.6;
        } else if (this.difficulty === 'veteran') {
            this.enemy.fireCooldown = 0.4;
        } else {
            this.enemy.fireCooldown = 0.25;
        }
    }

    pauseGame() {
        if (this.gameState !== 'playing') return;
        this.gameState = 'paused';
        
        // Show pause overlay screen
        document.getElementById('pause-overlay').classList.remove('hidden');
        
        // Release pointer lock so cursor is visible
        if (document.pointerLockElement === this.canvas) {
            document.exitPointerLock();
        }
    }

    resumeGame() {
        if (this.gameState !== 'paused') return;
        this.gameState = 'playing';
        
        // Hide pause overlay screen
        document.getElementById('pause-overlay').classList.add('hidden');
        
        // Re-request pointer lock
        this.canvas.requestPointerLock();
        
        // Reset lastTime to prevent delta spikes from the pause duration
        this.lastTime = performance.now();
    }

    startGame() {
        document.getElementById('overlay').classList.add('hidden');
        document.getElementById('gameover-overlay').classList.add('hidden');
        document.getElementById('victory-overlay').classList.add('hidden');
        document.getElementById('pip-frame').classList.remove('hidden'); // Show target camera view
        
        document.getElementById('start-btn').blur();
        
        this.applyDifficultySettings();
        
        this.gameState = 'playing';
        this.endReason = 'gunfire'; // Reset default end reason
        this.lastTime = performance.now();
        
        this.canvas.requestPointerLock();
    }

    endGame(victory) {
        this.gameState = victory ? 'victory' : 'gameover';
        document.getElementById('pip-frame').classList.add('hidden'); // Hide target camera view
        
        // Release pointer lock so mouse cursor is visible
        if (document.pointerLockElement === this.canvas) {
            document.exitPointerLock();
        }

        if (victory) {
            let label = "敵機の撃墜に成功！";
            if (this.endReason === 'crash') {
                label = "敵機が地面に激突し自滅しました。";
            } else if (this.endReason === 'ceiling_instant' || this.endReason === 'ceiling_damage') {
                label = "敵機が高度制限を超過し大破しました。";
            }
            const labelEl = document.getElementById('victory-reason');
            if (labelEl) labelEl.innerText = label;
            
            document.getElementById('victory-overlay').classList.remove('hidden');
        } else {
            let label = "敵機に撃墜されました。";
            if (this.endReason === 'crash') {
                label = "地面に激突しました。";
            } else if (this.endReason === 'ceiling_instant') {
                label = "限界高度（10000ft）を超過し大破しました。";
            } else if (this.endReason === 'ceiling_damage') {
                label = "高高度の気圧により機体が大破しました。";
            }
            const labelEl = document.getElementById('gameover-reason');
            if (labelEl) labelEl.innerText = label;

            document.getElementById('gameover-overlay').classList.remove('hidden');
        }
    }

    resetGame() {
        document.getElementById('restart-btn').blur();
        document.getElementById('victory-btn').blur();
        document.getElementById('pip-frame').classList.add('hidden'); // Hide PiP view on reset

        // Clear existing models
        if (this.player && this.player.mesh) this.scene.remove(this.player.mesh);
        if (this.enemy && this.enemy.mesh) this.scene.remove(this.enemy.mesh);

        // Recreate player
        this.player = new Aircraft(
            createFighterModel(false),
            new THREE.Vector3(0, 500, 0),
            new THREE.Vector3(0, 0, -315),
            true,
            0.12
        );
        this.scene.add(this.player.mesh);

        // Recreate enemy
        const enemyStartPos = new THREE.Vector3(100, 550, -800);
        const enemyPlayerPos = new THREE.Vector3(0, 500, 0);
        const enemyDirToPlayer = new THREE.Vector3().subVectors(enemyPlayerPos, enemyStartPos).normalize();
        const enemyStartVel = enemyDirToPlayer.multiplyScalar(315); // Cruise speed pointing at player

        this.enemy = new Aircraft(
            createFighterModel(true),
            enemyStartPos,
            enemyStartVel,
            false,
            0.25
        );
        this.scene.add(this.enemy.mesh);

        // Point enemy towards player
        const m = new THREE.Matrix4().lookAt(this.enemy.position, this.player.position, new THREE.Vector3(0, 1, 0));
        this.enemy.quaternion.setFromRotationMatrix(m);
        this.enemy.mesh.quaternion.copy(this.enemy.quaternion);

        // Clear bullets and particles
        this.bullets.forEach(b => this.scene.remove(b.mesh));
        this.enemyBullets.forEach(b => this.scene.remove(b.mesh));
        this.particles.forEach(p => this.scene.remove(p.mesh));
        this.bullets = [];
        this.enemyBullets = [];
        this.particles = [];
        
        // Reset UI
        document.getElementById('player-hp-bar').style.width = '100%';
        document.getElementById('enemy-hp-bar').style.width = '100%';
    }

    damagePlayer(amount, reason = 'gunfire') {
        if (this.gameState !== 'playing') return;
        this.player.health = Math.max(0, this.player.health - amount);
        document.getElementById('player-hp-bar').style.width = `${this.player.health}%`;

        if (this.player.health <= 0) {
            this.endReason = reason;
            createHitExplosion(this.player.position, this.player.quaternion, 40, this.scene, this.particles);
            this.scene.remove(this.player.mesh);
            this.endGame(false);
        }
    }

    damageEnemy(amount, reason = 'gunfire') {
        if (this.gameState !== 'playing') return;
        this.enemy.health = Math.max(0, this.enemy.health - amount);
        document.getElementById('enemy-hp-bar').style.width = `${this.enemy.health}%`;

        if (this.enemy.health <= 0) {
            this.endReason = reason;
            createHitExplosion(this.enemy.position, this.enemy.quaternion, 50, this.scene, this.particles);
            this.scene.remove(this.enemy.mesh);
            this.endGame(true);
        }
    }

    // Wrap around Ground to simulate endless flight
    updateGrid() {
        if (this.grid) {
            this.grid.position.x = Math.round(this.player.position.x / 100) * 100;
            this.grid.position.z = Math.round(this.player.position.z / 100) * 100;
        }
        if (this.ceilingGrid) {
            this.ceilingGrid.position.x = Math.round(this.player.position.x / 100) * 100;
            this.ceilingGrid.position.z = Math.round(this.player.position.z / 100) * 100;
        }
    }

    // --- DYNAMIC CAMERA CONTROLLER ---
    updateCamera(deltaTime) {
        if (this.gameState !== 'playing' && this.gameState !== 'paused') {
            const time = performance.now() * 0.0003;
            this.camera.position.set(Math.sin(time) * 120, 520, Math.cos(time) * 120);
            this.camera.lookAt(new THREE.Vector3(0, 500, 0));
            this.camera.up.set(0, 1, 0);
            return;
        }

        // 1. Update Main Camera (always tracking the Player plane)
        if (this.cameraMode === 'cockpit') {
            // First Person Cockpit View
            const cockpitOffset = new THREE.Vector3(0, 0.7, -1.2).applyQuaternion(this.player.quaternion);
            this.camera.position.copy(this.player.position).add(cockpitOffset);

            const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.player.quaternion);
            const targetLook = this.camera.position.clone().add(forward.multiplyScalar(100));
            this.camera.lookAt(targetLook);

            const planeUp = new THREE.Vector3(0, 1, 0).applyQuaternion(this.player.quaternion);
            this.camera.up.copy(planeUp);
        } else {
            // Third Person Chase View (Dynamic G-Lag & Roll blend)
            const idealOffset = new THREE.Vector3(0, 5, 26).applyQuaternion(this.player.quaternion);
            const idealLookAt = new THREE.Vector3(0, 2, -15).applyQuaternion(this.player.quaternion);

            const targetCamPos = this.player.position.clone().add(idealOffset);
            const targetCamLookAt = this.player.position.clone().add(idealLookAt);

            const camFollowStrength = 0.12 * (60 * deltaTime);
            this.camera.position.lerp(targetCamPos, camFollowStrength);

            if (!this.currentLookAt) {
                this.currentLookAt = targetCamLookAt.clone();
            } else {
                this.currentLookAt.lerp(targetCamLookAt, camFollowStrength);
            }
            
            this.camera.lookAt(this.currentLookAt);

            const planeUp = new THREE.Vector3(0, 1, 0).applyQuaternion(this.player.quaternion);
            const worldUp = new THREE.Vector3(0, 1, 0);
            
            const cameraUp = new THREE.Vector3().lerpVectors(worldUp, planeUp, 0.4).normalize();
            this.camera.up.copy(cameraUp);
        }

        // 2. Update PiP Camera (tracking the Enemy plane)
        if (this.gameState === 'playing' || this.gameState === 'paused') {
            const idealOffset = new THREE.Vector3(0, 5, 26).applyQuaternion(this.enemy.quaternion);
            const idealLookAt = new THREE.Vector3(0, 2, -15).applyQuaternion(this.enemy.quaternion);

            const targetCamPos = this.enemy.position.clone().add(idealOffset);
            const targetCamLookAt = this.enemy.position.clone().add(idealLookAt);

            // Follow the enemy plane with chase-lag
            const camFollowStrength = 0.12 * (60 * deltaTime);
            this.pipCamera.position.lerp(targetCamPos, camFollowStrength);

            if (!this.pipCurrentLookAt) {
                this.pipCurrentLookAt = targetCamLookAt.clone();
            } else {
                this.pipCurrentLookAt.lerp(targetCamLookAt, camFollowStrength);
            }
            
            this.pipCamera.lookAt(this.pipCurrentLookAt);

            const planeUp = new THREE.Vector3(0, 1, 0).applyQuaternion(this.enemy.quaternion);
            const worldUp = new THREE.Vector3(0, 1, 0);
            const cameraUp = new THREE.Vector3().lerpVectors(worldUp, planeUp, 0.4).normalize();
            this.pipCamera.up.copy(cameraUp);
        }
    }

    // --- 13. MAIN LOOP ---
    animate(now) {
        requestAnimationFrame(this.animate);

        const deltaTime = Math.min((now - this.lastTime) / 1000, 0.1);
        this.lastTime = now;

        if (this.gameState === 'playing') {
            // Update AI steering inputs
            const aiDecision = updateAI(this.enemy, this.player, this.difficulty, deltaTime);
            if (aiDecision.shouldShoot) {
                fireGun(this.enemy, true, this.scene, this.enemyBullets);
            }

            // Update aircraft physics (passing damage handlers with reason tracking)
            this.player.update(deltaTime, this.keys, this.mouseDeltaX, this.mouseDeltaY, (dmg, reason) => this.damagePlayer(dmg, reason));
            this.enemy.update(deltaTime, null, 0, 0, (dmg, reason) => this.damageEnemy(dmg, reason));
            
            // Emit wingtip trails for both aircraft
            createWingtipTrail(this.player, this.scene, this.particles);
            createWingtipTrail(this.enemy, this.scene, this.particles);
            
            // Player Shooting controls (Manual click/key or Auto-fire when target is locked in front)
            const toEnemy = new THREE.Vector3().subVectors(this.enemy.position, this.player.position);
            const enemyDist = toEnemy.length();
            const forwardDir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.player.quaternion);
            const angleToEnemy = toEnemy.normalize().angleTo(forwardDir);
            
            let playerShouldShoot = this.keys['click'] || this.keys['c'];
            if (enemyDist < 800 && angleToEnemy < 0.1) { // Within 800m and ~5.7 degree cone
                playerShouldShoot = true;
            }

            if (playerShouldShoot) {
                fireGun(this.player, false, this.scene, this.bullets);
            }

            // Reset mouse delta accumulators
            this.mouseDeltaX = 0;
            this.mouseDeltaY = 0;

            // Weapons and particle updates
            updateBullets(deltaTime, this.scene, this.bullets, this.enemyBullets, this.player, this.enemy, (dmg) => this.damagePlayer(dmg), (dmg) => this.damageEnemy(dmg), this.particles);
            updateParticles(deltaTime, this.scene, this.particles);
            this.updateGrid();
        } else {
            // Freeze dynamic updates but let particles fade out if not paused
            if (this.gameState !== 'paused') {
                updateParticles(deltaTime, this.scene, this.particles);
            }
        }

        // Camera and HUD
        // If paused, we pass deltaTime as 0 so camera interpolation is frozen/static
        this.updateCamera(this.gameState === 'paused' ? 0 : deltaTime);
        
        // Feed player and enemy to the HUD (so player controls and enemy tracking are always on HUD)
        updateHUD(this.gameState, this.player, this.enemy, this.camera, this.difficulty);

        // --- MULTI-VIEWPORT RENDERING (Full Screen Player View + Floated PIP Enemy View) ---
        const width = window.innerWidth;
        const height = window.innerHeight;

        // Disable autoClear so we can layer rendering viewports on a single canvas
        this.renderer.autoClear = false;

        // Reset viewport and scissor to full screen BEFORE clearing to ensure the entire screen clears properly
        this.renderer.setViewport(0, 0, width, height);
        this.renderer.setScissor(0, 0, width, height);
        this.renderer.setScissorTest(true);
        this.renderer.clear();

        // 1. Render Main Viewport (Full Screen - Player View)
        this.renderer.render(this.scene, this.camera);

        // 2. Render PiP Viewport (Top Right - Enemy View)
        const pipFrame = document.getElementById('pip-frame');
        if (this.gameState === 'playing' && pipFrame && !pipFrame.classList.contains('hidden')) {
            const pipWidth = 320;
            const pipHeight = 180;
            const paddingX = 40;
            const paddingY = 80;

            // Compute WebGL Y coordinate starting from the bottom of the screen
            const x = width - pipWidth - paddingX;
            const y = height - pipHeight - paddingY;

            this.renderer.setViewport(x, y, pipWidth, pipHeight);
            this.renderer.setScissor(x, y, pipWidth, pipHeight);
            this.renderer.setScissorTest(true);
            this.renderer.clearDepth(); // Clear depth buffer so PiP scene layers cleanly on top
            this.renderer.render(this.scene, this.pipCamera);
        }
    }
}

// Start Game Instance
window.onload = () => {
    window.game = new Game();
};
