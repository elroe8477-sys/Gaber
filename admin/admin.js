"use strict";

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const loginView = $("#loginView");
const dashboardView = $("#dashboardView");
let csrfToken = "";
let adminUser = null;
let languages = [];
let currentPage = "overview";

function feedback(target, message, success = false) {
    target.textContent = message || "";
    target.classList.toggle("success", Boolean(success && message));
}

function showLogin(message = "") {
    adminUser = null;
    csrfToken = "";
    dashboardView.hidden = true;
    loginView.hidden = false;
    feedback($("#loginFeedback"), message);
}

function showDashboard(user, csrf) {
    adminUser = user;
    csrfToken = csrf;
    $("#adminEmail").textContent = user.email;
    loginView.hidden = true;
    dashboardView.hidden = false;
    showPage("overview");
}

async function request(url, options = {}) {
    const method = options.method || "GET";
    const headers = { Accept: "application/json", ...(options.headers || {}) };
    const init = { credentials: "same-origin", ...options, method, headers };
    if (options.body && !(options.body instanceof FormData) && typeof options.body !== "string") {
        headers["Content-Type"] = "application/json";
        init.body = JSON.stringify(options.body);
    }
    if (!["GET", "HEAD", "OPTIONS"].includes(method) && csrfToken) headers["X-CSRF-Token"] = csrfToken;

    const response = await fetch(url, init);
    const data = await response.json().catch(() => ({}));
    if (response.status === 401 && adminUser) {
        showLogin("Your administrator session expired. Please sign in again.");
    }
    if (!response.ok) throw new Error(data.error || `Request failed (${response.status}).`);
    return data;
}

function setPageTitle(page) {
    const button = $(`.side-nav [data-page="${page}"]`);
    $("#pageTitle").textContent = button ? button.textContent : "Administration";
}

async function showPage(page) {
    currentPage = page;
    $$(".page-panel").forEach(panel => { panel.hidden = panel.id !== `page-${page}`; });
    $$(".side-nav button").forEach(button => button.classList.toggle("active", button.dataset.page === page));
    setPageTitle(page);
    feedback($("#appFeedback"), "");
    try {
        const loaders = {
            overview: loadOverview,
            challenges: loadChallenges,
            participants: loadParticipants,
            content: loadContent,
            languages: loadLanguages,
            media: loadMedia,
            services: loadServices,
            contact: loadContact,
            account: async () => {}
        };
        if (loaders[page]) await loaders[page]();
    } catch (error) {
        feedback($("#appFeedback"), error.message);
    }
}

function makeButton(label, action, danger = false) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    if (danger) button.classList.add("danger");
    button.addEventListener("click", action);
    return button;
}

function addActions(card, actions) {
    const wrapper = document.createElement("div");
    wrapper.className = "record-actions";
    actions.forEach(action => wrapper.append(makeButton(action.label, action.run, action.danger)));
    card.append(wrapper);
}

function makeRecord(title, details = []) {
    const card = document.createElement("article");
    card.className = "record-card";
    const text = document.createElement("div");
    const heading = document.createElement("h3");
    heading.textContent = title;
    text.append(heading);
    details.filter(Boolean).forEach(detail => {
        const paragraph = document.createElement("p");
        paragraph.textContent = detail;
        text.append(paragraph);
    });
    card.append(text);
    return card;
}

function localDateTime(value) {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 16);
}

