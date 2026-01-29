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

    let attackState = "idle";
    let attackTimer = 0;
    let hitstop = 0;

    const jab = {
        startup: 4,
        active: 3,
        endlag: 10,
        damage: 100,
        knockback: 5
    };

    let hasHit = false;

    let hitstun = 0;
    let knockbackX = 0;
    let knockbackY = 0;

    let hitIndicators = {};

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

        socket.on('playerDamaged', ({ id, hp, kX, kY }) => {
            players.update(all => {
                if (all[id]) {
                    all[id].hp = hp;
                }

                return { ...all };
            });

            if (id === playerId) {
                hitstun = 15;
                knockbackX = kX;
                knockbackY = kY;
            }

            hitIndicators[id] = 5;

            hitstop = 4;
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
            if (hitstop > 0) {
                hitstop--;

                requestAnimationFrame(game);

                return;
            }

            if (attackState !== "idle") {
                attackTimer--;

                if (attackState === "startup" && attackTimer <= 0) {
                    attackState = "active";
                    attackTimer = jab.active;

                    if (!hasHit) {
                        socket.emit("attack", { x, y, facing });

                        hasHit = true;
                    }
                } else if (attackState === "active" && attackTimer <= 0) {
                    attackState = "endlag";
                    attackTimer = jab.endlag;
                } else if (attackState === "endlag" && attackTimer <= 0) {
                    attackState = "idle";
                }
            }

            const canMove = attackState === "idle" && hitstun <= 0;

            if (canMove) {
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
            } else if (hitstun > 0) {
                vx = knockbackX;
                vy = knockbackY;
                knockbackY *= 0.9;
                knockbackY += gravity;
                hitstun--;
            }

            if (keys[" "] && onGround) {
                vy = jump;
                onGround = false;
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

            if (y > screenHeight || x + width < 0 || x > screenWidth) {
                socket.emit("playerRespawn", { id: playerId });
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

            $players && Object.entries($players).forEach(([id, player]) => {
                const image = playerImages[player.image || 1];

                if (!image || !image.complete) {
                    return;
                }

                ctx.save();

                if (hitIndicators[id] > 0) {
                    ctx.globalAlpha = 0.5;
                    ctx.fillStyle = "white";
                    ctx.fillRect(player.x, player.y, width, height);

                    hitIndicators[id]--;
                }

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

        if (e.key === "q" && attackState === "idle") {
            attackState = "startup";
            attackTimer = jab.startup;
            vx = 0;
            hasHit = false;
        }
    }

    function handleKeyUp(e) {
        keys[e.key] = false;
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