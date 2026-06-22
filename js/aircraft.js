/**
 * Aircraft class representing a high-G tactical jet fighter
 */
class Aircraft {
    constructor(mesh, startPos, startVel, isPlayer, fireCooldown) {
        this.mesh = mesh;
        this.position = startPos.clone();
        this.quaternion = new THREE.Quaternion();
        this.velocity = startVel.clone();
        
        // Physics States
        this.speed = CRUISE_SPEED;
        this.targetSpeed = CRUISE_SPEED;
        
        // Control Input Strengths
        this.pitchInput = 0;
        this.rollInput = 0;
        this.yawInput = 0;
        
        // Game States
        this.health = 100;
        this.lastShotTime = 0;
        this.fireCooldown = fireCooldown;
        this.isPlayer = isPlayer;
        this.speedLockActive = false; // Auto-throttle debug assist to lock speed at 310kn
        
        // Setup initial position/orientation
        this.mesh.position.copy(this.position);
        this.mesh.quaternion.copy(this.quaternion);
    }
    
    /**
     * Updates the aircraft flight dynamics, physics, inputs, and boundaries
     */
    update(deltaTime, keys, mouseDeltaX, mouseDeltaY, damageCallback) {
        // A. Handle Inputs (Only for the human player)
        if (this.isPlayer) {
            // Roll Input: Arrow keys or mouse horizontal
            if (keys['arrowleft']) this.rollInput = 1.0;
            else if (keys['arrowright']) this.rollInput = -1.0;
            else if (document.pointerLockElement) {
                // Roll via mouse movement delta (highly responsive roll)
                const rollSensitivity = 0.028;
                this.rollInput = -mouseDeltaX * rollSensitivity;
            } else {
                this.rollInput = 0.0;
            }

            // Pitch Input: Keyboard Arrow keys or mouse vertical
            if (keys[' ']) {
                this.pitchInput = 1.0; // Space is max pitch up in high-G turns
            } else if (keys['arrowdown']) {
                this.pitchInput = 1.0;  // Arrow Down to Pitch Up (pull back stick)
            } else if (keys['arrowup']) {
                this.pitchInput = -1.0; // Arrow Up to Pitch Down (push stick forward)
            } else if (document.pointerLockElement) {
                // Pitch via mouse movement delta
                const pitchSensitivity = 0.02;
                // Pull back (movementY > 0) is pitch up (pitchInput > 0)
                this.pitchInput = -mouseDeltaY * pitchSensitivity;
            } else {
                this.pitchInput = 0.0;
            }

            // Clamp inputs to prevent massive speed-induced flips from large mouse sweeps
            this.pitchInput = THREE.MathUtils.clamp(this.pitchInput, -1.0, 1.0);
            this.rollInput = THREE.MathUtils.clamp(this.rollInput, -1.0, 1.0);

            // Yaw Input: A/D
            this.yawInput = 0.0;
            if (keys['a']) this.yawInput = 0.3; // Left Yaw
            if (keys['d']) this.yawInput = -0.3; // Right Yaw

            // Throttle Controls (W = Throttle Up, S = Throttle Down, Space = Afterburner, Auto-throttle Corner Speed Lock)
            if (this.speedLockActive) {
                // Auto-regulate speed to maintain CORNER_SPEED (310 knots) without user input
                if (this.speed > CORNER_SPEED + 5) {
                    this.targetSpeed = 180; // Apply brakes
                    document.getElementById('throttle-state').innerText = "LOCK 310 (BRAKE)";
                    document.getElementById('throttle-state').style.color = "var(--neon-blue)";
                } else if (this.speed < CORNER_SPEED - 5) {
                    this.targetSpeed = MAX_SPEED; // Apply afterburner
                    document.getElementById('throttle-state').innerText = "LOCK 310 (AB)";
                    document.getElementById('throttle-state').style.color = "var(--neon-green)";
                } else {
                    this.targetSpeed = CRUISE_SPEED; // Hold cruise speed
                    document.getElementById('throttle-state').innerText = "LOCK 310 (MIL)";
                    document.getElementById('throttle-state').style.color = "var(--neon-yellow)";
                }
            } else {
                // Normal Manual Controls
                if (keys[' ']) {
                    this.targetSpeed = MAX_SPEED; // Afterburner (AB)
                    document.getElementById('throttle-state').innerText = "AB (100%)";
                    document.getElementById('throttle-state').style.color = "var(--neon-red)";
                } else if (keys['w']) {
                    this.targetSpeed = 350; // Throttle Up
                    document.getElementById('throttle-state').innerText = "THRUST+ (85%)";
                    document.getElementById('throttle-state').style.color = "var(--neon-green)";
                } else if (keys['s']) {
                    this.targetSpeed = 180; // Throttle Down
                    document.getElementById('throttle-state').innerText = "THRUST- (20%)";
                    document.getElementById('throttle-state').style.color = "var(--neon-blue)";
                } else {
                    this.targetSpeed = CRUISE_SPEED;
                    document.getElementById('throttle-state').innerText = "MIL (70%)";
                    document.getElementById('throttle-state').style.color = "var(--neon-yellow)";
                }
            }
        }

        // Altitude Ceiling check (10,000 ft ceiling = ~3048.78 units)
        if (this.position.y > CEILING_Y) {
            // Force negative pitch (nose down) to force recovery
            const overshoot = this.position.y - CEILING_Y;
            const autoPitchDown = Math.min(0.8, overshoot * 0.1); 
            this.pitchInput = THREE.MathUtils.clamp(this.pitchInput - autoPitchDown, -1.0, 1.0);
        }

        // Altitude-based Damage Logic
        const currentAlt = this.position.y * 3.28;
        if (currentAlt >= 10000) {
            damageCallback(100, 'ceiling_instant');
        } else if (currentAlt > 8000) {
            // Gradual decay: scales from 8 HP/sec at 8000 ft to 20 HP/sec at 10000 ft
            const pct = (currentAlt - 8000) / 2000;
            const decayRate = 8 + pct * 12; // 8 to 20 HP/sec
            const damageThisFrame = decayRate * deltaTime;
            damageCallback(damageThisFrame, 'ceiling_damage');
        }

        // B. Speed Drag & Power Calculation
        // Drag increases dramatically with turn Gs (pitch input)
        const inducedDrag = Math.abs(this.pitchInput) * 3.5; 
        const baseParasiticDrag = 0.01 * (this.speed / 100);
        const totalDrag = baseParasiticDrag + inducedDrag;
        
        // Engine Thrust: tries to match targetSpeed
        const engineThrustCoefficient = this.targetSpeed > this.speed ? 0.08 : 0.05;
        let thrust = (this.targetSpeed - this.speed) * engineThrustCoefficient;
        if (this.position.y > CEILING_Y) {
            thrust = -2.5; // Decelerate aggressively due to loss of engine power / thin air
        }

        // Gravity influence (climbing decelerates, diving accelerates)
        const forwardDir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.quaternion);
        const pitchAngle = forwardDir.y; // Up is positive
        const gravityEffect = -pitchAngle * 0.4;

