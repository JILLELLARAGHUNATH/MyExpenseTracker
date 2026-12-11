const crypto = require("crypto");

function sign(value) {
    const secret = process.env.EXPENSE_SESSION_SECRET;
    if (!secret) throw new Error("Session secret is not configured");
    return crypto.createHmac("sha256", secret).update(value).digest("base64url");
}

module.exports = async (req, res) => {
    if (req.method !== "POST") {
        return res.status(405).json({ success: false, message: "Method not allowed" });
    }

    try {
        const { credential } = req.body || {};
        if (!credential) {
            return res.status(400).json({ success: false, message: "Google credential is missing" });
        }

        const googleResponse = await fetch(
            "https://oauth2.googleapis.com/tokeninfo?id_token=" + encodeURIComponent(credential)
        );
        if (!googleResponse.ok) {
            return res.status(401).json({ success: false, message: "Invalid Google sign-in credential" });
        }

        const user = await googleResponse.json();
        const clientId = "495004159815-tcli0rp3gokhcdf378qki27jc5vsajil.apps.googleusercontent.com";
        const validIssuer = user.iss === "accounts.google.com" || user.iss === "https://accounts.google.com";
        const validEmail = user.email_verified === true || user.email_verified === "true";
        const validExpiry = Number(user.exp) > Math.floor(Date.now() / 1000);

        if (!validIssuer || user.aud !== clientId || !validEmail || !validExpiry || !user.sub || !user.email) {
            return res.status(401).json({ success: false, message: "Google account verification failed" });
        }

        const sessionPayload = Buffer.from(JSON.stringify({
            sub: user.sub,
            email: user.email,
            name: user.name || "",
            picture: user.picture || "",
            exp: Math.floor(Date.now() / 1000) + (7 * 24 * 60 * 60)
        })).toString("base64url");
        const sessionCookie = sessionPayload + "." + sign(sessionPayload);

        res.setHeader("Set-Cookie", "expense_session=" + sessionCookie + "; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=604800");
        return res.status(200).json({
            success: true,
            user: { sub: user.sub, email: user.email, name: user.name || "", picture: user.picture || "" }
        });
    } catch (error) {
        console.error("Google verification failed:", error.message);
        return res.status(500).json({ success: false, message: "Unable to verify Google account" });
    }
};