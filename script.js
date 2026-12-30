const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const API_BASE_URL = (window.GABER_CONFIG && window.GABER_CONFIG.apiBaseUrl || "").replace(/\/$/, "");
const apiUrl = path => `${API_BASE_URL}${path}`;
let language = "en";
let extraTranslations = {};
let challenge = null;
let countdownTimer = null;
let currentSlide = 0;
let storyIndex = 0;

const messages = {
    en: {
        "brand.tagline": "Supporting people and communities",
        "nav.home": "Home", "nav.about": "About", "nav.services": "Our work",
        "nav.challenge": "Current challenge", "nav.stories": "Stories", "nav.contact": "Contact",
        "language.label": "Choose language",
        "hero.eyebrow": "GABER • PEOPLE • POSSIBILITY",
        "hero.title": "Together, we can build a brighter future.",
        "hero.copy": "We work alongside people and communities to expand opportunity, strengthen well-being and create lasting, locally led change.",
        "hero.explore": "Explore our work", "hero.challenge": "Join the current challenge",
        "about.eyebrow": "WHO WE ARE", "about.title": "A stronger future starts with people.",
        "about.copy": "Gaber is a community-focused organization working across development sectors. We listen to local priorities and bring people, partners and practical support together so individuals and communities can thrive.",
        "about.link": "Connect with our team →",
        "about.highlight": "Every community has strengths. We help create the opportunities for them to grow.",
        "services.eyebrow": "HOW WE SUPPORT COMMUNITIES",
        "services.title": "Our work spans the issues that shape everyday life.",
        "services.copy": "Our focus is guided by community needs and can grow as those needs change.",
        "sector.education.title": "Education & learning",
        "sector.education.copy": "Opening pathways to learning, school participation and lifelong opportunity.",
        "sector.empowerment.title": "Girls’ & women’s empowerment",
        "sector.empowerment.copy": "Supporting dignity, agency, equality and opportunity for girls and women.",
        "sector.health.title": "Health & well-being",
        "sector.health.copy": "Promoting healthier lives and stronger community well-being.",
        "sector.youth.title": "Youth development",
        "sector.youth.copy": "Helping young people build confidence, skills and a voice in their future.",
        "sector.community.title": "Community development",
        "sector.community.copy": "Working together on locally led solutions and resilient communities.",
        "sector.humanitarian.title": "Social & humanitarian support",
        "sector.humanitarian.copy": "Connecting people facing hardship with responsive social support.",
        "sector.skills.title": "Skills & livelihoods",
        "sector.skills.copy": "Building practical skills and pathways to meaningful employment.",
        "sector.environment.title": "Environment & sustainability",
        "sector.environment.copy": "Supporting environmental stewardship and sustainable local development.",
        "challenge.eyebrow": "THE CURRENT CHALLENGE",
        "challenge.description": "Help girls stay in school by supporting access to reusable sanitary pads and menstrual health resources.",
        "challenge.statusLabel": "Status", "challenge.countdownLabel": "Time remaining",
        "challenge.objectives": "Objectives & details",
        "challenge.objectivesCopy": "Support menstrual health, dignity and continued learning for girls.",
        "challenge.howTo": "How to participate",
        "challenge.instructionsCopy": "Register your interest using the form. The challenge team will share participation details when the campaign schedule is confirmed.",
        "challenge.registerTitle": "Register to participate or support",
        "challenge.schedule": "Schedule to be announced",
        "challenge.upcoming": "Upcoming", "challenge.active": "In progress",
        "challenge.ended": "Challenge ended", "challenge.endsIn": "Time remaining",
        "challenge.startsIn": "Starts in", "challenge.unavailable": "Live challenge details are unavailable. Registration cannot be submitted right now.",
        "challenge.serverError": "We could not load challenge details. Please try again later.",
        "challenge.registrationOpen": "Registration is open.",
        "challenge.registrationClosed": "This challenge is not currently accepting registrations.",
        "form.name": "Full name", "form.email": "Email address", "form.phone": "Phone number",
        "form.address": "Address (optional)", "form.submit": "Submit registration",
        "form.privacy": "Your details are sent to the organization’s registration service and are not saved in this browser.",
        "form.sending": "Submitting…", "form.success": "Thank you. Your registration has been received.",
        "form.failure": "We could not submit your registration. Please try again later.",
        "form.backendUnavailable": "Registration is unavailable because the secure registration service is not connected.",
        "stories.eyebrow": "PEOPLE AND PROGRESS", "stories.title": "Change is built together.",
        "stories.copy": "Discover the people, partnerships and ideas that move our work forward.",
        "stories.category": "Community stories", "stories.cardTitle": "Learning opens doors",
        "stories.cardTitle2": "Small actions, lasting change",
        "stories.cardTitle3": "A future shaped by youth", "stories.read": "Read story →",
        "contact.eyebrow": "LET’S WORK TOGETHER", "contact.title": "We’d love to hear from you.",
        "contact.copy": "Reach out to ask a question, explore a partnership or learn how to take part.",
        "contact.unavailable": "Official contact information is currently unavailable.",
        "contact.email": "Email", "contact.phone": "Phone", "contact.address": "Office",
        "contact.social": "Follow us",
        "footer.tagline": "Together for people and communities.",
        "announcements.eyebrow": "UPDATES FROM GABER",
        "announcements.title": "Community announcements"
    },
    am: {
        "brand.tagline": "ሰዎችንና ማህበረሰቦችን መደገፍ",
        "nav.home": "መነሻ", "nav.about": "ስለ እኛ", "nav.services": "ሥራችን",
        "nav.challenge": "የአሁኑ ዘመቻ", "nav.stories": "ታሪኮች", "nav.contact": "ያግኙን",
        "language.label": "ቋንቋ ይምረጡ",
        "hero.eyebrow": "ጋበር • ሰዎች • ዕድል",
        "hero.title": "በአንድነት የተሻለ ወደፊት እንገንባ።",
        "hero.copy": "ዕድሎችን ለማስፋፋት፣ ደህንነትን ለማጠናከርና ዘላቂ በአካባቢው የሚመራ ለውጥ ለማምጣት ከሰዎችና ማህበረሰቦች ጋር እንሰራለን።",
        "hero.explore": "ሥራችንን ይመልከቱ", "hero.challenge": "በአሁኑ ዘመቻ ይሳተፉ",
        "about.eyebrow": "ማን ነን", "about.title": "ጠንካራ ወደፊት የሚጀምረው ከሰዎች ነው።",
        "about.copy": "ጋበር በተለያዩ የልማት ዘርፎች የሚሰራ ማህበረሰብን ያማከለ ድርጅት ነው። የአካባቢውን ቅድሚያዎች በማዳመጥ ሰዎችን፣ አጋሮችንና ተግባራዊ ድጋፍን እናገናኛለን።",
        "about.link": "ከቡድናችን ጋር ይገናኙ →",
        "about.highlight": "እያንዳንዱ ማህበረሰብ ጥንካሬ አለው። እነዚህ ጥንካሬዎች እንዲያድጉ ዕድሎችን እንፈጥራለን።",
        "services.eyebrow": "ማህበረሰቦችን እንዴት እንደምንደግፍ",
        "services.title": "ሥራችን የዕለት ተዕለት ሕይወትን በሚነኩ ጉዳዮች ላይ ያተኩራል።",
        "services.copy": "ትኩረታችን በማህበረሰቦች ፍላጎት የሚመራ ሲሆን ፍላጎቶቹ ሲቀየሩ አቅጣጫችንም ይስተካከላል።",
        "sector.education.title": "ትምህርትና የመማር ዕድሎች",
        "sector.education.copy": "የመማር፣ የትምህርት ተሳትፎና የሕይወት ዕድሎችን ማስፋፋት።",
        "sector.empowerment.title": "የሴቶችና የልጃገረዶች ማብቃት",
        "sector.empowerment.copy": "ለሴቶችና ለልጃገረዶች ክብርን፣ እኩልነትንና ዕድልን መደገፍ።",
        "sector.health.title": "ጤናና ደህንነት",
        "sector.health.copy": "ጤናማ ኑሮንና የማህበረሰብ ደህንነትን ማበረታታት።",
        "sector.youth.title": "የወጣቶች እድገት",
        "sector.youth.copy": "ወጣቶች በራስ መተማመን፣ ክህሎትና የወደፊት ድምፅ እንዲኖራቸው መደገፍ።",
        "sector.community.title": "የማህበረሰብ ልማት",
        "sector.community.copy": "በአካባቢው በሚመሩ መፍትሄዎችና በጠንካራ ማህበረሰቦች ላይ በጋራ መስራት።",
        "sector.humanitarian.title": "ማህበራዊና ሰብዓዊ ድጋፍ",
        "sector.humanitarian.copy": "ችግር የገጠማቸውን ሰዎች ከሚያስፈልጋቸው ማህበራዊ ድጋፍ ጋር ማገናኘት።",
        "sector.skills.title": "ክህሎትና የኑሮ ዘዴዎች",
        "sector.skills.copy": "ተግባራዊ ክህሎቶችንና ወደ ትርጉም ያለው ሥራ የሚያደርሱ ዕድሎችን ማጠናከር።",
        "sector.environment.title": "አካባቢና ዘላቂነት",
        "sector.environment.copy": "የአካባቢ ጥበቃንና ዘላቂ የአካባቢ ልማትን መደገፍ።",
        "challenge.eyebrow": "የአሁኑ ዘመቻ",
        "challenge.description": "እንደገና ጥቅም ላይ የሚውሉ የወር አበባ ንጽህና ፓዶችንና የጤና መረጃን በመደገፍ ልጃገረዶች ትምህርታቸውን እንዲቀጥሉ ይርዷቸው።",
        "challenge.statusLabel": "ሁኔታ", "challenge.countdownLabel": "የቀረው ጊዜ",
        "challenge.objectives": "ዓላማዎችና ዝርዝሮች",
        "challenge.objectivesCopy": "የልጃገረዶችን የወር አበባ ጤና፣ ክብርና ትምህርት መደገፍ።",
        "challenge.howTo": "እንዴት መሳተፍ ይቻላል",
        "challenge.instructionsCopy": "በቅጹ ላይ ፍላጎትዎን ይመዝግቡ። የዘመቻው ቀን ሲረጋገጥ የተሳትፎ ዝርዝሮች ይጋራሉ።",
        "challenge.registerTitle": "ለመሳተፍ ወይም ለመደገፍ ይመዝገቡ",
        "challenge.schedule": "የዘመቻው ቀን በቅርቡ ይገለጻል",
        "challenge.upcoming": "ይመጣል", "challenge.active": "በሂደት ላይ",
        "challenge.ended": "ዘመቻው ተጠናቋል", "challenge.endsIn": "የቀረው ጊዜ",
        "challenge.startsIn": "እስኪጀምር የቀረው",
        "challenge.unavailable": "የዘመቻው ዝርዝር መረጃ አልተገኘም። አሁን መመዝገብ አይቻልም።",
        "challenge.serverError": "የዘመቻውን ዝርዝር መጫን አልተቻለም። እባክዎ ቆይተው ይሞክሩ።",
        "challenge.registrationOpen": "ምዝገባ ተከፍቷል።",
        "challenge.registrationClosed": "ይህ ዘመቻ በአሁኑ ጊዜ ምዝገባ አይቀበልም።",
        "form.name": "ሙሉ ስም", "form.email": "ኢሜይል አድራሻ",
        "form.phone": "ስልክ ቁጥር", "form.address": "አድራሻ (አማራጭ)",
        "form.submit": "ምዝገባ ያስገቡ",
        "form.privacy": "መረጃዎ ወደ ድርጅቱ የምዝገባ አገልግሎት ይላካል፤ በዚህ አሳሽ ውስጥ አይቀመጥም።",
        "form.sending": "በመላክ ላይ…", "form.success": "እናመሰግናለን። ምዝገባዎ ደርሶናል።",
        "form.failure": "ምዝገባዎን መላክ አልተቻለም። እባክዎ ቆይተው ይሞክሩ።",
        "form.backendUnavailable": "የደህንነት የምዝገባ አገልግሎቱ ስላልተገናኘ ምዝገባ አይገኝም።",
        "stories.eyebrow": "ሰዎችና እድገት", "stories.title": "ለውጥ በጋራ ይገነባል።",
        "stories.copy": "ሥራችንን ወደፊት የሚያራምዱ ሰዎችን፣ አጋርነቶችንና ሀሳቦችን ይወቁ።",
        "stories.category": "የማህበረሰብ ታሪኮች",
        "stories.cardTitle": "ትምህርት ዕድሎችን ይከፍታል",
        "stories.cardTitle2": "ትንንሽ ተግባራት፣ ዘላቂ ለውጥ",
        "stories.cardTitle3": "ወጣቶች የሚቀርጹት የወደፊት ሕይወት",
        "stories.read": "ታሪኩን ያንብቡ →",
        "contact.eyebrow": "በጋራ እንስራ", "contact.title": "ከእርስዎ መስማት ደስ ይለናል።",
        "contact.copy": "ጥያቄ ለመጠየቅ፣ ሽርክና ለመመርመር ወይም እንዴት መሳተፍ እንደሚቻል ለማወቅ ያግኙን።",
        "contact.unavailable": "ይፋዊ የመገኛ መረጃ በአሁኑ ጊዜ አይገኝም።",
        "contact.email": "ኢሜይል", "contact.phone": "ስልክ",
        "contact.address": "ቢሮ", "contact.social": "በማህበራዊ ገጾች ይከተሉን",
        "footer.tagline": "ለሰዎችና ማህበረሰቦች በጋራ።",
        "announcements.eyebrow": "ከጋበር የሚደርሱ ወቅታዊ መረጃዎች",
        "announcements.title": "የማህበረሰብ ማስታወቂያዎች"
    }
};

