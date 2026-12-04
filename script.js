"use strict";

const STORAGE_KEY = "internetTimeCapsule.capsules.v1";
const CATEGORIES = [
  "Personal reflection",
  "Goals and dreams",
  "Predictions",
  "Memories",
  "Advice to my future self",
  "Other"
];
const MOODS = ["Hopeful", "Curious", "Excited", "Nostalgic", "Thoughtful", "Uncertain"];
const SAMPLE_NOTES = [
  {
    title: "A promise to myself",
    category: "PERSONAL REFLECTION",
    excerpt: "Remember the small things you promised you would keep making time for.",
    artClass: "art-promise",
    image: "https://images.unsplash.com/photo-1455390582262-044c6e1d8b5e?auto=format&fit=crop&w=900&q=80",
    imageAlt: "A handwritten letter in a notebook"
  },
  {
    title: "A prediction for the future",
    category: "PREDICTIONS",
    excerpt: "Maybe the thing that feels impossible today will be part of an ordinary Tuesday.",
    artClass: "art-prediction",
    image: "https://images.unsplash.com/photo-1517842645767-c639042777db?auto=format&fit=crop&w=900&q=80",
    imageAlt: "An open journal on a desk"
  },
  {
    title: "A little reminder",
    category: "ADVICE TO MY FUTURE SELF",
    excerpt: "You are allowed to begin again, even if you have already begun once.",
    artClass: "art-reminder",
    image: "https://images.unsplash.com/photo-1456324504439-367cee3b3c32?auto=format&fit=crop&w=900&q=80",
    imageAlt: "A notebook and writing materials"
  },
  {
    title: "The afternoon we kept",
    category: "MEMORIES",
    excerpt: "Keep the sound of that long laugh somewhere you can find it later.",
    artClass: "art-memory",
    image: "https://images.unsplash.com/photo-1519682337058-a94d519337bc?auto=format&fit=crop&w=900&q=80",
    imageAlt: "A calm sky with stars"
  }
];

let capsules = [];
let storageProblem = "";
let countdownTimer = null;
let pendingDeleteId = "";
let currentSlide = 0;
let sliderTimer = null;
let sliderHovering = false;
let sliderFocused = false;
let reducedMotionQuery = null;

const form = document.querySelector("#capsule-form");
const titleInput = document.querySelector("#capsule-title");
const messageInput = document.querySelector("#capsule-message");
const categoryInput = document.querySelector("#capsule-category");
const openingDateInput = document.querySelector("#opening-date");
const moodInput = document.querySelector("#capsule-mood");
const noteInput = document.querySelector("#capsule-note");
const archiveGrid = document.querySelector("#archive-grid");
const archiveSearch = document.querySelector("#archive-search");
const categoryFilter = document.querySelector("#category-filter");
const sortOrder = document.querySelector("#sort-order");
const storageNotice = document.querySelector("#storage-notice");

function localDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
}

function isValidDateString(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const parts = value.split("-").map(Number);
  const date = new Date(parts[0], parts[1] - 1, parts[2], 12);
  return date.getFullYear() === parts[0]
    && date.getMonth() === parts[1] - 1
    && date.getDate() === parts[2];
}

function formatDate(value) {
  if (!isValidDateString(value)) {
    return "Date unavailable";
  }
  const parts = value.split("-").map(Number);
  const date = new Date(parts[0], parts[1] - 1, parts[2], 12);
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric"
  }).format(date);
}

function setTodayFields() {
  const today = localDateString(new Date());
  const tomorrowDate = new Date();
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const createdDate = document.querySelector("#created-date");
  const heroDate = document.querySelector("#hero-date");
  const now = new Date();
  createdDate.value = new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric"
  }).format(new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12));
  openingDateInput.min = localDateString(tomorrowDate);
  heroDate.dateTime = today;
  heroDate.textContent = formatDate(today);
}

function updateFooterYear() {
  document.querySelector("#footer-year").textContent = String(new Date().getFullYear());
}

function setStorageNotice(message, kind) {
  storageNotice.textContent = message;
  storageNotice.hidden = !message;
  storageNotice.classList.toggle("is-error", kind === "error");
}

