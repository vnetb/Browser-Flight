/**
 * Updates all visual components of the Cyber Cockpit HUD overlay
 * @param {string} gameState - Current state of the game ('playing', 'menu', etc.)
 * @param {Aircraft} player - Player aircraft data object
 * @param {Aircraft} enemy - Enemy aircraft data object
 * @param {THREE.Camera} camera - Active game rendering camera
 * @param {string} difficulty - Difficulty tier
 */
function updateHUD(gameState, activePlane, targetPlane, camera, difficulty) {
    if (gameState !== 'playing') return;

    // Map to player and enemy to keep compatibility with existing HUD calculations
    const player = activePlane;
    const enemy = targetPlane;

    // 1. Player Speed Knots Calculation
    const spd = Math.round(player.speed);
    document.getElementById('speed-value').innerText = spd;
    
    // Speed bar fill percent: 100 to 400
    const spdPct = Math.max(0, Math.min(100, (spd - 100) / 300 * 100));
    document.getElementById('speed-bar').style.height = `${spdPct}%`;

    // Highlight optimum turn speed zone
    const isOptimal = spd >= 300 && spd <= 315;
    const leftPanel = document.querySelector('.left-panel');
    const optTurnPanel = document.getElementById('optimum-turn-panel');

    if (isOptimal) {
        leftPanel.classList.add('optimal-speed');
        optTurnPanel.classList.remove('hidden');
    } else {
        leftPanel.classList.remove('optimal-speed');
        optTurnPanel.classList.add('hidden');
    }

    // Stall warning alert
    const stallPanel = document.getElementById('warning-panel');
    if (spd < 185) {
        stallPanel.classList.remove('hidden');
    } else {
        stallPanel.classList.add('hidden');
    }

    // 2. Altitude Altimeter calculations
    const alt = Math.round(player.position.y * 3.28); // Multiply to match standard ft scale
    document.getElementById('alt-value').innerText = alt;
    // Altitude bar: map 0 to 10000ft
    const altPct = Math.max(0, Math.min(100, alt / 10000 * 100));
    document.getElementById('alt-bar').style.height = `${altPct}%`;

    // Low Altitude Warning (< 1500 ft)
    const lowAltPanel = document.getElementById('low-alt-warning');
    if (alt < 1500 && player.health > 0) {
        lowAltPanel.classList.remove('hidden');
    } else {
        lowAltPanel.classList.add('hidden');
    }

    // High Altitude Warning / Ceiling (> 6000 ft)
    const highAltPanel = document.getElementById('high-alt-warning');
    if (alt > 6000 && player.health > 0) {
        highAltPanel.classList.remove('hidden');
    } else {
        highAltPanel.classList.add('hidden');
    }

    // 3. Pitch & Roll Artificial Horizon Indicator
    const euler = new THREE.Euler().setFromQuaternion(player.quaternion, 'YXZ');
    const rollRad = euler.z;  // Roll angle in radians
    const pitchRad = euler.x; // Pitch angle in radians

    const horizonLine = document.getElementById('horizon-line');
    const pitchLadder = document.getElementById('pitch-ladder');

    horizonLine.style.transform = `rotate(${rollRad}rad)`;
    const pitchTranslateY = (pitchRad * (180 / Math.PI)) * 2; // scale pixels per degree
    pitchLadder.style.transform = `rotate(${rollRad}rad) translateY(${pitchTranslateY}px)`;

    // 4. Target Acquisition Reticles
    const targetBox = document.getElementById('target-box');
    const leadIndicator = document.getElementById('lead-indicator');
    const offscreenIndicator = document.getElementById('offscreen-indicator');

    // Check if enemy is alive
    if (enemy.health <= 0) {
        targetBox.classList.add('hidden');
        leadIndicator.classList.add('hidden');
        offscreenIndicator.classList.add('hidden');
        return;
    }

    const dist = Math.round(player.position.distanceTo(enemy.position));

    // Screen Coordinates projection
    const enemyScreenPos = enemy.position.clone().project(camera);

    // Check if enemy is behind camera
    const tempV = new THREE.Vector3().subVectors(enemy.position, camera.position);
    const forwardCamera = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const isBehind = tempV.dot(forwardCamera) < 0;

    // Screen position mapping (-1 to 1) to (0 to InnerWidth/Height)
    const screenX = (enemyScreenPos.x * .5 + .5) * window.innerWidth;
    const screenY = (-(enemyScreenPos.y) * .5 + .5) * window.innerHeight;

    // Determine if target is off-screen
    const padding = 50; // pixels from edge
    const isOffscreen = isBehind || 
                        screenX < padding || 
                        screenX > window.innerWidth - padding || 
                        screenY < padding || 
                        screenY > window.innerHeight - padding;

    if (!isOffscreen) {
        // Target is in vision -> Show locking reticles
        offscreenIndicator.classList.add('hidden');

        targetBox.style.left = `${screenX}px`;
        targetBox.style.top = `${screenY}px`;
        targetBox.classList.remove('hidden');
        document.getElementById('target-info').innerText = `ENEMY: ${dist}m`;

        // Bullet Lead Indicator calculation
        const bulletTravelTime = dist / BULLET_SPEED;
        const leadPos = enemy.position.clone().addScaledVector(enemy.velocity, bulletTravelTime);
        
        const leadScreenPos = leadPos.project(camera);
        const leadX = (leadScreenPos.x * .5 + .5) * window.innerWidth;
        const leadY = (-(leadScreenPos.y) * .5 + .5) * window.innerHeight;

        leadIndicator.style.left = `${leadX}px`;
        leadIndicator.style.top = `${leadY}px`;
        leadIndicator.classList.remove('hidden');
        document.querySelector('.lead-dist').innerText = `${dist}m`;
    } else {
        // Target is off-screen -> Hide locking reticles and show target direction arrow
        targetBox.classList.add('hidden');
        leadIndicator.classList.add('hidden');

        // Calculate directional angle to enemy relative to camera view
        const toEnemyLocal = tempV.clone().normalize().applyQuaternion(camera.quaternion.clone().invert());
        const angle = Math.atan2(toEnemyLocal.x, toEnemyLocal.y);

        // Radius from center of screen to place arrow (130px)
        const radius = 130;
        const offsetX = Math.sin(angle) * radius;
        const offsetY = -Math.cos(angle) * radius; // inverted because HTML Y increases downwards

        // Apply style transforms
        offscreenIndicator.style.transform = `translate(-50%, -50%) translate(${offsetX}px, ${offsetY}px) rotate(${angle}rad)`;
        document.querySelector('.offscreen-dist').innerText = `${dist}m`;
        offscreenIndicator.classList.remove('hidden');
    }

    // 5. Air Radar Projection
    const radarEnemy = document.getElementById('radar-enemy');
    if (enemy.health > 0) {
        // Relative vector from player to enemy
        const relVec = new THREE.Vector3().subVectors(enemy.position, player.position);
        
        // Project relative vector to player's local space (X=right, Y=up, -Z=forward)
        const localRelPos = relVec.applyQuaternion(player.quaternion.clone().invert());
        
        // Horizontal relative distance
        const horizDist = Math.sqrt(localRelPos.x * localRelPos.x + localRelPos.z * localRelPos.z);
        const radarMaxDist = 1200; // max radar scale in meters
        
        if (horizDist <= radarMaxDist) {
            // Radar radius is 65px (half of 130px)
            const radarRadius = 65;
            const scale = radarRadius / radarMaxDist;
            
            const radarX = localRelPos.x * scale;
            const radarY = localRelPos.z * scale; // local Z is positive backward, matches HTML Y downward
            
            radarEnemy.style.left = `calc(50% + ${radarX}px)`;
            radarEnemy.style.top = `calc(50% + ${radarY}px)`;
            
            // Height difference icon
            const radarIcon = document.querySelector('.radar-icon');
            const heightDiff = localRelPos.y * 3.28; // height in ft
            
            if (heightDiff > 150) {
                radarIcon.innerText = '▲'; // Target is above player
            } else if (heightDiff < -150) {
                radarIcon.innerText = '▼'; // Target is below player
            } else {
                radarIcon.innerText = '■'; // Target is level with player
            }
            
            document.querySelector('.radar-label').innerText = `${Math.round(dist)}m`;
            radarEnemy.classList.remove('hidden');
        } else {
            radarEnemy.classList.add('hidden'); // Out of range
        }
    } else {
        radarEnemy.classList.add('hidden'); // Enemy dead
    }

    // 6. Update enemy AI mode display inside TARGET CAM (PiP)
    const pipModeEl = document.getElementById('pip-enemy-mode');
    if (pipModeEl) {
        let modeText = "MODE: OFF";
        let modeColor = "var(--neon-red)";
        let shadowVal = "var(--glow-red)";
        let borderVal = "rgba(255, 49, 49, 0.4)";

        if (enemy && enemy.health > 0) {
            const dangerAltitude = 160;
            const ceilingY = 10000 / 3.28;
            if (enemy.position.y < dangerAltitude) {
                modeText = "MODE: TERRAIN AVOID (対地回避)";
                modeColor = "var(--neon-yellow)";
                shadowVal = "var(--glow-yellow)";
                borderVal = "rgba(255, 251, 0, 0.4)";
            } else if (enemy.position.y > ceilingY - 450 / 3.28) {
                modeText = "MODE: CEILING AVOID (対天井回避)";
                modeColor = "var(--neon-yellow)";
                shadowVal = "var(--glow-yellow)";
                borderVal = "rgba(255, 251, 0, 0.4)";
            } else if (enemy.aiState === 'evade') {
                modeText = "MODE: EVADE (回避運動)";
                modeColor = "var(--neon-blue)";
                shadowVal = "var(--glow-blue)";
                borderVal = "rgba(0, 240, 255, 0.4)";
            } else if (enemy.aiState === 'patrol') {
                modeText = "MODE: PATROL (哨戒中)";
                modeColor = "var(--neon-green)";
                shadowVal = "var(--glow-green)";
                borderVal = "rgba(57, 255, 20, 0.4)";
            } else {
                modeText = "MODE: CHASE (追撃・ドッグファイト)";
                modeColor = "var(--neon-red)";
                shadowVal = "var(--glow-red)";
                borderVal = "rgba(255, 49, 49, 0.4)";
            }
        } else {
            modeText = "MODE: KIA (大破撃墜)";
            modeColor = "var(--neon-red)";
            shadowVal = "var(--glow-red)";
            borderVal = "rgba(255, 49, 49, 0.4)";
        }

        pipModeEl.innerText = modeText;
        pipModeEl.style.color = modeColor;
        pipModeEl.style.textShadow = shadowVal;
        pipModeEl.style.borderColor = borderVal;
    }
}