const slides = [
    {
        image: "https://images.unsplash.com/photo-1488521787991-ed7bbaae773c?auto=format&fit=crop&w=1900&q=90",
        en: ["Together, we can build a brighter future.", "We work alongside people and communities to expand opportunity, strengthen well-being and create lasting, locally led change."],
        am: ["በአንድነት የተሻለ ወደፊት እንገንባ።", "ዕድሎችን ለማስፋፋት፣ ደህንነትን ለማጠናከርና ዘላቂ በአካባቢው የሚመራ ለውጥ ለማምጣት ከሰዎችና ማህበረሰቦች ጋር እንሰራለን።"]
    },
    {
        image: "https://images.unsplash.com/photo-1593113598332-cd288d649433?auto=format&fit=crop&w=1900&q=90",
        en: ["Opportunity grows when we work together.", "Community-led action can turn shared priorities into meaningful progress."],
        am: ["በጋራ ስንሰራ ዕድል ያድጋል።", "በማህበረሰብ የሚመራ ተግባር የጋራ ቅድሚያዎችን ወደ ትርጉም ያለው እድገት ሊቀይር ይችላል።"]
    },
    {
        image: "https://images.unsplash.com/photo-1559027615-cd4628902d4a?auto=format&fit=crop&w=1900&q=90",
        en: ["Many paths. One shared purpose.", "From learning and health to livelihoods and sustainability, we support people to thrive."],
        am: ["ብዙ መንገዶች። አንድ የጋራ ዓላማ።", "ከትምህርትና ጤና እስከ የኑሮ ዘዴዎችና ዘላቂነት፣ ሰዎች እንዲበለጽጉ እንደግፋለን።"]
    }
];

