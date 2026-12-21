 
/* =========================================================
   1. CONFIGURATION
   ========================================================= */

// Stockage
const STORAGE_KEY = "mes-revisions-v1";

// Chapitres et nombre d'exercices
const CHAPTERS = [
  { id: "second-degre", title: "Le second degré", count: 35 },
  { id: "derivation", title: "La dérivation", count: 28 },
  { id: "suite_numerique", title: "Les suites numériques", count: 28 },
  { id: "intro_fonction_exponentielle", title: "Intro : Fonction exponentielle", count: 15 },
  { id: "fonction_exponentielle", title: "Fonction exponentielle", count: 20 }
];

// Paramètres du planning
const PLANNING_WEEKS = 3;

// Jours de la semaine utilisés dans les réglages.
const WEEK_DAYS = [
    { id: "monday", label: "Lundi" },
    { id: "tuesday", label: "Mardi" },
    { id: "wednesday", label: "Mercredi" },
    { id: "thursday", label: "Jeudi" },
    { id: "friday", label: "Vendredi" },
    { id: "saturday", label: "Samedi" },
    { id: "sunday", label: "Dimanche" }
];

// Délais de report en jours
const POSTPONE_DELAYS = {
  businessDays: 2,
  oneWeek: 7,
  twoWeeks: 14
};

// Durée d'affichage d'une notification en millisecondes.
const NOTIFICATION_DURATION = 2600;


/* =========================================================
   2. VARIABLES GLOBALES
   ========================================================= */

// Données de l'application
let state = null;

// Exercice actuellement sélectionné dans la fenêtre de gestion.
let activeExercise = null;

// Identifiant du minuteur de la notification en cours.
let notificationTimeout = null;


/* =========================================================
   3. SÉLECTEURS
   ========================================================= */

// Sélectionne un élément HTML à partir de son sélecteur CSS (id, classe, etc.).
const selectElement = (selector) => document.querySelector(selector);


/* =========================================================
   3. FONCTIONS UTILITAIRES
   ========================================================= */

/* ---------------------------------------------------------
   3.1 GESTION DES DATES
   --------------------------------------------------------- */

// Récupère la date du jour en remettant l'heure à zéro.
const getToday = () => {
	const currentDate = new Date();
	currentDate.setHours(0, 0, 0, 0);

	return currentDate;
};

// Convertit une date JavaScript au format AAAA-MM-JJ.
// L'heure est fixée à midi pour éviter les problèmes de changement de jour.
const formatDateToISO = (date) => {
	const formattedDate = new Date(date);
	formattedDate.setHours(12, 0, 0, 0);

	const year = formattedDate.getFullYear();
	const month = String(formattedDate.getMonth() + 1).padStart(2, "0");
	const day = String(formattedDate.getDate()).padStart(2, "0");

	return `${year}-${month}-${day}`;
};

// Convertit une date au format AAAA-MM-JJ en objet Date.
// Vérifie également que la date existe réellement.
const parseISODate = (dateString) => {
	let parsedDate = new Date(NaN);

	if (dateString && typeof dateString === "string") {
		const [year, month, day] = dateString.split("-").map(Number);

		if (year && month && day) {
			const candidateDate = new Date(year, month - 1, day, 12);

			const isValidDate =
				candidateDate.getFullYear() === year &&
				candidateDate.getMonth() === month - 1 &&
				candidateDate.getDate() === day;

			if (isValidDate) {
				parsedDate = candidateDate;
			}
		}
  }

  return parsedDate;
};

// Ajoute un nombre de jours calendaires à une date.
const addDays = (date, numberOfDays) => {
	const updatedDate = new Date(date);
	updatedDate.setDate(updatedDate.getDate() + numberOfDays);

	return updatedDate;
};

// Ajoute un nombre de jours ouvrés à une date.
// Les samedis et dimanches ne sont pas comptabilisés.
const addBusinessDays = (date, numberOfDays) => {
	const updatedDate = new Date(date);
	let addedDays = 0;

	while (addedDays < numberOfDays) {
		updatedDate.setDate(updatedDate.getDate() + 1);

		const dayOfWeek = updatedDate.getDay();
		const isBusinessDay = dayOfWeek !== 0 && dayOfWeek !== 6;

		if (isBusinessDay) {
			addedDays++;
		}
	}

	return updatedDate;
};

// Récupère le lundi de la semaine correspondant à une date.
const getMondayOfWeek = (date) => {
	const mondayDate = new Date(date);
	const dayOfWeek = mondayDate.getDay();
	const daysSinceMonday = (dayOfWeek + 6) % 7;

	mondayDate.setDate(mondayDate.getDate() - daysSinceMonday);
	mondayDate.setHours(12, 0, 0, 0);

	return mondayDate;
};

// Calcule le numéro de semaine selon la norme ISO 8601.
const getWeekNumber = (date) => {
	const adjustedDate = new Date(date);
	adjustedDate.setHours(0, 0, 0, 0);

	adjustedDate.setDate(
		adjustedDate.getDate() + 3 - ((adjustedDate.getDay() + 6) % 7),
	);

	const firstThursday = new Date(adjustedDate.getFullYear(), 0, 4);

	firstThursday.setDate(
		firstThursday.getDate() + 3 - ((firstThursday.getDay() + 6) % 7),
	);

	const millisecondsPerWeek = 604800000;
	const weekNumber = 1 + Math.round((adjustedDate - firstThursday) / millisecondsPerWeek);

	return weekNumber;
};

// Crée un modèle de semaine par défaut.
function createDefaultWeekTemplate() {
    return Object.fromEntries(
        WEEK_DAYS.map((day, index) => [
            day.id,
            {
                active: index < 5,
                target: index < 5 ? 3 : 0
            }
        ])
    );
}