function displayDate(value) {
    if (!value) return "Not scheduled";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

async function loadOverview() {
    const { counts } = await request("/api/admin/overview");
    $("#metricChallenges").textContent = counts.challenges;
    $("#metricParticipants").textContent = counts.participants;
    $("#metricNewParticipants").textContent = counts.pendingParticipants;
    $("#metricAnnouncements").textContent = counts.announcements;
}

function challengeFormData(challenge) {
    const form = $("#challengeForm");
    const en = challenge.translations.en || {};
    const am = challenge.translations.am || {};
    form.elements.id.value = challenge.id;
    form.elements.titleEn.value = en.title || "";
    form.elements.titleAm.value = am.title || "";
    form.elements.descriptionEn.value = en.description || "";
    form.elements.descriptionAm.value = am.description || "";
    form.elements.objectivesEn.value = en.objectives || "";
    form.elements.objectivesAm.value = am.objectives || "";
    form.elements.instructionsEn.value = en.participationInstructions || "";
    form.elements.instructionsAm.value = am.participationInstructions || "";
    form.elements.translationsOther.value = JSON.stringify(
        Object.fromEntries(Object.entries(challenge.translations).filter(([code]) => !["en", "am"].includes(code))),
        null,
        2
    );
    form.elements.startsAt.value = localDateTime(challenge.startsAt);
    form.elements.endsAt.value = localDateTime(challenge.endsAt);
    form.elements.imageUrl.value = challenge.imageUrl || "";
    form.elements.status.value = challenge.status;
    $("#challengeFormTitle").textContent = "Edit challenge";
    form.hidden = false;
    form.scrollIntoView({ behavior: "smooth", block: "start" });
}

function clearChallengeForm() {
    $("#challengeForm").reset();
    $("#challengeForm").elements.id.value = "";
    $("#challengeFormTitle").textContent = "New challenge";
    $("#challengeForm").hidden = true;
}

async function loadChallenges() {
    const { challenges } = await request("/api/admin/challenges");
    const list = $("#challengeList");
    list.replaceChildren();
    if (!challenges.length) {
        list.textContent = "No challenges have been created.";
        return;
    }
    challenges.forEach(challenge => {
        const en = challenge.translations.en || {};
        const card = makeRecord(en.title || "(Untitled challenge)", [
            `Status: ${challenge.status}`,
            `Starts: ${displayDate(challenge.startsAt)} · Ends: ${displayDate(challenge.endsAt)}`,
            `Registrations: ${challenge.registrationCount === undefined ? "View participants tab" : challenge.registrationCount}`
        ]);
        if (challenge.imageUrl) {
            const imageUrl = document.createElement("p");
            imageUrl.textContent = `Image: ${challenge.imageUrl}`;
            card.firstElementChild.append(imageUrl);
        }
        addActions(card, [
            { label: "Edit", run: () => challengeFormData(challenge) },
            { label: "Delete", danger: true, run: async () => {
                if (!window.confirm(`Delete "${en.title || "this challenge"}" and its registrations?`)) return;
                try {
                    await request(`/api/admin/challenges/${encodeURIComponent(challenge.id)}`, { method: "DELETE" });
                    await loadChallenges();
                    feedback($("#appFeedback"), "Challenge deleted.", true);
                } catch (error) { feedback($("#appFeedback"), error.message); }
            } }
        ]);
        list.append(card);
    });
}

$("#newChallengeButton").addEventListener("click", () => {
    clearChallengeForm();
    $("#challengeForm").hidden = false;
    $("#challengeForm").scrollIntoView({ behavior: "smooth", block: "start" });
});
$("#cancelChallengeButton").addEventListener("click", clearChallengeForm);
$("#challengeForm").addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    try {
        const otherTranslations = JSON.parse(values.translationsOther || "{}");
        if (!otherTranslations || typeof otherTranslations !== "object" || Array.isArray(otherTranslations)) {
            throw new Error("Other language translations must be a JSON object.");
        }
        const payload = {
            status: values.status,
            startsAt: values.startsAt || null,
            endsAt: values.endsAt || null,
            imageUrl: values.imageUrl,
            translations: {
            en: {
                title: values.titleEn,
                description: values.descriptionEn,
                objectives: values.objectivesEn,
                participationInstructions: values.instructionsEn
            },
            am: {
                title: values.titleAm,
                description: values.descriptionAm,
                objectives: values.objectivesAm,
                participationInstructions: values.instructionsAm
            },
            ...otherTranslations
            }
        };
        const id = values.id;
        await request(id ? `/api/admin/challenges/${encodeURIComponent(id)}` : "/api/admin/challenges", {
            method: id ? "PUT" : "POST", body: payload
        });
        clearChallengeForm();
        await loadChallenges();
        feedback($("#appFeedback"), "Challenge saved.", true);
    } catch (error) { feedback($("#appFeedback"), error.message); }
});