function text(key) {
    return (extraTranslations && extraTranslations[key])
        || (messages[language] && messages[language][key])
        || messages.en[key]
        || key;
}

async function loadAnnouncements() {
    const section = $("#announcements");
    try {
        const result = await getJson(`/api/public/announcements?language=${encodeURIComponent(language)}`);
        const list = $("#announcementList");
        list.replaceChildren();
        if (!Array.isArray(result.announcements) || !result.announcements.length) {
            section.hidden = true;
            return;
        }
        result.announcements.forEach(announcement => {
            const article = document.createElement("article");
            article.className = "announcement-card";
            const title = document.createElement("h3");
            title.textContent = announcement.title;
            const body = document.createElement("p");
            body.textContent = announcement.body;
            article.append(title, body);
            list.append(article);
        });
        section.hidden = false;
    } catch (error) {
        section.hidden = true;
        console.warn("Could not load public announcements.", error);
    }
}

function applyTranslations() {
    $$("[data-i18n]").forEach(element => {
        const key = element.dataset.i18n;
        if (element.matches("input, textarea")) {
            element.placeholder = text(key);
        } else {
            element.textContent = text(key);
        }
    });
    document.documentElement.lang = language;
    document.documentElement.dir = "ltr";
    $("#languageSelector").value = language;
    renderSlide();
    renderChallengeStatus();
    renderFooterDate();
}