// Crée les deux modèles de semaines.
function createDefaultWeekTemplates() {
    return {
        even: createDefaultWeekTemplate(),
        odd: createDefaultWeekTemplate()
    };
}

// Copie une configuration pour éviter les références partagées.
function cloneWeekSettings(settings) {
    return JSON.parse(JSON.stringify(settings));
}

// Détermine le modèle correspondant à une semaine.
function getWeekTemplateKey(weekStart) {
    const weekNumber = getWeekNumber(parseISODate(weekStart));

    return weekNumber % 2 === 0 ? "even" : "odd";
}

// Crée les réglages individuels d'une nouvelle semaine.
function createWeekConfiguration(weekStart) {
    const templateKey = getWeekTemplateKey(weekStart);

    return cloneWeekSettings(state.weekTemplates[templateKey]);
}

// Garantit que les réglages d'une semaine sont complets et valides.
function normalizeWeekConfiguration(configuration, fallback) {
    const normalizedConfiguration = {};

    WEEK_DAYS.forEach((day) => {
        const daySettings = configuration?.[day.id];
        const fallbackSettings = fallback[day.id];

        normalizedConfiguration[day.id] = {
            active:
                typeof daySettings?.active === "boolean"
                    ? daySettings.active
                    : fallbackSettings.active,
            target:
                Number.isInteger(daySettings?.target) &&
                daySettings.target >= 0
                    ? daySettings.target
                    : fallbackSettings.target
        };
    });

    return normalizedConfiguration;
}

// Initialise les modèles et les réglages individuels des semaines.
function initializeWeekSettings() {
    const defaultTemplates = createDefaultWeekTemplates();

    if (!state.weekTemplates || typeof state.weekTemplates !== "object") {
        state.weekTemplates = defaultTemplates;
    }

    ["even", "odd"].forEach((templateKey) => {
        state.weekTemplates[templateKey] = normalizeWeekConfiguration(
            state.weekTemplates[templateKey],
            defaultTemplates[templateKey]
        );
    });

    if (
        !state.weekConfigurations ||
        typeof state.weekConfigurations !== "object"
    ) {
        state.weekConfigurations = {};
    }

    state.weeks.forEach((weekStart) => {
        const templateKey = getWeekTemplateKey(weekStart);

        state.weekConfigurations[weekStart] = normalizeWeekConfiguration(
            state.weekConfigurations[weekStart],
            state.weekTemplates[templateKey]
        );
    });
}

// Affiche le nom complet du jour (exemple : lundi).
const formatDayLabel = (date) => {
  const dayLabel = date.toLocaleDateString("fr-FR", {
    weekday: "long",
  });

  return dayLabel;
};

// Affiche le nom complet du jour (exemple : lundi).
const formatDayLabelEngligh = (date) => {
  const dayLabel = date.toLocaleDateString("en-EN", {
    weekday: "long",
  });

  return dayLabel;
};

// Affiche une date complète (exemple : 23 novembre 2026).
const formatDateLabel = (date) => {
  const dateLabel = date.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return dateLabel;
};

// Crée les données initiales de l'application.
function createInitialState() {
    const currentMonday = getMondayOfWeek(getToday());

    const initialWeeks = Array.from(
        { length: PLANNING_WEEKS },
        (_, weekIndex) =>
            formatDateToISO(addDays(currentMonday, weekIndex * 7))
    );

    const weekTemplates = createDefaultWeekTemplates();

    const weekConfigurations = Object.fromEntries(
        initialWeeks.map((weekStart) => {
            const templateKey = getWeekNumber(
                parseISODate(weekStart)
            ) % 2 === 0 ? "even" : "odd";

            return [
                weekStart,
                cloneWeekSettings(weekTemplates[templateKey])
            ];
        })
    );

    return {
        weeks: initialWeeks,
        selectedWeek: initialWeeks[0],
        exercises: {},
        weekTemplates,
        weekConfigurations
    };
}

// Charge les données enregistrées ou crée un état initial.
function initializeState() {
  let savedState = null;

  try {
    savedState = JSON.parse(localStorage.getItem(STORAGE_KEY));
  } catch {
    savedState = null;
  }

  const isValidState =
    savedState &&
    Array.isArray(savedState.weeks) &&
    savedState.exercises;

  state = isValidState ? savedState : createInitialState();

  // Éliminer les semaines en double et les trier.
  state.weeks = [...new Set(state.weeks)].sort();
  initializeWeekSettings();
}

// Garantit la présence des semaines nécessaires au planning.
function ensurePlanningWeeks() {
    const currentMonday = getMondayOfWeek(getToday());

    const requiredWeeks = Array.from(
        { length: PLANNING_WEEKS },
        (_, weekIndex) =>
            formatDateToISO(addDays(currentMonday, weekIndex * 7))
    );

    const validWeeks = state.weeks.filter((weekStart) => {
        return (
            typeof weekStart === "string" &&
            !Number.isNaN(parseISODate(weekStart).getTime())
        );
    });

    const existingWeeks = new Set(validWeeks);

    state.weeks = [
        ...new Set([...validWeeks, ...requiredWeeks])
    ].sort();

    state.weeks.forEach((weekStart) => {
        if (!existingWeeks.has(weekStart)) {
            state.weekConfigurations[weekStart] =
                createWeekConfiguration(weekStart);
        }
    });

    if (!state.weeks.includes(state.selectedWeek)) {
        state.selectedWeek = requiredWeeks[0];
    }
}