function isCapsuleRecord(record) {
  if (!record || typeof record !== "object" || Array.isArray(record)) {
    return false;
  }
  return typeof record.id === "string"
    && record.id.length > 0
    && record.id.length <= 120
    && typeof record.title === "string"
    && record.title.trim().length > 0
    && record.title.length <= 60
    && typeof record.message === "string"
    && record.message.trim().length >= 10
    && record.message.length <= 2000
    && typeof record.category === "string"
    && CATEGORIES.includes(record.category)
    && typeof record.createdAt === "string"
    && Number.isFinite(Date.parse(record.createdAt))
    && new Date(record.createdAt).toISOString() === record.createdAt
    && typeof record.openingDate === "string"
    && isValidDateString(record.openingDate)
    && typeof record.mood === "string"
    && (record.mood === "" || MOODS.includes(record.mood))
    && typeof record.note === "string"
    && record.note.length <= 120
    && typeof record.opened === "boolean";
}

function readCapsules() {
  storageProblem = "";
  let storedValue;

  try {
    storedValue = window.localStorage.getItem(STORAGE_KEY);
  } catch (error) {
    storageProblem = "This browser is blocking local storage. Capsules cannot be loaded or saved here. Try a regular browser window with site storage enabled.";
    setStorageNotice(storageProblem, "error");
    return [];
  }

  if (storedValue === null) {
    setStorageNotice("", "");
    return [];
  }

  let parsed;
  try {
    parsed = JSON.parse(storedValue);
  } catch (error) {
    storageProblem = "The saved capsule data could not be read because it is not valid JSON. The original data has been left untouched, and saving is paused to protect it.";
    setStorageNotice(storageProblem, "error");
    return [];
  }

  if (!Array.isArray(parsed)) {
    storageProblem = "The saved capsule data has an unexpected format. It has been left untouched, and saving is paused to protect it.";
    setStorageNotice(storageProblem, "error");
    return [];
  }

  const validRecords = parsed.filter(isCapsuleRecord);
  if (validRecords.length !== parsed.length) {
    storageProblem = "Some saved entries were malformed and have been hidden. Valid capsules remain available. Saving is paused so the original data is not overwritten.";
    setStorageNotice(storageProblem, "error");
    return validRecords;
  }

  setStorageNotice("", "");
  return validRecords;
}

function writeCapsules(nextCapsules) {
  if (storageProblem) {
    setStorageNotice(storageProblem, "error");
    return false;
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextCapsules));
    return true;
  } catch (error) {
    const isQuota = error && (error.name === "QuotaExceededError" || error.name === "NS_ERROR_DOM_QUOTA_REACHED");
    storageProblem = isQuota
      ? "This browser's storage is full. No capsule was saved or deleted. Free some browser storage and try again."
      : "The browser could not save local data. No capsule was saved or deleted. Check that site storage is enabled and try again.";
    setStorageNotice(storageProblem, "error");
    return false;
  }
}

function generateCapsuleId() {
  let id = "";
  do {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      id = window.crypto.randomUUID();
    } else {
      id = "capsule-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 11);
    }
  } while (capsules.some(function (capsule) { return capsule.id === id; }));
  return id;
}

function updateCharacterCount(input, outputId, max) {
  document.querySelector(outputId).textContent = input.value.length + " / " + max;
}

function clearFieldError(input, errorId) {
  const field = input.closest(".form-field");
  field.classList.remove("has-error");
  input.removeAttribute("aria-invalid");
  document.querySelector(errorId).textContent = "";
}

function showFieldError(input, errorId, message, errors) {
  const field = input.closest(".form-field");
  field.classList.add("has-error");
  input.setAttribute("aria-invalid", "true");
  document.querySelector(errorId).textContent = message;
  errors.push(input);
}

function clearFormErrors() {
  clearFieldError(titleInput, "#title-error");
  clearFieldError(messageInput, "#message-error");
  clearFieldError(categoryInput, "#category-error");
  clearFieldError(openingDateInput, "#opening-date-error");
}