function toEthiopicNumber(value) {
    const ones = ["", "፩", "፪", "፫", "፬", "፭", "፮", "፯", "፰", "፱"];
    const tens = ["", "፲", "፳", "፴", "፵", "፶", "፷", "፸", "፹", "፺"];
    if (value === 0) return "0";
    if (value >= 10000) {
        const tenThousands = Math.floor(value / 10000);
        const remainder = value % 10000;
        return `${toEthiopicNumber(tenThousands)}፼${remainder ? toEthiopicNumber(remainder) : ""}`;
    }
    if (value >= 100) {
        const hundreds = Math.floor(value / 100);
        const remainder = value % 100;
        return `${hundreds === 1 ? "" : toEthiopicNumber(hundreds)}፻${remainder ? toEthiopicNumber(remainder) : ""}`;
    }
    return `${tens[Math.floor(value / 10)]}${ones[value % 10]}`;
}

function renderFooterDate() {
    const now = new Date();
    if (language === "am") {
        const parts = new Intl.DateTimeFormat("am-ET-u-ca-ethiopic", {
            month: "long",
            year: "numeric"
        }).formatToParts(now);
        $("#year").textContent = parts.map(part => part.type === "year"
            ? toEthiopicNumber(Number(part.value))
            : part.value).join("");
        return;
    }
    $("#year").textContent = String(now.getFullYear());
}