// Ajoute une semaine à la liste si elle n'existe pas encore.
function ensureWeekExists(date) {
    const weekStart = formatDateToISO(getMondayOfWeek(date));

    if (!state.weeks.includes(weekStart)) {
        state.weeks.push(weekStart);
        state.weeks.sort();

        state.weekConfigurations[weekStart] =
            createWeekConfiguration(weekStart);
    }

    return weekStart;
}

// Sélectionne une semaine et actualise l'affichage.
function selectWeek(weekStart) {
  if (!state.weeks.includes(weekStart)) return;

  state.selectedWeek = weekStart;

  render();
}

// Supprime une semaine passée du planning.
function deletePastWeek(weekStart) {
  const currentMonday = formatDateToISO(getMondayOfWeek(getToday()));

  // Empêche la suppression de la semaine actuelle ou future.
  if (weekStart >= currentMonday) return;

  state.weeks = state.weeks.filter(
    (week) => week !== weekStart
  );

  // Revenir à la semaine actuelle si la semaine supprimée était sélectionnée.
  if (state.selectedWeek === weekStart) {
    state.selectedWeek = currentMonday;
  }

  render();

  showNotification("La semaine passée a été supprimée.");
}

// Crée et sélectionne une nouvelle semaine après la dernière.
function addNextWeek() {
  const latestWeek = state.weeks[state.weeks.length - 1];
  const nextWeekDate = addDays(parseISODate(latestWeek), 7);
  const nextWeek = ensureWeekExists(nextWeekDate);

  state.selectedWeek = nextWeek;

  render();

  showNotification("Une nouvelle semaine a été ajoutée.");
}




// Enregistre les données de l'application dans le stockage local.
function saveState() {
  ensurePlanningWeeks();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}


// Construit l'identifiant unique d'un exercice.
function createExerciseKey(chapterId, exerciseNumber) {
  return `${chapterId}:${exerciseNumber}`;
}

// Récupère un exercice et garantit la présence de son historique.
function getExercise(chapterId, exerciseNumber) {
  const exercise =
    state.exercises[createExerciseKey(chapterId, exerciseNumber)] || {
      status: "todo",
      date: null
    };

  if (!Array.isArray(exercise.history)) {
    exercise.history = [];
  }

  return exercise;
}

// Crée un événement retraçant une modification de l'exercice.
function createExerciseHistoryEvent(updatedValues) {
  return {
    type: updatedValues.status,
    date: formatDateToISO(getToday()),
    dueDate:
      updatedValues.status === "postponed"
        ? updatedValues.date
        : null,
    comment:
      updatedValues.status === "postponed"
        ? updatedValues.comment || ""
        : ""
  };
}

// Met à jour un exercice en conservant son historique.
function setExercise(chapterId, exerciseNumber, updatedValues) {
  const exerciseKey = createExerciseKey(chapterId, exerciseNumber);
  const previousExercise = getExercise(chapterId, exerciseNumber);
  const historyEvent = createExerciseHistoryEvent(updatedValues);

  state.exercises[exerciseKey] = {
    ...previousExercise,
    ...updatedValues,
    history: [...previousExercise.history, historyEvent]
  };

  saveState();
}

/* ---------------------------------------------------------
   3.3 NOTIFICATIONS
   --------------------------------------------------------- */

// Affiche une notification temporaire à l'écran.
const showNotification = (message) => {
  const notificationElement = selectElement("#toast");

  notificationElement.textContent = message;
  notificationElement.classList.add("show");

  clearTimeout(notificationTimeout);

  notificationTimeout = setTimeout(() => {
    notificationElement.classList.remove("show");
  }, NOTIFICATION_DURATION);
};

// Affiche les onglets permettant de sélectionner ou supprimer une semaine.
function renderTabs() {
  const tabsContainer = selectElement("#week-tabs");
  const currentMonday = formatDateToISO(getMondayOfWeek(getToday()));

  tabsContainer.innerHTML = "";

  state.weeks.forEach((weekStart) => {
    const weekDate = parseISODate(weekStart);
    const isPastWeek = weekStart < currentMonday;
    const isSelectedWeek = weekStart === state.selectedWeek;

    const tabWrapper = document.createElement("div");
    tabWrapper.className = "week-tab-wrapper";

    const tabButton = document.createElement("button");
    tabButton.className =
      "week-tab" + (isSelectedWeek ? " active" : "");
    tabButton.type = "button";

    const title = document.createElement("strong");
    title.textContent = `Semaine ${getWeekNumber(weekDate)}`;

    const subtitle = document.createElement("small");
    subtitle.textContent = `du ${weekDate.toLocaleDateString("fr-FR", {
      day: "numeric",
      month: "short",
    })}`;

    tabButton.append(title, subtitle);

    tabButton.setAttribute("role", "tab");
    tabButton.setAttribute("aria-selected", String(isSelectedWeek));

    tabButton.addEventListener("click", () => {
      selectWeek(weekStart);
    });

    tabWrapper.append(tabButton);

    if (isPastWeek) {
      const deleteButton = document.createElement("button");
      deleteButton.className = "week-tab-delete";
      deleteButton.type = "button";
      deleteButton.textContent = "×";
      deleteButton.setAttribute(
        "aria-label",
        "Supprimer cette semaine"
      );
      deleteButton.title = "Supprimer cette semaine";

      deleteButton.addEventListener("click", () => {
        deletePastWeek(weekStart);
      });

      tabWrapper.append(deleteButton);
    }

    tabsContainer.append(tabWrapper);
  });

  const selectedWeekDate = parseISODate(state.selectedWeek);

  selectElement("#week-summary").textContent =
    state.selectedWeek === currentMonday
      ? "La semaine en cours"
      : selectedWeekDate < parseISODate(currentMonday)
        ? "Une semaine passée — ton historique est conservé"
        : "Une semaine à venir";
}

