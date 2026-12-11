const crypto = require("crypto");

function sign(value) {
    const secret = process.env.EXPENSE_SESSION_SECRET;
    if (!secret) throw new Error("Session secret is not configured");
    return crypto.createHmac("sha256", secret).update(value).digest("base64url");
}

function readSession(req) {
    const cookieHeader = req.headers.cookie || "";
    const cookie = cookieHeader.split(";").map(part => part.trim()).find(part => part.startsWith("expense_session="));
    if (!cookie) return null;

    const token = cookie.slice("expense_session=".length);
    const separator = token.lastIndexOf(".");
    if (separator < 1) return null;

    const payload = token.slice(0, separator);
    const signature = token.slice(separator + 1);
    const expected = sign(payload);
    const actualBuffer = Buffer.from(signature);
    const expectedBuffer = Buffer.from(expected);
    if (actualBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(actualBuffer, expectedBuffer)) return null;

    const user = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!user.sub || !user.email || Number(user.exp) <= Math.floor(Date.now() / 1000)) return null;
    return { sub: user.sub, email: user.email, name: user.name || "", picture: user.picture || "" };
}

module.exports = (req, res) => {
    try {
        if (req.method === "GET") {
            const user = readSession(req);
            if (!user) return res.status(401).json({ success: false, message: "No active session" });
            return res.status(200).json({ success: true, user });
        }
        if (req.method === "DELETE" || req.method === "POST") {
            res.setHeader("Set-Cookie", "expense_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0");
            return res.status(200).json({ success: true });
        }
        return res.status(405).json({ success: false, message: "Method not allowed" });
    } catch (error) {
        console.error("Session endpoint failed:", error.message);
        return res.status(500).json({ success: false, message: "Unable to read login session" });
    }
};