async function getJson(path) {
    const response = await fetch(apiUrl(path), {
        headers: { Accept: "application/json" },
        credentials: "same-origin"
    });
    if (!response.ok) {
        throw new Error(`Request failed (${response.status}): ${path}`);
    }
    return response.json();
}

async function loadTranslations() {
    const selectedLanguage = language;
    try {
        const result = await getJson(`/api/public/translations?language=${encodeURIComponent(selectedLanguage)}`);
        if (language !== selectedLanguage) return;
        extraTranslations = result.translations || {};
        applyTranslations();
    } catch (error) {
        console.warn("Could not load admin-managed translations; using built-in translations.", error);
    }
}

function renderSlide() {
    const slide = slides[currentSlide];
    $(".hero").style.backgroundImage =
        `linear-gradient(90deg,rgba(6,31,44,.86),rgba(6,31,44,.36)),url("${slide.image}")`;
    $("#heroTitle").textContent = slide[language] ? slide[language][0] : slide.en[0];
    $(".hero-copy").textContent = slide[language] ? slide[language][1] : slide.en[1];
    $("#slideCount").textContent = `${String(currentSlide + 1).padStart(2, "0")} / ${String(slides.length).padStart(2, "0")}`;
}

async function loadBanners() {
    try {
        const result = await getJson("/api/public/banners");
        if (!Array.isArray(result.banners)) return;
        result.banners.slice(0, slides.length).forEach((image, index) => {
            if (typeof image === "string" && image) slides[index].image = image;
        });
        renderSlide();
    } catch (error) {
        console.warn("Admin-managed hero banners are unavailable; showing the public defaults.", error);
    }
}