// Affiche les chapitres et les cases de leurs exercices.
function renderChapters() {
  const chaptersContainer = selectElement("#chapters-list");
  chaptersContainer.innerHTML = "";

  CHAPTERS.forEach((chapter) => {
    const chapterCard = document.createElement("article");
    chapterCard.className = "chapter-card";

    const chapterHeader = document.createElement("div");
    chapterHeader.className = "chapter-head";

    const chapterInformation = document.createElement("div");

    const chapterTitle = document.createElement("h3");
    chapterTitle.textContent = chapter.title;

    const chapterDescription = document.createElement("p");
    chapterDescription.textContent =
      `${chapter.count} exercices pour progresser`;

    chapterInformation.append(chapterTitle, chapterDescription);

    const chapterProgress = document.createElement("span");
    chapterProgress.className = "chapter-count";

    chapterHeader.append(chapterInformation, chapterProgress);
    chapterCard.append(chapterHeader);

    const exercisesGrid = document.createElement("div");
    exercisesGrid.className = "exercise-grid";

    let completedExercises = 0;

    for (
      let exerciseNumber = 1;
      exerciseNumber <= chapter.count;
      exerciseNumber++
    ) {
      const exercise = getExercise(chapter.id, exerciseNumber);

      const exerciseCell = document.createElement("button");
      exerciseCell.className = "exercise-cell";
      exerciseCell.type = "button";

      if (exercise.status === "done") {
        completedExercises++;
        exerciseCell.classList.add("done");
        exerciseCell.title = "Exercice validé";
      } else if (exercise.status === "postponed") {
        exerciseCell.classList.add("postponed");
      } else {
        exerciseCell.title = "Cliquer pour gérer cet exercice";
      }

      const exerciseNumberLabel = document.createElement("span");
      exerciseNumberLabel.className = "cell-number";
      exerciseNumberLabel.textContent = exerciseNumber;

      exerciseCell.append(exerciseNumberLabel);

      if (exercise.status === "postponed") {
        const dueDate = parseISODate(exercise.date);
        const isValidDueDate = !Number.isNaN(dueDate.getTime());

        if (!isValidDueDate) {
          exercise.status = "todo";
          exercise.date = null;
          exerciseCell.classList.remove("postponed");
          exerciseCell.title = "Cliquer pour gérer cet exercice";
        } else {
          const dueWeek = formatDateToISO(getMondayOfWeek(dueDate));
          const selectedWeek = state.selectedWeek;

          if (dueWeek === selectedWeek) {
            exerciseCell.classList.add("same-week");
          }

          // Afficher le commentaire à partir de la semaine prévue.
          if (selectedWeek >= dueWeek && exercise.comment) {
            const exerciseComment = document.createElement("small");
            exerciseComment.className = "exercise-comment";
            exerciseComment.textContent = exercise.comment;

            exerciseCell.append(exerciseComment);
          }

          if (selectedWeek === dueWeek) {
            const dueDayLabel = document.createElement("small");
            dueDayLabel.textContent = formatDayLabel(dueDate);

            exerciseCell.append(dueDayLabel);
          } else if (selectedWeek < dueWeek) {
            exerciseCell.classList.add("postponed-diagonal");
          }

          exerciseCell.title =
            `Reporté au ${formatDateLabel(dueDate)}`;
        }
      }

      exerciseCell.addEventListener("click", () => {
        openExercise(chapter, exerciseNumber);
      });

      exercisesGrid.append(exerciseCell);
    }

    chapterProgress.textContent =
      `${completedExercises} / ${chapter.count} validés`;

    chapterCard.append(exercisesGrid);
    chaptersContainer.append(chapterCard);
  });
}

// Calcule et affiche la progression globale des exercices.
function renderProgress() {
  let totalExercises = 0;
  let completedExercises = 0;

  CHAPTERS.forEach((chapter) => {
    totalExercises += chapter.count;

    for (
      let exerciseNumber = 1;
      exerciseNumber <= chapter.count;
      exerciseNumber++
    ) {
      const exercise = getExercise(chapter.id, exerciseNumber);

      if (exercise.status === "done") {
        completedExercises++;
      }
    }
  });

  const progressPercentage =
    (completedExercises / totalExercises) * 100;

  selectElement("#progress-count").textContent =
    `${completedExercises} / ${totalExercises}`;

  selectElement("#progress-bar").style.width =
    `${progressPercentage}%`;
}