function validateForm() {
  clearFormErrors();
  const errors = [];
  const title = titleInput.value.trim();
  const message = messageInput.value.trim();
  const category = categoryInput.value;
  const openingDate = openingDateInput.value;
  const today = localDateString(new Date());

  if (!title) {
    showFieldError(titleInput, "#title-error", "Please give your capsule a title.", errors);
  } else if (title.length > 60) {
    showFieldError(titleInput, "#title-error", "Keep the title to 60 characters or fewer.", errors);
  }

  if (!message) {
    showFieldError(messageInput, "#message-error", "Please write a message before sealing your capsule.", errors);
  } else if (message.length < 10) {
    showFieldError(messageInput, "#message-error", "Your message needs at least 10 characters after trimming.", errors);
  } else if (message.length > 2000) {
    showFieldError(messageInput, "#message-error", "Keep the message to 2,000 characters or fewer.", errors);
  }

  if (!CATEGORIES.includes(category)) {
    showFieldError(categoryInput, "#category-error", "Choose one of the listed categories.", errors);
  }

  if (!isValidDateString(openingDate)) {
    showFieldError(openingDateInput, "#opening-date-error", "Choose a valid opening date.", errors);
  } else if (openingDate <= today) {
    showFieldError(openingDateInput, "#opening-date-error", "The opening date must be after today.", errors);
  }

  if (errors.length) {
    return { valid: false, errors: errors };
  }
  return {
    valid: true,
    values: {
      title: title,
      message: message,
      category: category,
      openingDate: openingDate,
      mood: MOODS.includes(moodInput.value) ? moodInput.value : "",
      note: noteInput.value.trim()
    }
  };
}

function createCapsule(values) {
  return {
    id: generateCapsuleId(),
    title: values.title,
    message: values.message,
    category: values.category,
    createdAt: new Date().toISOString(),
    openingDate: values.openingDate,
    mood: values.mood,
    note: values.note,
    opened: false
  };
}

function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) {
    element.className = className;
  }
  if (text !== undefined) {
    element.textContent = text;
  }
  return element;
}

function getCapsuleStatus(capsule) {
  if (capsule.opened) {
    return "opened";
  }
  if (localDateString(new Date()) >= capsule.openingDate) {
    return "ready";
  }
  return "sealed";
}

function getCountdown(openingDate) {
  const parts = openingDate.split("-").map(Number);
  const openingMoment = new Date(parts[0], parts[1] - 1, parts[2]);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const daysLeft = Math.ceil((openingMoment.getTime() - today.getTime()) / 86400000);

  if (daysLeft <= 0) {
    return null;
  }
  return daysLeft + (daysLeft === 1 ? " day left" : " days left");
}

function filteredAndSortedCapsules() {
  const query = archiveSearch.value.trim().toLocaleLowerCase();
  const selectedCategory = categoryFilter.value;
  const results = capsules.filter(function (capsule) {
    const metadata = [capsule.title, capsule.category, capsule.mood, capsule.note].join(" ").toLocaleLowerCase();
    return (!query || metadata.includes(query))
      && (!selectedCategory || capsule.category === selectedCategory);
  });

  if (sortOrder.value === "oldest") {
    results.sort(function (a, b) { return Date.parse(a.createdAt) - Date.parse(b.createdAt); });
  } else if (sortOrder.value === "opening") {
    results.sort(function (a, b) {
      return a.openingDate.localeCompare(b.openingDate) || Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });
  } else {
    results.sort(function (a, b) { return Date.parse(b.createdAt) - Date.parse(a.createdAt); });
  }
  return results;
}

function updateCapsuleCount() {
  const count = capsules.length;
  document.querySelector("#capsule-count").textContent = String(count);
  document.querySelector("#capsule-count-label").textContent = count === 1 ? "capsule saved" : "capsules saved";
}

