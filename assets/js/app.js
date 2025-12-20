document.addEventListener("DOMContentLoaded", () => {
    const generateBtn = document.getElementById("generate-exam-btn");
    const examContent = document.getElementById("exam-content");
    const submitBtn = document.getElementById("submit-answers-btn");

    const amountSlider = document.getElementById("question-amount");
    const amountCounter = document.getElementById("question-amount-counter");

    // Recall mode elements
    const modeRadios = document.querySelectorAll('input[name="mode"]');
    const questionTypeGroup = document.getElementById("question-type-group");
    const questionAmountGroup = document.getElementById("question-amount-group");
    const recallMixGroup = document.getElementById("recall-mix-group");
    const termsFilterGroup = document.getElementById("terms-filter-group");
    const termsDateFilter = document.getElementById("terms-date-filter");
    const termsModuleFilter = document.getElementById("terms-module-filter");
    const mcqCountInput = document.getElementById("mcq-count");
    const openCountInput = document.getElementById("open-count");
    const essayCountInput = document.getElementById("essay-count");
    const mcqCounter = document.getElementById("mcq-counter");
    const openCounter = document.getElementById("open-counter");
    const essayCounter = document.getElementById("essay-counter");
    const mcqMax = document.getElementById("mcq-max");
    const openMax = document.getElementById("open-max");
    const essayMax = document.getElementById("essay-max");

    let questionsCache = null;
    let currentGeneratedQuestions = null;
    let currentModuleInfo = null;
    let allSavedQuestions = []; // Cache of all saved questions
    let currentSubmissionData = null; // Store graded results for saving
    let highlightedTerms = []; // Terms highlighted during exam
    let savedTermsInSession = []; // Track terms saved in this session to avoid duplicates
    let examInProgress = false; // Lock UI selections until submission

    // --- Load all saved questions for recall mode ---
    async function loadAllSavedQuestions() {
        try {
            const response = await fetch("http://localhost:4000/api/questions/saved");
            if (!response.ok) return [];

            const savedData = await response.json();
            const files = savedData.files || [];

            let allQuestions = [];
            for (const fileInfo of files) {
                const fileResponse = await fetch(`http://localhost:4000/api/questions/saved/${fileInfo.filename}`);
                if (fileResponse.ok) {
                    const fileData = await fileResponse.json();
                    // Add module_id to each question for filtering
                    const questionsWithModule = (fileData.questions || []).map(q => ({
                        ...q,
                        module_id: fileData.module_id
                    }));
                    allQuestions = allQuestions.concat(questionsWithModule);
                }
            }
            allSavedQuestions = allQuestions;
            return allQuestions;
        } catch (err) {
            console.error("Error loading saved questions:", err);
            return [];
        }
    }

    // --- Update recall slider max values based on available questions ---
    async function updateRecallSliderMaxValues() {
        if (allSavedQuestions.length === 0) {
            await loadAllSavedQuestions();
        }

        const difficulty = getSelectedRadio("difficulty");

        // Filter by selected modules (multiple in recall mode)
        let moduleQuestions = allSavedQuestions;
        if (selectedModuleIds.length > 0) {
            moduleQuestions = allSavedQuestions.filter(q => selectedModuleIds.includes(q.module_id));
        }

        // Count available questions by type and difficulty
        let mcqAvailable = moduleQuestions.filter(q => q.question_type === "mcq");
        let openAvailable = moduleQuestions.filter(q => q.question_type === "open");
        let essayAvailable = moduleQuestions.filter(q => q.question_type === "essay");

        // Filter MCQ and Open by difficulty, but NOT essay (essay has no difficulty)
        if (difficulty === "low" || difficulty === "high") {
            mcqAvailable = mcqAvailable.filter(q => q.cognitive_level === difficulty);
            openAvailable = openAvailable.filter(q => q.cognitive_level === difficulty);
        }

        // Update slider max and reset values if needed
        mcqCountInput.max = mcqAvailable.length;
        openCountInput.max = openAvailable.length;
        essayCountInput.max = essayAvailable.length;

        mcqMax.textContent = mcqAvailable.length;
        openMax.textContent = openAvailable.length;
        essayMax.textContent = essayAvailable.length;

        if (parseInt(mcqCountInput.value) > mcqAvailable.length) {
            mcqCountInput.value = mcqAvailable.length;
            mcqCounter.textContent = mcqAvailable.length;
        }
        if (parseInt(openCountInput.value) > openAvailable.length) {
            openCountInput.value = openAvailable.length;
            openCounter.textContent = openAvailable.length;
        }
        if (parseInt(essayCountInput.value) > essayAvailable.length) {
            essayCountInput.value = essayAvailable.length;
            essayCounter.textContent = essayAvailable.length;
        }
    }

    // --- Sync recall sliders with counters ---
    mcqCountInput.addEventListener("input", () => {
        mcqCounter.textContent = mcqCountInput.value;
    });
    openCountInput.addEventListener("input", () => {
        openCounter.textContent = openCountInput.value;
    });
    essayCountInput.addEventListener("input", () => {
        essayCounter.textContent = essayCountInput.value;
    });

    // --- Initialize save-for-recall checkbox visibility based on default mode ---
    const defaultMode = document.querySelector('input[name="mode"]:checked')?.value || 'generate';
    const saveRecallCheckboxes = document.querySelectorAll('.save-recall-checkbox');
    saveRecallCheckboxes.forEach(checkbox => {
        checkbox.style.display = defaultMode === 'generate' ? 'flex' : 'none';
    });

    // --- Mode toggle handler (Generate vs Recall vs Terms) ---
    modeRadios.forEach((radio) => {
        radio.addEventListener("change", async () => {
            if (radio.value === "recall" && radio.checked) {
                // Show recall options, hide question type and amount
                questionTypeGroup.classList.add("hidden");
                questionAmountGroup.classList.add("hidden");
                recallMixGroup.classList.remove("hidden");
                termsFilterGroup.classList.add("hidden");
                generateBtn.style.display = "block";
                // Switch to select module mode
                const selectModuleRadio = document.querySelector('input[name="moduleMode"][value="select"]');
                if (selectModuleRadio && !selectModuleRadio.checked) {
                    selectModuleRadio.checked = true;
                    selectModuleRadio.dispatchEvent(new Event('change'));
                }
                // Update slider max values
                await updateRecallSliderMaxValues();
            } else if (radio.value === "terms" && radio.checked) {
                // Show terms filter, hide other options
                questionTypeGroup.classList.add("hidden");
                questionAmountGroup.classList.add("hidden");
                recallMixGroup.classList.add("hidden");
                termsFilterGroup.classList.remove("hidden");
                generateBtn.style.display = "none";
                // Load and display terms
                await loadAndDisplayTerms();
            } else {
                // Generate mode - show generate options
                questionTypeGroup.classList.remove("hidden");
                questionAmountGroup.classList.remove("hidden");
                recallMixGroup.classList.add("hidden");
                termsFilterGroup.classList.add("hidden");
                generateBtn.style.display = "block";
            }
            
            // Update save-for-recall checkbox visibility based on mode
            const saveRecallCheckboxes = document.querySelectorAll('.save-recall-checkbox');
            saveRecallCheckboxes.forEach(checkbox => {
                if (radio.value === 'generate' && radio.checked) {
                    checkbox.style.display = 'flex';
                } else {
                    checkbox.style.display = 'none';
                }
            });
            
            // Re-render module list to show checkboxes or single selection
            renderModuleList();
        });
    });

    // --- Difficulty toggle handler - update recall sliders when difficulty changes ---
    const difficultyRadios = document.querySelectorAll('input[name="difficulty"]');
    difficultyRadios.forEach((radio) => {
        radio.addEventListener("change", async () => {
            const currentMode = getSelectedRadio("mode");
            if (currentMode === "recall") {
                await updateRecallSliderMaxValues();
            }
        });
    });

    // --- Module mode toggle (New vs Select) ---
    const moduleNewView = document.getElementById("module-new");
    const moduleSelectView = document.getElementById("module-select");
    const moduleModeRadios = document.querySelectorAll('input[name="moduleMode"]');

    moduleModeRadios.forEach((radio) => {
        radio.addEventListener("change", () => {
            if (radio.value === "new" && radio.checked) {
                moduleNewView.classList.remove("hidden");
                moduleSelectView.classList.add("hidden");
            } else if (radio.value === "select" && radio.checked) {
                moduleNewView.classList.add("hidden");
                moduleSelectView.classList.remove("hidden");
            }
        });
    });

    // === Module elements ===
    const moduleNameInput = document.getElementById("module-name");
    const moduleFileInput = document.getElementById("module-file");
    const saveModuleBtn = document.getElementById("save-module-btn");
    const moduleListBox = document.getElementById("module-list");

    let savedModules = [];
    let selectedModuleId = null; // For generate mode (single selection)
    let selectedModuleIds = []; // For recall mode (multiple selection)

    function renderModuleList() {
        if (!moduleListBox) return;

        moduleListBox.innerHTML = "";

        if (!savedModules.length) {
            moduleListBox.innerHTML = `<p class="placeholder">No modules yet.</p>`;
            selectedModuleId = null;
            selectedModuleIds = [];
            return;
        }

        const currentMode = getSelectedRadio("mode");
        const isRecallMode = currentMode === "recall";
        
        console.log("Rendering modules, mode:", currentMode, "isRecallMode:", isRecallMode, "modules count:", savedModules.length);

        savedModules.forEach((mod) => {
            const item = document.createElement("div");
            item.className = "module-item";
            item.dataset.id = mod.id;

            if (isRecallMode) {
                // Recall mode: Use checkboxes for multi-select
                const checkbox = document.createElement("input");
                checkbox.type = "checkbox";
                checkbox.id = `module-${mod.id}`;
                checkbox.value = mod.id;
                checkbox.checked = selectedModuleIds.includes(mod.id);
                
                const label = document.createElement("label");
                label.htmlFor = `module-${mod.id}`;
                label.textContent = mod.title;
                
                checkbox.addEventListener("change", async () => {
                    if (checkbox.checked) {
                        if (!selectedModuleIds.includes(mod.id)) {
                            selectedModuleIds.push(mod.id);
                        }
                    } else {
                        selectedModuleIds = selectedModuleIds.filter(id => id !== mod.id);
                    }
                    console.log("Selected modules:", selectedModuleIds);
                    
                    // Reset sliders and update max values
                    mcqCountInput.value = 0;
                    mcqCounter.textContent = 0;
                    openCountInput.value = 0;
                    openCounter.textContent = 0;
                    essayCountInput.value = 0;
                    essayCounter.textContent = 0;
                    
                    await updateRecallSliderMaxValues();
                });
                
                item.appendChild(checkbox);
                item.appendChild(label);
            } else {
                // Generate mode: Single selection
                const titleSpan = document.createElement("span");
                titleSpan.textContent = mod.title;
                titleSpan.className = "module-title";
                
                const deleteBtn = document.createElement("button");
                deleteBtn.textContent = "×";
                deleteBtn.className = "module-delete-btn";
                deleteBtn.title = "Delete module";
                deleteBtn.addEventListener("click", async (e) => {
                    e.stopPropagation();
                    if (confirm(`Delete module "${mod.title}"?`)) {
                        await deleteModuleById(mod.id);
                    }
                });
                
                item.appendChild(titleSpan);
                item.appendChild(deleteBtn);
                
                if (mod.id === selectedModuleId) {
                    item.classList.add("selected");
                }
                
                item.addEventListener("click", () => {
                    if (examInProgress) return; // prevent changing module during active exam
                    console.log("Module clicked:", mod.title, mod.id);
                    document
                        .querySelectorAll(".module-item")
                        .forEach((el) => el.classList.remove("selected"));

                    item.classList.add("selected");
                    selectedModuleId = mod.id;
                    console.log("Selected module:", selectedModuleId);
                });
            }

            moduleListBox.appendChild(item);
        });
    }

    async function deleteModuleById(moduleId) {
        try {
            const res = await fetch(`http://localhost:4000/api/modules/${moduleId}`, {
                method: "DELETE"
            });
            
            if (!res.ok) throw new Error("Failed to delete module");
            
            // Remove from local array
            savedModules = savedModules.filter(m => m.id !== moduleId);
            
            // Clear selection if deleted module was selected
            if (selectedModuleId === moduleId) {
                selectedModuleId = null;
            }
            selectedModuleIds = selectedModuleIds.filter(id => id !== moduleId);
            
            // Re-render
            renderModuleList();
            await populateTermsModuleFilter();
        } catch (err) {
            console.error("Error deleting module:", err);
            alert("Failed to delete module.");
        }
    }

    async function fetchModules() {
        if (!moduleListBox) return;

        try {
            const res = await fetch("http://localhost:4000/api/modules");
            if (!res.ok) throw new Error("Failed to fetch modules");

            const data = await res.json();
            savedModules = data.modules || [];
            renderModuleList();
            populateTermsDateFilter();
            
            // Update recall sliders if in recall mode
            const currentMode = getSelectedRadio("mode");
            if (currentMode === "recall" && selectedModuleId) {
                await updateRecallSliderMaxValues();
            }
        } catch (err) {
            console.error("Error fetching modules:", err);
            moduleListBox.innerHTML = `<p class="placeholder">Failed to load modules.</p>`;
        }
    }
    
    // Helper to get modules
    async function getModules() {
        try {
            const res = await fetch("http://localhost:4000/api/modules");
            if (!res.ok) return [];
            const data = await res.json();
            return data.modules || [];
        } catch (err) {
            console.error("Error getting modules:", err);
            return [];
        }
    }

    // Load modules on page load
    fetchModules();

    // === Save module button ===
    if (saveModuleBtn) {
        saveModuleBtn.addEventListener("click", async () => {
            console.log("Save module clicked");

            const title = moduleNameInput.value.trim();
            const file = moduleFileInput.files[0];

            if (!title) {
                alert("Please enter a module name.");
                return;
            }
            if (!file) {
                alert("Please choose a PPT/PPTX file.");
                return;
            }

            const formData = new FormData();
            formData.append("title", title);
            formData.append("file", file);

            try {
                saveModuleBtn.disabled = true;
                saveModuleBtn.textContent = "Saving...";

                const res = await fetch("http://localhost:4000/api/modules", {
                    method: "POST",
                    body: formData
                });

                if (!res.ok) {
                    throw new Error("Failed to save module");
                }

                const data = await res.json();
                const newModule = data.module;

                savedModules.push(newModule);
                selectedModuleId = newModule.id;
                renderModuleList();

                moduleNameInput.value = "";
                moduleFileInput.value = "";

                saveModuleBtn.textContent = "Save module";
                saveModuleBtn.disabled = false;
            } catch (err) {
                console.error("Error saving module:", err);
                alert("Failed to save module. Check the console for details.");
                saveModuleBtn.textContent = "Save module";
                saveModuleBtn.disabled = false;
            }
        });
    }

    // --- Slider + counter sync ---
    if (amountSlider && amountCounter) {
        const syncFromSlider = () => {
            amountCounter.value = amountSlider.value;
        };

        const syncFromCounter = () => {
            let value = parseInt(amountCounter.value, 10);
            if (isNaN(value)) value = 1;
            if (value < 1) value = 1;
            if (value > 20) value = 20;
            amountCounter.value = value;
            amountSlider.value = value;
        };

        syncFromSlider();
        amountSlider.addEventListener("input", syncFromSlider);
        amountCounter.addEventListener("input", syncFromCounter);
    }

    // --- Helper: load questions from JSON file ---
    async function loadQuestions() {
        if (questionsCache) return questionsCache;

        const response = await fetch("./data/questions.json");
        if (!response.ok) {
            throw new Error("Failed to load questions.json");
        }
        const data = await response.json();
        questionsCache = data;
        return data;
    }

    // --- Helper: get selected radio value ---
    function getSelectedRadio(name) {
        const el = document.querySelector(`input[name="${name}"]:checked`);
        return el ? el.value : null;
    }

    // --- Helper: shuffle array (Fisher–Yates) ---
    function shuffle(array) {
        const arr = array.slice();
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
    }

    // --- Auto-resize helper for textareas ---
    function autoResizeTextarea(el) {
        el.style.height = "auto";
        el.style.height = el.scrollHeight + "px";
    }

    // --- Render questions into the exam container ---
    function renderQuestions(questions, mode = "generate") {
        examContent.innerHTML = "";

        // Group questions by type for recall mode
        if (mode === "recall") {
            const mcqQuestions = questions.filter(q => q.question_type === "mcq");
            const openQuestions = questions.filter(q => q.question_type === "open");
            const essayQuestions = questions.filter(q => q.question_type === "essay");

            let questionNumber = 1;

            // Render MCQ section
            if (mcqQuestions.length > 0) {
                const mcqSection = document.createElement("div");
                mcqSection.className = "question-section";
                mcqSection.innerHTML = `<h3 class="section-title">Multiple Choice Questions</h3>`;
                examContent.appendChild(mcqSection);

                mcqQuestions.forEach((q) => {
                    renderSingleQuestion(q, questionNumber++, mode);
                });
            }

            // Render Open Questions section
            if (openQuestions.length > 0) {
                const openSection = document.createElement("div");
                openSection.className = "question-section";
                openSection.innerHTML = `<h3 class="section-title">Open Questions</h3>`;
                examContent.appendChild(openSection);

                openQuestions.forEach((q) => {
                    renderSingleQuestion(q, questionNumber++, mode);
                });
            }

            // Render Essay section
            if (essayQuestions.length > 0) {
                const essaySection = document.createElement("div");
                essaySection.className = "question-section";
                essaySection.innerHTML = `<h3 class="section-title">Essay Questions</h3>`;
                examContent.appendChild(essaySection);

                essayQuestions.forEach((q) => {
                    renderSingleQuestion(q, questionNumber++, mode);
                });
            }
        } else {
            // Generate mode - render in order received
            questions.forEach((q, index) => {
                renderSingleQuestion(q, index + 1, mode);
            });
        }

        const textareas = examContent.querySelectorAll(".question-answer");
        textareas.forEach((ta) => {
            autoResizeTextarea(ta);
            ta.addEventListener("input", () => autoResizeTextarea(ta));
        });
    }

    // --- Render a single question block ---
    function renderSingleQuestion(q, index, mode) {
        const block = document.createElement("div");
        block.className = "question-block";

        const difficultyLabel = q.cognitive_level === "high" ? "High level" : "Low level";

        let answerSection = '';
        
        if (q.question_type === "mcq" && q.options) {
            // Render MCQ options as radio buttons
            answerSection = `
                <div class="mcq-options">
                    ${q.options.map((option, optIdx) => `
                        <label class="mcq-option">
                            <input type="radio" name="q${index}" value="${String.fromCharCode(65 + optIdx)}">
                            <span>${option}</span>
                        </label>
                    `).join('')}
                </div>
            `;
        } else {
            // Render textarea for open/essay questions
            answerSection = `
                <textarea
                    class="question-answer"
                    name="q${index}"
                    rows="1"
                    placeholder="Type your answer here..."
                ></textarea>
            `;
        }

        // Show difficulty only in generate mode (never show topic)
        const difficultyDisplay = mode === "generate" ? `<span class="question-difficulty">${difficultyLabel}</span>` : '';

        block.innerHTML = `
            <div class="question-header">
                <span class="question-number">Question ${index}</span>
                ${difficultyDisplay}
            </div>
            <p class="question-text">${q.question}</p>
            ${answerSection}
        `;

        examContent.appendChild(block);
    }

    // --- Main: Generate exam on button click ---
    generateBtn.addEventListener("click", async () => {
        try {
            const mode = getSelectedRadio("mode");
            console.log("Generate button clicked, mode:", mode, "selectedModuleId:", selectedModuleId, "selectedModuleIds:", selectedModuleIds);
            
            // Check if a module is selected
            if (mode === "generate" && !selectedModuleId) {
                alert("Please select a module first!");
                return;
            }
            
            if (mode === "recall" && selectedModuleIds.length === 0) {
                alert("Please select at least one module first!");
                return;
            }

            submitBtn.disabled = true;
            examContent.innerHTML = `<p class="placeholder">Generating questions with AI...</p>`;

            const questionType = getSelectedRadio("questionType");
            const difficulty = getSelectedRadio("difficulty");
            const count = parseInt(amountSlider.value, 10) || 5;

            let questions = [];

            if (mode === "generate") {
                // Call the API to generate questions using OpenAI
                const response = await fetch("http://localhost:4000/api/questions/generate", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        moduleId: selectedModuleId,
                        questionType: questionType,
                        difficulty: difficulty,
                        count: count
                    })
                });

                if (!response.ok) {
                    const error = await response.json();
                    throw new Error(error.error || "Failed to generate questions");
                }

                const data = await response.json();
                questions = data.questions || [];
                console.log("Generated questions:", questions);
                
                // Store for later saving
                currentGeneratedQuestions = questions;
                currentModuleInfo = data.module;

            } else {
                // Recall mode - use cached questions or load them
                if (allSavedQuestions.length === 0) {
                    await loadAllSavedQuestions();
                }

                if (allSavedQuestions.length === 0) {
                    examContent.innerHTML = `
                        <p class="placeholder">
                            No saved questions available. Generate some first!
                        </p>
                    `;
                    return;
                }

                // Filter by selected modules (multiple selection)
                let moduleQuestions = allSavedQuestions;
                if (selectedModuleIds.length > 0) {
                    moduleQuestions = allSavedQuestions.filter(q => selectedModuleIds.includes(q.module_id));
                }

                if (moduleQuestions.length === 0) {
                    examContent.innerHTML = `
                        <p class="placeholder">
                            No saved questions available for the selected module(s). Generate some first!
                        </p>
                    `;
                    return;
                }

                // Get question counts from inputs
                const mcqCount = parseInt(mcqCountInput.value) || 0;
                const openCount = parseInt(openCountInput.value) || 0;
                const essayCount = parseInt(essayCountInput.value) || 0;

                // Build mixed question set
                questions = [];

                // Add MCQ questions
                if (mcqCount > 0) {
                    let mcqPool = moduleQuestions.filter(q => q.question_type === "mcq");
                    if (difficulty === "low" || difficulty === "high") {
                        mcqPool = mcqPool.filter(q => q.cognitive_level === difficulty);
                    }
                    const shuffledMcq = shuffle(mcqPool);
                    questions = questions.concat(shuffledMcq.slice(0, Math.min(mcqCount, shuffledMcq.length)));
                }

                // Add Open questions
                if (openCount > 0) {
                    let openPool = moduleQuestions.filter(q => q.question_type === "open");
                    if (difficulty === "low" || difficulty === "high") {
                        openPool = openPool.filter(q => q.cognitive_level === difficulty);
                    }
                    const shuffledOpen = shuffle(openPool);
                    questions = questions.concat(shuffledOpen.slice(0, Math.min(openCount, shuffledOpen.length)));
                }

                // Add Essay questions
                if (essayCount > 0) {
                    let essayPool = moduleQuestions.filter(q => q.question_type === "essay");
                    // Essay questions don't filter by difficulty
                    const shuffledEssay = shuffle(essayPool);
                    questions = questions.concat(shuffledEssay.slice(0, Math.min(essayCount, shuffledEssay.length)));
                }

                // Shuffle the final mixed set
                questions = shuffle(questions);
                
                // Store for submission
                currentGeneratedQuestions = questions;
                
                // Set currentModuleInfo for recall mode
                // If single module selected, use that; if multiple, use first selected
                if (selectedModuleIds.length > 0) {
                    const firstModuleId = selectedModuleIds[0];
                    const module = savedModules.find(m => m.id === firstModuleId);
                    if (module) {
                        currentModuleInfo = {
                            id: module.id,
                            title: module.title
                        };
                    }
                } else {
                    currentModuleInfo = null;
                }
            }

            if (questions.length === 0) {
                console.log("No questions to render");
                examContent.innerHTML = `
                    <p class="placeholder">
                        No questions were generated. Please try again.
                    </p>
                `;
                return;
            }

            console.log("Rendering", questions.length, "questions");
            renderQuestions(questions, mode);

            submitBtn.disabled = false;
            submitBtn.style.display = ""; // Show submit button
            // Lock UI selections while exam is in progress
            examInProgress = true;

        } catch (err) {
            console.error(err);
            examContent.innerHTML = `
                <p class="placeholder">
                    Error: ${err.message}. Check the console for details.
                </p>
            `;
        }
    });

    // --- Submit Answers Button Handler ---
    // New flow: always grade first; term saving happens after grading
    submitBtn.addEventListener("click", async () => {
        const questionBlocks = examContent.querySelectorAll(".question-block");
        
        if (questionBlocks.length === 0) {
            alert("No questions to submit!");
            return;
        }
        
        await gradeExam();
        // After grading, allow selections again
        examInProgress = false;
    });

    // Function to show term review modal
    function showTermReviewModal() {
        const modal = document.createElement('div');
        modal.className = 'term-review-modal';
        modal.innerHTML = `
            <div class="term-review-content">
                <h2>Review Saved Terms</h2>
                <p>You've highlighted ${highlightedTerms.length} term(s). Double-click any term to edit.</p>
                
                <div class="term-review-list" id="term-review-list">
                    ${highlightedTerms.map((term, index) => `
                        <div class="term-review-item" data-index="${index}">
                            <div class="term-review-text">
                                <strong class="editable-term" data-index="${index}">${term.term}</strong>
                                ${term.context ? `<div class="term-review-context">"${term.context}"</div>` : ''}
                            </div>
                            <button class="term-review-delete" data-index="${index}">Delete</button>
                        </div>
                    `).join('')}
                </div>
                
                <div class="term-review-add">
                    <input type="text" id="custom-term-input" placeholder="Add custom term..." />
                    <button id="add-custom-term-btn">Add Term</button>
                </div>
                
                <div class="term-review-actions">
                    <button id="cancel-term-review-btn" class="secondary-btn">Cancel</button>
                    <button id="save-terms-btn" class="secondary-btn">Save Terms</button>
                    <button id="proceed-grading-btn" class="primary-btn">Grade Exam</button>
                </div>
            </div>
        `;
        
        document.body.appendChild(modal);
        
        // Handle inline editing of terms
        const attachEditListener = (termEl) => {
            termEl.addEventListener('dblclick', () => {
                const index = parseInt(termEl.dataset.index);
                const currentTerm = highlightedTerms[index].term;
                
                // Create input field
                const input = document.createElement('input');
                input.type = 'text';
                input.value = currentTerm;
                input.className = 'term-edit-input';
                
                // Replace strong element with input
                termEl.replaceWith(input);
                input.focus();
                input.select();
                
                // Save on blur or Enter
                const saveEdit = () => {
                    const newValue = input.value.trim();
                    if (newValue && newValue !== currentTerm) {
                        highlightedTerms[index].term = newValue;
                    }
                    
                    // Replace input with strong element
                    const newStrong = document.createElement('strong');
                    newStrong.className = 'editable-term';
                    newStrong.dataset.index = index;
                    newStrong.textContent = highlightedTerms[index].term;
                    input.replaceWith(newStrong);
                    
                    // Re-attach double-click listener to new element
                    attachEditListener(newStrong);
                };
                
                input.addEventListener('blur', saveEdit);
                input.addEventListener('keypress', (e) => {
                    if (e.key === 'Enter') {
                        saveEdit();
                    }
                });
            });
        };
        
        modal.querySelectorAll('.editable-term').forEach(termEl => {
            attachEditListener(termEl);
        });
        
        // Handle delete buttons
        modal.querySelectorAll('.term-review-delete').forEach(btn => {
            btn.addEventListener('click', () => {
                const index = parseInt(btn.dataset.index);
                highlightedTerms.splice(index, 1);
                
                // Remove highlight from DOM
                const highlights = document.querySelectorAll('.highlighted-term');
                if (highlights[index]) {
                    const textNode = document.createTextNode(highlights[index].textContent);
                    highlights[index].parentNode.replaceChild(textNode, highlights[index]);
                }
                
                // Refresh modal
                document.body.removeChild(modal);
                if (highlightedTerms.length > 0) {
                    showTermReviewModal();
                }
            });
        });
        
        // Handle add custom term
        const customInput = modal.querySelector('#custom-term-input');
        const addBtn = modal.querySelector('#add-custom-term-btn');
        
        addBtn.addEventListener('click', () => {
            const customTerm = customInput.value.trim();
            if (customTerm) {
                highlightedTerms.push({
                    term: customTerm,
                    context: '',
                    module_id: currentModuleInfo?.id || null
                });
                customInput.value = '';
                
                // Refresh modal
                document.body.removeChild(modal);
                showTermReviewModal();
            }
        });
        
        customInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                addBtn.click();
            }
        });
        
        // Handle cancel
        modal.querySelector('#cancel-term-review-btn').addEventListener('click', () => {
            document.body.removeChild(modal);
        });
        
        // Handle save terms only
        modal.querySelector('#save-terms-btn').addEventListener('click', async (e) => {
            e.preventDefault();
            e.stopPropagation();
            
            const saveBtn = modal.querySelector('#save-terms-btn');
            const originalText = saveBtn.textContent;
            saveBtn.disabled = true;
            saveBtn.textContent = 'Saving...';
            
            // Store exam content before saving
            const examHTML = examContent.innerHTML;
            const backupQuestions = currentGeneratedQuestions ? JSON.parse(JSON.stringify(currentGeneratedQuestions)) : null;
            const backupModule = currentModuleInfo ? { ...currentModuleInfo } : null;
            
            await saveTermsToBackend();
            
            // Verify exam content is still there, restore if needed
            if (examContent.innerHTML.trim() === '' || !examContent.querySelector('.question-block')) {
                console.warn('Exam content was cleared, restoring...');
                examContent.innerHTML = examHTML;
                // Restore cached questions/module info if they were lost
                if (!currentGeneratedQuestions && backupQuestions) {
                    currentGeneratedQuestions = backupQuestions;
                }
                if (!currentModuleInfo && backupModule) {
                    currentModuleInfo = backupModule;
                }
                // Ensure submit button remains available
                submitBtn.disabled = false;
                submitBtn.textContent = 'Submit Answers';
            }
            
            // Update button to show terms were saved
            saveBtn.textContent = 'Terms Saved ✓';
            saveBtn.disabled = true;
            
            // Update the paragraph to reflect saved state
            const para = modal.querySelector('.term-review-content > p');
            if (para) {
                para.textContent = 'Terms have been saved. Click "Grade Exam" to continue or "Cancel" to return to exam.';
            }
        });
        
        // Handle proceed to grading (without saving terms again)
        modal.querySelector('#proceed-grading-btn').addEventListener('click', async () => {
            document.body.removeChild(modal);
            await gradeExam();
        });
    }

    // Function to save terms to backend
    async function saveTermsToBackend() {
        if (highlightedTerms.length === 0) {
            return;
        }
        
        // Filter out terms already saved in this session
        const termsToSave = highlightedTerms.filter(term => 
            !savedTermsInSession.some(saved => 
                saved.term.toLowerCase() === term.term.toLowerCase() && 
                saved.module_id === term.module_id
            )
        );
        
        if (termsToSave.length === 0) {
            // Show notification that all terms are already saved
            const notification = document.createElement('div');
            notification.style.cssText = 'position: fixed; top: 20px; right: 20px; background: var(--color-accent); color: white; padding: 16px 24px; border-radius: 8px; z-index: 10001; box-shadow: 0 4px 12px rgba(0,0,0,0.3);';
            notification.textContent = 'All terms already saved in this session';
            document.body.appendChild(notification);
            
            setTimeout(() => {
                document.body.removeChild(notification);
            }, 3000);
            
            // Clear the highlighted terms array (keep DOM highlights visible)
            highlightedTerms = [];
            return;
        }
        
        if (termsToSave.length > 0) {
            console.log("Saving", termsToSave.length, "terms:", termsToSave);
            
            let savedCount = 0;
            let skippedCount = 0;
            
            for (const termData of termsToSave) {
                try {
                    console.log("Saving term:", termData);
                    const response = await fetch("http://localhost:4000/api/terms", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify(termData)
                    });
                    
                    const result = await response.json();
                    console.log("Save result:", result);
                    
                    if (!response.ok) {
                        console.error("Failed to save term:", result);
                    } else {
                        if (result.exists) {
                            skippedCount++;
                        } else {
                            savedCount++;
                            // Add to session tracking
                            savedTermsInSession.push(termData);
                        }
                    }
                } catch (err) {
                    console.error("Error saving term:", err);
                }
            }
                
            console.log(`Terms saved: ${savedCount} new, ${skippedCount} duplicates`);
            
            // Show success message
            if (savedCount > 0 || skippedCount > 0) {
                const msg = savedCount > 0 
                    ? `Saved ${savedCount} term(s)${skippedCount > 0 ? ` (${skippedCount} duplicates skipped)` : ''}`
                    : `All ${skippedCount} term(s) were already saved`;
                
                // Show temporary notification
                const notification = document.createElement('div');
                notification.style.cssText = 'position: fixed; top: 20px; right: 20px; background: var(--color-primary); color: white; padding: 16px 24px; border-radius: 8px; z-index: 10001; box-shadow: 0 4px 12px rgba(0,0,0,0.3);';
                notification.textContent = msg;
                document.body.appendChild(notification);
                
                setTimeout(() => {
                    document.body.removeChild(notification);
                }, 3000);
            }
            
            // Clear the highlighted terms array (keep DOM highlights visible)
            highlightedTerms = [];
        }
    }

    // Function to handle exam grading
    async function gradeExam() {
        // Clear any remaining highlights from DOM by removing the class instead of replacing nodes
        document.querySelectorAll('.highlighted-term').forEach(highlight => {
            // Create a text node with the content
            const text = highlight.textContent;
            const parent = highlight.parentNode;
            
            // Only replace if parent exists and is part of the exam
            if (parent && examContent.contains(highlight)) {
                const textNode = document.createTextNode(text);
                try {
                    parent.replaceChild(textNode, highlight);
                } catch (e) {
                    // If replacement fails, just remove the highlight class
                    console.warn('Failed to replace highlight, removing class instead:', e);
                    highlight.classList.remove('highlighted-term');
                }
            }
        });
        
        const questionBlocks = examContent.querySelectorAll(".question-block");
        
        // Disable submit button and show loading
        submitBtn.disabled = true;
        submitBtn.textContent = "Grading...";

        try {
            // Collect answers
            const answers = [];
            
            questionBlocks.forEach((block, index) => {
                const mcqOptions = block.querySelector(".mcq-options");
                const textarea = block.querySelector(".question-answer");
                
                if (mcqOptions) {
                    const selectedRadio = mcqOptions.querySelector('input[type="radio"]:checked');
                    answers.push({
                        userAnswer: selectedRadio ? selectedRadio.value : null
                    });
                } else if (textarea) {
                    answers.push({
                        userAnswer: textarea.value.trim() || null
                    });
                }
            });

            // Get module IDs (for recall mode with multiple modules)
            const mode = getSelectedRadio("mode");
            const moduleIds = mode === "recall" ? selectedModuleIds : (selectedModuleId ? [selectedModuleId] : []);

            // Send to backend for grading
            const response = await fetch("http://localhost:4000/api/submissions/grade", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    questions: currentGeneratedQuestions,
                    answers: answers,
                    moduleIds: moduleIds
                })
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || "Failed to grade submission");
            }

            const data = await response.json();
            
            // Store submission data for potential saving
            currentSubmissionData = {
                results: data.results,
                summary: data.summary,
                moduleIds: moduleIds
            };
            
            // Display results
            displayResults(data.results, data.summary);

        } catch (err) {
            console.error("Error submitting answers:", err);
            alert("Error grading exam: " + err.message);
            submitBtn.disabled = false;
            submitBtn.textContent = "Submit Answers";
        }
    }

    function displayResults(results, summary) {
        let resultHTML = `
            <div class="results-container">
                <h2>Submission Results</h2>
                
                <div class="results-summary">
                    <p><strong>Total Questions:</strong> ${summary.total_questions}</p>
                    ${summary.mcq_score !== null ? `
                        <p><strong>MCQ Score:</strong> ${summary.mcq_score}%</p>
                    ` : ''}
                    ${summary.open_avg_score !== null ? `
                        <p><strong>Open Questions Average:</strong> ${summary.open_avg_score}%</p>
                    ` : ''}
                    ${summary.overall_score !== null ? `
                        <p class="overall-score"><strong>Overall Score:</strong> ${summary.overall_score}%</p>
                    ` : ''}
                </div>

                <div class="results-details">
                    <h3>Detailed Results</h3>
        `;

        results.forEach(result => {
            if (result.type === "mcq") {
                const statusClass = result.isCorrect ? "correct" : "incorrect";
                const statusText = result.isCorrect ? "✓ Correct" : "✗ Incorrect";
                const optionsList = (result.options || []).map((opt, idx) => {
                    const label = String.fromCharCode(65 + idx);
                    const isCorrect = result.correctAnswer && label === String(result.correctAnswer).toUpperCase();
                    const isChosen = result.userAnswer && label === String(result.userAnswer).toUpperCase();
                    const mark = isCorrect ? ' (correct)' : isChosen ? ' (your choice)' : '';
                    return `<li><strong>${label}.</strong> ${opt}${mark}</li>`;
                }).join('');
                const userText = result.userAnswer ? String(result.userAnswer).toUpperCase() : "Not answered";
                const correctText = result.correctAnswer ? String(result.correctAnswer).toUpperCase() : "N/A";
                
                resultHTML += `
                    <div class="result-item mcq-result ${statusClass}">
                        <p class="result-question"><strong>Question ${result.questionNumber}:</strong> ${result.questionText}</p>
                        <div class="mcq-options-shown">
                            <p><strong>Options:</strong></p>
                            <ul>${optionsList}</ul>
                        </div>
                        <p class="result-answer"><strong>Your Answer:</strong> ${userText}</p>
                        <p class="result-correct"><strong>Correct Answer:</strong> ${correctText}</p>
                        <p class="result-status">${statusText}</p>
                    </div>
                `;
            } else if (result.type === "open") {
                // Open question with AI grading
                const answerText = result.userAnswer || "Not answered";
                const scoreClass = result.score >= 70 ? "good-score" : result.score >= 50 ? "medium-score" : "low-score";
                
                resultHTML += `
                    <div class="result-item open-answer ${scoreClass}">
                        <p class="result-question"><strong>Question ${result.questionNumber}:</strong> ${result.questionText}</p>
                        <p class="result-answer"><strong>Your Answer:</strong></p>
                        <p class="result-answer-text">${answerText}</p>
                        <div class="grading-feedback">
                            <p class="result-score"><strong>Score:</strong> ${result.score}%</p>
                            <p class="result-feedback"><strong>Feedback:</strong> ${result.feedback}</p>
                            ${result.key_points_covered && result.key_points_covered.length > 0 ? `
                                <p class="result-points-covered"><strong>✓ Points Covered:</strong></p>
                                <ul>${result.key_points_covered.map(p => `<li>${p}</li>`).join('')}</ul>
                            ` : ''}
                            ${result.key_points_missed && result.key_points_missed.length > 0 ? `
                                <p class="result-points-missed"><strong>✗ Points Missed:</strong></p>
                                <ul>${result.key_points_missed.map(p => `<li>${p}</li>`).join('')}</ul>
                            ` : ''}
                        </div>
                    </div>
                `;
            } else if (result.type === "essay") {
                // Essay question with AI grading
                const answerText = result.userAnswer || "Not answered";
                const scoreClass = result.score >= 70 ? "good-score" : result.score >= 50 ? "medium-score" : "low-score";
                
                resultHTML += `
                    <div class="result-item essay-answer ${scoreClass}">
                        <p class="result-question"><strong>Question ${result.questionNumber}:</strong> ${result.questionText}</p>
                        <p class="result-answer"><strong>Your Essay:</strong></p>
                        <p class="result-answer-text">${answerText}</p>
                        <div class="grading-feedback">
                            <p class="result-score"><strong>Score:</strong> ${result.score}%</p>
                            <p class="result-feedback"><strong>Overall Feedback:</strong> ${result.feedback}</p>
                            ${result.strengths && result.strengths.length > 0 ? `
                                <p class="result-strengths"><strong>💪 Strengths:</strong></p>
                                <ul>${result.strengths.map(s => `<li>${s}</li>`).join('')}</ul>
                            ` : ''}
                            ${result.areas_for_improvement && result.areas_for_improvement.length > 0 ? `
                                <p class="result-improvements"><strong>📈 Areas for Improvement:</strong></p>
                                <ul>${result.areas_for_improvement.map(a => `<li>${a}</li>`).join('')}</ul>
                            ` : ''}
                            ${result.content_coverage ? `
                                <p class="result-content"><strong>Content Coverage:</strong> ${result.content_coverage}</p>
                            ` : ''}
                            ${result.writing_quality ? `
                                <p class="result-writing"><strong>Writing Quality:</strong> ${result.writing_quality}</p>
                            ` : ''}
                        </div>
                    </div>
                `;
            }
        });

        resultHTML += `
                </div>
            </div>
        `;

        resultHTML += `
            <div class="results-actions">
                <label class="save-recall-checkbox">
                    <input type="checkbox" id="save-for-recall-checkbox" />
                    <span>Save questions for recall</span>
                </label>
                <button id="new-exam-btn" type="button">New Exam</button>
            </div>
        `;
        
        examContent.innerHTML = resultHTML;
        
        // Hide submit button after grading
        submitBtn.style.display = "none";
        
        // Add handler for New Exam button
        const newExamBtn = document.getElementById("new-exam-btn");
        const saveForRecallCheckbox = document.getElementById("save-for-recall-checkbox");
        
        newExamBtn.addEventListener("click", async () => {
            // Show term review modal if there are highlighted terms
            if (highlightedTerms.length > 0) {
                showTermReviewModalWithReset(saveForRecallCheckbox.checked);
                return;
            }
            
            // No terms to review, proceed directly to reset
            await handleExamReset(saveForRecallCheckbox.checked);
        });
    }

    // Function to show term review modal with reset capability
    function showTermReviewModalWithReset(shouldSaveQuestions) {
        const modal = document.createElement('div');
        modal.className = 'term-review-modal';
        modal.innerHTML = `
            <div class="term-review-content">
                <h2>Review Saved Terms</h2>
                <p>You've highlighted ${highlightedTerms.length} term(s). Double-click any term to edit.</p>
                
                <div class="term-review-list" id="term-review-list">
                    ${highlightedTerms.map((term, index) => `
                        <div class="term-review-item" data-index="${index}">
                            <div class="term-review-text">
                                <strong class="editable-term" data-index="${index}">${term.term}</strong>
                                ${term.context ? `<div class="term-review-context">"${term.context}"</div>` : ''}
                            </div>
                            <button class="term-review-delete" data-index="${index}">Delete</button>
                        </div>
                    `).join('')}
                </div>
                
                <div class="term-review-add">
                    <input type="text" id="custom-term-input-reset" placeholder="Add custom term..." />
                    <button id="add-custom-term-btn-reset">Add Term</button>
                </div>
                
                <div class="term-review-actions">
                    <button id="proceed-reset-btn" class="primary-btn">Save Terms & New Exam</button>
                </div>
            </div>
        `;
        
        document.body.appendChild(modal);
        
        // Handle inline editing of terms (same as before)
        const attachEditListener = (termEl) => {
            termEl.addEventListener('dblclick', () => {
                const index = parseInt(termEl.dataset.index);
                const currentTerm = highlightedTerms[index].term;
                const input = document.createElement('input');
                input.type = 'text';
                input.value = currentTerm;
                input.className = 'term-edit-input';
                termEl.replaceWith(input);
                input.focus();
                input.select();
                
                const saveEdit = () => {
                    const newValue = input.value.trim();
                    if (newValue && newValue !== currentTerm) {
                        highlightedTerms[index].term = newValue;
                    }
                    const newStrong = document.createElement('strong');
                    newStrong.className = 'editable-term';
                    newStrong.dataset.index = index;
                    newStrong.textContent = highlightedTerms[index].term;
                    input.replaceWith(newStrong);
                    attachEditListener(newStrong);
                };
                
                input.addEventListener('blur', saveEdit);
                input.addEventListener('keypress', (e) => {
                    if (e.key === 'Enter') saveEdit();
                });
            });
        };
        
        modal.querySelectorAll('.editable-term').forEach(termEl => {
            attachEditListener(termEl);
        });
        
        // Handle delete buttons
        modal.querySelectorAll('.term-review-delete').forEach(btn => {
            btn.addEventListener('click', () => {
                const index = parseInt(btn.dataset.index);
                highlightedTerms.splice(index, 1);
                document.body.removeChild(modal);
                if (highlightedTerms.length > 0) {
                    showTermReviewModalWithReset(shouldSaveQuestions);
                }
            });
        });
        
        // Handle add custom term
        const customInput = modal.querySelector('#custom-term-input-reset');
        const addBtn = modal.querySelector('#add-custom-term-btn-reset');
        
        addBtn.addEventListener('click', () => {
            const customTerm = customInput.value.trim();
            if (customTerm) {
                highlightedTerms.push({
                    term: customTerm,
                    context: '',
                    module_id: currentModuleInfo?.id || null
                });
                customInput.value = '';
                document.body.removeChild(modal);
                showTermReviewModalWithReset(shouldSaveQuestions);
            }
        });
        
        customInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') addBtn.click();
        });
        
        // Handle proceed to new exam - save terms automatically
        modal.querySelector('#proceed-reset-btn').addEventListener('click', async () => {
            const proceedBtn = modal.querySelector('#proceed-reset-btn');
            proceedBtn.disabled = true;
            proceedBtn.textContent = 'Saving terms...';
            
            // Auto-save terms before proceeding
            await saveTermsToBackend();
            
            document.body.removeChild(modal);
            await handleExamReset(shouldSaveQuestions);
        });
    }

    // Function to handle exam reset with optional question saving
    async function handleExamReset(shouldSaveQuestions) {
        try {
            // Check if user wants to save questions for recall
            if (shouldSaveQuestions && currentGeneratedQuestions && currentGeneratedQuestions.length > 0) {
                const questionType = getSelectedRadio("questionType");
                const difficulty = getSelectedRadio("difficulty");

                const response = await fetch("http://localhost:4000/api/questions/save", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        questions: currentGeneratedQuestions,
                        moduleId: currentModuleInfo?.id,
                        moduleTitle: currentModuleInfo?.title,
                        questionType: questionType,
                        difficulty: difficulty
                    })
                });

                if (!response.ok) {
                    const error = await response.json();
                    throw new Error(error.error || "Failed to save questions");
                }

                const data = await response.json();
                alert(`Questions saved successfully to ${data.saved_to}`);
            }
            
            // Reset to blank slate
            resetExam();
            examInProgress = false;

        } catch (err) {
            console.error("Error saving questions:", err);
            alert("Error saving questions: " + err.message);
        }
    }

    // Function to reset exam to blank slate
    function resetExam() {
        // Clear exam content
        examContent.innerHTML = '<p class="placeholder">Your questions will appear here once generated.</p>';
        
        // Reset variables
        currentGeneratedQuestions = null;
        currentModuleInfo = null;
        currentSubmissionData = null;
        highlightedTerms = [];
        savedTermsInSession = [];
        examInProgress = false;
        
        // Reset and show submit button
        submitBtn.disabled = true;
        submitBtn.textContent = "Submit Answers";
        submitBtn.style.display = "";
        
        // Reset all form selections to defaults
        const modeInputs = document.querySelectorAll('input[name="mode"]');
        modeInputs.forEach(input => {
            if (input.value === "generate") {
                input.checked = true;
            }
        });
        
        const questionTypeInputs = document.querySelectorAll('input[name="questionType"]');
        questionTypeInputs.forEach(input => {
            if (input.value === "open") {
                input.checked = true;
            }
        });
        
        const difficultyInputs = document.querySelectorAll('input[name="difficulty"]');
        difficultyInputs.forEach(input => {
            if (input.value === "low") {
                input.checked = true;
            }
        });
        
        // Clear module selections
        selectedModuleId = null;
        selectedModuleIds = [];
        const moduleItems = document.querySelectorAll('.module-item');
        moduleItems.forEach(item => {
            item.classList.remove('selected');
            const checkbox = item.querySelector('input[type="checkbox"]');
            if (checkbox) checkbox.checked = false;
        });
        
        // Trigger mode change to reset UI
        const generateModeInput = document.querySelector('input[name="mode"][value="generate"]');
        if (generateModeInput) {
            generateModeInput.dispatchEvent(new Event('change'));
        }
    }

    // ========================
    //  TERMS FUNCTIONALITY
    // ========================
    
    let savedTerms = [];
    
    // Load saved terms
    async function loadTerms() {
        try {
            const response = await fetch("http://localhost:4000/api/terms");
            if (!response.ok) return;
            
            const data = await response.json();
            savedTerms = data.terms || [];
        } catch (err) {
            console.error("Error loading terms:", err);
        }
    }
    
    // Handle text selection in exam content - highlight instead of button
    examContent.addEventListener("mouseup", (e) => {
        const selection = window.getSelection();
        const selectedText = selection.toString().trim();
        
        if (selectedText.length > 0 && selectedText.length < 150) {
            const range = selection.getRangeAt(0);
            
            // Create a span to highlight the text
            const span = document.createElement("span");
            span.className = "highlighted-term";
            span.textContent = selectedText;
            span.dataset.term = selectedText;
            
            // Get context
            const container = range.commonAncestorContainer;
            const fullText = container.textContent || "";
            const startOffset = fullText.indexOf(selectedText);
            let context = "";
            
            if (startOffset !== -1) {
                const contextStart = Math.max(0, startOffset - 50);
                const contextEnd = Math.min(fullText.length, startOffset + selectedText.length + 50);
                context = fullText.substring(contextStart, contextEnd).trim();
            }
            
            span.dataset.context = context;
            
            // Replace selection with highlighted span
            try {
                range.deleteContents();
                range.insertNode(span);
                
                // Add to highlighted terms array
                if (!highlightedTerms.some(t => t.term.toLowerCase() === selectedText.toLowerCase())) {
                    highlightedTerms.push({
                        term: selectedText,
                        context: context,
                        module_id: currentModuleInfo?.id || null
                    });
                }
                
                // Clear selection
                selection.removeAllRanges();
            } catch (err) {
                console.error("Error highlighting term:", err);
            }
        }
    });
    
    // Remove highlight on click
    examContent.addEventListener("click", (e) => {
        if (e.target.classList.contains("highlighted-term")) {
            const term = e.target.dataset.term;
            const parent = e.target.parentNode;
            const textNode = document.createTextNode(e.target.textContent);
            parent.replaceChild(textNode, e.target);
            
            // Remove from array
            highlightedTerms = highlightedTerms.filter(t => t.term !== term);
        }
    });
    
    // Display terms in Terms mode
    async function loadAndDisplayTerms() {
        await loadTerms();
        
        if (savedTerms.length === 0) {
            examContent.innerHTML = '<p class="placeholder">No terms saved yet. Highlight text while taking exams to save terms.</p>';
            submitBtn.disabled = true;
            return;
        }
        
        // Get selected filters
        const filterDate = termsDateFilter.value;
        const filterModule = termsModuleFilter.value;
        
        let filteredTerms = savedTerms;
        
        // Filter by module
        if (filterModule !== "all") {
            filteredTerms = filteredTerms.filter(t => t.module_id === filterModule);
        }
        
        // Filter by date
        if (filterDate !== "all") {
            filteredTerms = filteredTerms.filter(t => {
                const termDate = new Date(t.saved_at).toLocaleDateString();
                return termDate === filterDate;
            });
        }
        
        // Group by date
        const termsByDate = {};
        filteredTerms.forEach(term => {
            const date = new Date(term.saved_at).toLocaleDateString();
            if (!termsByDate[date]) {
                termsByDate[date] = [];
            }
            termsByDate[date].push(term);
        });
        
        // Render terms grouped by date
        let html = '<div class="terms-display">';
        
        Object.keys(termsByDate).sort().reverse().forEach(date => {
            html += `<div class="terms-date-group">`;
            html += `<h3 class="terms-date-header">${date}</h3>`;
            
            termsByDate[date].forEach(term => {
                html += `<div class="term-display-item">`;
                html += `<div class="term-display-text">${term.term}</div>`;
                if (term.context) {
                    html += `<div class="term-display-context">"${term.context}"</div>`;
                }
                html += `<button type="button" class="term-delete-btn" data-term-id="${term.id}">Delete</button>`;
                html += `</div>`;
            });
            
            html += `</div>`;
        });
        
        html += '</div>';
        examContent.innerHTML = html;
        submitBtn.disabled = true;
        
        // Add event delegation for delete buttons
        examContent.querySelectorAll('.term-delete-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.preventDefault();
                e.stopPropagation();
                const termId = btn.dataset.termId;
                if (termId && confirm('Delete this term?')) {
                    await deleteSavedTerm(termId);
                }
            });
        });
    }
    
    // Delete a saved term
    async function deleteSavedTerm(termId) {
        try {
            const response = await fetch(`http://localhost:4000/api/terms/${termId}`, {
                method: "DELETE"
            });
            
            if (response.ok) {
                await loadAndDisplayTerms();
            }
        } catch (err) {
            console.error("Error deleting term:", err);
        }
    }
    
    // Populate module filter for terms
    async function populateTermsModuleFilter() {
        if (!termsModuleFilter) return;
        
        try {
            const response = await fetch("http://localhost:4000/api/modules");
            if (!response.ok) return;
            
            const data = await response.json();
            const modules = data.modules || [];
            
            termsModuleFilter.innerHTML = '<option value="all">All Modules</option>';
            
            modules.forEach(module => {
                const option = document.createElement("option");
                option.value = module.id;
                option.textContent = module.title;
                termsModuleFilter.appendChild(option);
            });
        } catch (err) {
            console.error("Error loading modules for filter:", err);
        }
    }
    
    // Populate date filter for terms
    async function populateTermsDateFilter() {
        if (!termsDateFilter) return;
        
        await loadTerms();
        
        // Extract unique dates from saved terms
        const dates = new Set();
        savedTerms.forEach(term => {
            const date = new Date(term.saved_at).toLocaleDateString();
            dates.add(date);
        });
        
        // Sort dates in descending order (newest first)
        const sortedDates = Array.from(dates).sort((a, b) => {
            return new Date(b) - new Date(a);
        });
        
        termsDateFilter.innerHTML = '<option value="all">All Dates</option>';
        
        sortedDates.forEach(date => {
            const option = document.createElement("option");
            option.value = date;
            option.textContent = date;
            termsDateFilter.appendChild(option);
        });
    }
    
    // Handle filter changes
    if (termsDateFilter) {
        termsDateFilter.addEventListener("change", () => {
            loadAndDisplayTerms();
        });
    }
    
    if (termsModuleFilter) {
        termsModuleFilter.addEventListener("change", () => {
            loadAndDisplayTerms();
        });
    }
    
    // Load terms on page load
    loadTerms();
    populateTermsModuleFilter();
});