// Affiche l'historique des modifications de chaque exercice.
function renderTracking() {
  const trackingContainer = selectElement("#tracking-content");
  trackingContainer.innerHTML = "";

  CHAPTERS.forEach((chapter) => {
    const exercisesWithHistory = [];

    for (
      let exerciseNumber = 1;
      exerciseNumber <= chapter.count;
      exerciseNumber++
    ) {
      const exercise = getExercise(chapter.id, exerciseNumber);

      if (exercise.history.length > 0) {
        exercisesWithHistory.push({
          number: exerciseNumber,
          history: exercise.history
        });
      }
    }

    if (exercisesWithHistory.length === 0) return;

    const chapterAccordion = document.createElement("details");
    chapterAccordion.className = "tracking-chapter";
    chapterAccordion.open = false;

    const chapterTitle = document.createElement("summary");
    chapterTitle.className = "tracking-chapter-title";
    chapterTitle.textContent = chapter.title;

    chapterAccordion.append(chapterTitle);

    const chapterContent = document.createElement("div");
    chapterContent.className = "tracking-chapter-content";

    exercisesWithHistory.forEach((exercise) => {
      const exerciseAccordion = document.createElement("details");
      exerciseAccordion.className = "tracking-exercise";
      exerciseAccordion.open = false;

      const exerciseTitle = document.createElement("summary");
      exerciseTitle.className = "tracking-exercise-title";
      exerciseTitle.textContent = `Exercice ${exercise.number}`;

      exerciseAccordion.append(exerciseTitle);

      const historyContainer = document.createElement("div");
      historyContainer.className = "tracking-history";

      const historyEvents = [...exercise.history].reverse();

      historyEvents.forEach((historyEvent) => {
        const eventContainer = document.createElement("div");
        eventContainer.className =
          `tracking-event ${historyEvent.type}`;

        const eventDate = document.createElement("p");
        const parsedEventDate = parseISODate(historyEvent.date);

        eventDate.textContent =
          !Number.isNaN(parsedEventDate.getTime())
            ? formatDateLabel(parsedEventDate)
            : "Date inconnue";

        const eventDescription = document.createElement("p");

        if (historyEvent.type === "postponed") {
          const parsedDueDate = parseISODate(historyEvent.dueDate);

          eventDescription.textContent =
            !Number.isNaN(parsedDueDate.getTime())
              ? `Exercice reporté au ${formatDateLabel(parsedDueDate)}`
              : "Exercice reporté";
        } else if (historyEvent.type === "done") {
          eventDescription.textContent = "Exercice validé ✓";
        } else {
          eventDescription.textContent = "Exercice remis à faire";
        }

        eventContainer.append(eventDate, eventDescription);

        if (historyEvent.comment) {
          const eventComment = document.createElement("p");
          eventComment.className = "tracking-comment";
          eventComment.textContent = historyEvent.comment;

          eventContainer.append(eventComment);
        }

        historyContainer.append(eventContainer);
      });

      exerciseAccordion.append(historyContainer);
      chapterContent.append(exerciseAccordion);
    });

    chapterAccordion.append(chapterContent);
    trackingContainer.append(chapterAccordion);
  });

  if (trackingContainer.children.length === 0) {
    trackingContainer.textContent =
      "Aucun historique pour le moment. Tes prochains reports et validations apparaîtront ici.";
  }
}


// Crée une carte contenant les réglages des sept jours.
function createSettingsCard(settings, settingsType, settingsKey, title, description) {
    const settingsCard = document.createElement("article");
    settingsCard.className = "settings-card";

    const cardTitle = document.createElement("h3");
    cardTitle.textContent = title;

    const cardDescription = document.createElement("p");
    cardDescription.className = "settings-card-description";
    cardDescription.textContent = description;

    settingsCard.append(cardTitle, cardDescription);

    WEEK_DAYS.forEach((day) => {
        const daySettings = settings[day.id];

        const dayRow = document.createElement("div");
        dayRow.className = "settings-day";

        const dayLabel = document.createElement("label");
        dayLabel.className = "settings-day-label";

        const activeCheckbox = document.createElement("input");
        activeCheckbox.type = "checkbox";
        activeCheckbox.checked = daySettings.active;
        activeCheckbox.dataset.settingsType = settingsType;
        activeCheckbox.dataset.settingsKey = settingsKey;
        activeCheckbox.dataset.day = day.id;
        activeCheckbox.dataset.setting = "active";

        const dayName = document.createElement("span");
        
        if (settingsType === "week") {
            const [year, month, dayOfMonth] = settingsKey.split("-").map(Number);

            const weekStartDate = new Date(year, month - 1, dayOfMonth);
            
            const dayIndex = WEEK_DAYS.findIndex(
                (weekDay) => weekDay.id === day.id
            );
            const dayDate = addDays(weekStartDate, dayIndex);

            dayName.textContent =
                `${day.label} ${formatDateLabel(dayDate)}`;
        } else {
            dayName.textContent = day.label;
        }

        dayLabel.append(activeCheckbox, dayName);

        const targetLabel = document.createElement("label");
        targetLabel.className = "settings-target";
        targetLabel.append(document.createTextNode("Objectif"));

        const targetInput = document.createElement("input");
        targetInput.type = "number";
        targetInput.min = "0";
        targetInput.max = "99";
        targetInput.step = "1";
        targetInput.value = daySettings.target;
        targetInput.disabled = !daySettings.active;
        targetInput.dataset.settingsType = settingsType;
        targetInput.dataset.settingsKey = settingsKey;
        targetInput.dataset.day = day.id;
        targetInput.dataset.setting = "target";

        const targetUnit = document.createElement("span");
        targetUnit.textContent = "exercices";

        targetLabel.append(targetInput, targetUnit);

        dayRow.append(dayLabel, targetLabel);
        settingsCard.append(dayRow);
    });

    return settingsCard;
}