function createEmptyState(isFiltered) {
  const wrapper = createElement("div", "archive-empty");
  wrapper.append(createElement("div", "empty-stamp", isFiltered ? "⌕" : "✳"));
  wrapper.append(createElement("h3", "", isFiltered ? "No capsules match your search." : "Your archive is waiting for its first letter."));
  wrapper.append(createElement("p", "", isFiltered
    ? "Try another title, mood, note, or category."
    : "The first note is always the hardest one to send."));

  if (isFiltered) {
    const clearButton = createElement("button", "button button-secondary", "Clear filters");
    clearButton.type = "button";
    clearButton.addEventListener("click", clearFilters);
    wrapper.append(clearButton);
  } else {
    const createLink = createElement("a", "button button-primary", "Create Capsule");
    createLink.href = "#create";
    createLink.addEventListener("click", focusFirstFormField);
    wrapper.append(createLink);
  }
  return wrapper;
}

function createCapsuleCard(capsule) {
  const status = getCapsuleStatus(capsule);
  const card = createElement("article", "capsule-card");
  card.id = "card-" + capsule.id;
  card.dataset.capsuleId = capsule.id;

  const topLine = createElement("div", "card-topline");
  topLine.append(createElement("span", "card-category", capsule.category));
  const badgeText = status === "sealed" ? "Sealed" : status === "ready" ? "Ready to open" : "Opened";
  topLine.append(createElement("span", "status-badge is-" + status, badgeText));
  card.append(topLine);

  const title = createElement("h3", "", capsule.title);
  card.append(title);

  const meta = createElement("div", "card-meta");
  meta.append(createElement("span", "", "Made " + formatDate(localDateString(new Date(capsule.createdAt)))));
  meta.append(createElement("span", "", "Opens " + formatDate(capsule.openingDate)));
  card.append(meta);

  const optional = createElement("div", "card-optional");
  if (capsule.mood) {
    optional.append(createElement("span", "card-chip", capsule.mood));
  }
  if (capsule.note) {
    optional.append(createElement("span", "card-chip note-chip", capsule.note));
  }
  card.append(optional);

  const countdown = createElement("p", "card-countdown");
  countdown.dataset.countdownId = capsule.id;
  if (status === "sealed") {
    countdown.textContent = getCountdown(capsule.openingDate) || "Opening soon";
  } else if (status === "ready") {
    countdown.classList.add("is-ready");
    countdown.textContent = "Your moment has arrived.";
  } else {
    countdown.classList.add("is-opened");
    countdown.textContent = "Opened and kept in your archive.";
  }
  card.append(countdown);

  const actions = createElement("div", "card-actions");
  const openButton = createElement("button", "card-button", status === "opened" ? "Read capsule" : "Open Capsule");
  openButton.type = "button";
  openButton.dataset.action = "open";
  actions.append(openButton);
  const deleteButton = createElement("button", "card-button card-delete", "Delete");
  deleteButton.type = "button";
  deleteButton.dataset.action = "delete";
  actions.append(deleteButton);
  card.append(actions);
  return card;
}

function renderArchive() {
  updateCapsuleCount();
  archiveGrid.replaceChildren();
  const results = filteredAndSortedCapsules();

  if (!capsules.length) {
    archiveGrid.append(createEmptyState(false));
    return;
  }
  if (!results.length) {
    archiveGrid.append(createEmptyState(true));
    return;
  }
  results.forEach(function (capsule) {
    archiveGrid.append(createCapsuleCard(capsule));
  });
}

function announceForm(message, kind) {
  const feedback = document.querySelector("#form-feedback");
  feedback.textContent = message;
  feedback.classList.toggle("is-success", kind === "success");
  feedback.classList.toggle("is-error", kind === "error");
}

function focusFirstFormField(event) {
  if (event) {
    event.preventDefault();
    window.location.hash = "create";
  }
  window.setTimeout(function () {
    titleInput.focus({ preventScroll: true });
  }, 280);
}

