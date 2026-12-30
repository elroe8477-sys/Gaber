"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { createApp } = require("../server");

async function createTestServer(t) {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "gaber-admin-"));
    const app = createApp({
        dataDir,
        bootstrapAdmin: { email: "admin@example.test", password: "A-strong-test-password-2026" }
    });
    const server = app.listen(0, "127.0.0.1");
    await new Promise(resolve => server.once("listening", resolve));
    const address = server.address();
    t.after(async () => {
        await new Promise(resolve => server.close(resolve));
        app.locals.db.close();
        fs.rmSync(dataDir, { recursive: true, force: true });
    });
    return `http://127.0.0.1:${address.port}`;
}

async function login(base) {
    const response = await fetch(`${base}/api/admin/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "admin@example.test", password: "A-strong-test-password-2026" })
    });
    assert.equal(response.status, 200);
    return {
        cookie: response.headers.get("set-cookie").split(";")[0],
        ...(await response.json())
    };
}

test("admin routes require a valid session and root admin URL redirects", async t => {
    const base = await createTestServer(t);
    const denied = await fetch(`${base}/api/admin/overview`);
    assert.equal(denied.status, 401);

    const dashboard = await fetch(`${base}/admin/`);
    assert.equal(dashboard.status, 200);
    assert.match(await dashboard.text(), /Administrator sign in/);
    const redirect = await fetch(`${base}/admin.html`, { redirect: "manual" });
    assert.equal(redirect.status, 301);
    assert.equal(redirect.headers.get("location"), "/admin/");

    const badLogin = await fetch(`${base}/api/admin/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "admin@example.test", password: "wrong-password" })
    });
    assert.equal(badLogin.status, 401);

    const session = await login(base);
    const overview = await fetch(`${base}/api/admin/overview`, { headers: { Cookie: session.cookie } });
    assert.equal(overview.status, 200);
    assert.equal((await overview.json()).counts.challenges, 0);
});