// Affiche les modèles de base et les réglages des trois semaines proches.
function renderSettings() {
    const settingsContainer = selectElement("#week-settings");

    settingsContainer.innerHTML = "";

    // Regroupe les deux modèles de base dans un premier accordéon.
    const modelsAccordion = document.createElement("details");
    modelsAccordion.className = "settings-accordion settings-models";
    modelsAccordion.open = true;

    const modelsTitle = document.createElement("summary");
    modelsTitle.className = "settings-accordion-title";
    modelsTitle.textContent = "Modèles de base";

    const modelsContent = document.createElement("div");
    modelsContent.className = "settings-accordion-content";

    const templates = [
        {
            id: "even",
            title: "Semaines paires",
            description: "Ce modèle s'applique aux semaines ISO paires."
        },
        {
            id: "odd",
            title: "Semaines impaires",
            description: "Ce modèle s'applique aux semaines ISO impaires."
        }
    ];

    templates.forEach((template) => {
        const templateAccordion = document.createElement("details");
        templateAccordion.className = "settings-subaccordion";

        const templateTitle = document.createElement("summary");
        templateTitle.textContent = template.title;

        const templateContent = document.createElement("div");
        templateContent.className = "settings-subaccordion-content";

        const settingsCard = createSettingsCard(
            state.weekTemplates[template.id],
            "template",
            template.id,
            template.title,
            template.description
        );

        templateContent.append(settingsCard);
        templateAccordion.append(templateTitle, templateContent);
        modelsContent.append(templateAccordion);
    });

    modelsAccordion.append(modelsTitle, modelsContent);
    settingsContainer.append(modelsAccordion);

    // Affiche les réglages indépendants des trois semaines à venir.
    const currentMonday = getMondayOfWeek(getToday());

    const weekLabels = [
        "Semaine en cours",
        "Semaine suivante",
        "Dans deux semaines"
    ];

    weekLabels.forEach((weekLabel, weekIndex) => {
        const weekStartDate = addDays(currentMonday, weekIndex * 7);
        const weekEndDate = addDays(weekStartDate, 6);
        const weekStartISO = formatDateToISO(weekStartDate);

        const weekNumber = getWeekNumber(weekStartDate);

        // Garantit la présence des réglages de cette semaine.
        if (!state.weekConfigurations[weekStartISO]) {
            state.weekConfigurations[weekStartISO] =
                createWeekConfiguration(weekStartISO);
        }

        const weekAccordion = document.createElement("details");
        weekAccordion.className = "settings-accordion settings-week";
        weekAccordion.open = weekIndex === 0;

        const weekTitle = document.createElement("summary");
        weekTitle.className = "settings-accordion-title";
        weekTitle.textContent =
            `${weekLabel} · Semaine ${weekNumber}`;

        const weekContent = document.createElement("div");
        weekContent.className = "settings-accordion-content";

        const settingsCard = createSettingsCard(
            state.weekConfigurations[weekStartISO],
            "week",
            weekStartISO,
            weekLabel,
            `Du ${formatDateLabel(weekStartDate)} au ${formatDateLabel(weekEndDate)}. Ces réglages sont propres à cette semaine.`
        );

        weekContent.append(settingsCard);
        weekAccordion.append(weekTitle, weekContent);
        settingsContainer.append(weekAccordion);
    });
}

// Enregistre les modifications des modèles et des semaines individuelles.
function initializeSettingsInteractions() {
    const settingsContainer = selectElement("#week-settings");

    settingsContainer.addEventListener("change", (event) => {
        const changedInput = event.target;

        const settingsType = changedInput.dataset.settingsType;
        const settingsKey = changedInput.dataset.settingsKey;
        const dayId = changedInput.dataset.day;
        const settingType = changedInput.dataset.setting;

        if (!settingsType || !settingsKey || !dayId || !settingType) {
            return;
        }

        let targetSettings = null;

        if (settingsType === "template") {
            targetSettings = state.weekTemplates[settingsKey];
        }

        if (settingsType === "week") {
            targetSettings = state.weekConfigurations[settingsKey];
        }

        if (!targetSettings || !targetSettings[dayId]) {
            return;
        }

        if (settingType === "active") {
            targetSettings[dayId].active = changedInput.checked;

            const targetInput = settingsContainer.querySelector(
                `[data-settings-type="${settingsType}"][data-settings-key="${settingsKey}"][data-day="${dayId}"][data-setting="target"]`
            );

            if (!changedInput.checked) {
                targetSettings[dayId].target = 0;
            }

            if (targetInput) {
                targetInput.disabled = !changedInput.checked;
                targetInput.value = targetSettings[dayId].target;
            }
        }

        if (settingType === "target") {
            const targetValue = Number.parseInt(changedInput.value, 10);

            if (!Number.isInteger(targetValue) || targetValue < 0) {
                changedInput.value = targetSettings[dayId].target;
                return;
            }

            targetSettings[dayId].target = targetValue;
        }

        saveState();

        showNotification(
            settingsType === "template"
                ? "Modèle de semaine enregistré."
                : "Réglages de la semaine enregistrés."
        );
    });
}


