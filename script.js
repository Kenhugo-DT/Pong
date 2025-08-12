document.addEventListener('DOMContentLoaded', () => {
    // --- DOM ELEMENTS ---
    const canvas = document.getElementById('game-canvas');
    const ctx = canvas.getContext('2d');

    const startScreen = document.getElementById('start-screen');
    const gameOverScreen = document.getElementById('game-over-screen');
    const hud = document.getElementById('hud');
    const countdownOverlay = document.getElementById('countdown');

    const difficultySelect = document.getElementById('difficulty');
    const gameModeSelect = document.getElementById('game-mode');

    const player1ScoreElem = document.getElementById('player1-score');
    const player2ScoreElem = document.getElementById('player2-score');
    const winnerText = document.getElementById('winner-text');
    const hudDifficulty = document.getElementById('hud-difficulty');
    const hudMode = document.getElementById('hud-mode');
    const countdownText = document.getElementById('countdown-text');

    // --- GAME CONSTANTS ---
    const LOGICAL_WIDTH = 800;
    const LOGICAL_HEIGHT = 600;
    const PADDLE_WIDTH = 15;
    const PADDLE_HEIGHT = 100;
    const BALL_RADIUS = 10;
    const PADDLE_SPEED = 350; // pixels per second
    const WINNING_SCORE = 10;
    const INITIAL_BALL_SPEED = 300;
    const MAX_BALL_SPEED = 800;
    const BALL_SPEED_INCREASE = 1.05; // 5% increase
    const AI_DEAD_ZONE = 5; // Pixels for AI paddle movement dead zone

    const DIFFICULTIES = {
        easy: { reactionDelay: 250, maxSpeed: 150, error: 40 },
        normal: { reactionDelay: 150, maxSpeed: 250, error: 25 },
        hard: { reactionDelay: 50, maxSpeed: 350, error: 10 }
    };

    // --- GAME STATE ---
    let state = {
        screen: 'start', // start, playing, countdown, gameover
        paused: false,
        mode: '1p', // 1p, 2p
        difficulty: 'normal',
        player1: { y: LOGICAL_HEIGHT / 2 - PADDLE_HEIGHT / 2, score: 0 },
        player2: { y: LOGICAL_HEIGHT / 2 - PADDLE_HEIGHT / 2, score: 0 },
        ball: {
            x: LOGICAL_WIDTH / 2,
            y: LOGICAL_HEIGHT / 2,
            vx: 0,
            vy: 0,
            speed: INITIAL_BALL_SPEED
        },
        keys: {},
        touch: {
            left: { y: null },
            right: { y: null }
        },
        ai: {
            targetY: LOGICAL_HEIGHT / 2,
            lastUpdate: 0
        },
        countdown: 3,
        lastTime: 0
    };

    // --- INPUT HANDLING ---
    function handleKeyDown(e) {
        state.keys[e.key.toLowerCase()] = true;
        // Prevent default browser action for game keys
        if (['w', 's', 'arrowup', 'arrowdown', ' '].includes(e.key.toLowerCase())) {
            e.preventDefault();
        }
    }

    function handleKeyUp(e) {
        state.keys[e.key.toLowerCase()] = false;
    }

    function handleTouchStart(e) {
        e.preventDefault();
        updateTouchPositions(e.touches);
    }

    function handleTouchMove(e) {
        e.preventDefault();
        updateTouchPositions(e.touches);
    }

    function handleTouchEnd(e) {
        e.preventDefault();
        // Clear touch positions when no fingers are on screen
        if (e.touches.length === 0) {
            state.touch.left.y = null;
            state.touch.right.y = null;
        } else {
            updateTouchPositions(e.touches);
        }
    }

    function updateTouchPositions(touches) {
        state.touch.left.y = null;
        state.touch.right.y = null;
        for (let i = 0; i < touches.length; i++) {
            const touch = touches[i];
            const rect = canvas.getBoundingClientRect();
            const touchX = touch.clientX - rect.left;
            const touchY = (touch.clientY - rect.top) / rect.height * LOGICAL_HEIGHT;

            if (touchX < rect.width / 2) {
                state.touch.left.y = touchY;
            } else {
                state.touch.right.y = touchY;
            }
        }
    }

    // --- RESIZE & SCALING ---
    function handleResize() {
        const { innerWidth, innerHeight } = window;
        const aspectRatio = LOGICAL_WIDTH / LOGICAL_HEIGHT;
        let newWidth, newHeight;

        if (innerWidth / innerHeight > aspectRatio) {
            newHeight = innerHeight;
            newWidth = newHeight * aspectRatio;
        } else {
            newWidth = innerWidth;
            newHeight = newWidth / aspectRatio;
        }

        canvas.style.width = `${newWidth}px`;
        canvas.style.height = `${newHeight}px`;
        canvas.width = LOGICAL_WIDTH;
        canvas.height = LOGICAL_HEIGHT;
        
        // Re-apply crisp rendering after resize
        ctx.imageSmoothingEnabled = false;

        render(); // Re-render on resize
    }

    // --- GAME LOGIC ---
    // --- HELPER FUNCTIONS ---
    function setOverlayVisibilityAndAria(overlayElement, isVisible, isModal = false) {
        overlayElement.style.display = isVisible ? (overlayElement.id === 'countdown' ? 'flex' : 'flex') : 'none';
        if (isModal) {
            overlayElement.setAttribute('role', 'dialog');
            overlayElement.setAttribute('aria-modal', isVisible ? 'true' : 'false');
        } else {
            overlayElement.removeAttribute('role');
            overlayElement.removeAttribute('aria-modal');
        }
    }

    function resetBall(direction) {
        state.ball.x = LOGICAL_WIDTH / 2;
        state.ball.y = LOGICAL_HEIGHT / 2;
        state.ball.speed = INITIAL_BALL_SPEED;
        
        // Give ball a random vertical angle
        let angle = (Math.random() * Math.PI / 2) - (Math.PI / 4); // -45 to 45 degrees
        state.ball.vx = state.ball.speed * Math.cos(angle) * direction;
        state.ball.vy = state.ball.speed * Math.sin(angle);
    }

    function resetGame() {
        state.player1.score = 0;
        state.player2.score = 0;
        state.player1.y = LOGICAL_HEIGHT / 2 - PADDLE_HEIGHT / 2;
        state.player2.y = LOGICAL_HEIGHT / 2 - PADDLE_HEIGHT / 2;
        updateScoreboard();
        resetBall(Math.random() > 0.5 ? 1 : -1);
    }

    function startCountdown(callback) {
        state.screen = 'countdown';
        state.countdown = 3;
        setOverlayVisibilityAndAria(countdownOverlay, true, true);
        countdownText.textContent = state.countdown;

        const timer = setInterval(() => {
            state.countdown--;
            countdownText.textContent = state.countdown;
            if (state.countdown <= 0) {
                clearInterval(timer);
                setOverlayVisibilityAndAria(countdownOverlay, false, true);
                if (callback) callback();
            }
        }, 1000);
    }

    function startGame() {
        state.mode = gameModeSelect.value;
        state.difficulty = difficultySelect.value;
        resetGame();

        setOverlayVisibilityAndAria(startScreen, false, true); // Hide start screen, it's a modal
        setOverlayVisibilityAndAria(gameOverScreen, false, true); // Ensure game over is hidden
        hud.style.display = 'block'; // HUD is not a modal overlay

        hudDifficulty.textContent = state.difficulty.charAt(0).toUpperCase() + state.difficulty.slice(1);
        hudMode.textContent = state.mode === '1p' ? '1P vs AI' : '2 Players';

        startCountdown(() => {
            state.screen = 'playing';
        });
    }

    function updatePaddles(dt) {
        // Player 1 (Left)
        if (state.touch.left.y !== null) {
            state.player1.y = state.touch.left.y - PADDLE_HEIGHT / 2;
        } else {
            if (state.keys['w']) state.player1.y -= PADDLE_SPEED * dt;
            if (state.keys['s']) state.player1.y += PADDLE_SPEED * dt;
        }
        state.player1.y = Math.max(0, Math.min(LOGICAL_HEIGHT - PADDLE_HEIGHT, state.player1.y));

        // Player 2 (Right)
        if (state.mode === '2p') {
            if (state.touch.right.y !== null) {
                state.player2.y = state.touch.right.y - PADDLE_HEIGHT / 2;
            } else {
                if (state.keys['arrowup']) state.player2.y -= PADDLE_SPEED * dt;
                if (state.keys['arrowdown']) state.player2.y += PADDLE_SPEED * dt;
            }
            state.player2.y = Math.max(0, Math.min(LOGICAL_HEIGHT - PADDLE_HEIGHT, state.player2.y));
        } else {
            updateAI(dt);
        }
    }

    function updateAI(dt) {
        const { reactionDelay, maxSpeed, error } = DIFFICULTIES[state.difficulty];
        const now = performance.now();

        // AI reaction delay
        if (now - state.ai.lastUpdate > reactionDelay) {
            state.ai.lastUpdate = now;
            // Predict where the ball will be, only if it's coming towards the AI
            if (state.ball.vx > 0) {
                const timeToIntercept = (LOGICAL_WIDTH - PADDLE_WIDTH - state.ball.x) / state.ball.vx;
                const predictedY = state.ball.y + state.ball.vy * timeToIntercept;
                state.ai.targetY = predictedY + (Math.random() * 2 - 1) * error;
            } else {
                // If ball is moving away, move towards center
                state.ai.targetY = LOGICAL_HEIGHT / 2;
            }
        }

        // Move paddle towards target
        const paddleCenter = state.player2.y + PADDLE_HEIGHT / 2;
        const dy = state.ai.targetY - paddleCenter;
        
        if (Math.abs(dy) > AI_DEAD_ZONE) { // A small dead zone
            const direction = Math.sign(dy);
            state.player2.y += direction * maxSpeed * dt;
        }
        state.player2.y = Math.max(0, Math.min(LOGICAL_HEIGHT - PADDLE_HEIGHT, state.player2.y));
    }

    function updateBall(dt) {
        state.ball.x += state.ball.vx * dt;
        state.ball.y += state.ball.vy * dt;

        // Wall collision (top/bottom)
        if (state.ball.y - BALL_RADIUS < 0 || state.ball.y + BALL_RADIUS > LOGICAL_HEIGHT) {
            state.ball.vy *= -1;
            state.ball.y = Math.max(BALL_RADIUS, Math.min(LOGICAL_HEIGHT - BALL_RADIUS, state.ball.y));
        }

        // Paddle collision
        const paddle1 = { x: PADDLE_WIDTH, y: state.player1.y, width: PADDLE_WIDTH, height: PADDLE_HEIGHT };
        const paddle2 = { x: LOGICAL_WIDTH - PADDLE_WIDTH * 2, y: state.player2.y, width: PADDLE_WIDTH, height: PADDLE_HEIGHT };

        // Left paddle
        if (state.ball.vx < 0 &&
            state.ball.x - BALL_RADIUS < paddle1.x + paddle1.width &&
            state.ball.x + BALL_RADIUS > paddle1.x &&
            state.ball.y > paddle1.y &&
            state.ball.y < paddle1.y + paddle1.height) {
            
            handlePaddleCollision(state.player1);
        }

        // Right paddle
        if (state.ball.vx > 0 &&
            state.ball.x + BALL_RADIUS > paddle2.x &&
            state.ball.x - BALL_RADIUS < paddle2.x + paddle2.width &&
            state.ball.y > paddle2.y &&
            state.ball.y < paddle2.y + paddle2.height) {
            
            handlePaddleCollision(state.player2);
        }

        // Score detection
        if (state.ball.x - BALL_RADIUS < 0) {
            scorePoint(2);
        } else if (state.ball.x + BALL_RADIUS > LOGICAL_WIDTH) {
            scorePoint(1);
        }
    }
    
    function handlePaddleCollision(paddle) {
        const intersectY = (paddle.y + PADDLE_HEIGHT / 2) - state.ball.y;
        const normalizedIntersectY = intersectY / (PADDLE_HEIGHT / 2);
        const bounceAngle = normalizedIntersectY * (Math.PI / 4); // Max 45 degrees

        state.ball.vx = state.ball.speed * Math.cos(bounceAngle) * (state.ball.vx > 0 ? -1 : 1);
        state.ball.vy = state.ball.speed * -Math.sin(bounceAngle);

        // Increase speed
        state.ball.speed = Math.min(MAX_BALL_SPEED, state.ball.speed * BALL_SPEED_INCREASE);
    }

    function scorePoint(player) {
        if (player === 1) state.player1.score++;
        else state.player2.score++;
        
        updateScoreboard();

        if (state.player1.score >= WINNING_SCORE || state.player2.score >= WINNING_SCORE) {
            state.screen = 'gameover';
            winnerText.textContent = `Player ${state.player1.score >= WINNING_SCORE ? 1 : 2} Wins!`;
            setOverlayVisibilityAndAria(gameOverScreen, true, true);
            hud.style.display = 'none';
        } else {
            resetBall(player === 1 ? 1 : -1);
            startCountdown(() => {
                state.screen = 'playing';
            });
        }
    }

    function updateScoreboard() {
        player1ScoreElem.textContent = state.player1.score;
        player2ScoreElem.textContent = state.player2.score;
    }

    // --- UPDATE & RENDER ---
    function update(dt) {
        if (state.paused) return;

        switch (state.screen) {
            case 'start':
                if (state.keys[' ']) {
                    startGame();
                }
                break;
            case 'playing':
                updatePaddles(dt);
                updateBall(dt);
                break;
            case 'countdown':
                countdownText.textContent = state.countdown;
                break;
            case 'gameover':
                if (state.keys['r']) {
                    state.screen = 'start';
                    setOverlayVisibilityAndAria(startScreen, true, true);
                    setOverlayVisibilityAndAria(gameOverScreen, false, true);
                }
                break;
        }
    }

    function render() {
        // Clear canvas
        ctx.fillStyle = '#222';
        ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

        if (state.screen === 'start' || state.screen === 'gameover') {
            // Overlays handle rendering for these states
            return;
        }

        // Draw center line
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 4;
        ctx.setLineDash([10, 10]);
        ctx.beginPath();
        ctx.moveTo(LOGICAL_WIDTH / 2, 0);
        ctx.lineTo(LOGICAL_WIDTH / 2, LOGICAL_HEIGHT);
        ctx.stroke();
        ctx.setLineDash([]);

        // Draw paddles
        ctx.fillStyle = '#fff';
        ctx.fillRect(PADDLE_WIDTH, state.player1.y, PADDLE_WIDTH, PADDLE_HEIGHT);
        ctx.fillRect(LOGICAL_WIDTH - PADDLE_WIDTH * 2, state.player2.y, PADDLE_WIDTH, PADDLE_HEIGHT);

        // Draw ball
        ctx.fillStyle = '#f00';
        ctx.beginPath();
        ctx.arc(state.ball.x, state.ball.y, BALL_RADIUS, 0, Math.PI * 2);
        ctx.fill();
    }

    // --- GAME LOOP ---
    function gameLoop(currentTime) {
        const dt = (currentTime - state.lastTime) / 1000;
        state.lastTime = currentTime;

        update(dt);
        render();

        requestAnimationFrame(gameLoop);
    }

    // --- INITIALIZATION ---
    function init() {
        window.addEventListener('resize', handleResize);
        window.addEventListener('keydown', handleKeyDown);
        window.addEventListener('keyup', handleKeyUp);
        window.addEventListener('blur', () => state.paused = true);
        window.addEventListener('focus', () => { state.paused = false; state.lastTime = performance.now(); });

        canvas.addEventListener('touchstart', handleTouchStart, { passive: false });
        canvas.addEventListener('touchmove', handleTouchMove, { passive: false });
        canvas.addEventListener('touchend', handleTouchEnd, { passive: false });

        handleResize();
        state.lastTime = performance.now();
        requestAnimationFrame(gameLoop);
    }

    init();
});
