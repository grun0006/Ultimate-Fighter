<script>
    import { onMount } from "svelte";
    import { writable } from "svelte/store";
    import { socket, connectSocket } from "../socket";

    const players = writable({});

    let canvas;
    let ctx;

    let playerId;
    let x = 840;
    let y = 200;
    let vx = 0
    let vy = 0;
    let onGround = false;

    const gravity = 0.5;
    const speed = 5;
    const jump = -12;
    const width = 50;
    const height = 70;

    let facing = "right";

    let screenWidth = 0;
    let screenHeight = 0;

    const platforms = [
        { x: 450, y: 550, w: 800, h: 20 },
        { x: 725, y: 400, w: 250, h: 20 }
    ];

    let keys = {};
    
    let attacking = false;
    const attackRange = 20;

    let lastAttack = 0;
    const attackCooldown = 200;

    let debugHitbox = null;

    onMount(() => {
        ctx = canvas.getContext('2d');

        canvas.focus();

        connectSocket();

        screenWidth = window.innerWidth;
        screenHeight = window.innerHeight;

        const playerImages = {
            1: new Image()
        }

        playerImages[1].src = "/Nya.webp";

        socket.on('connect', () => {
            playerId = socket.id;

            players.update(all => ({ ...all, [playerId]: { x, y } }));

            socket.emit('newPlayer', { id: playerId, player: { x, y } });
        });

        socket.on('currentPlayers', (allPlayers) => {
            players.set(allPlayers);
        });

        socket.on('newPlayer', ({ id, player }) => players.update(all => ({ ...all, [id]: player })));

        socket.on('playerMoved', ({id, x, y, facing}) => {
            if (id === playerId) {
                return;
            }

            players.update(all => ({ ...all, [id]: { ...all[id], x, y, facing } }));
        });

        socket.on('playerDisconnected', (id) => players.update(all => { delete all[id]; return { ...all }; }));

        socket.on('playerDamaged', ({ id, hp }) => {
            players.update(all => {
                if (all[id]) {
                    all[id].hp = hp;
                }

                return { ...all };
            });
        });

        socket.on('playerRespawn', ({ id, player }) => {
            players.update(all => ({ ...all, [id]: player }));

            if (id === playerId) {
                x = player.x,
                y = player.y,
                vx = 0,
                vy = 0
            }
        });

        const game = () => {
            if (keys['a']) {
                vx = -speed;
                facing = "left";
            }

            else if (keys['d']) {
                vx = speed;
                facing = "right";
            }

            else {
                vx = 0;
            }

            if (keys[" "] && onGround) {
                vy = jump;
                onGround = false;
            }

            if (attacking && Date.now() - lastAttack > attackCooldown) {
                lastAttack = Date.now()

                socket.emit('attack', { x, y, facing });
            }

            vy += gravity;
            x += vx;
            y += vy;

            console.log(x, y);

            onGround = false;

            for (let platform of platforms) {
                if (x + width > platform.x && x < platform.x + platform.w && y + height > platform.y && y + height < platform.y + platform.h) {
                    y = platform.y - height;
                    vy = 0;
                    onGround = true;
                }
            }

            players.update(all => ({ ...all, [playerId]: { ...all[playerId], x, y, facing } }));

            socket.emit('playerMove', { x, y, facing });

            requestAnimationFrame(game);
        };

        game();

        const draw = () => {
            if (!ctx || !canvas) {
                requestAnimationFrame(draw);

                return;
            }

            ctx.clearRect(0, 0, canvas.width, canvas.height);

            ctx.fillStyle = 'brown';

            for (let platform of platforms) {
                ctx.fillRect(platform.x, platform.y, platform.w, platform.h);
            }

            $players && Object.values($players).forEach((player) => {
                const image = playerImages[player.image || 1];

                if (!image || !image.complete) {
                    return;
                }

                ctx.save();

                if (player.facing === "left") {
                    ctx.scale(-1, 1);
                    ctx.drawImage(image, -player.x - width, player.y, width, height);
                } else {
                    ctx.drawImage(image, player.x, player.y, width, height);
                }

                ctx.restore();

                const barWidth = 50;
                const barHeight = 4;
                const hpRatio = player.hp / player.maxHp;

                ctx.fillStyle = "red";
                ctx.fillRect(player.x, player.y - 8, barWidth, barHeight);

                ctx.fillStyle = "lime";
                ctx.fillRect(player.x, player.y - 8, barWidth * hpRatio, barHeight);
            });

            if (debugHitbox) {
                ctx.fillStyle = "rgba(0, 255, 0, 0.4)";
                ctx.fillRect(debugHitbox.x, debugHitbox.y, debugHitbox.w, debugHitbox.h);

                setTimeout(() => {
                    debugHitbox = null;
                }, 100);
            }

            requestAnimationFrame(draw);
        };

        draw();

        return () => {
            socket.disconnect();
        };
    });

    function handleKeyDown(e) {
        keys[e.key] = true;

        if (e.key == "q") {
            attacking = true;
        }
    }

    function handleKeyUp(e) {
        keys[e.key] = false;

        if (e.key == "q") {
            attacking = false;
        }
    }

    function getAttackHitBox() {
        return {
            x: facing === "right" ? x + width : x - attackRange,
            y: y,
            w: attackRange,
            h: height
        }
    }
</script>

<canvas style="position: absolute; left: 0px; top: 0px;" width={screenWidth} height={screenHeight} on:keydown={handleKeyDown} on:keyup={handleKeyUp} tabindex="0" bind:this={canvas}></canvas>