// Affiche les exercices reportés dans le planning des semaines à venir.
function renderPlanning() {
  const planningContainer = selectElement("#daily-planning");
  planningContainer.innerHTML = "";

  const currentMonday = getMondayOfWeek(getToday());

  for (
    let weekIndex = 0;
    weekIndex < PLANNING_WEEKS;
    weekIndex++
  ) {
    const weekStart = addDays(currentMonday, weekIndex * 7);
    const weekEnd = addDays(weekStart, 6);

    const weekSection = document.createElement("details");
    weekSection.className = "planning-week";
    weekSection.open = weekIndex === 0;

    const weekTitle = document.createElement("summary");
    weekTitle.className = "planning-week-title";

    const formattedWeekStart = weekStart.toLocaleDateString("fr-FR", {
      day: "numeric",
      month: "short"
    });

    const formattedWeekEnd = weekEnd.toLocaleDateString("fr-FR", {
      day: "numeric",
      month: "short"
    });

    weekTitle.textContent =
      `Semaine ${getWeekNumber(weekStart)} · du ${formattedWeekStart} au ${formattedWeekEnd}`;

    weekSection.append(weekTitle);

    const daysContainer = document.createElement("div");
    daysContainer.className = "planning-week-days";
    for (let dayIndex = 0; dayIndex < 7; dayIndex++) {
      const currentDate = addDays(weekStart, dayIndex);
      const currentDateISO = formatDateToISO(currentDate);
      const scheduledExercises = [];

      CHAPTERS.forEach((chapter) => {
        for (
          let exerciseNumber = 1;
          exerciseNumber <= chapter.count;
          exerciseNumber++
        ) {
          const exercise = getExercise(chapter.id, exerciseNumber);

          if (
            exercise.status === "postponed" &&
            exercise.date === currentDateISO
          ) {
            scheduledExercises.push({
              chapter,
              exerciseNumber
            });
          }
        }
      });
      
      const dayCard = document.createElement("article");
      dayCard.className = "day-card";

      const titleCard = document.createElement("div");
      titleCard.className = "title-card";
      const dayTitle = document.createElement("h4");
      dayTitle.textContent = formatDayLabel(currentDate);

      const daySubtitle = document.createElement("span");
      daySubtitle.textContent = formatDateLabel(currentDate);
      
      //TODO: afficher le nombre d'exo pour le jour donnée
      // trouver le nom du jours en anglais
      let currentDayEn = formatDayLabelEngligh(currentDate).toLowerCase();
      const dayNumberExercices = document.createElement("h4");
      dayNumberExercices.textContent = state.weekConfigurations[formatDateToISO(weekStart)][currentDayEn]["target"];

      dayTitle.append(daySubtitle);
      titleCard.append(dayTitle);
      titleCard.append(dayNumberExercices);
      dayCard.append(titleCard)

      if (currentDateISO === formatDateToISO(getToday())) {
        dayCard.classList.add("is-today");
      }

      if (scheduledExercises.length === 0) {
        const emptyMessage = document.createElement("p");
        emptyMessage.className = "empty-day";
        emptyMessage.textContent =
          "Aucun exercice programmé pour le moment.";

        dayCard.append(emptyMessage);
      }

      scheduledExercises.forEach((scheduledExercise) => {
        const taskRow = document.createElement("div");
        taskRow.className = "day-task";

        const taskIndicator = document.createElement("i");
        taskIndicator.className = "task-dot";

        const taskLabel = document.createElement("span");
        taskLabel.textContent =
          `${scheduledExercise.chapter.title} — exercice ${scheduledExercise.exerciseNumber}`;

        const validateButton = document.createElement("button");
        validateButton.textContent = "Valider ✓";

        validateButton.addEventListener("click", () => {
          markExerciseAsDone(
            scheduledExercise.chapter.id,
            scheduledExercise.exerciseNumber
          );
        });

        taskRow.append(
          taskIndicator,
          taskLabel,
          validateButton
        );

        dayCard.append(taskRow);
      });

      daysContainer.append(dayCard);
    }

    weekSection.append(daysContainer);
    planningContainer.append(weekSection);
  }
}

// Ouvre la fenêtre de gestion d'un exercice.
function openExercise(chapter, exerciseNumber) {
  activeExercise = {
    chapter,
    exerciseNumber
  };

  const exercise = getExercise(chapter.id, exerciseNumber);

  selectElement("#dialog-title").textContent =
    `${chapter.title} · Exercice ${exerciseNumber}`;

  selectElement("#dialog-date").textContent =
    exercise.status === "postponed"
      ? `Prévu le ${formatDateLabel(parseISODate(exercise.date))}`
      : exercise.status === "done"
        ? "Cet exercice est validé."
        : "À toi de jouer !";

  selectElement("#postpone-choice").value = "";
  selectElement("#postpone-comment").value = exercise.comment || "";

  selectElement("#exercise-dialog").showModal();
}

// Ferme la fenêtre de gestion d'un exercice.
function closeExerciseDialog() {
  selectElement("#exercise-dialog").close();
  activeExercise = null;
}

// Valide un exercice et actualise l'affichage.
function markExerciseAsDone(chapterId, exerciseNumber) {
  setExercise(chapterId, exerciseNumber, {
    status: "done",
    date: null
  });

  render();
  showNotification("Exercice validé, bravo !");
}

// Remet un exercice dans la liste des exercices à faire.
function resetActiveExercise() {
  if (!activeExercise) return;

  const chapterId = activeExercise.chapter.id;
  const exerciseNumber = activeExercise.exerciseNumber;

  closeExerciseDialog();

  setExercise(chapterId, exerciseNumber, {
    status: "todo",
    date: null
  });

  render();
  showNotification("Exercice remis dans la liste.");
}

// Calcule la nouvelle date en fonction du délai de report choisi.
function calculatePostponeDate(choice) {
  const today = getToday();

  if (choice === "business") {
    return addBusinessDays(today, POSTPONE_DELAYS.businessDays);
  }

  if (choice === "week") {
    return addDays(today, POSTPONE_DELAYS.oneWeek);
  }

  return addDays(today, POSTPONE_DELAYS.twoWeeks);
}

// Compte les exercices reportés à une date précise.
function getScheduledExerciseCount(dateISO) {
    let scheduledCount = 0;

    CHAPTERS.forEach((chapter) => {
        for (
            let exerciseNumber = 1;
            exerciseNumber <= chapter.count;
            exerciseNumber++
        ) {
            const exercise = getExercise(chapter.id, exerciseNumber);

            if (
                exercise.status === "postponed" &&
                exercise.date === dateISO
            ) {
                scheduledCount++;
            }
        }
    });

    return scheduledCount;
}

// Récupère l'objectif quotidien d'une date.
function getDailyTarget(dateISO) {
    const weekStart = formatDateToISO(
        getMondayOfWeek(parseISODate(dateISO))
    );

    const dayIndex = (parseISODate(dateISO).getDay() + 6) % 7;
    const dayId = WEEK_DAYS[dayIndex].id;

    const daySettings =
        state.weekConfigurations[weekStart]?.[dayId];

    if (!daySettings || !daySettings.active) {
        return null;
    }

    return daySettings.target;
}