async function loadParticipants() {
    const { registrations } = await request("/api/admin/registrations");
    const tbody = $("#participantRows");
    tbody.replaceChildren();
    if (!registrations.length) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");
        cell.colSpan = 7;
        cell.textContent = "No participant registrations yet.";
        row.append(cell);
        tbody.append(row);
        return;
    }
    registrations.forEach(person => {
        const row = document.createElement("tr");
        const name = document.createElement("td");
        name.textContent = person.fullName;
        const challenge = document.createElement("td");
        challenge.textContent = person.challengeTitle || "Challenge";
        const contact = document.createElement("td");
        contact.textContent = `${person.email}\n${person.phone}`;
        const address = document.createElement("td");
        address.textContent = person.address || "—";
        const created = document.createElement("td");
        created.textContent = displayDate(person.createdAt);
        const statusCell = document.createElement("td");
        const select = document.createElement("select");
        [["new", "New"], ["contacted", "Contacted"], ["complete", "Complete"]].forEach(([value, label]) => {
            const option = document.createElement("option");
            option.value = value;
            option.textContent = label;
            select.append(option);
        });
        select.value = person.status;
        select.addEventListener("change", async () => {
            try {
                await request(`/api/admin/registrations/${encodeURIComponent(person.id)}`, {
                    method: "PUT", body: { status: select.value }
                });
                feedback($("#appFeedback"), "Participant status updated.", true);
            } catch (error) { feedback($("#appFeedback"), error.message); }
        });
        statusCell.append(select);
        const actionCell = document.createElement("td");
        actionCell.append(makeButton("Delete", async () => {
            if (!window.confirm(`Delete the registration for ${person.fullName}?`)) return;
            try {
                await request(`/api/admin/registrations/${encodeURIComponent(person.id)}`, { method: "DELETE" });
                await loadParticipants();
                feedback($("#appFeedback"), "Registration deleted.", true);
            } catch (error) { feedback($("#appFeedback"), error.message); }
        }, true));
        row.append(name, challenge, contact, address, created, statusCell, actionCell);
        tbody.append(row);
    });
}

async function loadLanguageOptions(select, selectedCode) {
    const result = await request("/api/admin/languages");
    languages = result.languages;
    select.replaceChildren();
    languages.forEach(language => {
        const option = document.createElement("option");
        option.value = language.code;
        option.textContent = `${language.name} (${language.code})${language.enabled ? "" : " — disabled"}`;
        select.append(option);
    });
    if (selectedCode && languages.some(item => item.code === selectedCode)) select.value = selectedCode;
}

async function loadContent() {
    const select = $("#translationLanguage");
    const current = select.value || "am";
    await loadLanguageOptions(select, current);
    await loadTranslationsFor(select.value);
    await loadAnnouncements();
}

async function loadTranslationsFor(code) {
    const { translations } = await request(`/api/admin/translations/${encodeURIComponent(code)}`);
    $("#translationJson").value = JSON.stringify(translations, null, 2);
}
$("#translationLanguage").addEventListener("change", event => loadTranslationsFor(event.target.value).catch(error => feedback($("#appFeedback"), error.message)));
$("#translationForm").addEventListener("submit", async event => {
    event.preventDefault();
    try {
        const translations = JSON.parse($("#translationJson").value || "{}");
        await request(`/api/admin/translations/${encodeURIComponent($("#translationLanguage").value)}`, {
            method: "PUT", body: { translations }
        });
        feedback($("#appFeedback"), "Translations saved.", true);
    } catch (error) {
        feedback($("#appFeedback"), error instanceof SyntaxError ? "Translations must be valid JSON." : error.message);
    }
});

