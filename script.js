
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => document.querySelectorAll(selector);

let language = "am";

// HOME PAGE SLIDESHOW

const slides = [
    {
        image: "https://images.unsplash.com/photo-1488521787991-ed7bbaae773c?auto=format&fit=crop&w=1900&q=90",
        am: "እንኳን ወደ ጋበር በደህና መጡ",
        en: "Welcome to Gaber Charity Organization",
        subAm: "በተግባር የሚታይ ርህራሄ፤ በአንድነት የሚገነባ ተስፋ።",
        subEn: "Compassion in action. Hope built together."
    },
    {
        image: "https://images.unsplash.com/photo-1593113598332-cd288d649433?auto=format&fit=crop&w=1900&q=90",
        am: "በአንድነት ለማህበረሰባችን",
        en: "Together for Our Community",
        subAm: "ትንሽ እገዛ ትልቅ ለውጥ ሊያመጣ ይችላል።",
        subEn: "A little support can make a meaningful difference."
    },
    {
        image: "https://images.unsplash.com/photo-1559027615-cd4628902d4a?auto=format&fit=crop&w=1900&q=90",
        am: "ተስፋን በተግባር እንገንባ",
        en: "Let's Build Hope Through Action",
        subAm: "በበጎ ፈቃድና በትብብር የተሻለ ነገ እንፍጠር።",
        subEn: "Creating a better tomorrow through service."
    }
];

let currentSlide = 0;
let slideTimer;

function renderSlide() {
    const slide = slides[currentSlide];

    $(".hero").style.backgroundImage =
        `linear-gradient(90deg,#0b283bdc,#0b283b55),url("${slide.image}")`;

    $(".hero h1").textContent =
        language === "am" ? slide.am : slide.en;

    $(".hero-content>p:not(.eyebrow)").textContent =
        language === "am" ? slide.subAm : slide.subEn;

    $("#slideCount").textContent =
        `0${currentSlide + 1} / 0${slides.length}`;
}

function moveSlide(direction) {
    currentSlide =
        (currentSlide + direction + slides.length) % slides.length;

    renderSlide();
    resetTimer();
}

function resetTimer() {
    clearInterval(slideTimer);

    slideTimer = setInterval(() => {
        moveSlide(1);
    }, 5500);
}

$("#prevSlide").addEventListener("click", () => moveSlide(-1));
$("#nextSlide").addEventListener("click", () => moveSlide(1));

renderSlide();
resetTimer();

// LANGUAGE SWITCHER

function setLanguage(nextLanguage) {
    language = nextLanguage;

    document.documentElement.lang = nextLanguage;

    $$("[data-am][data-en]").forEach(element => {
        element.textContent = element.dataset[nextLanguage];
    });

    $("#languageBtn").textContent =
        nextLanguage === "am" ? "EN" : "አማ";

    renderSlide();
}

$("#languageBtn").addEventListener("click", () => {
    setLanguage(language === "am" ? "en" : "am");
});

// MOBILE MENU

$("#menuToggle").addEventListener("click", () => {
    $("#mainNav").classList.toggle("open");
});

$$("nav a").forEach(link => {
    link.addEventListener("click", () => {
        $("#mainNav").classList.remove("open");
    });
});

// SERVICE FLIP CARDS

$$(".flip-card").forEach(card => {

    card.addEventListener("click", () => {
        card.classList.toggle("flipped");
    });

    card.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            card.classList.toggle("flipped");
        }
    });

});

// CURRENT YEAR

$("#year").textContent = new Date().getFullYear();

// BLOG AND TESTIMONY POPUP

let storyCards = [...$$(".story-card")];
let storyIndex = 0;

function openStory(index) {
    storyIndex = (index + storyCards.length) % storyCards.length;

    const card = storyCards[storyIndex];

    $("#modalImage").src = $("img", card).src;
    $("#modalDate").textContent = $("time", card).textContent;

    $("#modalTitle").textContent =
        language === "am"
        ? card.dataset.titleAm
        : card.dataset.titleEn;

    $("#modalStory").textContent =
        language === "am"
        ? card.dataset.storyAm
        : card.dataset.storyEn;

    $("#storyModal").classList.add("open");
}

storyCards.forEach((card, index) => {
    card.addEventListener("click", () => openStory(index));
});

function closeStory() {
    $("#storyModal").classList.remove("open");
}

$("#modalClose").addEventListener("click", closeStory);

$("#storyModal").addEventListener("click", event => {
    if (event.target === $("#storyModal")) {
        closeStory();
    }
});

$("#storyPrev").addEventListener("click", () => {
    openStory(storyIndex - 1);
});

$("#storyNext").addEventListener("click", () => {
    openStory(storyIndex + 1);
});

document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        closeStory();
    }
});