function handleFormSubmit(event) {
  event.preventDefault();
  announceForm("", "");
  const validation = validateForm();
  if (!validation.valid) {
    announceForm("Please check the highlighted fields and try again.", "error");
    validation.errors[0].focus();
    return;
  }

  if (storageProblem) {
    announceForm("This capsule was not saved. " + storageProblem, "error");
    setStorageNotice(storageProblem, "error");
    return;
  }

  const capsule = createCapsule(validation.values);
  const nextCapsules = capsules.concat(capsule);
  if (!writeCapsules(nextCapsules)) {
    announceForm("Your capsule was not saved. " + storageProblem, "error");
    return;
  }

  capsules = nextCapsules;
  form.reset();
  clearFormErrors();
  updateCharacterCount(titleInput, "#title-count", 60);
  updateCharacterCount(messageInput, "#message-count", 2000);
  updateCharacterCount(noteInput, "#note-count", 120);
  setTodayFields();
  announceForm("Your capsule is sealed. It will be ready on " + formatDate(capsule.openingDate) + ".", "success");
  renderArchive();

  window.setTimeout(function () {
    const card = Array.from(archiveGrid.querySelectorAll(".capsule-card")).find(function (item) {
      return item.dataset.capsuleId === capsule.id;
    });
    if (card) {
      card.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
      card.querySelector("h3").focus({ preventScroll: true });
    }
  }, 100);
}

function findCapsule(id) {
  return capsules.find(function (capsule) { return capsule.id === id; });
}

function openLockedDialog(capsule) {
  document.querySelector("#locked-title").textContent = "A little more time.";
  document.querySelector("#locked-copy").textContent = "This letter is set to open on " + formatDate(capsule.openingDate) + ". It will stay sealed until that local date arrives.";
  document.querySelector("#locked-dialog").showModal();
}

function openCapsule(id) {
  const capsule = findCapsule(id);
  if (!capsule) {
    return;
  }
  const status = getCapsuleStatus(capsule);
  if (status === "sealed") {
    openLockedDialog(capsule);
    return;
  }

  if (!capsule.opened) {
    const updatedCapsules = capsules.map(function (item) {
      if (item.id === capsule.id) {
        return Object.assign({}, item, { opened: true });
      }
      return item;
    });
    if (writeCapsules(updatedCapsules)) {
      capsules = updatedCapsules;
      setStorageNotice("", "");
      renderArchive();
    } else {
      setStorageNotice(storageProblem + " This letter can be read now, but its opened state could not be saved.", "error");
    }
  }

  document.querySelector("#letter-title").textContent = capsule.title;
  const meta = document.querySelector("#letter-meta");
  meta.replaceChildren();
  [
    "Category: " + capsule.category,
    "Created: " + formatDate(localDateString(new Date(capsule.createdAt))),
    "Opens: " + formatDate(capsule.openingDate)
  ].forEach(function (label) { meta.append(createElement("span", "", label)); });
  if (capsule.mood) {
    meta.append(createElement("span", "", "Mood: " + capsule.mood));
  }
  document.querySelector("#letter-message").textContent = capsule.message;
  const note = document.querySelector("#letter-note");
  note.textContent = capsule.note ? "A note from then: " + capsule.note : "";
  document.querySelector("#letter-dialog").showModal();
}

function requestDelete(id) {
  const capsule = findCapsule(id);
  if (!capsule) {
    return;
  }
  pendingDeleteId = id;
  document.querySelector("#delete-description").textContent = "“" + capsule.title + "” will be removed from this browser. This cannot be undone.";
  document.querySelector("#delete-dialog").showModal();
}

function confirmDelete() {
  const id = pendingDeleteId;
  if (!id) {
    return;
  }
  const nextCapsules = capsules.filter(function (capsule) { return capsule.id !== id; });
  if (nextCapsules.length === capsules.length) {
    pendingDeleteId = "";
    document.querySelector("#delete-dialog").close();
    return;
  }
  if (!writeCapsules(nextCapsules)) {
    setStorageNotice(storageProblem + " The capsule is still in your archive.", "error");
    return;
  }
  capsules = nextCapsules;
  pendingDeleteId = "";
  document.querySelector("#delete-dialog").close();
  setStorageNotice("", "");
  renderArchive();
  document.querySelector("#archive-title").setAttribute("tabindex", "-1");
  document.querySelector("#archive-title").focus({ preventScroll: true });
}

function handleArchiveClick(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) {
    return;
  }
  const card = button.closest(".capsule-card");
  if (!card) {
    return;
  }
  if (button.dataset.action === "open") {
    openCapsule(card.dataset.capsuleId);
  } else if (button.dataset.action === "delete") {
    requestDelete(card.dataset.capsuleId);
  }
}