function clearAnnouncementForm() {
    const form = $("#announcementForm");
    form.reset();
    form.elements.id.value = "";
    form.hidden = true;
}
async function loadAnnouncements() {
    const { announcements } = await request("/api/admin/announcements");
    const list = $("#announcementList");
    list.replaceChildren();
    if (!announcements.length) {
        list.textContent = "No announcements have been created.";
        return;
    }
    announcements.forEach(item => {
        const card = makeRecord(item.titleEn, [
            `Status: ${item.status}`,
            item.bodyEn,
            `Starts: ${displayDate(item.startsAt)} · Ends: ${displayDate(item.endsAt)}`
        ]);
        addActions(card, [
            { label: "Edit", run: () => {
                const form = $("#announcementForm");
                form.elements.id.value = item.id;
                form.elements.titleEn.value = item.titleEn;
                form.elements.titleAm.value = item.titleAm;
                form.elements.bodyEn.value = item.bodyEn;
                form.elements.bodyAm.value = item.bodyAm;
                form.elements.startsAt.value = localDateTime(item.startsAt);
                form.elements.endsAt.value = localDateTime(item.endsAt);
                form.elements.status.value = item.status;
                form.hidden = false;
                form.scrollIntoView({ behavior: "smooth", block: "start" });
            } },
            { label: "Delete", danger: true, run: async () => {
                if (!window.confirm(`Delete "${item.titleEn}"?`)) return;
                try {
                    await request(`/api/admin/announcements/${encodeURIComponent(item.id)}`, { method: "DELETE" });
                    await loadAnnouncements();
                    feedback($("#appFeedback"), "Announcement deleted.", true);
                } catch (error) { feedback($("#appFeedback"), error.message); }
            } }
        ]);
        list.append(card);
    });
}
$("#newAnnouncementButton").addEventListener("click", () => {
    clearAnnouncementForm();
    $("#announcementForm").hidden = false;
});
$("#cancelAnnouncementButton").addEventListener("click", clearAnnouncementForm);
$("#announcementForm").addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    const payload = {
        titleEn: values.titleEn, titleAm: values.titleAm, bodyEn: values.bodyEn, bodyAm: values.bodyAm,
        status: values.status, startsAt: values.startsAt || null, endsAt: values.endsAt || null
    };
    try {
        const id = values.id;
        await request(id ? `/api/admin/announcements/${encodeURIComponent(id)}` : "/api/admin/announcements", {
            method: id ? "PUT" : "POST", body: payload
        });
        clearAnnouncementForm();
        await loadAnnouncements();
        feedback($("#appFeedback"), "Announcement saved.", true);
    } catch (error) { feedback($("#appFeedback"), error.message); }
});

async function loadLanguages() {
    await loadLanguageOptions($("#translationLanguage"));
    const { languages: items } = await request("/api/admin/languages");
    const list = $("#languageList");
    list.replaceChildren();
    items.forEach(item => {
        const card = makeRecord(`${item.name} (${item.code})`, [item.enabled ? "Available to public visitors" : "Hidden from public visitors"]);
        const actions = [];
        actions.push({
            label: item.enabled ? "Disable" : "Enable",
            run: async () => {
                try {
                    await request(`/api/admin/languages/${encodeURIComponent(item.code)}`, {
                        method: "PUT", body: { name: item.name, enabled: !item.enabled }
                    });
                    await loadLanguages();
                    feedback($("#appFeedback"), "Language updated.", true);
                } catch (error) { feedback($("#appFeedback"), error.message); }
            }
        });
        if (!["en", "am"].includes(item.code)) actions.push({
            label: "Delete", danger: true, run: async () => {
                if (!window.confirm(`Delete language ${item.name}?`)) return;
                try {
                    await request(`/api/admin/languages/${encodeURIComponent(item.code)}`, { method: "DELETE" });
                    await loadLanguages();
                } catch (error) { feedback($("#appFeedback"), error.message); }
            }
        });
        addActions(card, actions);
        list.append(card);
    });
}
$("#languageForm").addEventListener("submit", async event => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    try {
        await request("/api/admin/languages", { method: "POST", body: values });
        event.currentTarget.reset();
        await loadLanguages();
        feedback($("#appFeedback"), "Language added.", true);
    } catch (error) { feedback($("#appFeedback"), error.message); }
});

