document.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('scene');
    const actionBtn = document.getElementById('actionBtn');
    const instructions = document.getElementById('instructions');

    setTimeout(() => {
        instructions.style.opacity = '0';
        setTimeout(() => instructions.remove(), 1000);
    }, 7000);

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.35;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x040408);
    scene.fog = new THREE.FogExp2(0x06060c, 0.08);

    const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 100);
    camera.position.set(0.5, 1.7, 3.5);
    camera.rotation.order = 'YXZ';

    let pitch = -0.03;
    let yaw = 0;
    let targetPitch = pitch;
    let targetYaw = yaw;
    const clampPitch = Math.PI / 4;

    const moveVector = { x: 0, y: 0 };
    const keyboardMove = { forward: false, backward: false, left: false, right: false };
    const velocity = new THREE.Vector3();
    const targetVelocity = new THREE.Vector3();
    const moveSpeed = 0.085;
    const lerpFactor = 0.15;

    const bounds = {
        minX: -4.2,
        maxX: 4.2,
        minZ: -3.2,
        maxZ: 3.2
    };

    /* --- Camera Drag Controls --- */
    let isDragging = false;
    let prevPointerX = 0;
    let prevPointerY = 0;

    canvas.addEventListener('pointerdown', (e) => {
        isDragging = true;
        prevPointerX = e.clientX;
        prevPointerY = e.clientY;
    });

    window.addEventListener('pointermove', (e) => {
        if (!isDragging) return;
        const dx = e.clientX - prevPointerX;
        const dy = e.clientY - prevPointerY;

        targetYaw -= dx * 0.0045;
        targetPitch -= dy * 0.0045;
        targetPitch = Math.max(-clampPitch, Math.min(clampPitch, targetPitch));

        prevPointerX = e.clientX;
        prevPointerY = e.clientY;
    });

    window.addEventListener('pointerup', () => {
        isDragging = false;
    });

    /* --- Keyboard Controls --- */
    window.addEventListener('keydown', (e) => {
        switch (e.key.toLowerCase()) {
            case 'w': case 'arrowup': keyboardMove.forward = true; break;
            case 's': case 'arrowdown': keyboardMove.backward = true; break;
            case 'a': case 'arrowleft': keyboardMove.left = true; break;
            case 'd': case 'arrowright': keyboardMove.right = true; break;
        }
    });

    window.addEventListener('keyup', (e) => {
        switch (e.key.toLowerCase()) {
            case 'w': case 'arrowup': keyboardMove.forward = false; break;
            case 's': case 'arrowdown': keyboardMove.backward = false; break;
            case 'a': case 'arrowleft': keyboardMove.left = false; break;
            case 'd': case 'arrowright': keyboardMove.right = false; break;
        }
    });

    /* --- Touch / Mouse Virtual Joystick --- */
    const joystickZone = document.getElementById('joystickZone');
    const joystickKnob = document.getElementById('joystickKnob');
    let joystickActive = false;
    let joystickTouchId = null;

    function handleJoystickStart(e) {
        joystickActive = true;
        updateJoystickPos(e);
    }

    function handleJoystickMove(e) {
        if (!joystickActive) return;
        updateJoystickPos(e);
    }

    function handleJoystickEnd() {
        joystickActive = false;
        joystickTouchId = null;
        moveVector.x = 0;
        moveVector.y = 0;
        joystickKnob.style.transform = `translate(0px, 0px)`;
    }

    function updateJoystickPos(e) {
        const rect = joystickZone.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;

        let clientX = e.clientX;
        let clientY = e.clientY;

        if (e.touches) {
            for (let t of e.touches) {
                if (joystickTouchId === null || t.identifier === joystickTouchId) {
                    joystickTouchId = t.identifier;
                    clientX = t.clientX;
                    clientY = t.clientY;
                    break;
                }
            }
        }

        let deltaX = clientX - centerX;
        let deltaY = clientY - centerY;
        const maxDist = rect.width / 2 - 10;
        const distance = Math.hypot(deltaX, deltaY);

        if (distance > maxDist) {
            deltaX = (deltaX / distance) * maxDist;
            deltaY = (deltaY / distance) * maxDist;
        }

        joystickKnob.style.transform = `translate(${deltaX}px, ${deltaY}px)`;
        moveVector.x = deltaX / maxDist;
        moveVector.y = -deltaY / maxDist; // positive forward
    }

    joystickZone.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        handleJoystickStart(e);
    });

    window.addEventListener('pointermove', (e) => {
        if (joystickActive) handleJoystickMove(e);
    });

    window.addEventListener('pointerup', handleJoystickEnd);
    window.addEventListener('pointercancel', handleJoystickEnd);

    function updateMovement(dt) {
        const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
        forward.y = 0;
        forward.normalize();

        const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
        right.y = 0;
        right.normalize();

        targetVelocity.set(0, 0, 0);

        // Joystick Input
        if (Math.abs(moveVector.y) > 0.05) {
            targetVelocity.add(forward.clone().multiplyScalar(moveVector.y));
        }
        if (Math.abs(moveVector.x) > 0.05) {
            targetVelocity.add(right.clone().multiplyScalar(moveVector.x));
        }

        // Keyboard Input
        if (keyboardMove.forward) targetVelocity.add(forward);
        if (keyboardMove.backward) targetVelocity.add(forward.clone().negate());
        if (keyboardMove.left) targetVelocity.add(right.clone().negate());
        if (keyboardMove.right) targetVelocity.add(right);

        if (targetVelocity.lengthSq() > 0) {
            if (targetVelocity.length() > 1) targetVelocity.normalize();
            targetVelocity.multiplyScalar(moveSpeed);
        }

        velocity.lerp(targetVelocity, lerpFactor);
        camera.position.add(velocity);

        camera.position.x = Math.max(bounds.minX, Math.min(bounds.maxX, camera.position.x));
        camera.position.z = Math.max(bounds.minZ, Math.min(bounds.maxZ, camera.position.z));
    }

    /* --- Materials & Basic Geometries --- */
    const RW = 10, RH = 5, RD = 8;

    const floorMat = new THREE.MeshStandardMaterial({ color: 0x2c1d16, roughness: 0.35, metalness: 0.05 });
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x1f1a24, roughness: 0.85, metalness: 0.02 });
    const ceilMat = new THREE.MeshStandardMaterial({ color: 0x18141d, roughness: 0.9, metalness: 0 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x1c120c, roughness: 0.5, metalness: 0.05 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x2c2c2c, roughness: 0.35, metalness: 0.85 });
    const lampBaseMat = new THREE.MeshStandardMaterial({ color: 0x1e1e1e, roughness: 0.4, metalness: 0.7 });

    function addBox(w, h, d, x, y, z, mat, castS, recS) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z);
        m.castShadow = castS;
        m.receiveShadow = recS;
        scene.add(m);
        return m;
    }

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(RW, RD), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    addBox(5, RH, 0.05, -2.5, RH / 2, -RD / 2, wallMat, false, true);
    addBox(1.8, RH, 0.05, 4.1, RH / 2, -RD / 2, wallMat, false, true);
    addBox(3.2, 1.1, 0.05, 1.6, 0.55, -RD / 2, wallMat, false, true);
    addBox(3.2, 0.9, 0.05, 1.6, 4.55, -RD / 2, wallMat, false, true);
    addBox(RW, RH, 0.05, 0, RH / 2, RD / 2, wallMat, false, true);
    addBox(0.05, RH, RD, -RW / 2, RH / 2, 0, wallMat, false, true);
    addBox(0.05, RH, RD, RW / 2, RH / 2, 0, wallMat, false, true);

    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(RW, RD), ceilMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, RH, 0);
    scene.add(ceiling);

    /* --- Window & Rain Glass --- */
    const winW = 3.2, winH = 3.0;
    const winCX = 1.6, winCY = 2.6;
    const winZ = -RD / 2 + 0.01;
    const fT = 0.12, fD = 0.18;
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1a120c, roughness: 0.55 });

    addBox(winW + fT * 2, fT, fD, winCX, winCY + winH / 2, winZ, frameMat, true, false);
    addBox(winW + fT * 2, fT, fD, winCX, winCY - winH / 2, winZ, frameMat, true, false);
    addBox(fT, winH, fD, winCX - winW / 2 - fT / 2, winCY, winZ, frameMat, true, false);
    addBox(fT, winH, fD, winCX + winW / 2 + fT / 2, winCY, winZ, frameMat, true, false);
    addBox(fT * 0.7, winH, fD, winCX, winCY, winZ, frameMat, true, false);

    const winPivotL = new THREE.Group();
    winPivotL.position.set(winCX - winW / 4 - 0.03, winCY, winZ);
    scene.add(winPivotL);

    const winPivotR = new THREE.Group();
    winPivotR.position.set(winCX + winW / 4 + 0.03, winCY, winZ);
    scene.add(winPivotR);

    const glassCanvas = document.createElement('canvas');
    glassCanvas.width = 1024;
    glassCanvas.height = 1024;
    const glassCtx = glassCanvas.getContext('2d');

    function drawFoggyGlass() {
        const g = glassCtx.createLinearGradient(0, 0, 0, 1024);
        g.addColorStop(0, 'rgba(195, 215, 235, 0.16)');
        g.addColorStop(0.5, 'rgba(180, 200, 220, 0.10)');
        g.addColorStop(1, 'rgba(165, 185, 205, 0.16)');
        glassCtx.fillStyle = g;
        glassCtx.fillRect(0, 0, 1024, 1024);

        for (let i = 0; i < 40; i++) {
            const x = Math.random() * 1024;
            const y = Math.random() * 1024;
            const r = 90 + Math.random() * 150;
            const radial = glassCtx.createRadialGradient(x, y, 0, x, y, r);
            radial.addColorStop(0, `rgba(220, 235, 255, ${0.12 + Math.random() * 0.15})`);
            radial.addColorStop(1, 'rgba(220, 235, 255, 0)');
            glassCtx.fillStyle = radial;
            glassCtx.fillRect(x - r, y - r, r * 2, r * 2);
        }

        glassCtx.globalCompositeOperation = 'destination-out';
        glassCtx.font = 'italic bold 90px "Brush Script MT", cursive, sans-serif';
        glassCtx.textAlign = 'center';
        glassCtx.textBaseline = 'middle';
        glassCtx.fillText('Ammu ❤️ Govi', 512, 512);

        glassCtx.globalCompositeOperation = 'source-over';
        for (let i = 0; i < 180; i++) {
            glassCtx.beginPath();
            glassCtx.arc(Math.random() * 1024, Math.random() * 1024, 2 + Math.random() * 4, 0, Math.PI * 2);
            glassCtx.fillStyle = `rgba(220, 240, 255, ${0.35 + Math.random() * 0.35})`;
            glassCtx.fill();
        }
    }
    drawFoggyGlass();

    const glassTex = new THREE.CanvasTexture(glassCanvas);
    const glassMat = new THREE.MeshPhysicalMaterial({
        map: glassTex,
        transparent: true,
        opacity: 0.58,
        roughness: 0.15,
        transmission: 0.82,
        ior: 1.5,
        side: THREE.DoubleSide
    });

    const paneL = new THREE.Mesh(new THREE.PlaneGeometry(winW / 2 - 0.08, winH - 0.08), glassMat);
    paneL.position.set(winW / 4 - 0.03, 0, 0.01);
    winPivotL.add(paneL);

    const paneR = new THREE.Mesh(new THREE.PlaneGeometry(winW / 2 - 0.08, winH - 0.08), glassMat);
    paneR.position.set(-winW / 4 + 0.03, 0, 0.01);
    winPivotR.add(paneR);

    /* --- Outside Environment --- */
    const lawnMat = new THREE.MeshStandardMaterial({ color: 0x0c1e10, roughness: 0.98 });
    const lawn = new THREE.Mesh(new THREE.PlaneGeometry(32, 22), lawnMat);
    lawn.rotation.x = -Math.PI / 2;
    lawn.position.set(winCX, 0.01, -RD / 2 - 11.05);
    scene.add(lawn);

    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x120a06, roughness: 0.95 });
    const foliageMat = new THREE.MeshStandardMaterial({ color: 0x0e1f11, roughness: 0.9 });
    const treeGroup = new THREE.Group();
    scene.add(treeGroup);

    function createTree(x, z, scale) {
        const t = new THREE.Group();
        t.position.set(x, 0, z);
        t.scale.set(scale, scale, scale);
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 3, 6), trunkMat);
        trunk.position.y = 1.5;
        t.add(trunk);
        for (let i = 0; i < 4; i++) {
            const layer = new THREE.Mesh(new THREE.ConeGeometry(0.8 - i * 0.18, 1.5, 6), foliageMat);
            layer.position.y = 2.8 + i * 0.9;
            t.add(layer);
        }
        treeGroup.add(t);
    }
    createTree(winCX - 4.5, -RD / 2 - 4.5, 1.25);
    createTree(winCX - 1.8, -RD / 2 - 8, 1.6);
    createTree(winCX + 2.8, -RD / 2 - 6, 1.35);
    createTree(winCX + 5.2, -RD / 2 - 4.8, 1.15);

    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 512;
    skyCanvas.height = 512;
    const skyCtx = skyCanvas.getContext('2d');
    const skyGrd = skyCtx.createLinearGradient(0, 0, 0, 512);
    skyGrd.addColorStop(0, '#060a12');
    skyGrd.addColorStop(0.25, '#0b1626');
    skyGrd.addColorStop(0.5, '#172235');
    skyGrd.addColorStop(0.7, '#2b2a47');
    skyGrd.addColorStop(0.85, '#40384f');
    skyGrd.addColorStop(1, '#523a54');
    skyCtx.fillStyle = skyGrd;
    skyCtx.fillRect(0, 0, 512, 512);

    const skyTex = new THREE.CanvasTexture(skyCanvas);
    const skyPlane = new THREE.Mesh(new THREE.PlaneGeometry(28, 18), new THREE.MeshBasicMaterial({ map: skyTex }));
    skyPlane.position.set(winCX, 6, -RD / 2 - 13);
    scene.add(skyPlane);

    /* --- Rain Particle System --- */
    const rainCount = 2800;
    const rainGeo = new THREE.BufferGeometry();
    const rainPos = new Float32Array(rainCount * 3);
    const rainVel = [];

    for (let i = 0; i < rainCount; i++) {
        rainPos[i * 3] = winCX + (Math.random() - 0.5) * 18;
        rainPos[i * 3 + 1] = Math.random() * 12;
        rainPos[i * 3 + 2] = -RD / 2 - 0.5 - Math.random() * 9;
        rainVel.push(0.08 + Math.random() * 0.11);
    }
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));

    const rainMat = new THREE.PointsMaterial({
        color: 0x6e7e9e,
        size: 0.055,
        transparent: true,
        opacity: 0.5,
        depthWrite: false
    });
    const rain = new THREE.Points(rainGeo, rainMat);
    scene.add(rain);

    /* --- Bed & Cozy Pillows --- */
    const bedFrameMat = new THREE.MeshStandardMaterial({ color: 0x22150f, roughness: 0.7 });
    const mattressMat = new THREE.MeshStandardMaterial({ color: 0xeae7e1, roughness: 0.9 });
    const pillowMat = new THREE.MeshStandardMaterial({ color: 0xf8e8ee, roughness: 0.95 });
    const sheetMat = new THREE.MeshStandardMaterial({ color: 0x263348, roughness: 0.85 });

    addBox(3.4, 0.28, 2.3, -2.6, 0.3, -2.4, bedFrameMat, true, true);
    addBox(3.4, 1.4, 0.12, -2.6, 0.9, -3.5, bedFrameMat, true, true);
    addBox(3.2, 0.35, 2.1, -2.6, 0.58, -2.4, mattressMat, true, true);
    addBox(2.95, 0.2, 1.85, -2.6, 0.68, -2.2, sheetMat, true, true);
    addBox(0.9, 0.16, 0.52, -3.1, 0.8, -3.15, pillowMat, true, false);
    addBox(0.9, 0.16, 0.52, -2.1, 0.8, -3.15, pillowMat, true, false);

    /* --- BOY & GIRL 3D CHARACTERS (Ammu & Govi) --- */
    const coupleGroup = new THREE.Group();
    coupleGroup.position.set(-2.6, 0.75, -2.2);
    scene.add(coupleGroup);

    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf5cbb7, roughness: 0.7 });
    const boyHairMat = new THREE.MeshStandardMaterial({ color: 0x1f1917, roughness: 0.9 });
    const girlHairMat = new THREE.MeshStandardMaterial({ color: 0x3d2314, roughness: 0.9 });
    const boyClothMat = new THREE.MeshStandardMaterial({ color: 0x334e68, roughness: 0.8 }); // cozy slate blue sweater
    const girlClothMat = new THREE.MeshStandardMaterial({ color: 0xd47a96, roughness: 0.8 }); // cozy rose pink sweater
    const pantsMat1 = new THREE.MeshStandardMaterial({ color: 0x243b53, roughness: 0.85 });
    const pantsMat2 = new THREE.MeshStandardMaterial({ color: 0x486581, roughness: 0.85 });

    // --- Boy (Govi) ---
    const boyGroup = new THREE.Group();
    boyGroup.position.set(0.35, 0, 0);

    // Torso / Sweater
    const boyTorso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.46, 0.26), boyClothMat);
    boyTorso.position.y = 0.35;
    boyTorso.castShadow = true;
    boyGroup.add(boyTorso);

    // Head & Hair
    const boyHead = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 16), skinMat);
    boyHead.position.set(0, 0.68, 0.02);
    boyHead.castShadow = true;
    boyGroup.add(boyHead);

    const boyHair = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 14), boyHairMat);
    boyHair.position.set(0, 0.72, -0.01);
    boyHair.scale.set(1.05, 0.9, 1.05);
    boyGroup.add(boyHair);

    // Legs (sitting)
    const boyLegL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.42), pantsMat1);
    boyLegL.position.set(-0.11, 0.12, 0.22);
    boyLegL.castShadow = true;
    boyGroup.add(boyLegL);

    const boyLegR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.42), pantsMat1);
    boyLegR.position.set(0.11, 0.12, 0.22);
    boyLegR.castShadow = true;
    boyGroup.add(boyLegR);

    // Arm (holding girl's shoulder/hand)
    const boyArm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.35, 0.1), boyClothMat);
    boyArm.position.set(-0.24, 0.32, 0.05);
    boyArm.rotation.z = Math.PI / 6;
    boyGroup.add(boyArm);

    coupleGroup.add(boyGroup);

    // --- Girl (Ammu) ---
    const girlGroup = new THREE.Group();
    girlGroup.position.set(-0.35, 0, 0);

    // Torso / Pink Sweater
    const girlTorso = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 0.24), girlClothMat);
    girlTorso.position.y = 0.33;
    girlTorso.castShadow = true;
    girlGroup.add(girlTorso);

    // Head & Leaning gently towards boy
    const girlHeadGroup = new THREE.Group();
    girlHeadGroup.position.set(0, 0.64, 0.02);
    girlHeadGroup.rotation.z = -0.15; // sweet head lean
    girlGroup.add(girlHeadGroup);

    const girlHead = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 16), skinMat);
    girlHead.castShadow = true;
    girlHeadGroup.add(girlHead);

    const girlHair = new THREE.Mesh(new THREE.SphereGeometry(0.148, 14, 14), girlHairMat);
    girlHair.position.set(0, 0.03, -0.02);
    girlHairGroup.add(girlHair);

    // Long hair locks / ponytail
    const hairLocksL = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.04, 0.32, 8), girlHairMat);
    hairLocksL.position.set(-0.11, -0.14, 0.02);
    girlHeadGroup.add(hairLocksL);

    const hairLocksR = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.04, 0.32, 8), girlHairMat);
    hairLocksR.position.set(0.11, -0.14, 0.02);
    girlHeadGroup.add(hairLocksR);

    // Cute small hair bun/bow
    const hairBun = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), new THREE.MeshStandardMaterial({ color: 0xffa8c5 }));
    hairBun.position.set(0.12, 0.12, 0.08);
    girlHeadGroup.add(hairBun);

    // Legs (sitting cozy)
    const girlLegL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.4), pantsMat2);
    girlLegL.position.set(-0.09, 0.11, 0.2);
    girlLegL.castShadow = true;
    girlGroup.add(girlLegL);

    const girlLegR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.4), pantsMat2);
    girlLegR.position.set(0.09, 0.11, 0.2);
    girlLegR.castShadow = true;
    girlGroup.add(girlLegR);

    coupleGroup.add(girlGroup);

    // Cozy Blanket over their lap
    const lapBlanketMat = new THREE.MeshStandardMaterial({ color: 0xd8c29d, roughness: 0.9 });
    const lapBlanket = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.14, 0.48), lapBlanketMat);
    lapBlanket.position.set(0, 0.18, 0.2);
    lapBlanket.castShadow = true;
    coupleGroup.add(lapBlanket);

    /* --- Study Desk & Laptop --- */
    const deskW = 1.3, deskH = 0.95, deskD = 2.2;
    const deskX = -5.0 + deskW / 2 + 0.03, deskY = deskH / 2, deskZ = 0.5;

    addBox(deskW, 0.06, deskD, deskX, deskH, deskZ, woodMat, true, true);
    addBox(deskW - 0.05, deskH - 0.06, 0.45, deskX, deskY - 0.03, deskZ - deskD / 2 + 0.225, woodMat, true, true);

    const deskLeg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, deskH - 0.06, 6), woodMat);
    deskLeg1.position.set(deskX + deskW / 2 - 0.05, (deskH - 0.06) / 2, deskZ + deskD / 2 - 0.08);
    deskLeg1.castShadow = true;
    scene.add(deskLeg1);

    const deskLeg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, deskH - 0.06, 6), woodMat);
    deskLeg2.position.set(deskX - deskW / 2 + 0.08, (deskH - 0.06) / 2, deskZ + deskD / 2 - 0.08);
    deskLeg2.castShadow = true;
    scene.add(deskLeg2);

    addBox(0.64, 0.05, 0.6, deskX + 0.62, 0.52, deskZ, woodMat, true, true);
    addBox(0.05, 0.58, 0.6, deskX + 0.92, 0.81, deskZ, woodMat, true, false);

    const chairLegGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.5, 6);
    [[deskX + 0.37, deskZ - 0.25], [deskX + 0.37, deskZ + 0.25], [deskX + 0.87, deskZ - 0.25], [deskX + 0.87, deskZ + 0.25]].forEach(([x, z]) => {
        const leg = new THREE.Mesh(chairLegGeo, woodMat);
        leg.position.set(x, 0.25, z);
        leg.castShadow = true;
        scene.add(leg);
    });

    const laptopGroup = new THREE.Group();
    laptopGroup.position.set(deskX, deskH + 0.03, deskZ);
    laptopGroup.rotation.y = Math.PI / 2;
    scene.add(laptopGroup);

    const lapBase = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.016, 0.36), metalMat);
    lapBase.castShadow = true;
    laptopGroup.add(lapBase);

    const screenFrameGroup = new THREE.Group();
    screenFrameGroup.position.set(0, 0.008, -0.17);
    screenFrameGroup.rotation.x = -Math.PI / 10;
    laptopGroup.add(screenFrameGroup);

    const lapScreenFrame = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.34, 0.012), metalMat);
    lapScreenFrame.position.set(0, 0.17, 0);
    lapScreenFrame.castShadow = true;
    screenFrameGroup.add(lapScreenFrame);

    /* --- Laptop Screen Custom Text: "AmmuGovi Forever ♾️" --- */
    const lapCanvas = document.createElement('canvas');
    lapCanvas.width = 512;
    lapCanvas.height = 340;
    const lapCtx = lapCanvas.getContext('2d');

    function drawLaptopScreen() {
        const bgGrad = lapCtx.createLinearGradient(0, 0, 512, 340);
        bgGrad.addColorStop(0, '#0c0714');
        bgGrad.addColorStop(0.5, '#160d26');
        bgGrad.addColorStop(1, '#080d1a');
        lapCtx.fillStyle = bgGrad;
        lapCtx.fillRect(0, 0, 512, 340);

        // Tech grid lines
        lapCtx.strokeStyle = 'rgba(255, 105, 180, 0.08)';
        lapCtx.lineWidth = 1;
        for (let i = 0; i < 512; i += 35) {
            lapCtx.beginPath();
            lapCtx.moveTo(i, 0);
            lapCtx.lineTo(i, 340);
            lapCtx.stroke();
        }

        // Heart Icon in Screen
        lapCtx.fillStyle = '#ff4d88';
        lapCtx.font = '28px sans-serif';
        lapCtx.textAlign = 'center';
        lapCtx.fillText('❤️ 🌧️ ☕', 256, 110);

        // AmmuGovi Forever ♾️
        lapCtx.font = 'bold 34px "Segoe UI", Arial, sans-serif';
        lapCtx.textAlign = 'center';
        lapCtx.textBaseline = 'middle';
        lapCtx.shadowColor = '#ff66aa';
        lapCtx.shadowBlur = 20;
        lapCtx.fillStyle = '#ffffff';
        lapCtx.fillText('AmmuGovi Forever ♾️', 256, 170);

        // Subtext
        lapCtx.shadowBlur = 0;
        lapCtx.fillStyle = 'rgba(255, 182, 218, 0.85)';
        lapCtx.font = '16px "Courier New", monospace';
        lapCtx.fillText('love.status: Infinite ✨', 256, 225);
    }
    drawLaptopScreen();

    const lapScreenTex = new THREE.CanvasTexture(lapCanvas);
    const lapScreenMat = new THREE.MeshBasicMaterial({
        map: lapScreenTex,
        side: THREE.DoubleSide
    });

    const lapScreenPanel = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.32), lapScreenMat);
    lapScreenPanel.position.set(0, 0.17, 0.007);
    screenFrameGroup.add(lapScreenPanel);

    const laptopLight = new THREE.PointLight(0xff66aa, 0.9, 4);
    laptopLight.position.set(deskX + 0.35, deskH + 0.25, deskZ);
    scene.add(laptopLight);

    /* --- Bookshelf & Side Lamp & Decor --- */
    const shelfW = 1.6, shelfH = 2.4, shelfD = 0.36;
    const shelfX = 4.8 - shelfW / 2, shelfY = shelfH / 2, shelfZ = -2.5;

    addBox(shelfW, shelfH, 0.04, shelfX, shelfY, shelfZ - shelfD / 2, woodMat, true, true);
    addBox(0.04, shelfH, shelfD, shelfX - shelfW / 2, shelfY, shelfZ, woodMat, true, false);
    addBox(0.04, shelfH, shelfD, shelfX + shelfW / 2, shelfY, shelfZ, woodMat, true, false);
    for (let i = 0; i < 4; i++) {
        addBox(shelfW - 0.04, 0.04, shelfD, shelfX, 0.28 + i * 0.6, shelfZ, woodMat, true, true);
    }

    const bsBookColors = [0x802020, 0x205030, 0x204060, 0x504020, 0x402040];
    for (let sh = 0; sh < 4; sh++) {
        let bx = shelfX - shelfW / 2 + 0.12;
        const count = 3 + Math.floor(Math.random() * 4);
        for (let b = 0; b < count; b++) {
            const bw = 0.06 + Math.random() * 0.08;
            const bh = 0.28 + Math.random() * 0.2;
            const bMat = new THREE.MeshStandardMaterial({
                color: bsBookColors[Math.floor(Math.random() * bsBookColors.length)],
                roughness: 0.8
            });
            const book = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, shelfD - 0.08), bMat);
            book.position.set(bx + bw / 2, 0.3 + sh * 0.6 + bh / 2, shelfZ);
            book.castShadow = true;
            scene.add(book);
            bx += bw + 0.02;
        }
    }

    const rugMat = new THREE.MeshStandardMaterial({ color: 0x422d3b, roughness: 0.95, metalness: 0 });
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 2.5), rugMat);
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0, 0.005, 0.5);
    scene.add(rug);

    // Nightstand with warm coffee
    addBox(0.7, 0.65, 0.55, -0.4, 0.32, -3.15, woodMat, true, true);
    addBox(0.2, 0.04, 0.03, -0.4, 0.45, -2.85, metalMat, true, false);

    const cupMat = new THREE.MeshStandardMaterial({ color: 0xf5f0e5, roughness: 0.6 });
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.1, 12), cupMat);
    cup.position.set(-0.55, 0.7, -3.0);
    cup.castShadow = true;
    scene.add(cup);

    // Coffee Steam
    const steamCount = 30;
    const steamGeo = new THREE.BufferGeometry();
    const steamPos = new Float32Array(steamCount * 3);
    const steamVelY = [];
    const steamLife = [];

    for (let i = 0; i < steamCount; i++) {
        steamPos[i * 3] = -0.55 + (Math.random() - 0.5) * 0.06;
        steamPos[i * 3 + 1] = 0.75 + Math.random() * 0.3;
        steamPos[i * 3 + 2] = -3.0 + (Math.random() - 0.5) * 0.06;
        steamVelY.push(0.005 + Math.random() * 0.008);
        steamLife.push(Math.random());
    }
    steamGeo.setAttribute('position', new THREE.BufferAttribute(steamPos, 3));
    const steamMaterial = new THREE.PointsMaterial({
        color: 0xeeeeee,
        size: 0.03,
        transparent: true,
        opacity: 0.25,
        depthWrite: false
    });
    const steam = new THREE.Points(steamGeo, steamMaterial);
    scene.add(steam);

    /* --- Bedside Lamp with Pull Rope --- */
    const shadeMat = new THREE.MeshStandardMaterial({
        color: 0xeab57a,
        roughness: 0.85,
        metalness: 0,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.82
    });

    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.04, 16), lampBaseMat);
    lampBase.position.set(-0.4, 0.66, -3.15);
    lampBase.castShadow = true;
    scene.add(lampBase);

    const lampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.55, 8), lampBaseMat);
    lampPole.position.set(-0.4, 0.95, -3.15);
    lampPole.castShadow = true;
    scene.add(lampPole);

    const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.28, 16, 1, true), shadeMat);
    lampShade.position.set(-0.4, 1.3, -3.15);
    lampShade.rotation.x = Math.PI;
    lampShade.castShadow = true;
    scene.add(lampShade);

    const bulbMat = new THREE.MeshStandardMaterial({ color: 0xffb355, emissive: 0x000000, emissiveIntensity: 0 });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 10), bulbMat);
    bulb.position.set(-0.4, 1.2, -3.15);
    scene.add(bulb);

    const ropeMat = new THREE.MeshStandardMaterial({ color: 0x777777, metalness: 0.8, roughness: 0.2 });
    const ropePole = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.35, 6), ropeMat);
    ropePole.position.set(-0.32, 1.0, -3.15);
    scene.add(ropePole);

    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), new THREE.MeshStandardMaterial({ color: 0xcca050, metalness: 0.9 }));
    bead.position.set(-0.32, 0.825, -3.15);
    scene.add(bead);

    const lampLight = new THREE.PointLight(0xffa54f, 0, 10);
    lampLight.position.set(-0.4, 1.2, -3.15);
    lampLight.castShadow = true;
    scene.add(lampLight);

    /* --- Wall Switch & Ceiling Light --- */
    const swGroup = new THREE.Group();
    swGroup.position.set(4.94, 1.6, 1.8);
    scene.add(swGroup);

    const swPlate = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.22, 0.14), new THREE.MeshStandardMaterial({ color: 0xdddddd, roughness: 0.4 }));
    swPlate.castShadow = true;
    swGroup.add(swPlate);

    const swLeverMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 });
    const swLever = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 0.02), swLeverMat);
    swLever.position.set(0.015, 0, 0);
    swLever.rotation.z = Math.PI / 6;
    swGroup.add(swLever);

    const ceilingLight = new THREE.PointLight(0xfff3e0, 1.6, 16);
    ceilingLight.position.set(0, RH - 0.4, 0);
    ceilingLight.castShadow = true;
    scene.add(ceilingLight);

    const fixture = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.08, 12), metalMat);
    fixture.position.set(0, RH - 0.04, 0);
    scene.add(fixture);

    const ceilBulbMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x000000, emissiveIntensity: 0 });
    const ceilBulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 12), ceilBulbMat);
    ceilBulb.position.set(0, RH - 0.1, 0);
    scene.add(ceilBulb);

    const defaultAmbientColor = new THREE.Color(0x3a4b6e);
    const litAmbientColor = new THREE.Color(0x5a554a);
    const ambientLight = new THREE.AmbientLight(defaultAmbientColor, 0.45);
    scene.add(ambientLight);

    const windowLight = new THREE.DirectionalLight(0x4466aa, 0.55);
    windowLight.position.set(winCX, winCY + 3, -RD / 2 - 2);
    scene.add(windowLight);

    /* --- Interactive State Triggers --- */
    let isWindowOpen = false;
    let targetWindowAngle = 0;
    let currentWindowAngle = 0;

    let isLampOn = false;
    let targetLampIntensity = 0;
    let currentLampIntensity = 0;

    let isCeilingLit = true;
    let targetCeilingIntensity = 1.6;
    let currentCeilingIntensity = 1.6;

    const ropeTargets = [ropePole, bead];
    const lampTargets = [lampBase, lampPole, lampShade, bulb, ...ropeTargets];
    const winTargets = [paneL, paneR];
    const switchTargets = [swPlate, swLever];

    function checkInteractivity() {
        const cp = camera.position;
        const distToWindow = Math.hypot(cp.x - winCX, cp.z - winZ);
        const distToLamp = Math.hypot(cp.x - (-0.4), cp.z - (-3.15));
        const distToSwitch = Math.hypot(cp.x - 4.94, cp.z - 1.8);

        let activeTarget = null;
        let actionText = '';

        if (distToWindow < 2.2) {
            activeTarget = 'window';
            actionText = isWindowOpen ? 'Close Window 🪟' : 'Open Window 🪟';
        } else if (distToLamp < 2.0) {
            activeTarget = 'lamp';
            actionText = isLampOn ? 'Release Lamp Cord 💡' : 'Pull Lamp Cord 💡';
        } else if (distToSwitch < 2.2) {
            activeTarget = 'switch';
            actionText = isCeilingLit ? 'Turn Off Main Light 🔌' : 'Turn On Main Light 🔌';
        }

        if (activeTarget) {
            actionBtn.textContent = actionText;
            actionBtn.classList.add('visible');
            actionBtn.dataset.target = activeTarget;
        } else {
            actionBtn.classList.remove('visible');
            actionBtn.dataset.target = '';
        }
    }

    actionBtn.addEventListener('click', () => {
        const target = actionBtn.dataset.target;
        if (target === 'window') {
            isWindowOpen = !isWindowOpen;
            targetWindowAngle = isWindowOpen ? Math.PI / 2.8 : 0;
        } else if (target === 'lamp') {
            isLampOn = !isLampOn;
            targetLampIntensity = isLampOn ? 2.8 : 0;
            ropePole.position.y -= 0.05;
            bead.position.y -= 0.05;
            setTimeout(() => {
                ropePole.position.y += 0.05;
                bead.position.y += 0.05;
            }, 150);
        } else if (target === 'switch') {
            isCeilingLit = !isCeilingLit;
            targetCeilingIntensity = isCeilingLit ? 1.6 : 0;
            swLever.rotation.z = isCeilingLit ? Math.PI / 6 : -Math.PI / 6;
        }
        checkInteractivity();
    });

    /* --- Click / Tap Raycasting Object Operating --- */
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();

    canvas.addEventListener('pointerdown', (e) => {
        const startX = e.clientX;
        const startY = e.clientY;

        const onPointerUpRaycast = (upEvent) => {
            const dragDist = Math.hypot(upEvent.clientX - startX, upEvent.clientY - startY);
            if (dragDist < 10) {
                mouse.x = (upEvent.clientX / window.innerWidth) * 2 - 1;
                mouse.y = -(upEvent.clientY / window.innerHeight) * 2 + 1;
                raycaster.setFromCamera(mouse, camera);

                if (raycaster.intersectObjects(lampTargets).length > 0) {
                    isLampOn = !isLampOn;
                    targetLampIntensity = isLampOn ? 2.8 : 0;
                    ropePole.position.y -= 0.05;
                    bead.position.y -= 0.05;
                    setTimeout(() => {
                        ropePole.position.y += 0.05;
                        bead.position.y += 0.05;
                    }, 150);
                    checkInteractivity();
                } else if (raycaster.intersectObjects(winTargets).length > 0) {
                    isWindowOpen = !isWindowOpen;
                    targetWindowAngle = isWindowOpen ? Math.PI / 2.8 : 0;
                    checkInteractivity();
                } else if (raycaster.intersectObjects(switchTargets).length > 0) {
                    isCeilingLit = !isCeilingLit;
                    targetCeilingIntensity = isCeilingLit ? 1.6 : 0;
                    swLever.rotation.z = isCeilingLit ? Math.PI / 6 : -Math.PI / 6;
                    checkInteractivity();
                }
            }
            window.removeEventListener('pointerup', onPointerUpRaycast);
        };
        window.addEventListener('pointerup', onPointerUpRaycast);
    });

    /* --- Animation Loop --- */
    const clock = new THREE.Clock();

    function animate() {
        requestAnimationFrame(animate);
        const dt = clock.getDelta();
        const elapsedTime = clock.getElapsedTime();

        updateMovement(dt);
        checkInteractivity();

        yaw += (targetYaw - yaw) * 0.12;
        pitch += (targetPitch - pitch) * 0.12;
        camera.rotation.set(0, 0, 0);
        camera.rotation.y = yaw;
        camera.rotation.x = pitch;

        // Subtle Couple Breathing & Sweet Tilt Animation
        boyTorso.position.y = 0.35 + Math.sin(elapsedTime * 1.8) * 0.006;
        girlTorso.position.y = 0.33 + Math.sin(elapsedTime * 1.8 + 0.3) * 0.006;
        girlHeadGroup.rotation.z = -0.15 + Math.sin(elapsedTime * 1.2) * 0.02;

        // Lights & Windows Lerp
        currentLampIntensity += (targetLampIntensity - currentLampIntensity) * dt * 4;
        lampLight.intensity = currentLampIntensity;
        bulbMat.emissive.setHex(isLampOn ? 0xffb355 : 0x000000);
        bulbMat.emissiveIntensity = currentLampIntensity * 0.65;
        shadeMat.emissive = new THREE.Color(isLampOn ? 0x664422 : 0x000000);
        shadeMat.emissiveIntensity = currentLampIntensity * 0.25;

        currentCeilingIntensity += (targetCeilingIntensity - currentCeilingIntensity) * dt * 4;
        ceilingLight.intensity = currentCeilingIntensity;
        ceilBulbMat.emissive = new THREE.Color(isCeilingLit ? 0xffffff : 0x000000);
        ceilBulbMat.emissiveIntensity = currentCeilingIntensity * 0.7;

        ambientLight.color.lerpColors(defaultAmbientColor, litAmbientColor, currentCeilingIntensity / 1.6);

        currentWindowAngle += (targetWindowAngle - currentWindowAngle) * dt * 3.5;
        winPivotL.rotation.y = currentWindowAngle;
        winPivotR.rotation.y = -currentWindowAngle;

        // Rain animation
        const pos = rain.geometry.attributes.position.array;
        for (let i = 0; i < rainCount; i++) {
            pos[i * 3 + 1] -= rainVel[i];
            if (pos[i * 3 + 1] < 0) {
                pos[i * 3 + 1] = 10 + Math.random() * 2;
                pos[i * 3] = winCX + (Math.random() - 0.5) * 16;
            }
        }
        rain.geometry.attributes.position.needsUpdate = true;

        // Steam animation
        const sp = steam.geometry.attributes.position.array;
        for (let i = 0; i < steamCount; i++) {
            sp[i * 3 + 1] += steamVelY[i];
            steamLife[i] += dt * 0.8;
            sp[i * 3] += (Math.random() - 0.5) * 0.001;
            sp[i * 3 + 2] += (Math.random() - 0.5) * 0.001;

            if (steamLife[i] > 1 || sp[i * 3 + 1] > 1.1) {
                sp[i * 3] = -0.55 + (Math.random() - 0.5) * 0.06;
                sp[i * 3 + 1] = 0.75;
                sp[i * 3 + 2] = -3.0 + (Math.random() - 0.5) * 0.06;
                steamLife[i] = 0;
            }
        }
        steam.geometry.attributes.position.needsUpdate = true;

        renderer.render(scene, camera);
    }
    animate();

    function handleResize() {
        const width = window.innerWidth;
        const height = window.innerHeight;
        renderer.setSize(width, height);
        camera.aspect = width / height;
        camera.fov = camera.aspect < 1 ? 68 : 52;
        camera.updateProjectionMatrix();
    }

    window.addEventListener('resize', handleResize);
    handleResize();
});