function updateCountdowns() {
  let becameReady = false;
  archiveGrid.querySelectorAll(".card-countdown[data-countdown-id]").forEach(function (element) {
    const capsule = findCapsule(element.dataset.countdownId);
    if (!capsule) {
      return;
    }
    if (getCapsuleStatus(capsule) === "ready" && !element.classList.contains("is-ready")) {
      becameReady = true;
      return;
    }
    if (getCapsuleStatus(capsule) === "sealed") {
      const remaining = getCountdown(capsule.openingDate);
      if (remaining === null) {
        becameReady = true;
      } else {
        element.textContent = remaining;
      }
    }
  });
  if (becameReady) {
    renderArchive();
  }
}

function clearFilters() {
  archiveSearch.value = "";
  categoryFilter.value = "";
  sortOrder.value = "newest";
  renderArchive();
  archiveSearch.focus();
}

function renderSlide(index, announce) {
  currentSlide = (index + SAMPLE_NOTES.length) % SAMPLE_NOTES.length;
  const sample = SAMPLE_NOTES[currentSlide];
  const art = document.querySelector("#sample-art");
  const image = document.querySelector("#sample-image");
  art.className = "sample-art " + sample.artClass + " has-photo";
  image.alt = sample.imageAlt;
  image.onerror = function () {
    art.classList.remove("has-photo");
  };
  image.onload = function () {
    art.classList.add("has-photo");
  };
  image.src = sample.image;
  document.querySelector("#sample-category").textContent = sample.category;
  document.querySelector("#sample-title").textContent = sample.title;
  document.querySelector("#sample-excerpt").textContent = sample.excerpt;
  const count = String(currentSlide + 1).padStart(2, "0") + " / " + String(SAMPLE_NOTES.length).padStart(2, "0");
  document.querySelector("#slide-count").textContent = count;
  document.querySelector("#slider-progress span").style.width = ((currentSlide + 1) / SAMPLE_NOTES.length * 100) + "%";
  if (announce) {
    document.querySelector("#slider-announcement").textContent = "Sample note " + count + ": " + sample.title;
  }
}

function updateSliderAutoplay() {
  const reducedMotion = reducedMotionQuery && reducedMotionQuery.matches;
  const shouldPause = sliderHovering || sliderFocused || reducedMotion || document.hidden;
  if (shouldPause && sliderTimer !== null) {
    window.clearInterval(sliderTimer);
    sliderTimer = null;
  } else if (!shouldPause && sliderTimer === null) {
    sliderTimer = window.setInterval(function () {
      renderSlide(currentSlide + 1, false);
    }, 7000);
  }
}

function initializeSlider() {
  const slider = document.querySelector("#memory-slider");
  document.querySelector("#slide-prev").addEventListener("click", function () {
    renderSlide(currentSlide - 1, true);
  });
  document.querySelector("#slide-next").addEventListener("click", function () {
    renderSlide(currentSlide + 1, true);
  });
  slider.addEventListener("pointerenter", function () {
    sliderHovering = true;
    updateSliderAutoplay();
  });
  slider.addEventListener("pointerleave", function () {
    sliderHovering = false;
    updateSliderAutoplay();
  });
  slider.addEventListener("focusin", function () {
    sliderFocused = true;
    updateSliderAutoplay();
  });
  slider.addEventListener("focusout", function (event) {
    if (!slider.contains(event.relatedTarget)) {
      sliderFocused = false;
      updateSliderAutoplay();
    }
  });
  reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  reducedMotionQuery.addEventListener("change", updateSliderAutoplay);
  document.addEventListener("visibilitychange", updateSliderAutoplay);
  renderSlide(0, false);
  updateSliderAutoplay();
}

function initializeFaq() {
  document.querySelector("#faq-list").addEventListener("click", function (event) {
    const button = event.target.closest(".faq-question");
    if (!button) {
      return;
    }
    const isExpanded = button.getAttribute("aria-expanded") === "true";
    const answer = document.getElementById(button.getAttribute("aria-controls"));
    button.setAttribute("aria-expanded", String(!isExpanded));
    answer.hidden = isExpanded;
  });
}