async function loadMedia() {
    const [{ media }, { banners }] = await Promise.all([
        request("/api/admin/media"), request("/api/admin/banners")
    ]);
    $("#bannersInput").value = banners.join("\n");
    const grid = $("#mediaGrid");
    grid.replaceChildren();
    if (!media.length) {
        grid.textContent = "No uploaded images yet.";
        return;
    }
    media.forEach(item => {
        const card = document.createElement("article");
        card.className = "media-card";
        const image = document.createElement("img");
        image.src = item.url;
        image.alt = item.originalName;
        image.loading = "lazy";
        const name = document.createElement("p");
        name.textContent = item.originalName;
        const url = document.createElement("p");
        url.textContent = item.url;
        const actions = document.createElement("div");
        actions.className = "record-actions";
        actions.append(makeButton("Use as challenge image", () => {
            showPage("challenges");
            clearChallengeForm();
            $("#challengeForm").hidden = false;
            $("#challengeForm").elements.imageUrl.value = item.url;
            $("#challengeForm").scrollIntoView({ behavior: "smooth", block: "start" });
        }));
        actions.append(makeButton("Use as banner", () => {
            const lines = $("#bannersInput").value.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
            if (!lines.includes(item.url)) lines.push(item.url);
            $("#bannersInput").value = lines.slice(0, 5).join("\n");
            feedback($("#appFeedback"), "Image added to the banner list. Save banners to publish.", true);
        }));
        actions.append(makeButton("Delete", async () => {
            if (!window.confirm(`Delete ${item.originalName}?`)) return;
            try {
                await request(`/api/admin/media/${encodeURIComponent(item.id)}`, { method: "DELETE" });
                await loadMedia();
            } catch (error) { feedback($("#appFeedback"), error.message); }
        }, true));
        card.append(image, name, url, actions);
        grid.append(card);
    });
}
$("#mediaForm").addEventListener("submit", async event => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    try {
        await request("/api/admin/media", { method: "POST", body: formData });
        event.currentTarget.reset();
        await loadMedia();
        feedback($("#appFeedback"), "Image uploaded.", true);
    } catch (error) { feedback($("#appFeedback"), error.message); }
});
$("#bannersForm").addEventListener("submit", async event => {
    event.preventDefault();
    const banners = $("#bannersInput").value.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    try {
        await request("/api/admin/banners", { method: "PUT", body: { banners } });
        feedback($("#appFeedback"), "Hero banners saved.", true);
    } catch (error) { feedback($("#appFeedback"), error.message); }
});

function clearServiceForm() {
    const form = $("#serviceForm");
    form.reset();
    form.elements.id.value = "";
    form.elements.enabled.checked = true;
    form.elements.icon.value = "✦";
    form.elements.sortOrder.value = "0";
    $("#serviceFormTitle").textContent = "Add a service or development sector";
}
async function loadServices() {
    const { services } = await request("/api/admin/services");
    const list = $("#serviceList");
    list.replaceChildren();
    if (!services.length) {
        list.textContent = "No admin-managed services yet. The public website will keep its built-in sector list until you add services.";
        return;
    }
    services.forEach(service => {
        const card = makeRecord(service.titleEn, [
            service.descriptionEn,
            service.titleAm ? `Amharic: ${service.titleAm}` : "No Amharic translation yet",
            service.enabled ? "Visible" : "Hidden"
        ]);
        addActions(card, [
            { label: "Edit", run: () => {
                const form = $("#serviceForm");
                form.elements.id.value = service.id;
                form.elements.titleEn.value = service.titleEn;
                form.elements.descriptionEn.value = service.descriptionEn;
                form.elements.titleAm.value = service.titleAm;
                form.elements.descriptionAm.value = service.descriptionAm;
                form.elements.icon.value = service.icon;
                form.elements.sortOrder.value = String(service.sortOrder);
                form.elements.enabled.checked = Boolean(service.enabled);
                $("#serviceFormTitle").textContent = "Edit service";
                form.scrollIntoView({ behavior: "smooth", block: "start" });
            } },
            { label: "Delete", danger: true, run: async () => {
                if (!window.confirm(`Delete "${service.titleEn}"?`)) return;
                try {
                    await request(`/api/admin/services/${encodeURIComponent(service.id)}`, { method: "DELETE" });
                    await loadServices();
                } catch (error) { feedback($("#appFeedback"), error.message); }
            } }
        ]);
        list.append(card);
    });
}
$("#serviceForm").addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    const payload = {
        ...values, enabled: form.elements.enabled.checked,
        sortOrder: Number.parseInt(values.sortOrder, 10) || 0
    };
    try {
        const id = values.id;
        await request(id ? `/api/admin/services/${encodeURIComponent(id)}` : "/api/admin/services", {
            method: id ? "PUT" : "POST", body: payload
        });
        clearServiceForm();
        await loadServices();
        feedback($("#appFeedback"), "Service saved.", true);
    } catch (error) { feedback($("#appFeedback"), error.message); }
});
$("#cancelServiceButton").addEventListener("click", clearServiceForm);

