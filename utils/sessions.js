import { randomUUID } from "node:crypto";

// Alle sessions existieren in memory (sind weg nach server restart)
const sessions = new Map();

export function createSession(tokens) {
    const id = randomUUID();
    // rechts steht der Wert aus der Spotify-Antwort (tokens)
    sessions.set(id, { 
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
        expiresAt: Date.now() + tokens.expires_in * 1000,
    });
    return id;
}

export function getSession(id) {
    // nutze Map.get() 
    return sessions.get(id);
}