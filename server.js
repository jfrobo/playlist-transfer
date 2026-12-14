// Das Backend

import "dotenv/config"; // liest .env ein und stellt die Werte unter process.env bereit.
import express from "express";
import cookieParser from "cookie-parser";
import { fetchYoutubePlaylist } from "./utils/youtube.js";
import { jobs, createJob, runPreviewJob } from "./utils/previewJob.js";
import { randomUUID } from "node:crypto";
import { exchangeCodeForToken } from "./utils/spotifyAuth.js";
import { createSession, getSession } from "./utils/sessions.js";

const app = express();
const PORT = process.env.PORT || 3000;
// process.env.Port brauche ich später für Render, gibt den Port selber vor. Lokal nehme ich 3000.

app.use(cookieParser());    // füllt req.cookies
// Gebe alles in /public dem browser
app.use(express.static("public"));


// Erste API route: lässt uns checken dass der server ok ist
app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
});


// Fetch all tracks of a YouTube (Music) playlist - go through all pages if exists where each page is 50 long
app.get("/api/youtube/playlist/:id", async (req, res) => {
    const url = new URL("https://www.googleapis.com/youtube/v3/playlistItems");
    // :id im Pfad ist ein Platzhalter. Was dort in der URL steht, landet in req.params.id

    try {
        const tracks = await fetchYoutubePlaylist(req.params.id);
        res.json({ count: tracks.length, tracks });
    } catch (error) {
        res.status(502).json({ error: error.message });
        // 502 Bad Gateway: "Mein Server in Ordnung, aber der Dienst, 
        // bei dem ich nachgefragt habe, hat nicht richtig geantwortet."
    }
});


// Job starten
app.post("/api/preview/:playlistId", (req, res) => {
    const job = createJob();
    runPreviewJob(job, req.params.playlistId);
    res.status(202).json({ jobId: job.id });
});


// Stand abfragen: sucht den Job und schickt seinen Zustand zurück
app.get("/api/jobs/:id", (req, res) => {
    const job = jobs.get(req.params.id);
    if (!job)
        return res.status(404).json({ error: "Job nicht gefunden" });
    const { results, ...progress } = job;   // progess = job ohne "results"
    res.json(job.status === "running" ? progress : job);
})


// Merkt sich die state-Werte der gestarteten Logins. Beim Rückweg von Spotify
// wird geprüft, ob der state hier vorkommt (Schutz vor untergeschobenen Aufrufen)
const pendingStates = new Set();
app.get("/auth/spotify/login", (req, res) => {
    const state = randomUUID(); // pro Login ein neuer Zufallswert
    pendingStates.add(state);

    const url = new URL("https://accounts.spotify.com/authorize");
    url.searchParams.set("response_type", "code");  // wir bekommen erst ein Code, den wir danach gegen ein Token tauschen
    url.searchParams.set("client_id", process.env.SPOTIFY_CLIENT_ID);
    url.searchParams.set("redirect_uri", process.env.SPOTIFY_REDIRECT_URI);
    url.searchParams.set("scope", "playlist-modify-private playlist-modify-public"); // Liste der Rechte, die ich anfrage
    url.searchParams.set("state", state);

    res.redirect(url.toString()); // schickt den browser an die Spotify Seite
})


app.get("/auth/spotify/callback", async (req, res) => {
    const { code, state, error } = req.query; // liest ?code=...&state=...&error=... von der URL

    // User lehnte zugriff ab:
    if (error) {
        return res.status(400).send(`Login abgebrochen: ${error}`); 
    }
    
    // unbekannter state Wert von Spotify zurückgegeben
    if (!pendingStates.has(state)) {
        return res.status(400).send('Unbekannten state-Wert von Spotify zurückbekommen');
    }
    
    try {
        const tokens = await exchangeCodeForToken(code);
        //console.log("Login ok, Token-Länge: ", tokens.access_token.length);
        //res.send("Loging erfolgreich. Du kannst dieses Fenster schließen.")
        const sessionId = createSession(tokens);
        res.cookie("sid", sessionId, {
            httpOnly: true,                     // Spripte auf der Seite können das Cookie nicht lesen
            sameSite: "lax",                    // Cookie wird bei Anfragen von fremden Seiten nicht mitgeschickt
            secure: process.env.NODE_ENV === "production",  // nur über HTTPS (auf Render), lokal aus
            maxAge: 60 * 60 * 1000,             // Lebensdauer in Millisekunden (hier 1h)
        } );
    } catch (err) {
        res.status(502).send(`Token-Austausch fehlgeschlagen: ${err.message}`);
    }


    pendingStates.delete(state); // jeder state-Wert wird nur einmal benutzt
})

app.get("/api/session", (req, res) => {
    const session = getSession(req.cookies.sid);
    if(session) {
        return { loggedIn: true};
    } else {
        return { loggedIn: false};
    }
})


app.listen(PORT, () => {
    console.log(`Server löuft auf http://127.0.0.1:${PORT}`);
});