async function loadContact() {
    const { contact } = await request("/api/admin/contact");
    const form = $("#contactForm");
    form.elements.email.value = contact.email || "";
    form.elements.phones.value = (contact.phones || []).join("\n");
    form.elements.address.value = contact.address || "";
    form.elements.socialLinks.value = (contact.socialLinks || []).map(item => `${item.label} | ${item.url}`).join("\n");
}
$("#contactForm").addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    try {
        const values = Object.fromEntries(new FormData(form));
        const socialLinks = values.socialLinks.split(/\r?\n/).filter(Boolean).map(line => {
            const separator = line.indexOf("|");
            if (separator < 1) throw new Error("Write each social link as: label | https://…");
            return { label: line.slice(0, separator).trim(), url: line.slice(separator + 1).trim() };
        });
        await request("/api/admin/contact", {
            method: "PUT",
            body: {
                email: values.email,
                phones: values.phones.split(/\r?\n/).map(item => item.trim()).filter(Boolean),
                address: values.address,
                socialLinks
            }
        });
        feedback($("#appFeedback"), "Contact information saved.", true);
    } catch (error) { feedback($("#appFeedback"), error.message); }
});

$("#passwordForm").addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    if (values.newPassword !== values.confirmPassword) {
        feedback($("#appFeedback"), "The new passwords do not match.");
        return;
    }
    try {
        await request("/api/admin/password", {
            method: "PUT",
            body: { currentPassword: values.currentPassword, newPassword: values.newPassword }
        });
        form.reset();
        feedback($("#appFeedback"), "Password changed. Other active sessions were signed out.", true);
    } catch (error) { feedback($("#appFeedback"), error.message); }
});

$("#loginForm").addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const submit = $("button[type=submit]", form);
    submit.disabled = true;
    feedback($("#loginFeedback"), "");
    try {
        const data = await request("/api/admin/login", {
            method: "POST",
            body: Object.fromEntries(new FormData(form))
        });
        form.reset();
        showDashboard(data.user, data.csrfToken);
    } catch (error) { feedback($("#loginFeedback"), error.message); }
    finally { submit.disabled = false; }
});

$("#logoutButton").addEventListener("click", async () => {
    try {
        await request("/api/admin/logout", { method: "POST" });
        showLogin("You have signed out.");
    } catch (error) { feedback($("#appFeedback"), error.message); }
});
$$(".side-nav [data-page]").forEach(button => button.addEventListener("click", () => showPage(button.dataset.page)));

async function initialize() {
    try {
        const session = await request("/api/admin/session");
        showDashboard(session.user, session.csrfToken);
    } catch (error) {
        if (/Authentication required/.test(error.message)) showLogin();
        else showLogin(`Could not connect to the admin service: ${error.message}`);
    }
}
initialize();