// Reporte l'exercice sélectionné à la date choisie.
function postponeActiveExercise() {
    if (!activeExercise) return;

    const postponeChoice = selectElement("#postpone-choice").value;

    if (!postponeChoice) {
        showNotification("Choisis une échéance pour continuer.");
        return;
    }

    const dueDate = calculatePostponeDate(postponeChoice);
    const dueDateISO = formatDateToISO(dueDate);

    const chapterId = activeExercise.chapter.id;
    const exerciseNumber = activeExercise.exerciseNumber;
    const comment = selectElement("#postpone-comment").value.trim();

    const previousExercise = getExercise(chapterId, exerciseNumber);

    const previousDate = previousExercise.status === "postponed"
        ? previousExercise.date
        : null;

    const countBefore = getScheduledExerciseCount(dueDateISO);

    ensureWeekExists(dueDate);

    setExercise(chapterId, exerciseNumber, {
        status: "postponed",
        date: dueDateISO,
        comment
    });

    const countAfter = getScheduledExerciseCount(dueDateISO);
    const dailyTarget = getDailyTarget(dueDateISO);

    const isNewAssignment =
        previousDate !== dueDateISO;

    const hasExceededTarget =
        isNewAssignment &&
        dailyTarget !== null &&
        dailyTarget > 0 &&
        countAfter > dailyTarget;

    closeExerciseDialog();

    render();

    if (hasExceededTarget) {
        showNotification(
            "Tu as dépassé ton objectif quotidien d'un exercice."
        );
        return;
    }

    showNotification(
        `Exercice reporté au ${formatDateLabel(dueDate)}.`
    );
}

// Initialise les événements liés à la gestion des exercices.
function initializeExerciseInteractions() {
  // Gère la validation depuis la fenêtre d'un exercice.
  selectElement("#mark-done").addEventListener("click", () => {
    if (!activeExercise) return;

    const chapterId = activeExercise.chapter.id;
    const exerciseNumber = activeExercise.exerciseNumber;

    closeExerciseDialog();

    markExerciseAsDone(chapterId, exerciseNumber);
  });

  // Gère la remise à zéro depuis la fenêtre d'un exercice.
  selectElement("#reset-exercise").addEventListener(
    "click",
    resetActiveExercise
  );

  // Gère le report depuis la fenêtre d'un exercice.
  selectElement("#confirm-postpone").addEventListener(
    "click",
    postponeActiveExercise
  );
}

function render() {
  ensurePlanningWeeks();
  renderTabs();
  renderChapters();
  renderProgress();
  renderPlanning();
  renderTracking();
  renderSettings();
  saveState();
}

// Change la page affichée et actualise le lien de navigation actif.
function switchPage(pageId) {
  const navigationLinks = document.querySelectorAll(".nav-link");
  const pages = document.querySelectorAll(".page");

  navigationLinks.forEach((navigationLink) => {
    const isActivePage = navigationLink.dataset.page === pageId;

    navigationLink.classList.toggle("active", isActivePage);
  });

  pages.forEach((page) => {
    const isActivePage = page.id === `page-${pageId}`;

    page.classList.toggle("active", isActivePage);
  });
}

// Initialise les événements permettant de naviguer entre les pages.
function initializeNavigation() {
  const navigationLinks = document.querySelectorAll(".nav-link");
  const backToWeekButton = selectElement("#back-to-week");

  navigationLinks.forEach((navigationLink) => {
    navigationLink.addEventListener("click", () => {
      switchPage(navigationLink.dataset.page);
    });
  });

  backToWeekButton.addEventListener("click", () => {
    switchPage("chapters");
  });
}

// Initialise l'événement permettant d'ajouter une semaine.
function initializeWeekInteractions() {
  selectElement("#add-week").addEventListener("click", addNextWeek);
}

// Exporte les données de l'application dans un fichier JSON.
function exportState() {
  saveState();

  const backupBlob = new Blob([JSON.stringify(state, null, 2)], {
    type: "application/json",
  });

  const downloadUrl = URL.createObjectURL(backupBlob);
  const downloadLink = document.createElement("a");

  downloadLink.href = downloadUrl;
  downloadLink.download = `mes-revisions-sauvegarde-${formatDateToISO(getToday())}.json`;

  downloadLink.click();

  URL.revokeObjectURL(downloadUrl);

  showNotification("Sauvegarde téléchargée.");
}

// Importe une sauvegarde JSON dans l'application.
async function importState(event) {
  const importInput = event.target;
  const selectedFile = importInput.files[0];

  if (!selectedFile) return;

  try {
    const importedState = JSON.parse(await selectedFile.text());

    if (
      !Array.isArray(importedState.weeks) ||
      !importedState.exercises
    ) {
      throw new Error("format");
    }

    const userConfirmedImport = confirm(
      "Restaurer cette sauvegarde ? Les données actuelles seront remplacées.",
    );

    if (userConfirmedImport) {
      state = importedState;

      state.weeks = [...new Set(state.weeks)].sort();

      initializeWeekSettings();

      saveState();
      render();
      showNotification("Sauvegarde restaurée.");
    }
  } catch {
    showNotification(
      "Ce fichier ne semble pas être une sauvegarde Mes révisions valide.",
    );
  } finally {
    importInput.value = "";
  }
}

// Initialise les événements liés à l'importation et à l'exportation.
function initializeDataInteractions() {
  // Déclenche l'exportation au clic sur le bouton.
  selectElement("#export-data").addEventListener("click", exportState);

  // Déclenche l'importation lorsqu'un fichier est sélectionné.
  selectElement("#import-data").addEventListener("change", importState);
}

// Initialise l'ensemble de l'application.
function initializeApp() {
  initializeState();

  initializeNavigation();
  initializeExerciseInteractions();
  initializeWeekInteractions();
  initializeSettingsInteractions();
  initializeDataInteractions();

  render();
}

// Démarre l'application.
initializeApp();
