/**
 * Updates the state machine and steering controls for the AI fighter plane
 * @param {Aircraft} ai - The enemy aircraft state object
 * @param {Aircraft} player - The player aircraft state object
 * @param {string} difficulty - Difficulty level ('rookie', 'veteran', 'ace')
 * @param {number} deltaTime - Time elapsed since last frame
 * @returns {Object} - Returns { shouldShoot: boolean } indicating if gun trigger is squeezed
 */
function updateAI(ai, player, difficulty, deltaTime) {
    // Relative Vector
    const toPlayer = new THREE.Vector3().subVectors(player.position, ai.position);
    const dist = toPlayer.length();

    // State Machine checking (checked every 3 seconds, with strict evasive limits for Vet/Ace)
    ai.stateTimer = (ai.stateTimer || 0) + deltaTime;
    ai.totalTime = (ai.totalTime || 0) + deltaTime; // Total flight time since start/reset
    ai.evadeCooldown = (ai.evadeCooldown || 0) - deltaTime;
    
    if (ai.aiState === 'evade') {
        ai.evadeDuration = (ai.evadeDuration || 0) + deltaTime;
    } else {
        ai.evadeDuration = 0;
    }

    // Tail-chase detection: Check if player is behind AI and aiming at AI
    const dirToPlayer = toPlayer.clone().normalize();
    const aiForward = new THREE.Vector3(0, 0, -1).applyQuaternion(ai.quaternion);
    const isPlayerBehind = dirToPlayer.dot(aiForward) < -0.4; // Player is behind AI (within ~113 degree cone)

    const dirToEnemy = new THREE.Vector3().subVectors(ai.position, player.position).normalize();
    const playerForward = new THREE.Vector3(0, 0, -1).applyQuaternion(player.quaternion);
    const isPlayerTargeting = dirToEnemy.dot(playerForward) > 0.85; // Player is facing AI (within ~31 degree cone)

    const isBeingChased = isPlayerBehind && isPlayerTargeting && dist < 900 && ai.totalTime >= 8.0;

    // Trigger evasion if we are being chased and evasion is off cooldown
    if (isBeingChased && ai.evadeCooldown <= 0 && ai.aiState !== 'evade') {
        ai.aiState = 'evade';
        ai.stateTimer = 0;
        ai.evadeDuration = 0;
        
        if (difficulty === 'ace') {
            ai.evadeMaxDuration = 1.2; // Ace evades in a very short, sharp burst
            ai.evadeCooldown = 10.0;   // High cooldown to prevent constant evading
        } else if (difficulty === 'veteran') {
            ai.evadeMaxDuration = 2.0; // Veteran evades for 2.0s
            ai.evadeCooldown = 7.0;
        } else {
            ai.evadeMaxDuration = 3.0; // Rookie evades for 3.0s
            ai.evadeCooldown = 5.0;
        }
    }

    // Force transition out of evasion if limits are exceeded (Checked every frame)
    let forceChase = false;
    
    if (ai.totalTime < 8.0) {
        forceChase = true; // Relentlessly chase during the first 8 seconds (ensures head-on pass)
    } else if (dist > 1000) {
        forceChase = true; // Relentlessly chase if distance exceeds 1000m (prevents getting lost)
    } else {
        const maxDuration = ai.evadeMaxDuration || (difficulty === 'rookie' ? 3.0 : 2.0);
        if (ai.aiState === 'evade' && ai.evadeDuration > maxDuration) {
            forceChase = true;
            if (!(ai.evadeCooldown > 0)) {
                ai.evadeCooldown = difficulty === 'ace' ? 10.0 : (difficulty === 'veteran' ? 7.0 : 5.0);
            }
        }
        if (difficulty !== 'rookie' && dist > 1200) {
            forceChase = true; // Don't let AI run too far away
        }
    }

    if (forceChase) {
        ai.aiState = 'chase';
        ai.stateTimer = 0;
        ai.evadeDuration = 0;
    } else if (ai.stateTimer > 3.0) {
        ai.stateTimer = 0;
        if (dist > 1000) {
            ai.aiState = 'chase';
        } else if (dist < 150) {
            // Rookie evades when close, Veteran and Ace will NOT evade to stay on tail
            if (difficulty === 'rookie') {
                ai.aiState = 'evade';
                ai.evadeMaxDuration = 3.0;
                ai.evadeCooldown = 5.0;
            } else {
                ai.aiState = 'chase';
            }
        } else {
            // Dynamic choices based on difficulty
            if (difficulty === 'rookie') {
                ai.aiState = Math.random() > 0.6 ? 'chase' : 'patrol';
            } else if (difficulty === 'veteran') {
                if (ai.evadeCooldown > 0) {
                    ai.aiState = 'chase';
                } else {
                    ai.aiState = Math.random() > 0.3 ? 'chase' : 'patrol';
                }
            } else { // Ace
                ai.aiState = 'chase'; // Ace never evades, relentlessly chases player's tail
            }
        }
    }

    // Determine target destination based on AI state
    let targetPoint = player.position.clone();

    if (ai.aiState === 'evade') {
        const side = new THREE.Vector3(1, 0, 0).applyQuaternion(player.quaternion);
        targetPoint = ai.position.clone().add(side.multiplyScalar(500)).add(new THREE.Vector3(0, (Math.random() - 0.5) * 200, 0));
    } else if (ai.aiState === 'patrol') {
        const angle = performance.now() * 0.001;
        targetPoint = player.position.clone().add(new THREE.Vector3(Math.sin(angle) * 400, Math.cos(angle) * 300, 0));
    } else {
        // Lead Pursuit: aim ahead of the player's vector to cut off their turns
        // Lead time scales dynamically with distance (0.2s to 1.2s lead)
        const leadFactor = THREE.MathUtils.clamp(dist / 800, 0.2, 1.2);
        const playerVel = player.velocity || new THREE.Vector3();
        targetPoint.addScaledVector(playerVel, leadFactor);
    }

    // Clamp target altitude for AI to stay below ceiling limit (10,000 ft)
    const ceilingY = 10000 / 3.28;
    if (ai.position.y > ceilingY - 500 / 3.28) { // AI is above 9500 ft (danger zone)
        // Aggressively force target point downwards to make AI dive
        targetPoint.y = ceilingY - 2000 / 3.28; // Force target down to 8000 ft
    } else if (targetPoint.y > ceilingY - 600 / 3.28) {
        targetPoint.y = ceilingY - 600 / 3.28; // keep target below 9400 ft
    }

    // Direct vector to target point
    const toTarget = new THREE.Vector3().subVectors(targetPoint, ai.position).normalize();
    const localTarget = toTarget.clone().applyQuaternion(ai.quaternion.clone().invert());

    const targetX = localTarget.x;
    const targetY = localTarget.y;
    const targetZ = localTarget.z;

    // --- LIFT VECTOR ALIGNMENT STEERING (Relentless Dogfight Maneuver) ---
    // Align our lift vector (cabin top) with the target direction first, then pull hard Gs.
    let rollInput = 0;
    let pitchInput = 1.0;

    // Calculate exact roll required to align cabin top with the target point (negative X to roll in target direction)
    const rollError = Math.atan2(-localTarget.x, localTarget.y);
    rollInput = rollError * 1.5;

    // Prioritize roll rotation over pitch pull when target direction is misaligned (Roll-then-Pull)
    // Helps maintain energy and turns much sharper instead of slipping sideways.
    const rollDeviation = Math.abs(rollError);
    let pitchScale = 1.0;
    if (rollDeviation > 1.0) { // Roll error > ~57 degrees
        pitchScale = 0.2; // prioritize rolling before pulling Gs
    }

    // Prevention of jittery/accidental barrel rolls when target is directly behind (e.g. immediately after pass)
    if (targetZ > 0.85) {
        // Target is nearly directly behind. Roll upright to stabilize, and pull pure pitch-up loop.
        const localUp = new THREE.Vector3(0, 1, 0).applyQuaternion(ai.quaternion);
        const right = new THREE.Vector3(1, 0, 0).applyQuaternion(ai.quaternion);
        if (localUp.y < 0.9) {
            rollInput = right.y > 0 ? -1.0 : 1.0; // Roll hard to level wings
        } else {
            rollInput = -right.y * 2.0; // Fine-tune level wing hold
        }
        pitchInput = 1.0;
    } else if (targetZ < -0.85) {
        // Target is in front cone, fine-tune steer inputs for weapon lock
        pitchInput = THREE.MathUtils.clamp(targetY * 4.0, -0.3, 1.0);
        rollInput = THREE.MathUtils.clamp(targetX * 2.5, -1.0, 1.0);
    } else {
        // Target is off-angle, pull max Gs (multiplied by pitchScale) to turn toward it immediately
        pitchInput = 1.0 * pitchScale;
    }

    ai.rollInput = rollInput;
    ai.pitchInput = pitchInput;
    ai.yawInput = -targetX * 0.3;

    // AI Throttle Management (Difficulty Branch)
    const isTurningHard = Math.abs(ai.pitchInput) > 0.6 || targetZ > 0.85;
    if (isTurningHard && dist < 350) {
        // Only prioritize corner speed when close enough to fight, otherwise prioritize closing distance
        if (difficulty === 'ace') {
            // Ace maintains corner speed (310) perfectly using predictive afterburner
            // Apply Afterburner early (below 320) to combat induced drag before speed drops
            if (ai.speed > CORNER_SPEED + 10) {
                ai.targetSpeed = MIN_SPEED; // Airbrake if too fast
            } else if (ai.speed < CORNER_SPEED + 10) {
                ai.targetSpeed = MAX_SPEED; // Predictive Afterburner
            } else {
                ai.targetSpeed = CRUISE_SPEED;
            }
        } else if (difficulty === 'veteran') {
            // Veteran predictive corner speed holding
            if (ai.speed > CORNER_SPEED + 15) {
                ai.targetSpeed = MIN_SPEED;
            } else if (ai.speed < CORNER_SPEED + 5) { // Predictive afterburner below 315
                ai.targetSpeed = MAX_SPEED;
            } else {
                ai.targetSpeed = CRUISE_SPEED;
            }
        } else {
            // Rookie doesn't manage speed for turns (tends to hold cruise or speed up)
            if (Math.random() > 0.6) {
                ai.targetSpeed = Math.random() > 0.5 ? MAX_SPEED : MIN_SPEED;
            } else {
                ai.targetSpeed = CRUISE_SPEED;
            }
        }
    } else {
        // Straight lines or far distance chase: Use Afterburner to catch up
        if (dist > 300) {
            ai.targetSpeed = MAX_SPEED;
        } else {
            ai.targetSpeed = CRUISE_SPEED;
        }
    }

    // --- GROUND AVOIDANCE SYSTEM for AI ---
    const dangerAltitude = 160;
    if (ai.position.y < dangerAltitude) {
        const localUp = new THREE.Vector3(0, 1, 0).applyQuaternion(ai.quaternion);
        
        // If inverted, roll upright first
        if (localUp.y < 0.4) {
            const right = new THREE.Vector3(1, 0, 0).applyQuaternion(ai.quaternion);
            ai.rollInput = right.y > 0 ? -1.0 : 1.0;
            ai.pitchInput = 0.2; // slight nose pull, don't dive
        } else {
            // upright, pull up hard
            ai.pitchInput = 1.0;
            ai.rollInput = 0.0;
        }
        ai.yawInput = 0.0;
        ai.targetSpeed = MAX_SPEED; // full throttle to climb
    }

    // --- CEILING AVOIDANCE SYSTEM for AI ---
    if (ai.position.y > ceilingY - 450 / 3.28) { // above 9550 ft
        const localUp = new THREE.Vector3(0, 1, 0).applyQuaternion(ai.quaternion);
        // Force flight path downwards, taking inversion into account
        if (localUp.y > 0) {
            ai.pitchInput = -1.0; // Push stick forward to dive
        } else {
            ai.pitchInput = 1.0;  // Pull stick back to dive (since inverted)
        }
        // Roll upright to stabilize
        const right = new THREE.Vector3(1, 0, 0).applyQuaternion(ai.quaternion);
        ai.rollInput = right.y > 0 ? -0.8 : 0.8;
        
        ai.yawInput = 0.0;
        ai.targetSpeed = CORNER_SPEED; // Keep corner speed for maximum pitch rate
    }

    // Clamp final inputs
    ai.rollInput = THREE.MathUtils.clamp(ai.rollInput, -1.0, 1.0);
    
    // Limit max pitch based on difficulty to allow player to out-turn the AI when flying optimally
    let maxAiPitch = 0.88; // Ace max pitch
    if (difficulty === 'rookie') maxAiPitch = 0.65;
    else if (difficulty === 'veteran') maxAiPitch = 0.78;
    
    ai.pitchInput = THREE.MathUtils.clamp(ai.pitchInput, -1.0, maxAiPitch);
    ai.yawInput = THREE.MathUtils.clamp(ai.yawInput, -0.3, 0.3);

    // Gun firing logic based on difficulty (Ace is most aggressive, Rookie is passive)
    let shouldShoot = false;
    let angleTolerance = 0.30; // Ace fires frequently when target is nearby (large cone)
    if (difficulty === 'rookie') angleTolerance = 0.06; // Rookie only fires when precisely aligned
    else if (difficulty === 'veteran') angleTolerance = 0.15; // Veteran medium cone

    if (targetZ < -0.8 && dist < 800) {
        const angle = toPlayer.angleTo(new THREE.Vector3(0, 0, -1).applyQuaternion(ai.quaternion));
        if (angle < angleTolerance) {
            shouldShoot = true;
        }
    }

    return { shouldShoot };
}