function initializeNavigation() {
  const menuButton = document.querySelector("#menu-toggle");
  const nav = document.querySelector("#site-nav");

  function setMenuOpen(isOpen) {
    menuButton.setAttribute("aria-expanded", String(isOpen));
    nav.classList.toggle("is-open", isOpen);
  }

  menuButton.addEventListener("click", function () {
    setMenuOpen(menuButton.getAttribute("aria-expanded") !== "true");
  });
  nav.addEventListener("click", function (event) {
    if (event.target.closest("a")) {
      setMenuOpen(false);
    }
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && menuButton.getAttribute("aria-expanded") === "true") {
      setMenuOpen(false);
      menuButton.focus();
    }
  });
  window.addEventListener("resize", function () {
    if (window.innerWidth > 800) {
      setMenuOpen(false);
    }
  });

  document.querySelector("#hero-create").addEventListener("click", focusFirstFormField);
}

function initializeDialogs() {
  document.querySelectorAll("[data-close-dialog]").forEach(function (button) {
    button.addEventListener("click", function () {
      const dialog = document.getElementById(button.dataset.closeDialog);
      if (dialog && dialog.open) {
        dialog.close();
      }
    });
  });
  document.querySelectorAll("dialog").forEach(function (dialog) {
    dialog.addEventListener("click", function (event) {
      if (event.target === dialog) {
        dialog.close();
      }
    });
  });
  document.querySelector("#cancel-delete").addEventListener("click", function () {
    pendingDeleteId = "";
    document.querySelector("#delete-dialog").close();
  });
  document.querySelector("#confirm-delete").addEventListener("click", confirmDelete);
  document.querySelector("#delete-dialog").addEventListener("close", function () {
    pendingDeleteId = "";
  });
}

function initializeForm() {
  titleInput.addEventListener("input", function () {
    updateCharacterCount(titleInput, "#title-count", 60);
    if (titleInput.value.trim()) {
      clearFieldError(titleInput, "#title-error");
    }
  });
  messageInput.addEventListener("input", function () {
    updateCharacterCount(messageInput, "#message-count", 2000);
    if (messageInput.value.trim().length >= 10) {
      clearFieldError(messageInput, "#message-error");
    }
  });
  noteInput.addEventListener("input", function () {
    updateCharacterCount(noteInput, "#note-count", 120);
  });
  categoryInput.addEventListener("change", function () {
    if (CATEGORIES.includes(categoryInput.value)) {
      clearFieldError(categoryInput, "#category-error");
    }
  });
  openingDateInput.addEventListener("change", function () {
    if (isValidDateString(openingDateInput.value) && openingDateInput.value > localDateString(new Date())) {
      clearFieldError(openingDateInput, "#opening-date-error");
    }
  });
  form.addEventListener("submit", handleFormSubmit);
  document.querySelector("#archive-search").addEventListener("input", renderArchive);
  categoryFilter.addEventListener("change", renderArchive);
  sortOrder.addEventListener("change", renderArchive);
  document.querySelector("#clear-filters").addEventListener("click", clearFilters);
}

function initializeStorageSync() {
  window.addEventListener("storage", function (event) {
    if (event.key !== STORAGE_KEY) {
      return;
    }
    capsules = readCapsules();
    renderArchive();
  });
}

function initializeApplication() {
  setTodayFields();
  updateFooterYear();
  capsules = readCapsules();
  initializeNavigation();
  initializeForm();
  initializeSlider();
  initializeFaq();
  initializeDialogs();
  initializeStorageSync();
  renderArchive();
  updateCharacterCount(titleInput, "#title-count", 60);
  updateCharacterCount(messageInput, "#message-count", 2000);
  updateCharacterCount(noteInput, "#note-count", 120);
  if (countdownTimer === null) {
    countdownTimer = window.setInterval(updateCountdowns, 60000);
  }
}

document.addEventListener("DOMContentLoaded", initializeApplication, { once: true });