"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const express = require("express");
const Database = require("better-sqlite3");
const helmet = require("helmet");
const multer = require("multer");
const { rateLimit } = require("express-rate-limit");

const ROOT = __dirname;
require("dotenv").config({ path: path.join(ROOT, ".env") });
const DEFAULT_DATA_DIR = path.resolve(ROOT, "..", "gaber-private-data");
const SESSION_COOKIE = "gaber_admin_session";
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const PASSWORD_BYTES = 64;
const DEFAULT_SERVICES = [
    ["education", "Education & learning", "Opening pathways to learning, school participation and lifelong opportunity.", "ትምህርትና የመማር ዕድሎች", "የመማር፣ የትምህርት ተሳትፎና የሕይወት ዕድሎችን ማስፋፋት።", "✦"],
    ["empowerment", "Girls’ & women’s empowerment", "Supporting dignity, agency, equality and opportunity for girls and women.", "የሴቶችና የልጃገረዶች ማብቃት", "ለሴቶችና ለልጃገረዶች ክብርን፣ እኩልነትንና ዕድልን መደገፍ።", "♡"],
    ["health", "Health & well-being", "Promoting healthier lives and stronger community well-being.", "ጤናና ደህንነት", "ጤናማ ኑሮንና የማህበረሰብ ደህንነትን ማበረታታት።", "+"],
    ["youth", "Youth development", "Helping young people build confidence, skills and a voice in their future.", "የወጣቶች እድገት", "ወጣቶች በራስ መተማመን፣ ክህሎትና የወደፊት ድምፅ እንዲኖራቸው መደገፍ።", "↗"],
    ["community", "Community development", "Working together on locally led solutions and resilient communities.", "የማህበረሰብ ልማት", "በአካባቢው በሚመሩ መፍትሄዎችና በጠንካራ ማህበረሰቦች ላይ በጋራ መስራት።", "⌂"],
    ["humanitarian", "Social & humanitarian support", "Connecting people facing hardship with responsive social support.", "ማህበራዊና ሰብዓዊ ድጋፍ", "ችግር የገጠማቸውን ሰዎች ከሚያስፈልጋቸው ማህበራዊ ድጋፍ ጋር ማገናኘት።", "♡"],
    ["skills", "Skills & livelihoods", "Building practical skills and pathways to meaningful employment.", "ክህሎትና የኑሮ ዘዴዎች", "ተግባራዊ ክህሎቶችንና ወደ ትርጉም ያለው ሥራ የሚያደርሱ ዕድሎችን ማጠናከር።", "⚒"],
    ["environment", "Environment & sustainability", "Supporting environmental stewardship and sustainable local development.", "አካባቢና ዘላቂነት", "የአካባቢ ጥበቃንና ዘላቂ የአካባቢ ልማትን መደገፍ።", "❋"]
];

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
    const hash = crypto.scryptSync(password, salt, PASSWORD_BYTES).toString("hex");
    return { salt, hash };
}