let slideTimer;
function moveSlide(direction) {
    currentSlide = (currentSlide + direction + slides.length) % slides.length;
    renderSlide();
}
function resetSlideTimer() {
    clearInterval(slideTimer);
    slideTimer = setInterval(() => moveSlide(1), 6500);
}
$("#prevSlide").addEventListener("click", () => { moveSlide(-1); resetSlideTimer(); });
$("#nextSlide").addEventListener("click", () => { moveSlide(1); resetSlideTimer(); });
renderSlide();
resetSlideTimer();

$("#languageSelector").addEventListener("change", async event => {
    language = event.target.value;
    extraTranslations = {};
    applyTranslations();
    loadTranslations();
    loadChallenge();
    loadContact();
    loadServices();
    loadAnnouncements();
});

async function loadLanguages() {
    try {
        const result = await getJson("/api/public/languages");
        const select = $("#languageSelector");
        (result.languages || []).forEach(item => {
            if (!item || !item.code || !item.name || ["en", "am"].includes(item.code)) return;
            const option = document.createElement("option");
            option.value = item.code;
            option.textContent = item.name;
            select.append(option);
        });
    } catch (error) {
        console.warn("Additional admin-managed languages are unavailable.", error);
    }
}

function parseDate(value) {
    if (!value) return null;
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function setChallenge(data) {
    challenge = data;
    if (data.title) $("#challengeTitle").textContent = data.title;
    if (data.description) $("#challengeDescription").textContent = data.description;
    if (data.objectives) $("#challengeObjectives").textContent = data.objectives;
    if (data.participationInstructions) $("#challengeInstructions").textContent = data.participationInstructions;
    if (data.imageUrl) {
        const image = $("#challengeImage");
        image.src = data.imageUrl;
        image.alt = data.imageAlt || data.title || "Current community challenge";
    }
    $("#challengeNotice").textContent = "";
    $("#challengeNotice").hidden = true;
    renderChallengeStatus();
}

function renderChallengeStatus() {
    const submit = $("#registrationSubmit");
    if (!challenge) {
        $("#challengeStatus").textContent = text("challenge.schedule");
        $("#countdown").textContent = "—";
        submit.disabled = true;
        return;
    }

    const now = new Date();
    const starts = parseDate(challenge.startsAt);
    const ends = parseDate(challenge.endsAt);
    if (!ends) {
        $("#challengeStatus").textContent = text("challenge.schedule");
        $("#countdown").textContent = "—";
        submit.disabled = true;
        return;
    }

    const isUpcoming = starts && now < starts;
    const hasEnded = now >= ends;
    if (hasEnded) {
        $("#challengeStatus").textContent = text("challenge.ended");
        $("#countdown").textContent = "00:00:00:00";
        $("#countdownLabel").textContent = text("challenge.endsIn");
        submit.disabled = true;
        $("#registrationMessage").textContent = text("challenge.registrationClosed");
        return;
    }

    $("#challengeStatus").textContent = isUpcoming ? text("challenge.upcoming") : text("challenge.active");
    $("#countdownLabel").textContent = text(isUpcoming ? "challenge.startsIn" : "challenge.endsIn");
    const remaining = Math.max(0, (isUpcoming ? starts : ends) - now);
    const totalSeconds = Math.floor(remaining / 1000);
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    $("#countdown").textContent = `${days}d ${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;

    const registrationOpen = !isUpcoming && challenge.id && challenge.status !== "closed";
    submit.disabled = !registrationOpen;
    if (!registrationOpen && challenge.id) {
        $("#registrationMessage").textContent = text("challenge.registrationClosed");
    } else {
        $("#registrationMessage").textContent = "";
    }
}

async function loadChallenge() {
    try {
        const result = await getJson(`/api/public/challenges/active?language=${encodeURIComponent(language)}`);
        if (!result.challenge || !result.challenge.id) {
            challenge = null;
            $("#challengeNotice").textContent = text("challenge.unavailable");
            $("#challengeNotice").hidden = false;
            renderChallengeStatus();
            return;
        }
        setChallenge(result.challenge);
    } catch (error) {
        challenge = null;
        $("#challengeNotice").textContent = text("challenge.serverError");
        $("#challengeNotice").hidden = false;
        renderChallengeStatus();
        console.error("Could not load the active challenge.", error);
    }
}

clearInterval(countdownTimer);
countdownTimer = setInterval(renderChallengeStatus, 1000);

$("#registrationForm").addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    if (!challenge || !challenge.id) {
        $("#registrationMessage").textContent = text("form.backendUnavailable");
        return;
    }
    const submit = $("#registrationSubmit");
    submit.disabled = true;
    submit.textContent = text("form.sending");
    $("#registrationMessage").textContent = "";
    const formData = new FormData(form);
    const registration = {
        fullName: String(formData.get("fullName") || "").trim(),
        email: String(formData.get("email") || "").trim(),
        phone: String(formData.get("phone") || "").trim(),
        address: String(formData.get("address") || "").trim()
    };
    try {
        const response = await fetch(apiUrl(`/api/challenges/${encodeURIComponent(challenge.id)}/registrations`), {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify(registration)
        });
        if (!response.ok) throw new Error(`Registration request failed (${response.status}).`);
        $("#registrationMessage").textContent = text("form.success");
        form.reset();
    } catch (error) {
        $("#registrationMessage").textContent = text("form.failure");
        console.error("Could not submit challenge registration.", error);
    } finally {
        submit.textContent = text("form.submit");
        renderChallengeStatus();
    }
});

function safeContactLink(value, type) {
    const raw = String(value || "").trim();
    if (!raw) return null;
    if (type === "email" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw)) return `mailto:${raw}`;
    if (type === "phone" && /^[+()\d.\-\s]+$/.test(raw)) return `tel:${raw.replace(/[^\d+]/g, "")}`;
    if (type === "web") {
        try {
            const url = new URL(raw, window.location.href);
            if (url.protocol === "https:") return url.href;
        } catch (error) {
            return null;
        }
    }
    return null;
}

function addContactItem(container, label, value, type) {
    if (!value) return;
    const row = document.createElement("p");
    const heading = document.createElement("strong");
    heading.textContent = label;
    row.append(heading, document.createTextNode(" "));
    const values = Array.isArray(value) ? value : [value];
    values.forEach((item, index) => {
        const display = typeof item === "string" ? item : item.value || item.number || item.url || "";
        const link = safeContactLink(display, type);
        if (index) row.append(document.createTextNode(" · "));
        if (link) {
            const anchor = document.createElement("a");
            anchor.href = link;
            if (type === "web") {
                anchor.target = "_blank";
                anchor.rel = "noopener noreferrer";
            }
            anchor.textContent = display;
            row.append(anchor);
        } else {
            row.append(document.createTextNode(display));
        }
    });
    container.append(row);
}

async function loadContact() {
    const container = $("#contactDetails");
    container.replaceChildren();
    try {
        const result = await getJson(`/api/public/contact?language=${encodeURIComponent(language)}`);
        const contact = result.contact || {};
        addContactItem(container, text("contact.email"), contact.email, "email");
        addContactItem(container, text("contact.phone"), contact.phones || contact.phone, "phone");
        addContactItem(container, text("contact.address"), contact.address, "text");
        if (Array.isArray(contact.socialLinks) && contact.socialLinks.length) {
            const row = document.createElement("p");
            const heading = document.createElement("strong");
            heading.textContent = `${text("contact.social")}: `;
            row.append(heading);
            contact.socialLinks.forEach((item, index) => {
                const url = safeContactLink(item.url, "web");
                if (!url) return;
                if (index) row.append(document.createTextNode(" · "));
                const link = document.createElement("a");
                link.href = url;
                link.target = "_blank";
                link.rel = "noopener noreferrer";
                link.textContent = item.label || item.url;
                row.append(link);
            });
            container.append(row);
        }
        if (!container.childElementCount) {
            container.textContent = text("contact.unavailable");
        }
    } catch (error) {
        container.textContent = text("contact.unavailable");
        console.error("Could not load official contact information.", error);
    }
}

async function loadServices() {
    try {
        const result = await getJson(`/api/public/services?language=${encodeURIComponent(language)}`);
        if (!Array.isArray(result.services) || !result.services.length) return;
        const grid = $("#serviceGrid");
        grid.replaceChildren();
        result.services.forEach(service => {
            const card = document.createElement("article");
            card.className = "service-card";
            const icon = document.createElement("span");
            icon.className = "service-icon";
            icon.setAttribute("aria-hidden", "true");
            icon.textContent = service.icon || "✦";
            const title = document.createElement("h3");
            title.textContent = service.title || "";
            const description = document.createElement("p");
            description.textContent = service.description || "";
            card.append(icon, title, description);
            grid.append(card);
        });
    } catch (error) {
        console.warn("Admin-managed services are unavailable; showing the public defaults.", error);
    }
}

$("#menuToggle").addEventListener("click", () => {
    const open = $("#mainNav").classList.toggle("open");
    $("#menuToggle").setAttribute("aria-expanded", String(open));
});
$$("#mainNav a").forEach(link => link.addEventListener("click", () => {
    $("#mainNav").classList.remove("open");
    $("#menuToggle").setAttribute("aria-expanded", "false");
}));

renderFooterDate();

const storyCards = $$(".story-card");
function openStory(index) {
    storyIndex = (index + storyCards.length) % storyCards.length;
    const card = storyCards[storyIndex];
    $("#modalImage").src = $("img", card).src;
    $("#modalImage").alt = $("img", card).alt;
    $("#modalTitle").textContent = card.dataset[`title${language === "am" ? "Am" : "En"}`] || card.dataset.titleEn;
    $("#modalStory").textContent = card.dataset[`story${language === "am" ? "Am" : "En"}`] || card.dataset.storyEn;
    $("#storyModal").classList.add("open");
    $("#storyModal").setAttribute("aria-hidden", "false");
    $("#modalClose").focus();
}
storyCards.forEach((card, index) => {
    $(".story-open", card).addEventListener("click", () => openStory(index));
    card.addEventListener("keydown", event => {
        if (event.target === card && (event.key === "Enter" || event.key === " ")) {
            event.preventDefault();
            openStory(index);
        }
    });
});
function closeStory() {
    $("#storyModal").classList.remove("open");
    $("#storyModal").setAttribute("aria-hidden", "true");
}
$("#modalClose").addEventListener("click", closeStory);
$("#storyModal").addEventListener("click", event => {
    if (event.target === $("#storyModal")) closeStory();
});
$("#storyPrev").addEventListener("click", () => openStory(storyIndex - 1));
$("#storyNext").addEventListener("click", () => openStory(storyIndex + 1));
document.addEventListener("keydown", event => {
    if (event.key === "Escape") closeStory();
});

applyTranslations();
loadLanguages();
loadChallenge();
loadContact();
loadServices();
loadAnnouncements();
loadBanners();
loadTranslations();
