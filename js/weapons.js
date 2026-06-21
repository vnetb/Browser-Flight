/**
 * Fires a gun from an aircraft
 * @param {Aircraft} plane - The shooting aircraft
 * @param {boolean} isEnemy - True if enemy is firing
 * @param {THREE.Scene} scene - The main Three.js scene
 * @param {Array} bulletsList - Array to push the bullet object to
 */
function fireGun(plane, isEnemy, scene, bulletsList) {
    const now = performance.now();
    const fireDelta = (now - plane.lastShotTime) / 1000;
    
    if (fireDelta < plane.fireCooldown) return;
    
    plane.lastShotTime = now;

    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(plane.quaternion);
    const bulletPos = plane.position.clone().addScaledVector(forward, 10);
    const bulletVel = plane.velocity.clone().addScaledVector(forward, BULLET_SPEED);

    // Bullet Geometry
    const bulletGeo = new THREE.CylinderGeometry(0.15, 0.15, 6, 4);
    bulletGeo.rotateX(Math.PI / 2);
    const bulletMat = new THREE.MeshBasicMaterial({
        color: isEnemy ? 0xff3300 : 0xccff00,
        transparent: true,
        opacity: 0.9
    });
    const bulletMesh = new THREE.Mesh(bulletGeo, bulletMat);
    bulletMesh.position.copy(bulletPos);
    bulletMesh.quaternion.copy(plane.quaternion);
    scene.add(bulletMesh);

    const bullet = {
        mesh: bulletMesh,
        position: bulletPos,
        velocity: bulletVel,
        age: 0,
        isEnemy: isEnemy
    };

    bulletsList.push(bullet);
}

/**
 * Creates a debris hit explosion particle effect
 */
function createHitExplosion(position, quaternion, particleCount, scene, particles) {
    const geom = new THREE.BoxGeometry(0.4, 0.4, 0.4);
    
    for (let i = 0; i < particleCount; i++) {
        const mat = new THREE.MeshBasicMaterial({
            color: Math.random() > 0.4 ? 0xffaa00 : 0xff3300,
            transparent: true,
            opacity: 1.0
        });
        const p = new THREE.Mesh(geom, mat);
        p.position.copy(position);
        
        // Random blast velocity vector
        const angle1 = Math.random() * Math.PI * 2;
        const angle2 = Math.random() * Math.PI;
        const mag = 20 + Math.random() * 80;
        const vel = new THREE.Vector3(
            Math.sin(angle2) * Math.cos(angle1) * mag,
            Math.sin(angle2) * Math.sin(angle1) * mag,
            Math.cos(angle2) * mag
        );
        
        scene.add(p);
        particles.push({
            mesh: p,
            velocity: vel,
            age: 0,
            maxAge: 0.5 + Math.random() * 0.5
        });
    }
}

/**
 * Updates positions, life timers, and checks collision detections of all active bullets
 */
function updateBullets(deltaTime, scene, bullets, enemyBullets, player, enemy, damagePlayerCallback, damageEnemyCallback, particles) {
    const updateList = (list, targetPlane, onHit) => {
        for (let i = list.length - 1; i >= 0; i--) {
            const b = list[i];
            b.age += deltaTime;

            if (b.age > BULLET_LIFETIME) {
                scene.remove(b.mesh);
                list.splice(i, 1);
                continue;
            }

            // Move bullet
            b.position.addScaledVector(b.velocity, deltaTime);
            b.mesh.position.copy(b.position);

            // Distance-based bounding sphere checks
            const distToTarget = b.position.distanceTo(targetPlane.position);
            
            if (distToTarget < HITBOX_RADIUS) {
                createHitExplosion(b.position, targetPlane.quaternion, 5, scene, particles);
                onHit(10); // Apply standard 10 damage points
                
                // Clean up hit bullet
                scene.remove(b.mesh);
                list.splice(i, 1);
            }
        }
    };

    // Player bullets attacking enemy
    updateList(bullets, enemy, damageEnemyCallback);

    // Enemy bullets attacking player
    updateList(enemyBullets, player, damagePlayerCallback);
}

/**
 * Moves particles and fades them out
 */
function updateParticles(deltaTime, scene, particles) {
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.age += deltaTime;

        if (p.age > p.maxAge) {
            scene.remove(p.mesh);
            particles.splice(i, 1);
            continue;
        }

        p.mesh.position.addScaledVector(p.velocity, deltaTime);
        p.mesh.material.opacity = 1.0 - (p.age / p.maxAge);
        p.mesh.scale.multiplyScalar(0.98); // shrink
    }
}