function verifyPassword(password, salt, expectedHash) {
    const actual = crypto.scryptSync(password, salt, PASSWORD_BYTES);
    const expected = Buffer.from(expectedHash, "hex");
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

const DUMMY_PASSWORD = hashPassword(crypto.randomBytes(32).toString("hex"));

function createDatabase(databasePath, bootstrapAdmin) {
    const db = new Database(databasePath);
    db.pragma("journal_mode = WAL");
    db.pragma("foreign_keys = ON");
    db.exec(`
        CREATE TABLE IF NOT EXISTS admin_users (
            id TEXT PRIMARY KEY,
            email TEXT NOT NULL UNIQUE COLLATE NOCASE,
            password_salt TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL CHECK (role IN ('admin')),
            created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS admin_sessions (
            token_hash TEXT PRIMARY KEY,
            user_id TEXT NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
            csrf_token TEXT NOT NULL,
            expires_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS languages (
            code TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1))
        );
        CREATE TABLE IF NOT EXISTS translations (
            language_code TEXT NOT NULL REFERENCES languages(code) ON DELETE CASCADE,
            translation_key TEXT NOT NULL,
            value TEXT NOT NULL,
            PRIMARY KEY (language_code, translation_key)
        );
        CREATE TABLE IF NOT EXISTS challenges (
            id TEXT PRIMARY KEY,
            image_url TEXT NOT NULL DEFAULT '',
            starts_at TEXT,
            ends_at TEXT,
            status TEXT NOT NULL CHECK (status IN ('draft', 'published', 'closed')),
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS challenge_translations (
            challenge_id TEXT NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
            language_code TEXT NOT NULL REFERENCES languages(code),
            title TEXT NOT NULL,
            description TEXT NOT NULL DEFAULT '',
            objectives TEXT NOT NULL DEFAULT '',
            participation_instructions TEXT NOT NULL DEFAULT '',
            PRIMARY KEY (challenge_id, language_code)
        );
        CREATE TABLE IF NOT EXISTS registrations (
            id TEXT PRIMARY KEY,
            challenge_id TEXT NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
            full_name TEXT NOT NULL,
            email TEXT NOT NULL,
            phone TEXT NOT NULL,
            address TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'complete')),
            created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS services (
            id TEXT PRIMARY KEY,
            title_en TEXT NOT NULL,
            description_en TEXT NOT NULL DEFAULT '',
            title_am TEXT NOT NULL DEFAULT '',
            description_am TEXT NOT NULL DEFAULT '',
            icon TEXT NOT NULL DEFAULT '✦',
            enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
            sort_order INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS contact_info (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            email TEXT NOT NULL DEFAULT '',
            phones_json TEXT NOT NULL DEFAULT '[]',
            address TEXT NOT NULL DEFAULT '',
            social_links_json TEXT NOT NULL DEFAULT '[]'
        );
        CREATE TABLE IF NOT EXISTS announcements (
            id TEXT PRIMARY KEY,
            title_en TEXT NOT NULL,
            body_en TEXT NOT NULL,
            title_am TEXT NOT NULL DEFAULT '',
            body_am TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL CHECK (status IN ('draft', 'published')),
            starts_at TEXT,
            ends_at TEXT,
            created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS media (
            id TEXT PRIMARY KEY,
            filename TEXT NOT NULL UNIQUE,
            original_name TEXT NOT NULL,
            mime_type TEXT NOT NULL,
            size_bytes INTEGER NOT NULL,
            created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS site_settings (
            setting_key TEXT PRIMARY KEY,
            setting_value TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS registrations_challenge_idx ON registrations(challenge_id, created_at);
        CREATE INDEX IF NOT EXISTS challenges_public_idx ON challenges(status, ends_at, starts_at);
        CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON admin_sessions(expires_at);
    `);

    const seedLanguage = db.prepare("INSERT OR IGNORE INTO languages (code, name) VALUES (?, ?)");
    seedLanguage.run("en", "English");
    seedLanguage.run("am", "አማርኛ");
    db.prepare("INSERT OR IGNORE INTO contact_info (id) VALUES (1)").run();
    db.prepare("INSERT OR IGNORE INTO site_settings (setting_key, setting_value) VALUES ('banners', '[]')").run();
    const servicesSeeded = db.prepare("SELECT setting_value FROM site_settings WHERE setting_key='default_services_seeded'").get();
    if (!servicesSeeded) {
        const insertService = db.prepare(`
            INSERT OR IGNORE INTO services (id,title_en,description_en,title_am,description_am,icon,enabled,sort_order)
            VALUES (?,?,?,?,?,?,1,?)
        `);
        const seedServices = db.transaction(() => {
            DEFAULT_SERVICES.forEach(([id, titleEn, descriptionEn, titleAm, descriptionAm, icon], index) => {
                insertService.run(`default-${id}`, titleEn, descriptionEn, titleAm, descriptionAm, icon, (index + 1) * 10);
            });
            db.prepare("INSERT INTO site_settings (setting_key, setting_value) VALUES ('default_services_seeded','1')").run();
        });
        seedServices();
    }

    if (db.prepare("SELECT COUNT(*) AS count FROM admin_users").get().count === 0) {
        const email = String(bootstrapAdmin && bootstrapAdmin.email || "").trim().toLowerCase();
        const password = String(bootstrapAdmin && bootstrapAdmin.password || "");
        if (!email || password.length < 12) {
            db.close();
            throw new Error("First startup requires ADMIN_EMAIL and an ADMIN_PASSWORD of at least 12 characters.");
        }
        const { salt, hash } = hashPassword(password);
        db.prepare(`
            INSERT INTO admin_users (id, email, password_salt, password_hash, role, created_at)
            VALUES (?, ?, ?, ?, 'admin', ?)
        `).run(crypto.randomUUID(), email, salt, hash, new Date().toISOString());
    }

    return db;
}

function cleanString(value, maxLength, field, required = false) {
    if (value === undefined || value === null) {
        if (required) throw new Error(`${field} is required.`);
        return "";
    }
    if (typeof value !== "string") throw new Error(`${field} must be text.`);
    const result = value.trim();
    if (required && !result) throw new Error(`${field} is required.`);
    if (result.length > maxLength) throw new Error(`${field} must be ${maxLength} characters or fewer.`);
    return result;
}

function parseDate(value, field) {
    if (value === null || value === undefined || value === "") return null;
    if (typeof value !== "string") throw new Error(`${field} must be a date string.`);
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) throw new Error(`${field} must be a valid date.`);
    return date.toISOString();
}

function parseJsonArray(value, field, itemLimit = 50) {
    if (!Array.isArray(value) || value.length > itemLimit) throw new Error(`${field} must be an array.`);
    return value;
}

function challengeTranslation(db, challengeId, language) {
    return db.prepare(`
        SELECT title, description, objectives, participation_instructions AS participationInstructions
        FROM challenge_translations WHERE challenge_id = ? AND language_code = ?
    `).get(challengeId, language);
}

function publicChallenge(db, row, language) {
    const fallback = challengeTranslation(db, row.id, "en");
    const selected = language === "en" ? fallback : challengeTranslation(db, row.id, language);
    const content = selected && selected.title ? selected : fallback;
    if (!content) return null;
    return {
        id: row.id,
        ...content,
        imageUrl: row.image_url,
        startsAt: row.starts_at,
        endsAt: row.ends_at,
        status: row.status
    };
}