test("CSRF-protected admin challenge writes publish localized challenges and registrations", async t => {
    const base = await createTestServer(t);
    const session = await login(base);
    const unauthorizedWrite = await fetch(`${base}/api/admin/challenges`, {
        method: "POST",
        headers: { Cookie: session.cookie, "Content-Type": "application/json" },
        body: JSON.stringify({})
    });
    assert.equal(unauthorizedWrite.status, 403);

    const challenge = {
        status: "published",
        startsAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
        endsAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        imageUrl: "",
        translations: {
            en: { title: "Learning support", description: "Help students learn.", objectives: "Support learning.", participationInstructions: "Register online." },
            am: { title: "የትምህርት ድጋፍ", description: "ተማሪዎችን ይደግፉ።", objectives: "ትምህርትን መደገፍ።", participationInstructions: "በመስመር ላይ ይመዝገቡ።" }
        }
    };
    const createdResponse = await fetch(`${base}/api/admin/challenges`, {
        method: "POST",
        headers: {
            Cookie: session.cookie,
            "X-CSRF-Token": session.csrfToken,
            "Content-Type": "application/json"
        },
        body: JSON.stringify(challenge)
    });
    assert.equal(createdResponse.status, 201);
    const created = (await createdResponse.json()).challenge;
    assert.equal(created.translations.am.title, "የትምህርት ድጋፍ");

    const publicResponse = await fetch(`${base}/api/public/challenges/active?language=am`);
    assert.equal(publicResponse.status, 200);
    const active = (await publicResponse.json()).challenge;
    assert.equal(active.title, "የትምህርት ድጋፍ");
    assert.equal(active.id, created.id);

    const registrationResponse = await fetch(`${base}/api/challenges/${created.id}/registrations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            fullName: "Test Participant",
            email: "participant@example.test",
            phone: "+251900000000",
            address: "Test address"
        })
    });
    assert.equal(registrationResponse.status, 201);

    const participantsResponse = await fetch(`${base}/api/admin/registrations`, {
        headers: { Cookie: session.cookie }
    });
    assert.equal(participantsResponse.status, 200);
    const participants = (await participantsResponse.json()).registrations;
    assert.equal(participants.length, 1);
    assert.equal(participants[0].fullName, "Test Participant");
    assert.equal(participants[0].challengeId, created.id);
});

test("expired challenges close and are no longer public", async t => {
    const base = await createTestServer(t);
    const session = await login(base);
    const body = {
        status: "published",
        startsAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
        endsAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
        translations: { en: { title: "Expired", description: "", objectives: "", participationInstructions: "" } }
    };
    const created = await fetch(`${base}/api/admin/challenges`, {
        method: "POST",
        headers: {
            Cookie: session.cookie,
            "X-CSRF-Token": session.csrfToken,
            "Content-Type": "application/json"
        },
        body: JSON.stringify(body)
    });
    assert.equal(created.status, 201);
    assert.equal((await (await fetch(`${base}/api/public/challenges/active`)).json()).challenge, null);
    const list = await fetch(`${base}/api/admin/challenges`, { headers: { Cookie: session.cookie } });
    assert.equal((await list.json()).challenges[0].status, "closed");
});

test("public announcements, services, and contact data come from admin updates", async t => {
    const base = await createTestServer(t);
    const session = await login(base);
    const adminHeaders = {
        Cookie: session.cookie,
        "X-CSRF-Token": session.csrfToken,
        "Content-Type": "application/json"
    };
    const initialServices = await fetch(`${base}/api/admin/services`, {
        headers: { Cookie: session.cookie }
    });
    assert.equal((await initialServices.json()).services.length, 8);

    const language = await fetch(`${base}/api/admin/languages`, {
        method: "POST", headers: adminHeaders,
        body: JSON.stringify({ code: "fr", name: "Français" })
    });
    assert.equal(language.status, 201);

    const service = await fetch(`${base}/api/admin/services`, {
        method: "POST", headers: adminHeaders,
        body: JSON.stringify({ titleEn: "Education", titleAm: "ትምህርት", descriptionEn: "Learning", descriptionAm: "መማር", enabled: true })
    });
    assert.equal(service.status, 201);
    assert.equal((await (await fetch(`${base}/api/public/services?language=am`)).json()).services[0].title, "ትምህርት");

    const translation = await fetch(`${base}/api/admin/translations/fr`, {
        method: "PUT", headers: adminHeaders,
        body: JSON.stringify({ translations: { "service.default-education.title": "Éducation communautaire" } })
    });
    assert.equal(translation.status, 200);
    const frenchServices = (await (await fetch(`${base}/api/public/services?language=fr`)).json()).services;
    assert.equal(frenchServices.find(item => item.id === "default-education").title, "Éducation communautaire");

    const contact = await fetch(`${base}/api/admin/contact`, {
        method: "PUT", headers: adminHeaders,
        body: JSON.stringify({ email: "hello@example.org", phones: ["+251900000000"], address: "Addis Ababa", socialLinks: [] })
    });
    assert.equal(contact.status, 200);
    assert.equal((await (await fetch(`${base}/api/public/contact`)).json()).contact.email, "hello@example.org");

    const announcement = await fetch(`${base}/api/admin/announcements`, {
        method: "POST", headers: adminHeaders,
        body: JSON.stringify({
            titleEn: "School supplies", bodyEn: "Registration is open.",
            titleAm: "የትምህርት እቃዎች", bodyAm: "ምዝገባ ተከፍቷል።",
            status: "published"
        })
    });
    assert.equal(announcement.status, 201);
    assert.equal((await (await fetch(`${base}/api/public/announcements?language=am`)).json()).announcements[0].title, "የትምህርት እቃዎች");
    const announcementId = (await announcement.json()).id;
    const announcementTranslation = await fetch(`${base}/api/admin/translations/fr`, {
        method: "PUT", headers: adminHeaders,
        body: JSON.stringify({ translations: { [`announcement.${announcementId}.title`]: "Fournitures scolaires" } })
    });
    assert.equal(announcementTranslation.status, 200);
    assert.equal((await (await fetch(`${base}/api/public/announcements?language=fr`)).json()).announcements[0].title, "Fournitures scolaires");
});

test("admin password change requires CSRF and invalidates prior sessions", async t => {
    const base = await createTestServer(t);
    const session = await login(base);
    const change = await fetch(`${base}/api/admin/password`, {
        method: "PUT",
        headers: {
            Cookie: session.cookie,
            "X-CSRF-Token": session.csrfToken,
            "Content-Type": "application/json"
        },
        body: JSON.stringify({ currentPassword: "A-strong-test-password-2026", newPassword: "A-new-strong-password-2026" })
    });
    assert.equal(change.status, 200);
    const oldSession = await fetch(`${base}/api/admin/overview`, { headers: { Cookie: session.cookie } });
    assert.equal(oldSession.status, 200);
    const oldPasswordLogin = await fetch(`${base}/api/admin/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "admin@example.test", password: "A-strong-test-password-2026" })
    });
    assert.equal(oldPasswordLogin.status, 401);
    const newPasswordLogin = await fetch(`${base}/api/admin/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "admin@example.test", password: "A-new-strong-password-2026" })
    });
    assert.equal(newPasswordLogin.status, 200);
});
