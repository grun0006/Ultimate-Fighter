import { io } from "socket.io-client";

export const socket = io("https://ultimate-fighter-backend.onrender.com", { autoConnect: false });

export function connectSocket() {
    if (!socket.connected) {
        socket.connect();
    }
}