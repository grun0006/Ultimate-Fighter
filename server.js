import express from "express";
import http from "http";
import { Server } from "socket.io";

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

let players = {}

io.on('connection', (socket) => {
    console.log("New player: ", socket.id);

    console.log(Object.keys(players).length);

    players[socket.id] = { x: 50, y: 300, facing: "left", image: 1, hp: 100, maxHp: 100 };

    socket.emit('currentPlayers', players);
    socket.broadcast.emit('newPlayer', { id: socket.id, player: players[socket.id] });

    socket.on('playerMove', (position) => {
        if (players[socket.id]) {
            players[socket.id].x = position.x;
            players[socket.id].y = position.y;
            players[socket.id].facing = position.facing;

            socket.broadcast.emit('playerMoved', { id: socket.id, x: position.x, y: position.y, facing: position.facing });
        }
    });

    socket.on('attack', ({ x, y, facing }) => {
        const attackRange = 100;
        const width = 20;
        const height = 20;
        const damage = 10;

        const attackHitbox = {
            x: facing === "right" ? x + width : x - attackRange,
            y: y,
            w: attackRange,
            h: height
        };

        for (const id in players) {
            if (id === socket.id) {
                continue;
            }

            const player = players[id];

            if (attackHitbox.x < player.x + width && attackHitbox.x + attackHitbox.w > player.x && attackHitbox.y < player.y + height && attackHitbox.y + attackHitbox.h > player.y) {
                player.hp -= damage;

                if (player.hp <= 0) {
                    player.hp = player.maxHp;
                    player.x = 840;
                    player.y = 200;

                    io.emit('playerRespawn', { id, player: player });
                } else {
                    io.emit('playerDamaged', { id, hp: player.hp, kX: facing === "right" ? 8 : -8, kY: -7 });
                }
            }
        }
    });

    socket.on('playerRespawn', ({ id }) => {
        if (players[id]) {
            players[id].x = 840;
            players[id].y = 200;
            players[id].hp = players[id].maxHp;
        }

        io.emit('playerRespawn', { id, player: players[id] });
    });

    socket.on('disconnect', () => {
        console.log("Player left: ", socket.id);

        delete players[socket.id];

        socket.broadcast.emit('playerDisconnected', socket.id);
    });
});

function getRamdomColor() {
    return "#" + Math.floor(Math.random() * 16777215).toString(16);
}

server.listen(3000, () => console.log("Server runs on http://localhost:3000"));