        // Speed step
        this.speed += (thrust - totalDrag + gravityEffect) * deltaTime * 60;
        this.speed = Math.max(MIN_SPEED, Math.min(MAX_SPEED, this.speed));

        // C. Turn Rate Curve (Corner Speed)
        let turnRateMultiplier = 1.0;
        const v = this.speed;
        if (v === CORNER_SPEED) {
            turnRateMultiplier = 1.0;
        } else if (v > CORNER_SPEED) {
            turnRateMultiplier = Math.max(0.6, 1.0 - (v - CORNER_SPEED) * 0.004);
        } else {
            // AI gets a higher minimum turn rate at low speed (0.35) to prevent total control loss and ceiling self-destruction
            const minLimit = this.isPlayer ? 0.05 : 0.35;
            turnRateMultiplier = Math.max(minLimit, 1.0 - (CORNER_SPEED - v) * 0.0075);
        }

        // D. Apply Rotations (Pitch, Roll, Yaw)
        const maxPitchSpeed = 1.35 * deltaTime;
        const maxRollSpeed = 3.5 * deltaTime;
        const maxYawSpeed = 0.25 * deltaTime;

        const localPitch = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), this.pitchInput * maxPitchSpeed * turnRateMultiplier);
        const localRoll = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), this.rollInput * maxRollSpeed);
        const localYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.yawInput * maxYawSpeed);

        this.quaternion.multiply(localRoll).multiply(localPitch).multiply(localYaw);
        this.quaternion.normalize();

        // E. Lateral Slip & Inertial Velocity Lerping
        const slipFactor = 0.07;
        const targetVelocity = forwardDir.clone().multiplyScalar(this.speed);
        this.velocity.lerp(targetVelocity, slipFactor * (60 * deltaTime));

        // Position Step
        this.position.addScaledVector(this.velocity, deltaTime);
        
        // Prevent going above ceiling
        if (this.position.y > CEILING_Y) {
            this.position.y = CEILING_Y;
            if (this.velocity.y > 0) this.velocity.y = 0;
        }
        
        // Prevent crashing into the digital ground grid (ground at Y=0)
        if (this.position.y < 5) {
            this.position.y = 5;
            this.velocity.y = 0;
            damageCallback(100, 'crash'); // crash is instant death
        }

        // F. Apply visual rotation/position to the 3D meshes
        this.mesh.position.copy(this.position);
        this.mesh.quaternion.copy(this.quaternion);

        // Animate Thruster Flame (Scales based on speed/burner)
        if (this.mesh.flames) {
            const scaleZ = 0.5 + (this.speed - MIN_SPEED) / (MAX_SPEED - MIN_SPEED) * 2.0;
            this.mesh.flames.forEach(flame => {
                flame.scale.set(1, 1, scaleZ);
                flame.material.opacity = this.targetSpeed === MAX_SPEED ? 1.0 : 0.6;
            });
        }
    }
}
