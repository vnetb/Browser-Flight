/**
 * Procedurally creates a 3D Jet Fighter mesh group using Three.js primitives
 * @param {boolean} isEnemy - True if generating the enemy plane, false for player
 * @returns {THREE.Group} - The grouped mesh representing the aircraft
 */
function createFighterModel(isEnemy) {
    const group = new THREE.Group();
    const colorHex = isEnemy ? 0xff3131 : 0x00f0ff;
    const bodyMat = new THREE.MeshStandardMaterial({
        color: isEnemy ? 0x220505 : 0x051422,
        roughness: 0.2,
        metalness: 0.8
    });

    // Helper to add neon edges glowing outline
    const addNeonOutline = (mesh) => {
        const edges = new THREE.EdgesGeometry(mesh.geometry);
        const line = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: colorHex }));
        mesh.add(line);
    };

    // Fuselage (Body)
    const fuseGeo = new THREE.ConeGeometry(2, 15, 8);
    fuseGeo.rotateX(Math.PI / 2); // Point forward along -Z
    const fuselage = new THREE.Mesh(fuseGeo, bodyMat);
    fuselage.scale.set(1, 0.7, 1);
    addNeonOutline(fuselage);
    group.add(fuselage);

    // Canopy (Cockpit)
    const canopyGeo = new THREE.SphereGeometry(1.2, 8, 8);
    canopyGeo.scale(1, 1, 2.5);
    const canopyMat = new THREE.MeshStandardMaterial({
        color: isEnemy ? 0xffaa00 : 0x00ffcc,
        transparent: true,
        opacity: 0.6,
        roughness: 0.1
    });
    const canopy = new THREE.Mesh(canopyGeo, canopyMat);
    canopy.position.set(0, 0.8, -1);
    group.add(canopy);

    // Main Wings
    const wingShape = new THREE.BufferGeometry();
    const vertices = new Float32Array([
        0, 0, 3,        // Center back
        -10, 0, 4,      // Left wing tip
        0, 0, -3,       // Center front
        
        0, 0, 3,        // Center back
        0, 0, -3,       // Center front
        10, 0, 4        // Right wing tip
    ]);
    wingShape.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
    wingShape.computeVertexNormals();
    const wings = new THREE.Mesh(wingShape, bodyMat);
    addNeonOutline(wings);
    group.add(wings);

    // Tail Wings (Horizontal Stabilizers)
    const hTailShape = new THREE.BufferGeometry();
    const hTailVertices = new Float32Array([
        0, 0, 6,
        -3.5, 0, 6.5,
        0, 0, 4.5,

        0, 0, 6,
        0, 0, 4.5,
        3.5, 0, 6.5
    ]);
    hTailShape.setAttribute('position', new THREE.BufferAttribute(hTailVertices, 3));
    hTailShape.computeVertexNormals();
    const hTail = new THREE.Mesh(hTailShape, bodyMat);
    addNeonOutline(hTail);
    group.add(hTail);

    // Dual Vertical Stabilizers (Fins)
    const finGeo = new THREE.BoxGeometry(0.2, 3, 2);
    // Tilt slightly outward like F-18 / Su-35
    const leftFin = new THREE.Mesh(finGeo, bodyMat);
    leftFin.position.set(-1.2, 1.2, 6);
    leftFin.rotation.z = -0.15;
    leftFin.rotation.y = 0.05;
    addNeonOutline(leftFin);
    group.add(leftFin);

    const rightFin = leftFin.clone();
    rightFin.position.x = 1.2;
    rightFin.rotation.z = 0.15;
    rightFin.rotation.y = -0.05;
    const rightEdges = new THREE.EdgesGeometry(finGeo);
    const rightLine = new THREE.LineSegments(rightEdges, new THREE.LineBasicMaterial({ color: colorHex }));
    rightFin.add(rightLine);
    group.add(rightFin);

    // Engine Thruster Nozzles
    const nozzleGeo = new THREE.CylinderGeometry(0.8, 0.8, 1.5, 8);
    nozzleGeo.rotateX(Math.PI / 2);
    const nozzleMat = new THREE.MeshStandardMaterial({ color: 0x111111, metalness: 0.9 });
    
    const nozzleLeft = new THREE.Mesh(nozzleGeo, nozzleMat);
    nozzleLeft.position.set(-0.7, 0, 7.3);
    group.add(nozzleLeft);

    const nozzleRight = nozzleLeft.clone();
    nozzleRight.position.x = 0.7;
    group.add(nozzleRight);

    // Animated Thruster Flame
    const flameGeo = new THREE.ConeGeometry(0.7, 4, 8);
    flameGeo.rotateX(-Math.PI / 2); // Point backwards
    flameGeo.translate(0, 0, 2);
    const flameMat = new THREE.MeshBasicMaterial({
        color: isEnemy ? 0xff5500 : 0x00ffff,
        transparent: true,
        opacity: 0.8
    });
    const flameLeft = new THREE.Mesh(flameGeo, flameMat);
    flameLeft.position.set(-0.7, 0, 7.8);
    group.add(flameLeft);

    const flameRight = flameLeft.clone();
    flameRight.position.x = 0.7;
    group.add(flameRight);

    group.flames = [flameLeft, flameRight];

    // Visual scale
    group.scale.set(MODEL_SCALE, MODEL_SCALE, MODEL_SCALE);
    return group;
}
