
module.exports = async (req, res) => {
    // Accept POST requests only
    if (req.method !== "POST") {
        return res.status(405).json({
            success: false,
            message: "Method not allowed"
        });
    }

    try {
        const { credential } = req.body || {};

        if (!credential) {
            return res.status(400).json({
                success: false,
                message: "Google credential is missing"
            });
        }

        // Verify the Google ID token with Google's servers
        const googleResponse = await fetch(
            "https://oauth2.googleapis.com/tokeninfo?id_token=" +
            encodeURIComponent(credential)
        );

        if (!googleResponse.ok) {
            return res.status(401).json({
                success: false,
                message: "Invalid Google sign-in credential"
            });
        }

        const user = await googleResponse.json();

        const CLIENT_ID =
            "495004159815-tcli0rp3gokhcdf378qki27jc5vsajil.apps.googleusercontent.com";

        // Validate token details
        const validIssuer =
            user.iss === "accounts.google.com" ||
            user.iss === "https://accounts.google.com";

        const validAudience = user.aud === CLIENT_ID;
        const validEmail =
            user.email_verified === true ||
            user.email_verified === "true";

        const validExpiry =
            Number(user.exp) > Math.floor(Date.now() / 1000);

        if (
            !validIssuer ||
            !validAudience ||
            !validEmail ||
            !validExpiry ||
            !user.sub ||
            !user.email
        ) {
            return res.status(401).json({
                success: false,
                message: "Google account verification failed"
            });
        }

        // Return only verified account information
        return res.status(200).json({
            success: true,
            user: {
                sub: user.sub,
                email: user.email,
                name: user.name || "",
                picture: user.picture || ""
            }
        });

    } catch (error) {
        console.error("Google verification failed:", error.message);

        return res.status(500).json({
            success: false,
            message: "Unable to verify Google account"
        });
    }
};
