export async function exchangeCodeForToken(code) {
    const clientId = process.env.SPOTIFY_CLIENT_ID;
    const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;
    
    // "ID:Secret" in Base64-Schreibweise (keine Verschlüsselung), weil spotify das so braucht
    const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");

    // POST-Anfrage: wir schicken Daten mit und bekommen das Token zurück
    const response = await fetch("https://accounts.spotify.com/api/token", {
        method: "POST",
        headers: {
            "content-type": "application/x-www-form-urlencoded", // sagt Spotify, in welchem Format der Body kommt
            "Authorization": `Basic ${credentials}`,             // unser Ausweis: das Wort "Basic" plus die Base64-Daten
            },
        // die eigentliche Bitte für die App
        body: new URLSearchParams({
            grant_type: "client_credentials",
            code: code,
            redirect_uri: process.env.SPOTIFY_REDIRECT_URI,
        }),
    });

    const data = await response.json();
    if (!response.ok) {
        throw new Error(data.error_description || data.error);
    }

    return data; // access_token, refresh_token, expires_in, ...

    // Unterschied zu getSpotifyToken(): anstatt dass sich nur die App ausweist
    // mit 'client_credentials',  weißt man mit dem Code jetzt nach, dass ein
    // Nutzer zugestimmt hat. Dafür bekommst du außer dem access_token auch einen 
    // refresh_token. Der Zugriff ist kurz gültig (etwa eine Stunde), und mit 
    // dem Refresh-Token kannst du dir später ein neues holen, ohne dass der 
    // Nutzer wieder zustimmen muss.
}