function createApp(options = {}) {
    const dataDir = path.resolve(options.dataDir || process.env.DATA_DIR || DEFAULT_DATA_DIR);
    fs.mkdirSync(dataDir, { recursive: true });
    const uploadsDir = path.join(dataDir, "uploads");
    fs.mkdirSync(uploadsDir, { recursive: true });
    const db = createDatabase(
        options.databasePath || path.join(dataDir, "gaber.sqlite"),
        options.bootstrapAdmin || {
            email: process.env.ADMIN_EMAIL,
            password: process.env.ADMIN_PASSWORD
        }
    );
    const app = express();
    app.disable("x-powered-by");
    app.use(helmet({
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                baseUri: ["'self'"],
                connectSrc: ["'self'"],
                fontSrc: ["'self'", "https://fonts.gstatic.com"],
                formAction: ["'self'"],
                frameAncestors: ["'none'"],
                imgSrc: ["'self'", "data:", "https:"],
                objectSrc: ["'none'"],
                scriptSrc: ["'self'"],
                styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"]
            }
        },
        crossOriginResourcePolicy: { policy: "cross-origin" },
        referrerPolicy: { policy: "same-origin" }
    }));
    app.use(express.json({ limit: "1mb" }));
    app.locals.db = db;

    const requireAdmin = (req, res, next) => {
        const cookie = String(req.headers.cookie || "").split(";")
            .map(part => part.trim())
            .find(part => part.startsWith(`${SESSION_COOKIE}=`));
        const token = cookie ? cookie.slice(SESSION_COOKIE.length + 1) : "";
        if (!/^[a-f0-9]{64}$/.test(token)) {
            return res.status(401).json({ error: "Authentication required." });
        }
        const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
        const session = db.prepare(`
            SELECT s.csrf_token, u.id, u.email, u.role
            FROM admin_sessions s JOIN admin_users u ON u.id = s.user_id
            WHERE s.token_hash = ? AND s.expires_at > ?
        `).get(tokenHash, new Date().toISOString());
        if (!session || session.role !== "admin") {
            return res.status(401).json({ error: "Authentication required." });
        }
        req.admin = session;
        next();
    };

    const requireCsrf = (req, res, next) => {
        const origin = req.get("origin");
        if (origin) {
            try {
                if (new URL(origin).host !== req.get("host")) {
                    return res.status(403).json({ error: "Cross-origin requests are not allowed." });
                }
            } catch {
                return res.status(403).json({ error: "Invalid request origin." });
            }
        }
        const supplied = Buffer.from(String(req.get("x-csrf-token") || ""));
        const expected = Buffer.from(req.admin.csrf_token);
        if (supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) {
            return res.status(403).json({ error: "Invalid or missing CSRF token." });
        }
        next();
    };

    const loginLimiter = rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 8,
        standardHeaders: "draft-8",
        legacyHeaders: false,
        message: { error: "Too many sign-in attempts. Try again later." }
    });

    app.post("/api/admin/login", loginLimiter, (req, res) => {
        res.setHeader("Cache-Control", "no-store");
        const email = String(req.body && req.body.email || "").trim().toLowerCase();
        const password = String(req.body && req.body.password || "");
        const user = db.prepare("SELECT * FROM admin_users WHERE email = ?").get(email);
        const passwordMatches = user
            ? verifyPassword(password, user.password_salt, user.password_hash)
            : verifyPassword(password, DUMMY_PASSWORD.salt, DUMMY_PASSWORD.hash);
        const valid = Boolean(user && passwordMatches);
        if (!valid || user.role !== "admin") {
            return res.status(401).json({ error: "Email or password is incorrect." });
        }
        const token = crypto.randomBytes(32).toString("hex");
        const csrfToken = crypto.randomBytes(32).toString("hex");
        const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
        const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
        db.prepare("DELETE FROM admin_sessions WHERE expires_at <= ?").run(new Date().toISOString());
        db.prepare("INSERT INTO admin_sessions (token_hash, user_id, csrf_token, expires_at) VALUES (?, ?, ?, ?)")
            .run(tokenHash, user.id, csrfToken, expiresAt);
        const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
        res.setHeader("Set-Cookie", `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_TTL_MS / 1000}${secure}`);
        res.json({ user: { email: user.email, role: user.role }, csrfToken });
    });

    app.get("/api/admin/session", requireAdmin, (req, res) => {
        res.setHeader("Cache-Control", "no-store");
        res.json({ user: { email: req.admin.email, role: req.admin.role }, csrfToken: req.admin.csrf_token });
    });

    app.put("/api/admin/password", requireAdmin, requireCsrf, (req, res) => {
        const currentPassword = String(req.body && req.body.currentPassword || "");
        const newPassword = String(req.body && req.body.newPassword || "");
        const user = db.prepare("SELECT * FROM admin_users WHERE id = ?").get(req.admin.id);
        if (!verifyPassword(currentPassword, user.password_salt, user.password_hash)) {
            return res.status(400).json({ error: "Current password is incorrect." });
        }
        if (newPassword.length < 12 || newPassword.length > 200) {
            return res.status(400).json({ error: "New password must be between 12 and 200 characters." });
        }
        const { salt, hash } = hashPassword(newPassword);
        db.prepare("UPDATE admin_users SET password_salt=?, password_hash=? WHERE id=?")
            .run(salt, hash, user.id);
        const cookie = String(req.headers.cookie || "").split(";")
            .map(part => part.trim()).find(part => part.startsWith(`${SESSION_COOKIE}=`));
        const token = cookie ? cookie.slice(SESSION_COOKIE.length + 1) : "";
        const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
        db.prepare("DELETE FROM admin_sessions WHERE user_id=? AND token_hash<>?").run(user.id, tokenHash);
        res.json({ ok: true });
    });

    app.post("/api/admin/logout", requireAdmin, requireCsrf, (req, res) => {
        const cookie = String(req.headers.cookie || "").split(";")
            .map(part => part.trim()).find(part => part.startsWith(`${SESSION_COOKIE}=`));
        const token = cookie ? cookie.slice(SESSION_COOKIE.length + 1) : "";
        const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
        db.prepare("DELETE FROM admin_sessions WHERE token_hash = ?").run(tokenHash);
        const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
        res.setHeader("Set-Cookie", `${SESSION_COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secure}`);
        res.json({ ok: true });
    });

    app.use("/api/admin", (req, res, next) => {
        res.setHeader("Cache-Control", "no-store");
        if (req.path === "/login") return next();
        requireAdmin(req, res, next);
    });

    app.get("/api/admin/overview", (req, res) => {
        db.prepare("UPDATE challenges SET status='closed', updated_at=? WHERE status='published' AND ends_at <= ?")
            .run(new Date().toISOString(), new Date().toISOString());
        const counts = {
            challenges: db.prepare("SELECT COUNT(*) AS count FROM challenges").get().count,
            participants: db.prepare("SELECT COUNT(*) AS count FROM registrations").get().count,
            pendingParticipants: db.prepare("SELECT COUNT(*) AS count FROM registrations WHERE status = 'new'").get().count,
            announcements: db.prepare("SELECT COUNT(*) AS count FROM announcements WHERE status = 'published'").get().count
        };
        res.json({ counts });
    });

    function getAdminChallenge(id) {
        const row = db.prepare("SELECT * FROM challenges WHERE id = ?").get(id);
        if (!row) return null;
        const translations = {};
        db.prepare("SELECT language_code, title, description, objectives, participation_instructions AS participationInstructions FROM challenge_translations WHERE challenge_id = ?")
            .all(id).forEach(item => { translations[item.language_code] = item; });
        return {
            id: row.id, imageUrl: row.image_url, startsAt: row.starts_at, endsAt: row.ends_at,
            status: row.status, createdAt: row.created_at, updatedAt: row.updated_at, translations
        };
    }

    app.get("/api/admin/challenges", (req, res) => {
        const now = new Date().toISOString();
        db.prepare("UPDATE challenges SET status='closed', updated_at=? WHERE status='published' AND ends_at <= ?").run(now, now);
        const ids = db.prepare("SELECT id FROM challenges ORDER BY created_at DESC").all();
        res.json({ challenges: ids.map(row => getAdminChallenge(row.id)) });
    });

    function saveChallenge(req, res, id) {
        let body;
        try {
            body = req.body || {};
            const english = body.translations && body.translations.en || body;
            const amharic = body.translations && body.translations.am || {};
            const title = cleanString(english.title, 180, "English title", true);
            const description = cleanString(english.description, 5000, "English description");
            const objectives = cleanString(english.objectives, 5000, "Objectives");
            const participation = cleanString(english.participationInstructions, 5000, "Participation instructions");
            const amTitle = cleanString(amharic.title, 180, "Amharic title");
            const amDescription = cleanString(amharic.description, 5000, "Amharic description");
            const amObjectives = cleanString(amharic.objectives, 5000, "Amharic objectives");
            const amParticipation = cleanString(amharic.participationInstructions, 5000, "Amharic instructions");
            const otherTranslations = body.translations && typeof body.translations === "object"
                ? Object.entries(body.translations).filter(([code]) => !["en", "am"].includes(code))
                : [];
            if (otherTranslations.length > 50) throw new Error("A challenge can have at most 50 additional translations.");
            const normalizedOtherTranslations = otherTranslations.map(([code, values]) => {
                if (!/^[a-z]{2,3}(?:-[a-z0-9]{2,8})?$/.test(code)
                    || !db.prepare("SELECT code FROM languages WHERE code=? AND enabled=1").get(code)) {
                    throw new Error(`Add and enable the '${code}' language before translating this challenge.`);
                }
                if (!values || typeof values !== "object" || Array.isArray(values)) {
                    throw new Error(`Translation '${code}' must be an object.`);
                }
                return {
                    code,
                    title: cleanString(values.title, 180, `${code} title`, true),
                    description: cleanString(values.description, 5000, `${code} description`),
                    objectives: cleanString(values.objectives, 5000, `${code} objectives`),
                    participation: cleanString(values.participationInstructions, 5000, `${code} instructions`)
                };
            });
            const startsAt = parseDate(body.startsAt, "Start date");
            const endsAt = parseDate(body.endsAt, "End date");
            const status = body.status || "draft";
            if (!["draft", "published", "closed"].includes(status)) throw new Error("Invalid challenge status.");
            if (startsAt && endsAt && new Date(startsAt) >= new Date(endsAt)) throw new Error("End date must be after start date.");
            if (status === "published" && (!startsAt || !endsAt)) throw new Error("Published challenges need start and end dates.");
            const imageUrl = cleanString(body.imageUrl, 2048, "Image URL");
            if (imageUrl && !imageUrl.startsWith("/uploads/") && !/^https:\/\//i.test(imageUrl)) {
                throw new Error("Image URL must be an uploaded image or use HTTPS.");
            }
            const timestamp = new Date().toISOString();
            const challengeId = id || crypto.randomUUID();
            const transaction = db.transaction(() => {
                if (id) {
                    const existing = db.prepare("SELECT id FROM challenges WHERE id = ?").get(id);
                    if (!existing) return false;
                    db.prepare("UPDATE challenges SET image_url = ?, starts_at = ?, ends_at = ?, status = ?, updated_at = ? WHERE id = ?")
                        .run(imageUrl, startsAt, endsAt, status, timestamp, id);
                } else {
                    db.prepare("INSERT INTO challenges (id, image_url, starts_at, ends_at, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
                        .run(challengeId, imageUrl, startsAt, endsAt, status, timestamp, timestamp);
                }
                const upsert = db.prepare(`
                    INSERT INTO challenge_translations (challenge_id, language_code, title, description, objectives, participation_instructions)
                    VALUES (?, ?, ?, ?, ?, ?)
                    ON CONFLICT(challenge_id, language_code) DO UPDATE SET title=excluded.title,
                    description=excluded.description, objectives=excluded.objectives,
                    participation_instructions=excluded.participation_instructions
                `);
                upsert.run(challengeId, "en", title, description, objectives, participation);
                if (amTitle) upsert.run(challengeId, "am", amTitle, amDescription, amObjectives, amParticipation);
                else db.prepare("DELETE FROM challenge_translations WHERE challenge_id=? AND language_code='am'").run(challengeId);
                db.prepare("DELETE FROM challenge_translations WHERE challenge_id=? AND language_code NOT IN ('en','am')")
                    .run(challengeId);
                normalizedOtherTranslations.forEach(translation => {
                    upsert.run(challengeId, translation.code, translation.title, translation.description,
                        translation.objectives, translation.participation);
                });
                return true;
            });
            if (!transaction()) return res.status(404).json({ error: "Challenge not found." });
            res.status(id ? 200 : 201).json({ challenge: getAdminChallenge(challengeId) });
        } catch (error) {
            res.status(400).json({ error: error.message });
        }
    }

    app.post("/api/admin/challenges", requireCsrf, (req, res) => saveChallenge(req, res, null));
    app.put("/api/admin/challenges/:id", requireCsrf, (req, res) => saveChallenge(req, res, req.params.id));
    app.delete("/api/admin/challenges/:id", requireCsrf, (req, res) => {
        const result = db.prepare("DELETE FROM challenges WHERE id = ?").run(req.params.id);
        if (!result.changes) return res.status(404).json({ error: "Challenge not found." });
        res.json({ ok: true });
    });

    app.get("/api/admin/registrations", (req, res) => {
        const rows = db.prepare(`
            SELECT r.id, r.challenge_id AS challengeId, r.full_name AS fullName, r.email, r.phone,
                   r.address, r.status, r.created_at AS createdAt, t.title AS challengeTitle
            FROM registrations r
            JOIN challenges c ON c.id = r.challenge_id
            LEFT JOIN challenge_translations t ON t.challenge_id = c.id AND t.language_code = 'en'
            ORDER BY r.created_at DESC
        `).all();
        res.json({ registrations: rows });
    });
    app.put("/api/admin/registrations/:id", requireCsrf, (req, res) => {
        const status = req.body && req.body.status;
        if (!["new", "contacted", "complete"].includes(status)) return res.status(400).json({ error: "Invalid participant status." });
        const result = db.prepare("UPDATE registrations SET status = ? WHERE id = ?").run(status, req.params.id);
        if (!result.changes) return res.status(404).json({ error: "Participant not found." });
        res.json({ ok: true });
    });
    app.delete("/api/admin/registrations/:id", requireCsrf, (req, res) => {
        const result = db.prepare("DELETE FROM registrations WHERE id = ?").run(req.params.id);
        if (!result.changes) return res.status(404).json({ error: "Participant not found." });
        res.json({ ok: true });
    });

    app.get("/api/admin/languages", (req, res) => {
        res.json({ languages: db.prepare("SELECT code, name, enabled FROM languages ORDER BY code").all() });
    });
    app.post("/api/admin/languages", requireCsrf, (req, res) => {
        try {
            const code = cleanString(req.body && req.body.code, 12, "Language code", true).toLowerCase();
            const name = cleanString(req.body && req.body.name, 80, "Language name", true);
            if (!/^[a-z]{2,3}(?:-[a-z0-9]{2,8})?$/.test(code)) throw new Error("Use a language code such as 'fr' or 'sw-KE'.");
            db.prepare("INSERT INTO languages (code, name, enabled) VALUES (?, ?, 1)").run(code, name);
            res.status(201).json({ language: { code, name, enabled: 1 } });
        } catch (error) {
            res.status(400).json({ error: error.message.includes("UNIQUE") ? "That language already exists." : error.message });
        }
    });
    app.put("/api/admin/languages/:code", requireCsrf, (req, res) => {
        const name = cleanString(req.body && req.body.name, 80, "Language name", true);
        const enabled = req.body && req.body.enabled === false ? 0 : 1;
        if (["en", "am"].includes(req.params.code) && !enabled) {
            return res.status(400).json({ error: "English and Amharic cannot be disabled." });
        }
        const result = db.prepare("UPDATE languages SET name = ?, enabled = ? WHERE code = ?")
            .run(name, enabled, req.params.code);
        if (!result.changes) return res.status(404).json({ error: "Language not found." });
        res.json({ ok: true });
    });
    app.delete("/api/admin/languages/:code", requireCsrf, (req, res) => {
        if (["en", "am"].includes(req.params.code)) return res.status(400).json({ error: "English and Amharic are required languages." });
        const used = db.prepare(`
            SELECT
                (SELECT COUNT(*) FROM translations WHERE language_code = ?) +
                (SELECT COUNT(*) FROM challenge_translations WHERE language_code = ?) AS count
        `).get(req.params.code, req.params.code).count;
        if (used) return res.status(409).json({ error: "Remove this language's translations before deleting it." });
        const result = db.prepare("DELETE FROM languages WHERE code = ?").run(req.params.code);
        if (!result.changes) return res.status(404).json({ error: "Language not found." });
        res.json({ ok: true });
    });

    app.get("/api/admin/translations/:code", (req, res) => {
        const rows = db.prepare("SELECT translation_key AS key, value FROM translations WHERE language_code = ? ORDER BY translation_key")
            .all(req.params.code);
        res.json({ translations: Object.fromEntries(rows.map(row => [row.key, row.value])) });
    });
    app.put("/api/admin/translations/:code", requireCsrf, (req, res) => {
        const code = req.params.code;
        if (!db.prepare("SELECT code FROM languages WHERE code = ?").get(code)) return res.status(404).json({ error: "Language not found." });
        const entries = req.body && req.body.translations;
        if (!entries || typeof entries !== "object" || Array.isArray(entries) || Object.keys(entries).length > 1000) {
            return res.status(400).json({ error: "Provide an object of translation keys and values." });
        }
        try {
            const upsert = db.prepare(`
                INSERT INTO translations (language_code, translation_key, value) VALUES (?, ?, ?)
                ON CONFLICT(language_code, translation_key) DO UPDATE SET value=excluded.value
            `);
            const transaction = db.transaction(() => {
                for (const [key, value] of Object.entries(entries)) {
                    const safeKey = cleanString(key, 180, "Translation key", true);
                    const safeValue = cleanString(value, 5000, `Translation for ${safeKey}`);
                    upsert.run(code, safeKey, safeValue);
                }
            });
            transaction();
            res.json({ ok: true, count: Object.keys(entries).length });
        } catch (error) {
            res.status(400).json({ error: error.message });
        }
    });

    app.get("/api/admin/services", (req, res) => {
        res.json({ services: db.prepare("SELECT id, title_en AS titleEn, description_en AS descriptionEn, title_am AS titleAm, description_am AS descriptionAm, icon, enabled, sort_order AS sortOrder FROM services ORDER BY sort_order, title_en").all() });
    });
    app.post("/api/admin/services", requireCsrf, (req, res) => {
        try {
            const body = req.body || {};
            const id = crypto.randomUUID();
            const service = {
                id,
                titleEn: cleanString(body.titleEn, 180, "English title", true),
                descriptionEn: cleanString(body.descriptionEn, 2000, "English description"),
                titleAm: cleanString(body.titleAm, 180, "Amharic title"),
                descriptionAm: cleanString(body.descriptionAm, 2000, "Amharic description"),
                icon: cleanString(body.icon || "✦", 12, "Icon"),
                enabled: body.enabled === false ? 0 : 1,
                sortOrder: Number.isInteger(body.sortOrder) ? body.sortOrder : 0
            };
            db.prepare("INSERT INTO services (id,title_en,description_en,title_am,description_am,icon,enabled,sort_order) VALUES (@id,@titleEn,@descriptionEn,@titleAm,@descriptionAm,@icon,@enabled,@sortOrder)").run(service);
            res.status(201).json({ service });
        } catch (error) {
            res.status(400).json({ error: error.message });
        }
    });
    app.put("/api/admin/services/:id", requireCsrf, (req, res) => {
        try {
            const body = req.body || {};
            const result = db.prepare(`
                UPDATE services SET title_en=?, description_en=?, title_am=?, description_am=?, icon=?, enabled=?, sort_order=?
                WHERE id=?
            `).run(
                cleanString(body.titleEn, 180, "English title", true),
                cleanString(body.descriptionEn, 2000, "English description"),
                cleanString(body.titleAm, 180, "Amharic title"),
                cleanString(body.descriptionAm, 2000, "Amharic description"),
                cleanString(body.icon || "✦", 12, "Icon"),
                body.enabled === false ? 0 : 1,
                Number.isInteger(body.sortOrder) ? body.sortOrder : 0,
                req.params.id
            );
            if (!result.changes) return res.status(404).json({ error: "Service not found." });
            res.json({ ok: true });
        } catch (error) {
            res.status(400).json({ error: error.message });
        }
    });
    app.delete("/api/admin/services/:id", requireCsrf, (req, res) => {
        const result = db.prepare("DELETE FROM services WHERE id = ?").run(req.params.id);
        if (!result.changes) return res.status(404).json({ error: "Service not found." });
        res.json({ ok: true });
    });

    app.get("/api/admin/contact", (req, res) => {
        const row = db.prepare("SELECT * FROM contact_info WHERE id=1").get();
        res.json({ contact: {
            email: row.email, phones: JSON.parse(row.phones_json), address: row.address,
            socialLinks: JSON.parse(row.social_links_json)
        } });
    });
    app.put("/api/admin/contact", requireCsrf, (req, res) => {
        try {
            const body = req.body || {};
            const email = cleanString(body.email, 254, "Email");
            if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid contact email.");
            const phones = parseJsonArray(body.phones || [], "Phone numbers").map(phone => cleanString(phone, 40, "Phone number", true));
            const socialLinks = parseJsonArray(body.socialLinks || [], "Social links").map(item => {
                const label = cleanString(item && item.label, 80, "Social link label", true);
                let url;
                try { url = new URL(cleanString(item && item.url, 2048, "Social link URL", true)); }
                catch { throw new Error("Enter a valid social link URL."); }
                if (url.protocol !== "https:") throw new Error("Social links must use HTTPS.");
                return { label, url: url.href };
            });
            const address = cleanString(body.address, 500, "Office address");
            db.prepare("UPDATE contact_info SET email=?, phones_json=?, address=?, social_links_json=? WHERE id=1")
                .run(email, JSON.stringify(phones), address, JSON.stringify(socialLinks));
            res.json({ ok: true });
        } catch (error) {
            res.status(400).json({ error: error.message });
        }
    });

    app.get("/api/admin/announcements", (req, res) => {
        res.json({ announcements: db.prepare("SELECT id, title_en AS titleEn, body_en AS bodyEn, title_am AS titleAm, body_am AS bodyAm, status, starts_at AS startsAt, ends_at AS endsAt FROM announcements ORDER BY created_at DESC").all() });
    });
    function saveAnnouncement(req, res, id) {
        try {
            const body = req.body || {};
            const titleEn = cleanString(body.titleEn, 180, "English title", true);
            const bodyEn = cleanString(body.bodyEn, 5000, "English announcement", true);
            const titleAm = cleanString(body.titleAm, 180, "Amharic title");
            const bodyAm = cleanString(body.bodyAm, 5000, "Amharic announcement");
            const status = body.status || "draft";
            if (!["draft", "published"].includes(status)) throw new Error("Invalid announcement status.");
            const startsAt = parseDate(body.startsAt, "Start date");
            const endsAt = parseDate(body.endsAt, "End date");
            if (startsAt && endsAt && new Date(startsAt) >= new Date(endsAt)) throw new Error("End date must be after start date.");
            const announcementId = id || crypto.randomUUID();
            const timestamp = new Date().toISOString();
            const result = id
                ? db.prepare("UPDATE announcements SET title_en=?,body_en=?,title_am=?,body_am=?,status=?,starts_at=?,ends_at=? WHERE id=?")
                    .run(titleEn, bodyEn, titleAm, bodyAm, status, startsAt, endsAt, id)
                : db.prepare("INSERT INTO announcements (id,title_en,body_en,title_am,body_am,status,starts_at,ends_at,created_at) VALUES (?,?,?,?,?,?,?,?,?)")
                    .run(announcementId, titleEn, bodyEn, titleAm, bodyAm, status, startsAt, endsAt, timestamp);
            if (id && !result.changes) return res.status(404).json({ error: "Announcement not found." });
            res.status(id ? 200 : 201).json({ ok: true, id: announcementId });
        } catch (error) {
            res.status(400).json({ error: error.message });
        }
    }
    app.post("/api/admin/announcements", requireCsrf, (req, res) => saveAnnouncement(req, res, null));
    app.put("/api/admin/announcements/:id", requireCsrf, (req, res) => saveAnnouncement(req, res, req.params.id));
    app.delete("/api/admin/announcements/:id", requireCsrf, (req, res) => {
        const result = db.prepare("DELETE FROM announcements WHERE id = ?").run(req.params.id);
        if (!result.changes) return res.status(404).json({ error: "Announcement not found." });
        res.json({ ok: true });
    });

    const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });
    function imageType(buffer) {
        if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
        if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
        if (buffer.length >= 12 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") return "image/webp";
        return null;
    }
    app.get("/api/admin/media", (req, res) => {
        const media = db.prepare("SELECT id, filename, original_name AS originalName, mime_type AS mimeType, size_bytes AS sizeBytes, created_at AS createdAt FROM media ORDER BY created_at DESC").all();
        res.json({ media: media.map(item => ({ ...item, url: `/uploads/${item.filename}` })) });
    });
    app.post("/api/admin/media", requireCsrf, upload.single("image"), (req, res) => {
        if (!req.file) return res.status(400).json({ error: "Choose an image to upload." });
        const mimeType = imageType(req.file.buffer);
        if (!mimeType) return res.status(400).json({ error: "Only JPEG, PNG, and WebP images are accepted." });
        const extension = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp" }[mimeType];
        const id = crypto.randomUUID();
        const filename = `${id}${extension}`;
        const destination = path.join(uploadsDir, filename);
        try {
            fs.writeFileSync(destination, req.file.buffer, { flag: "wx", mode: 0o640 });
            db.prepare("INSERT INTO media (id,filename,original_name,mime_type,size_bytes,created_at) VALUES (?,?,?,?,?,?)")
                .run(id, filename, path.basename(req.file.originalname).slice(0, 200), mimeType, req.file.size, new Date().toISOString());
        } catch (error) {
            if (fs.existsSync(destination)) fs.unlinkSync(destination);
            throw error;
        }
        res.status(201).json({ media: { id, filename, originalName: path.basename(req.file.originalname), mimeType, sizeBytes: req.file.size, url: `/uploads/${filename}` } });
    });
    app.delete("/api/admin/media/:id", requireCsrf, (req, res) => {
        const item = db.prepare("SELECT * FROM media WHERE id = ?").get(req.params.id);
        if (!item) return res.status(404).json({ error: "Image not found." });
        const referenced = db.prepare("SELECT COUNT(*) AS count FROM challenges WHERE image_url = ?")
            .get(`/uploads/${item.filename}`).count;
        const banners = JSON.parse(db.prepare("SELECT setting_value FROM site_settings WHERE setting_key='banners'").get().setting_value);
        if (referenced || banners.includes(`/uploads/${item.filename}`)) {
            return res.status(409).json({ error: "This image is still in use." });
        }
        db.prepare("DELETE FROM media WHERE id = ?").run(item.id);
        fs.unlinkSync(path.join(uploadsDir, item.filename));
        res.json({ ok: true });
    });

    app.get("/api/admin/banners", (req, res) => {
        const value = db.prepare("SELECT setting_value FROM site_settings WHERE setting_key='banners'").get().setting_value;
        res.json({ banners: JSON.parse(value) });
    });
    app.put("/api/admin/banners", requireCsrf, (req, res) => {
        try {
            const banners = parseJsonArray(req.body && req.body.banners, "Banners", 5).map(url => {
                const value = cleanString(url, 2048, "Banner image URL");
                if (value && !value.startsWith("/uploads/") && !/^https:\/\//i.test(value)) throw new Error("Banner images must be uploaded or use HTTPS.");
                return value;
            }).filter(Boolean);
            db.prepare("UPDATE site_settings SET setting_value=? WHERE setting_key='banners'").run(JSON.stringify(banners));
            res.json({ ok: true });
        } catch (error) {
            res.status(400).json({ error: error.message });
        }
    });

    app.get("/api/public/languages", (req, res) => {
        res.json({ languages: db.prepare("SELECT code, name FROM languages WHERE enabled=1 ORDER BY code").all() });
    });
    app.get("/api/public/translations", (req, res) => {
        const language = String(req.query.language || "en");
        const enabled = db.prepare("SELECT code FROM languages WHERE code=? AND enabled=1").get(language);
        if (!enabled) return res.status(404).json({ error: "Language not found." });
        const rows = db.prepare("SELECT translation_key AS key, value FROM translations WHERE language_code=?").all(language);
        res.json({ translations: Object.fromEntries(rows.map(row => [row.key, row.value])) });
    });
    app.get("/api/public/challenges/active", (req, res) => {
        const now = new Date().toISOString();
        db.prepare("UPDATE challenges SET status='closed', updated_at=? WHERE status='published' AND ends_at <= ?").run(now, now);
        const row = db.prepare(`
            SELECT * FROM challenges WHERE status='published' AND ends_at > ?
            ORDER BY starts_at ASC LIMIT 1
        `).get(now);
        res.json({ challenge: row ? publicChallenge(db, row, String(req.query.language || "en")) : null });
    });
    app.get("/api/public/services", (req, res) => {
        const language = String(req.query.language || "en");
        const overrides = new Map(db.prepare("SELECT translation_key, value FROM translations WHERE language_code=?")
            .all(language).map(item => [item.translation_key, item.value]));
        const rows = db.prepare("SELECT id,title_en,description_en,title_am,description_am,icon FROM services WHERE enabled=1 ORDER BY sort_order,title_en").all();
        res.json({ services: rows.map(row => ({
            id: row.id, icon: row.icon,
            title: overrides.get(`service.${row.id}.title`)
                || (language === "am" && row.title_am ? row.title_am : row.title_en),
            description: overrides.get(`service.${row.id}.description`)
                || (language === "am" && row.description_am ? row.description_am : row.description_en)
        })) });
    });
    app.get("/api/public/contact", (req, res) => {
        const row = db.prepare("SELECT * FROM contact_info WHERE id=1").get();
        const phones = JSON.parse(row.phones_json);
        res.json({ contact: {
            email: row.email,
            phones,
            address: row.address,
            socialLinks: JSON.parse(row.social_links_json)
        } });
    });
    app.get("/api/public/announcements", (req, res) => {
        const now = new Date().toISOString();
        const language = String(req.query.language || "en");
        const overrides = new Map(db.prepare("SELECT translation_key, value FROM translations WHERE language_code=?")
            .all(language).map(item => [item.translation_key, item.value]));
        const rows = db.prepare(`
            SELECT * FROM announcements WHERE status='published'
              AND (starts_at IS NULL OR starts_at <= ?) AND (ends_at IS NULL OR ends_at > ?)
            ORDER BY created_at DESC
        `).all(now, now);
        res.json({ announcements: rows.map(row => ({
            id: row.id,
            title: overrides.get(`announcement.${row.id}.title`)
                || (language === "am" && row.title_am ? row.title_am : row.title_en),
            body: overrides.get(`announcement.${row.id}.body`)
                || (language === "am" && row.body_am ? row.body_am : row.body_en)
        })) });
    });
    app.get("/api/public/banners", (req, res) => {
        const value = db.prepare("SELECT setting_value FROM site_settings WHERE setting_key='banners'").get().setting_value;
        res.json({ banners: JSON.parse(value) });
    });
    const registrationLimiter = rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 10,
        standardHeaders: "draft-8",
        legacyHeaders: false,
        message: { error: "Too many registration attempts. Please try again later." }
    });
    app.post("/api/challenges/:id/registrations", registrationLimiter, (req, res) => {
        try {
            const challenge = db.prepare("SELECT id,status,starts_at,ends_at FROM challenges WHERE id=?").get(req.params.id);
            const now = new Date();
            if (!challenge || challenge.status !== "published" || !challenge.starts_at || !challenge.ends_at
                || now < new Date(challenge.starts_at) || now >= new Date(challenge.ends_at)) {
                return res.status(409).json({ error: "This challenge is not currently accepting registrations." });
            }
            const body = req.body || {};
            const fullName = cleanString(body.fullName, 160, "Full name", true);
            const email = cleanString(body.email, 254, "Email address", true);
            const phone = cleanString(body.phone, 40, "Phone number", true);
            const address = cleanString(body.address, 300, "Address");
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email address.");
            const id = crypto.randomUUID();
            db.prepare("INSERT INTO registrations (id,challenge_id,full_name,email,phone,address,created_at) VALUES (?,?,?,?,?,?,?)")
                .run(id, challenge.id, fullName, email, phone, address, new Date().toISOString());
            res.status(201).json({ ok: true, id });
        } catch (error) {
            res.status(400).json({ error: error.message });
        }
    });

    const staticFiles = new Map([
        ["/", "index.html"], ["/index.html", "index.html"],
        ["/script.js", "script.js"], ["/style.css", "style.css"],
        ["/logo.jpg", "logo.jpg"], ["/challenge-image.jpg", "challenge-image.jpg"],
        ["/admin/", path.join("admin", "index.html")],
        ["/admin/index.html", path.join("admin", "index.html")],
        ["/admin/admin.js", path.join("admin", "admin.js")],
        ["/admin/admin.css", path.join("admin", "admin.css")]
    ]);
    app.get("/admin", (req, res, next) => {
        if (req.path === "/admin") return res.redirect(301, "/admin/");
        next();
    });
    app.get("/admin.html", (req, res) => res.redirect(301, "/admin/"));
    app.get([...staticFiles.keys()], (req, res, next) => {
        const file = staticFiles.get(req.path);
        if (!file) return next();
        res.setHeader("Cache-Control", req.path.startsWith("/admin") ? "no-store" : "no-cache");
        res.sendFile(path.join(ROOT, file), error => {
            if (error && !res.headersSent) next(error);
        });
    });
    app.get("/uploads/:filename", (req, res, next) => {
        if (!/^[a-f0-9-]{36}\.(?:jpg|png|webp)$/.test(req.params.filename)) return res.sendStatus(404);
        const item = db.prepare("SELECT mime_type FROM media WHERE filename=?").get(req.params.filename);
        if (!item) return res.sendStatus(404);
        res.type(item.mime_type);
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.sendFile(path.join(uploadsDir, req.params.filename), error => {
            if (error && !res.headersSent) next(error);
        });
    });

    app.use((req, res) => res.status(404).json({ error: "Not found." }));
    app.use((error, req, res, next) => {
        if (res.headersSent) return next(error);
        if (error instanceof multer.MulterError) {
            return res.status(error.code === "LIMIT_FILE_SIZE" ? 413 : 400)
                .json({ error: error.code === "LIMIT_FILE_SIZE" ? "Images must be 5 MB or smaller." : "Invalid image upload." });
        }
        console.error("Request failed.", error);
        res.status(500).json({ error: "An unexpected server error occurred." });
    });
    return app;
}

if (require.main === module) {
    const app = createApp();
    const port = Number(process.env.PORT || 3000);
    const host = process.env.HOST || "127.0.0.1";
    app.listen(port, host, () => {
        console.log(`Gaber website listening at http://${host}:${port}`);
    });
}

module.exports = { createApp };
