/* JessStrategy - script.js
   - Estado persistente (localStorage)
   - Menu arrastável com posição salva
   - Toggles com UI atualizada
   - Canvas ESP com loop ativado/desativado automaticamente
   - API global: window.JessStrategy
*/
(() => {
    const STATE_KEY = 'jessstrategy_state_v1';
    const MENU_POS_KEY = 'jessstrategy_menu_pos_v1';
    const defaultState = {
        aimAssistEnabled: false,
        ainkillEnabled: false,
        teleportEnabled: false,
        medRunEnabled: false,
        espEnabled: false,
        boxEspEnabled: false,
        speedValue: 50
    };

    // Carrega estado
    function loadState() {
        try {
            const raw = localStorage.getItem(STATE_KEY);
            return raw ? JSON.parse(raw) : {};
        } catch (e) {
            console.warn('Erro lendo state do localStorage', e);
            return {};
        }
    }
    function saveState(state) {
        try {
            localStorage.setItem(STATE_KEY, JSON.stringify(state));
        } catch (e) {
            console.warn('Erro salvando state', e);
        }
    }

    // Carrega/salva posição do menu
    function loadMenuPos() {
        try {
            const raw = localStorage.getItem(MENU_POS_KEY);
            return raw ? JSON.parse(raw) : null;
        } catch (e) {
            return null;
        }
    }
    function saveMenuPos(pos) {
        try {
            localStorage.setItem(MENU_POS_KEY, JSON.stringify(pos));
        } catch (e) {}
    }

    // Estado em memória
    const state = Object.assign({}, defaultState, loadState());

    // Elementos
    const canvas = document.getElementById('espCanvas');
    const ctx = canvas.getContext('2d');
    const speedSlider = document.getElementById('speedSlider');
    const speedValueEl = document.getElementById('speedValue');
    const menuEl = document.getElementById('modMenu');

    // Inicializa UI
    function setToggleUI(id, enabled, onColor) {
        const el = document.getElementById(id);
        if (!el) return;
        el.classList.remove('on','off');
        el.classList.add(enabled ? 'on' : 'off');
        el.style.background = enabled ? (onColor || '') : '#333333';
        const span = el.querySelector('span');
        if (span) span.textContent = enabled ? 'ON' : 'OFF';
    }

    setToggleUI('aimToggle', state.aimAssistEnabled);
    setToggleUI('ainkillToggle', state.ainkillEnabled, '#8b0000');
    setToggleUI('teleportToggle', state.teleportEnabled, '#004aad');
    setToggleUI('medRunToggle', state.medRunEnabled, '#1f8f3a');
    setToggleUI('espToggle', state.espEnabled, '#00aaff');
    setToggleUI('boxEspToggle', state.boxEspEnabled, '#ff8c00');

    speedSlider.value = state.speedValue;
    speedValueEl.textContent = state.speedValue;
    let speedMultiplier = Number(state.speedValue) / 50;

    speedSlider.addEventListener('input', () => {
        const v = Number(speedSlider.value);
        speedValueEl.textContent = v;
        speedMultiplier = v / 50;
        state.speedValue = v;
        saveState(state);
    });

    // Setup toggles
    function setupToggle(id, stateKey, onColor) {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('click', () => {
            state[stateKey] = !state[stateKey];
            setToggleUI(id, state[stateKey], onColor);
            saveState(state);
            updateRenderingState();
        });
    }

    setupToggle('aimToggle', 'aimAssistEnabled');
    setupToggle('ainkillToggle', 'ainkillEnabled', '#8b0000');
    setupToggle('teleportToggle', 'teleportEnabled', '#004aad');
    setupToggle('medRunToggle', 'medRunEnabled', '#1f8f3a');
    setupToggle('espToggle', 'espEnabled', '#00aaff');
    setupToggle('boxEspToggle', 'boxEspEnabled', '#ff8c00');

    // Canvas resize
    function resizeCanvas(){
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
    }
    window.addEventListener('resize', resizeCanvas);
    resizeCanvas();

    // Helpers seguros
    function getDistance(a,b){
        if (!a || !b) return Infinity;
        return Math.sqrt(
            (a.x - b.x)**2 + (a.y - b.y)**2 + (a.z - b.z)**2
        );
    }

    function normalize(v){
        if (!v) return {x:0,y:0,z:0};
        const vx = v.x || 0, vy = v.y || 0, vz = v.z || 0;
        const len = Math.sqrt(vx*vx + vy*vy + vz*vz);
        if (!len || !isFinite(len)) return {x:0,y:0,z:0};
        return {x: vx/len, y: vy/len, z: vz/len};
    }

    // Projeção ortográfica simples (ajuste para sua engine)
    function worldToScreen(pos, camera) {
        if (!pos) return {x:-9999,y:-9999,onScreen:false};
        const scale = (camera && camera.scale) ? camera.scale : 1;
        const camX = (camera && camera.x) ? camera.x : 0;
        const camY = (camera && camera.y) ? camera.y : 0;
        const x = (pos.x - camX) * scale + canvas.width / 2;
        const y = -(pos.y - camY) * scale + canvas.height / 2;
        const onScreen = x >= -200 && x <= canvas.width + 200 && y >= -200 && y <= canvas.height + 200;
        return { x, y, onScreen };
    }

    // Desenhos
    function drawESPLine(enemy, camera){
        if (!enemy || !enemy.position) return;
        const screenPos = worldToScreen(enemy.position, camera);
        if (!screenPos.onScreen) return;
        ctx.strokeStyle = "#00aaff";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(canvas.width / 2, canvas.height); // centro-inferior (jogador)
        ctx.lineTo(screenPos.x, screenPos.y);
        ctx.stroke();
    }

    function drawBoxESP(enemy, camera){
        if (!enemy) return;
        const headPos = (enemy.bones && enemy.bones.head) ? enemy.bones.head : enemy.position;
        const feetPos = (enemy.bones && enemy.bones.feet) ? enemy.bones.feet : { x: enemy.position.x, y: enemy.position.y - 1, z: enemy.position.z };
        const head = worldToScreen(headPos, camera);
        const feet = worldToScreen(feetPos, camera);
        if (!head.onScreen && !feet.onScreen) return;
        const height = Math.max(10, Math.abs(feet.y - head.y));
        const width = height / 2;
        const x = head.x - width / 2;
        const y = head.y;
        ctx.strokeStyle = "#00ffff";
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, width, height);
    }

    // Loop e controle de render
    let rafId = null;
    let lastFrameTime = 0;
    const fpsLimit = 60; // 0 para ilimitado
    function shouldRender() {
        return state.espEnabled || state.boxEspEnabled;
    }

    function gameLoop(player, enemies, camera, now) {
        if (fpsLimit > 0) {
            const msPerFrame = 1000 / fpsLimit;
            if (now - lastFrameTime < msPerFrame) {
                rafId = requestAnimationFrame((t) => gameLoop(player,enemies,camera,t));
                return;
            }
            lastFrameTime = now;
        }

        ctx.clearRect(0,0,canvas.width,canvas.height);
        if (state.espEnabled && Array.isArray(enemies)) {
            enemies.forEach(e => drawESPLine(e, camera));
        }
        if (state.boxEspEnabled && Array.isArray(enemies)) {
            enemies.forEach(e => drawBoxESP(e, camera));
        }

        rafId = requestAnimationFrame((t) => gameLoop(player,enemies,camera,t));
    }

    function startLoopIfNeeded(player,enemies,camera){
        if (shouldRender() && !rafId) {
            lastFrameTime = performance.now();
            rafId = requestAnimationFrame((t) => gameLoop(player,enemies,camera,t));
        }
    }

    function stopLoopIfNeeded(){
        if (!shouldRender() && rafId) {
            cancelAnimationFrame(rafId);
            rafId = null;
            ctx.clearRect(0,0,canvas.width,canvas.height);
        }
    }

    function updateRenderingState() {
        // Se você mantiver referências internas, inicie/parar com elas
        // Se usar a API global, chame startLoopIfNeeded com os objetos atuais
        stopLoopIfNeeded();
        // Se preferir start automático quando existirem referências:
        if (window.JessStrategy && window.JessStrategy._enemies) {
            startLoopIfNeeded(window.JessStrategy._player, window.JessStrategy._enemies, window.JessStrategy._camera);
        }
    }

    // Menu arrastável com persistência de posição
    (function makeDraggable(){
        if (!menuEl) return;
        let dragging = false, offsetX = 0, offsetY = 0;
        const saved = loadMenuPos();
        if (saved && typeof saved.left === 'number' && typeof saved.top === 'number') {
            menuEl.style.left = saved.left + 'px';
            menuEl.style.top = saved.top + 'px';
        } else {
            menuEl.style.left = menuEl.style.left || '20px';
            menuEl.style.top = menuEl.style.top || '20px';
        }

        menuEl.addEventListener('pointerdown', (e) => {
            dragging = true;
            offsetX = e.clientX - menuEl.offsetLeft;
            offsetY = e.clientY - menuEl.offsetTop;
            menuEl.setPointerCapture(e.pointerId);
        });

        window.addEventListener('pointermove', (e) => {
            if (!dragging) return;
            let left = e.clientX - offsetX;
            let top = e.clientY - offsetY;
            // Mantém dentro da viewport (alguma folga)
            left = Math.max(0, Math.min(left, window.innerWidth - menuEl.offsetWidth));
            top = Math.max(0, Math.min(top, window.innerHeight - menuEl.offsetHeight));
            menuEl.style.left = left + 'px';
            menuEl.style.top = top + 'px';
        });

        window.addEventListener('pointerup', (e) => {
            if (!dragging) return;
            dragging = false;
            try { menuEl.releasePointerCapture(e.pointerId); } catch {}
            saveMenuPos({ left: menuEl.offsetLeft, top: menuEl.offsetTop });
        }, { passive: true });
    })();

    // API pública para integrar com o jogo
    window.JessStrategy = {
        state,
        saveState: () => saveState(state),
        startLoopIfNeeded,
        stopLoopIfNeeded,
        setPlayerAndWorld: function(player, enemies, camera) {
            this._player = player;
            this._enemies = enemies;
            this._camera = camera;
            startLoopIfNeeded(player, enemies, camera);
        },
        updateWorld: function(player, enemies, camera) {
            this._player = player;
            this._enemies = enemies;
            this._camera = camera;
        },
        // Utilitários
        getDistance,
        normalize,
        worldToScreen,
        _internal: {
            canvas, ctx
        }
    };

    // Observação: chame window.JessStrategy.setPlayerAndWorld(player, enemies, camera)
    // a partir do seu código do jogo para ativar o render (onde enemies é um array).
    // Exemplo (externo, não incluído aqui):
    // window.JessStrategy.setPlayerAndWorld(myPlayer, enemyArray, myCamera);

    // Inicialização final: atualiza loop conforme estado salvo
    updateRenderingState();
})();