document.addEventListener("DOMContentLoaded", () => {
    console.log("[INIT] Page loading...");
    console.log("[INIT] Document ready, app initializing");
    
    const themeToggle = document.getElementById("theme-toggle");
    
    if (themeToggle) {
        const themeIcon = themeToggle.querySelector(".theme-icon");
        
        // Check for saved theme preference or default to light mode
        const savedTheme = localStorage.getItem("theme") || "light";
        if (savedTheme === "dark") {
            document.body.classList.add("dark-mode");
            if (themeIcon) themeIcon.textContent = "☀️";
        }
        
        // Toggle theme
        themeToggle.addEventListener("click", () => {
            document.body.classList.toggle("dark-mode");
            const isDark = document.body.classList.contains("dark-mode");
            
            // Update icon
            if (themeIcon) themeIcon.textContent = isDark ? "☀️" : "🌙";
            
            // Save preference
            localStorage.setItem("theme", isDark ? "dark" : "light");
        });
    }

    // ========== NAVIGATION SYSTEM ==========
    const navLinks = document.querySelectorAll(".nav-link");
    const pages = document.querySelectorAll(".page-content");

    // Navigation function
    window.navigateToPage = function(pageName) {
        // Update active page
        pages.forEach(page => {
            if (page.id === `page-${pageName}`) {
                page.classList.add("active");
            } else {
                page.classList.remove("active");
            }
        });

        // Update active nav link
        navLinks.forEach(link => {
            if (link.dataset.page === pageName) {
                link.classList.add("active");
            } else {
                link.classList.remove("active");
            }
        });

        // Load data if navigating to profile
        if (pageName === "profile") {
            loadAnalyticsDashboard();
        }
    };

    // Attach navigation to nav links
    navLinks.forEach(link => {
        link.addEventListener("click", (e) => {
            e.preventDefault();
            const pageName = link.dataset.page;
            navigateToPage(pageName);
        });
    });

    // ========== ANALYTICS DASHBOARD ==========
    let dashboardFoldersCache = []; // Cache folders for dashboard filter
    let dashboardModulesCache = []; // Cache modules for dashboard

    async function loadAnalyticsDashboard(folderId = "all") {
        try {
            // Fetch folders for the filter dropdown (only once or on refresh)
            if (dashboardFoldersCache.length === 0) {
                const foldersResponse = await fetch("http://localhost:4000/api/folders");
                const foldersData = await foldersResponse.json();
                dashboardFoldersCache = foldersData.folders || [];
                populateDashboardFolderFilter(dashboardFoldersCache);
            }

            // Fetch all submissions
            const submissionsResponse = await fetch("http://localhost:4000/api/submissions");
            const submissionsData = await submissionsResponse.json();
            let submissions = submissionsData.submissions || [];

            // Fetch analytics (with folder filter)
            const analyticsUrl = folderId === "all" 
                ? "http://localhost:4000/api/analytics"
                : `http://localhost:4000/api/analytics?folderId=${folderId}`;
            const analyticsResponse = await fetch(analyticsUrl);
            const analyticsData = await analyticsResponse.json();
            const analytics = analyticsData.analytics || [];

            // Fetch modules for names
            if (dashboardModulesCache.length === 0) {
                const modulesResponse = await fetch("http://localhost:4000/api/modules");
                const modulesData = await modulesResponse.json();
                dashboardModulesCache = modulesData.modules || [];
            }

            // Create module lookup and filter by folder if needed
            const moduleMap = {};
            const moduleIdsInFolder = [];
            dashboardModulesCache.forEach(mod => {
                moduleMap[mod.id] = mod.title;
                if (folderId === "all" || mod.folder_id === folderId) {
                    moduleIdsInFolder.push(mod.id);
                }
            });

            // Filter submissions by modules in the selected folder
            if (folderId !== "all") {
                submissions = submissions.filter(sub => {
                    if (!sub.module_ids) return false;
                    return sub.module_ids.some(id => moduleIdsInFolder.includes(id));
                });
            }

            // Update summary cards
            document.getElementById("total-submissions").textContent = submissions.length;
            document.getElementById("modules-studied").textContent = analytics.length;

            // Calculate average score from filtered submissions
            if (submissions.length > 0) {
                const avgScore = submissions.reduce((sum, sub) => sum + (sub.overall_score || 0), 0) / submissions.length;
                document.getElementById("average-score").textContent = Math.round(avgScore) + "%";
            } else {
                document.getElementById("average-score").textContent = "0%";
            }

            // Calculate total questions from filtered submissions
            const totalQuestions = submissions.reduce((sum, sub) => sum + (sub.total_questions || 0), 0);
            document.getElementById("total-questions").textContent = totalQuestions;

            // Render module analytics cards
            renderModuleAnalytics(analytics, moduleMap);

            // NOTE: Bad grades now appear on Learning page instead of Profile
            // await loadBadGradesSection(folderId, dashboardModulesCache);

        } catch (err) {
            console.error("Error loading analytics dashboard:", err);
        }
    }

    function populateDashboardFolderFilter(folders) {
        const filterSelect = document.getElementById("dashboard-folder-filter");
        if (!filterSelect) return;

        // Keep the "All Courses" option
        filterSelect.innerHTML = '<option value="all">All Courses</option>';

        // Add folders (excluding root)
        folders.filter(f => f.id !== "root").forEach(folder => {
            const option = document.createElement("option");
            option.value = folder.id;
            option.textContent = folder.name;
            filterSelect.appendChild(option);
        });

        // Add event listener for filter changes
        filterSelect.addEventListener("change", () => {
            const selectedFolderId = filterSelect.value;
            loadAnalyticsDashboard(selectedFolderId);
        });
    }

    function renderModuleAnalytics(analytics, moduleMap) {
        const container = document.getElementById("module-analytics-container");

        if (analytics.length === 0) {
            container.innerHTML = '<p class="placeholder">No analytics data available yet. Complete some exams to see your performance!</p>';
            return;
        }

        container.innerHTML = "";

        analytics.forEach(moduleAnalytics => {
            const moduleName = moduleMap[moduleAnalytics.module_id] || "Unknown Module";

            const card = document.createElement("div");
            card.className = "module-analytics-card";

            card.innerHTML = `
                <div class="module-card-header">
                    <h3>${moduleName}</h3>
                    <div class="module-stats">
                        <span>Total Submissions: ${moduleAnalytics.total_submissions || 0}</span>
                    </div>
                </div>
                <div class="score-grid">
                    ${renderScoreItem("MCQ - High Level", moduleAnalytics.mcq.high, "high")}
                    ${renderScoreItem("MCQ - Low Level", moduleAnalytics.mcq.low, "low")}
                    ${renderScoreItem("Open - High Level", moduleAnalytics.open.high, "high")}
                    ${renderScoreItem("Open - Low Level", moduleAnalytics.open.low, "low")}
                </div>
            `;

            container.appendChild(card);
        });
    }

    function renderScoreItem(label, scoreData, level) {
        const score = scoreData.score || 0;
        const count = scoreData.count || 0;

        return `
            <div class="score-item">
                <div class="score-item-header">
                    <span class="score-label">${label}</span>
                    <span class="score-badge badge-${level}">${level}</span>
                </div>
                <div class="score-value">${score}%</div>
                <div class="progress-bar">
                    <div class="progress-fill" style="width: ${score}%"></div>
                </div>
                <div class="score-count">Based on ${count} question${count !== 1 ? 's' : ''}</div>
            </div>
        `;
    }

    // ========== BAD GRADES DASHBOARD ==========
    async function loadBadGradesSection(folderId, modules) {
        try {
            const response = await fetch("http://localhost:4000/api/bad-grades");
            const data = await response.json();
            const allBadQuestions = data.bad_questions || [];

            // Build module map
            const moduleMap = {};
            modules.forEach(mod => {
                moduleMap[mod.id] = mod.title;
            });

            // Filter by folder if applied
            let badQuestions = allBadQuestions;
            if (folderId !== "all") {
                const moduleIdsInFolder = modules
                    .filter(m => m.folder_id === folderId)
                    .map(m => m.id);
                
                badQuestions = allBadQuestions.filter(item => 
                    moduleIdsInFolder.includes(item.module_id)
                );
            }

            // Populate filter dropdown
            const filterSelect = document.getElementById("bad-grades-filter");
            filterSelect.innerHTML = '<option value="">All Modules</option>';
            const uniqueModules = [...new Set(badQuestions.map(q => q.module_id))];
            uniqueModules.forEach(moduleId => {
                const opt = document.createElement("option");
                opt.value = moduleId;
                opt.textContent = moduleMap[moduleId] || `Module ${moduleId}`;
                filterSelect.appendChild(opt);
            });

            // Render bad questions
            renderBadGradesCards(badQuestions, moduleMap);

            // Setup filter listener
            filterSelect.addEventListener("change", (e) => {
                const selectedModule = e.target.value;
                const filtered = selectedModule === "" 
                    ? badQuestions 
                    : badQuestions.filter(q => q.module_id === selectedModule);
                renderBadGradesCards(filtered, moduleMap);
            });

        } catch (err) {
            console.error("Error loading bad grades:", err);
        }
    }

    function renderBadGradesCards(badQuestionsData, moduleMap) {
        const container = document.getElementById("bad-grades-container");

        // Flatten questions from all modules
        let allQuestions = [];
        badQuestionsData.forEach(item => {
            item.questions.forEach((q, idx) => {
                allQuestions.push({
                    ...q,
                    module_id: item.module_id,
                    module_title: moduleMap[item.module_id] || "Unknown",
                    questionIndex: idx
                });
            });
        });

        if (allQuestions.length === 0) {
            container.innerHTML = '<p class="placeholder">No problematic questions yet. Keep studying!</p>';
            return;
        }

        container.innerHTML = "";
        allQuestions.forEach(q => {
            const card = document.createElement("div");
            card.className = "bad-grade-card";

            card.innerHTML = `
                <div class="bad-grade-card-header">
                    <div class="bad-grade-card-title">
                        <h3>${q.module_title}</h3>
                        <div class="bad-grade-card-meta">
                            <span>${q.question_type.toUpperCase()}</span>
                            <span>${q.cognitive_level}</span>
                            <span>Topic: ${q.topic}</span>
                        </div>
                    </div>
                    <div class="bad-grade-score-badge">${q.score}/100</div>
                </div>

                <div class="bad-grade-card-body">
                    <div class="bad-grade-card-question">
                        ${q.question}
                    </div>

                    <div class="bad-grade-card-feedback">
                        <strong>AI Feedback:</strong> ${q.feedback}
                    </div>

                    ${q.key_points_missed && q.key_points_missed.length > 0 ? `
                        <div class="bad-grade-card-missed">
                            <strong>Points to improve:</strong>
                            <ul style="margin: 5px 0 0 20px;">
                                ${q.key_points_missed.map(p => `<li>${p}</li>`).join('')}
                            </ul>
                        </div>
                    ` : ''}

                    <div class="bad-grade-card-actions">
                        <button class="bad-grade-regenerate-btn" data-module-id="${q.module_id}" data-question-index="${q.questionIndex}">
                            🔄 Generate Better Q
                        </button>
                        <button class="bad-grade-retry-btn" data-module-id="${q.module_id}">
                            📝 Practice Again
                        </button>
                    </div>
                </div>
            `;

            container.appendChild(card);

            // Add event listeners
            card.querySelector(".bad-grade-regenerate-btn").addEventListener("click", async (e) => {
                e.preventDefault();
                e.stopPropagation();
                
                const moduleId = e.target.dataset.moduleId;
                const questionIndex = e.target.dataset.questionIndex;
                await regenerateQuestionFromProfile(e.target, moduleId, questionIndex);
            });

            card.querySelector(".bad-grade-retry-btn").addEventListener("click", async (e) => {
                e.preventDefault();
                e.stopPropagation();
                
                const moduleId = e.target.dataset.moduleId;
                await retakeQuizzForModule(moduleId);
            });
        });
    }

    async function regenerateQuestionFromProfile(btn, moduleId, questionIndex) {
        try {
            console.log("[REGENERATE-FRONTEND] Starting regeneration");
            
            btn.disabled = true;
            btn.textContent = "🔄 Generating...";

            console.log("[REGENERATE-FRONTEND] Calling API for:", { moduleId, questionIndex });

            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 60000); // 60 second timeout

            const response = await fetch(`http://localhost:4000/api/bad-grades/${moduleId}/regenerate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    questionIndex: parseInt(questionIndex)
                }),
                signal: controller.signal
            });

            clearTimeout(timeoutId);

            console.log("[REGENERATE-FRONTEND] Response received:", response.status);

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.error || `HTTP ${response.status}: ${response.statusText}`);
            }

            const data = await response.json();
            console.log("[REGENERATE-FRONTEND] Response data:", data.success);

            if (data.success && data.new_question) {
                console.log("[REGENERATE-FRONTEND] Question generated successfully, updating DOM");
                
                // Get the card element
                const card = btn.closest(".bad-grade-card");
                if (!card) {
                    throw new Error("Could not find parent card element");
                }
                console.log("[REGENERATE-FRONTEND] Found card element");

                // Remove old regenerated display if exists
                const existing = card.querySelector(".regenerated-question-display");
                if (existing) {
                    existing.remove();
                    console.log("[REGENERATE-FRONTEND] Removed old regenerated display");
                }
                
                // Create the new display element
                const newQDiv = document.createElement("div");
                newQDiv.className = "regenerated-question-display";
                
                // Create inner div with styling
                const innerDiv = document.createElement("div");
                innerDiv.style.cssText = "background: #d1fae5; border-left: 4px solid #10b981; padding: 12px; border-radius: 4px; margin-top: 12px;";
                
                // Add heading
                const heading = document.createElement("p");
                heading.style.cssText = "margin: 0 0 8px 0; color: #065f46; font-weight: 600;";
                heading.textContent = `✨ New Question (Attempt #${data.regeneration_attempts}):`;
                
                // Add question
                const questionP = document.createElement("p");
                questionP.style.cssText = "color: #065f46; margin: 0; line-height: 1.5;";
                questionP.textContent = data.new_question.question;
                
                innerDiv.appendChild(heading);
                innerDiv.appendChild(questionP);
                newQDiv.appendChild(innerDiv);
                
                console.log("[REGENERATE-FRONTEND] Created new display element");

                // Insert before actions
                const actions = card.querySelector(".bad-grade-card-actions");
                if (actions) {
                    actions.parentNode.insertBefore(newQDiv, actions);
                    console.log("[REGENERATE-FRONTEND] Inserted before actions");
                } else {
                    card.appendChild(newQDiv);
                    console.log("[REGENERATE-FRONTEND] Appended to card");
                }

                btn.textContent = "✓ Regenerated!";
                console.log("[REGENERATE-FRONTEND] Regeneration complete!");
            } else {
                throw new Error(data.error || "Generated question was invalid");
            }
        } catch (err) {
            console.error("[REGENERATE-FRONTEND] Error:", err.name, err.message);
            
            let errorMsg = err.message;
            if (err.name === 'AbortError') {
                errorMsg = "Request timeout (took longer than 60 seconds)";
            }
            
            alert("Error generating question: " + errorMsg);
            btn.disabled = false;
            btn.textContent = "🔄 Generate Better Q";
        }
    }

    async function retakeQuizzForModule(moduleId) {
        // Switch to learning page and load module
        navigateToPage("learning");
        
        // Wait for page to switch
        setTimeout(() => {
            // Find and select the module
            const modules = document.querySelectorAll(".module-item");
            const targetModule = Array.from(modules).find(m => m.dataset.moduleId === moduleId);
            
            if (targetModule) {
                targetModule.classList.add("selected");
                selectedModuleId = moduleId;
                // Trigger generate mode
                const generateRadio = document.querySelector('input[name="mode"][value="generate"]');
                if (generateRadio) generateRadio.click();
                window.scrollTo(0, 0);
            }
        }, 100);
    }

    // ========== EXAM BUILDER (LEARNING PAGE) ==========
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
    const practiceBadQuestionsGroup = document.getElementById("practice-bad-questions-group");
    const badQuestionsModuleList = document.getElementById("bad-questions-module-list");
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
    let selectedBadQuestionsModuleId = null; // Track selected module for bad questions practice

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

    // --- Load modules that have bad questions for practice mode ---
    async function loadBadQuestionsModules() {
        try {
            // Get all modules
            const modulesRes = await fetch("http://localhost:4000/api/modules");
            if (!modulesRes.ok) {
                console.error("Failed to load modules for bad questions");
                badQuestionsModuleList.innerHTML = "<p style='color: var(--color-error); padding: 10px;'>Error loading modules</p>";
                return;
            }

            const modulesData = await modulesRes.json();
            const allModules = modulesData.modules || [];

            // Check which modules have bad questions
            const modulesWithBadQuestions = [];
            for (const module of allModules) {
                try {
                    const badGradesRes = await fetch(`http://localhost:4000/api/bad-grades/${module.id}`);
                    if (badGradesRes.ok) {
                        const badGradesData = await badGradesRes.json();
                        const badQuestions = badGradesData.questions || [];
                        if (badQuestions.length > 0) {
                            modulesWithBadQuestions.push({
                                ...module,
                                badQuestionCount: badQuestions.length
                            });
                        }
                    }
                } catch (err) {
                    // Skip modules that error out
                    console.warn(`Could not load bad questions for module ${module.id}`);
                }
            }

            // Render modules with bad questions
            if (modulesWithBadQuestions.length === 0) {
                badQuestionsModuleList.innerHTML = "<p style='color: var(--color-text-light); padding: 10px;'>🎉 No bad questions! You're doing great!</p>";
                generateBtn.disabled = true;
                selectedBadQuestionsModuleId = null;
                return;
            }

            badQuestionsModuleList.innerHTML = modulesWithBadQuestions.map(module => `
                <div class="bad-questions-module-item" data-module-id="${module.id}" style="display: flex; align-items: center; gap: 10px; padding: 10px; border: 1px solid var(--color-border); border-radius: 6px; cursor: pointer; transition: all 0.2s; background: var(--color-background-light);">
                    <input type="radio" name="bad-questions-module" value="${module.id}" ${selectedBadQuestionsModuleId === module.id ? 'checked' : ''} />
                    <div style="flex: 1;">
                        <strong>${module.title}</strong>
                        <small style="display: block; color: var(--color-text-light);">📌 ${module.badQuestionCount} bad question${module.badQuestionCount !== 1 ? 's' : ''}</small>
                    </div>
                </div>
            `).join('');

            // Add click handlers to module items
            badQuestionsModuleList.querySelectorAll('.bad-questions-module-item').forEach(item => {
                item.addEventListener('click', (e) => {
                    if (e.target.type !== 'radio') {
                        const radio = item.querySelector('input[type="radio"]');
                        radio.checked = true;
                    }
                    selectedBadQuestionsModuleId = item.dataset.moduleId;
                    generateBtn.disabled = false;
                });
            });

            // Add change listeners to radios
            badQuestionsModuleList.querySelectorAll('input[name="bad-questions-module"]').forEach(radio => {
                radio.addEventListener('change', () => {
                    selectedBadQuestionsModuleId = radio.value;
                    generateBtn.disabled = false;
                });
            });

            generateBtn.disabled = !selectedBadQuestionsModuleId;
        } catch (err) {
            console.error("Error loading bad questions modules:", err);
            badQuestionsModuleList.innerHTML = "<p style='color: var(--color-error); padding: 10px;'>Error loading modules</p>";
            generateBtn.disabled = true;
        }
    }

    // --- Initialize save-for-recall checkbox visibility based on default mode ---
    const defaultMode = document.querySelector('input[name="mode"]:checked')?.value || 'generate';
    const saveRecallCheckboxes = document.querySelectorAll('.save-recall-checkbox:not(.results-save-checkbox)');
    saveRecallCheckboxes.forEach(checkbox => {
        checkbox.style.display = defaultMode === 'generate' ? 'flex' : 'none';
    });

    // --- Mode toggle handler (Generate vs Recall vs Terms) ---
    modeRadios.forEach((radio) => {
        radio.addEventListener("change", async () => {
            // Clear selection when switching modes
            selectedModuleId = null;
            selectedModuleIds = [];
            selectedBadQuestionsModuleId = null;
            updateSelectionInfo();

            if (radio.value === "recall" && radio.checked) {
                // Show recall options, hide question type and amount
                questionTypeGroup.classList.add("hidden");
                questionAmountGroup.classList.add("hidden");
                recallMixGroup.classList.remove("hidden");
                termsFilterGroup.classList.add("hidden");
                practiceBadQuestionsGroup.classList.add("hidden");
                if (vocabularySection) vocabularySection.style.display = "none";
                generateBtn.style.display = "block";
                // Update slider max values
                await updateRecallSliderMaxValues();
                // Re-render to show checkboxes
                await loadModulesInFolder(currentFolderId);
            } else if (radio.value === "terms" && radio.checked) {
                // Show terms filter, hide other options
                questionTypeGroup.classList.add("hidden");
                questionAmountGroup.classList.add("hidden");
                recallMixGroup.classList.add("hidden");
                termsFilterGroup.classList.remove("hidden");
                practiceBadQuestionsGroup.classList.add("hidden");
                if (vocabularySection) vocabularySection.style.display = "none";
                generateBtn.style.display = "none";
                // Load and display terms
                await loadAndDisplayTerms();
            } else if (radio.value === "practice-bad-questions" && radio.checked) {
                // Show bad questions practice options
                questionTypeGroup.classList.add("hidden");
                questionAmountGroup.classList.add("hidden");
                recallMixGroup.classList.add("hidden");
                termsFilterGroup.classList.add("hidden");
                practiceBadQuestionsGroup.classList.remove("hidden");
                if (vocabularySection) vocabularySection.style.display = "none";
                generateBtn.style.display = "block";
                // Load and display modules with bad questions
                await loadBadQuestionsModules();
            } else {
                // Generate mode - show generate options
                questionTypeGroup.classList.remove("hidden");
                questionAmountGroup.classList.remove("hidden");
                recallMixGroup.classList.add("hidden");
                termsFilterGroup.classList.add("hidden");
                practiceBadQuestionsGroup.classList.add("hidden");
                // Show vocabulary section in generate mode
                if (vocabularySection) {
                    vocabularySection.style.display = "block";
                }
                generateBtn.style.display = "block";
                // Re-render to show single selection
                await loadModulesInFolder(currentFolderId);
            }
            
            // Update save-for-recall checkbox visibility based on mode
            const saveRecallCheckboxes = document.querySelectorAll('.save-recall-checkbox:not(.results-save-checkbox)');
            saveRecallCheckboxes.forEach(checkbox => {
                if (radio.value === 'generate' && radio.checked) {
                    checkbox.style.display = 'flex';
                } else {
                    checkbox.style.display = 'none';
                }
            });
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

    // === Module elements - eIfinder ===
    const eifinderContent = document.getElementById("eifinder-content");
    const fileGrid = document.getElementById("file-grid");
    const folderTree = document.getElementById("folder-tree");
    const breadcrumbNav = document.getElementById("eifinder-breadcrumb");
    const uploadBtn = document.getElementById("eifinder-upload-btn");
    const fileInput = document.getElementById("eifinder-file-input");
    const newFolderBtn = document.getElementById("eifinder-new-folder-btn");
    const copyBtn = document.getElementById("eifinder-copy-btn");
    const cutBtn = document.getElementById("eifinder-cut-btn");
    const pasteBtn = document.getElementById("eifinder-paste-btn");
    const deleteBtn = document.getElementById("eifinder-delete-btn");
    const renameBtn = document.getElementById("eifinder-rename-btn");
    const selectionInfo = document.getElementById("selection-info");

    let savedModules = [];
    let folders = [];
    let currentFolderId = "root";
    let selectedModuleId = null; // For generate mode (single selection)
    let selectedModuleIds = []; // For recall mode (multiple selection)
    let selectedItems = []; // Currently selected files/folders { type: 'file'|'folder', id: string }
    let clipboard = { items: [], operation: null }; // { items: [{type, id, name}], operation: 'copy'|'cut' }

    // ===  eIfinder: Load folders ===
    async function loadFolders() {
        try {
            console.log("[FOLDERS] Loading folder tree...");
            const res = await fetch("http://localhost:4000/api/folders/tree");
            if (!res.ok) throw new Error("Failed to fetch folders");
            const data = await res.json();
            folders = data.tree;
            console.log("[FOLDERS] Loaded:", folders);
            renderFolderTree();
        } catch (err) {
            console.error("Error loading folders:", err);
        }
    }

    // ===  eIfinder: Render folder tree ===
    function renderFolderTree() {
        console.log("[TREE] Rendering folder tree, folderTree element:", folderTree ? "found" : "NOT FOUND");
        if (!folderTree) return;
        
        folderTree.innerHTML = "";
        
        function renderNode(node, indent = 0) {
            const item = document.createElement("div");
            item.className = `folder-tree-item${indent > 0 ? ` indent-${indent}` : ""}`;
            if (node.id === currentFolderId) {
                item.classList.add("active");
            }
            item.dataset.folderId = node.id;
            
            const icon = document.createElement("span");
            icon.className = node.id === "root" ? "folder-icon icon-home" : "folder-icon icon-folder";
            
            const name = document.createElement("span");
            name.className = "folder-name";
            name.textContent = node.name;
            
            item.appendChild(icon);
            item.appendChild(name);
            
            item.addEventListener("click", () => {
                navigateToFolder(node.id);
            });
            
            folderTree.appendChild(item);
            
            // Render children
            if (node.children && node.children.length > 0) {
                node.children.forEach(child => renderNode(child, indent + 1));
            }
        }
        
        renderNode(folders);
    }

    // === VOCABULARY BUILDER FUNCTIONS ===
    
    // Vocabulary Builder Elements
    const vocabularySection = document.getElementById("vocabulary-section");
    const vocabTermInput = document.getElementById("vocab-term-input");
    const vocabExplanationInput = document.getElementById("vocab-explanation-input");
    const vocabExampleInput = document.getElementById("vocab-example-input");
    const vocabAddTermBtn = document.getElementById("vocab-add-term-btn");
    const vocabGenerateTermBtn = document.getElementById("vocab-generate-term-btn");
    const vocabTermsList = document.getElementById("vocab-terms-list");
    const vocabTermCount = document.getElementById("vocab-term-count");
    
    let vocabModuleId = null; // Track which module's terms we're viewing
    
    async function loadVocabularyTerms(moduleId) {
        try {
            vocabModuleId = moduleId;
            const res = await fetch(`http://localhost:4000/api/terms/folder/${moduleId}`);
            if (!res.ok) throw new Error("Failed to load vocabulary terms");
            
            const data = await res.json();
            const vocabTerms = data.terms || [];
            
            renderVocabularyTerms(vocabTerms);
        } catch (err) {
            console.error("Error loading vocabulary terms:", err);
            vocabTermsList.innerHTML = '<p class="placeholder">Error loading terms</p>';
        }
    }
    
    function renderVocabularyTerms(vocabTerms) {
        if (!vocabTermsList) return;
        
        // Update term count
        if (vocabTermCount) {
            vocabTermCount.textContent = `${vocabTerms.length} ${vocabTerms.length === 1 ? 'term' : 'terms'}`;
        }
        
        if (vocabTerms.length === 0) {
            vocabTermsList.innerHTML = '<p class="placeholder" style="grid-column: 1/-1;">No terms yet. Create one using the form above!</p>';
            return;
        }
        
        vocabTermsList.innerHTML = "";
        vocabTerms.forEach(term => {
            const card = document.createElement("div");
            card.style.cssText = `
                background: linear-gradient(135deg, var(--color-bg-light) 0%, var(--color-bg-light) 100%);
                padding: 16px;
                border-radius: 8px;
                border-left: 4px solid var(--color-primary);
                box-shadow: 0 1px 3px rgba(0,0,0,0.05);
                transition: all 0.2s;
            `;
            card.onmouseover = () => card.style.boxShadow = '0 4px 12px rgba(0,0,0,0.1)';
            card.onmouseout = () => card.style.boxShadow = '0 1px 3px rgba(0,0,0,0.05)';
            
            card.innerHTML = `
                <div style="display: flex; justify-content: space-between; align-items: start; gap: 8px; margin-bottom: 8px;">
                    <h4 style="margin: 0; color: var(--color-primary); font-size: 1.05rem;">${term.term}</h4>
                    <div style="display: flex; gap: 6px;">
                        <button class="vocab-edit-btn" data-term-id="${term.id}" style="background: var(--color-accent); color: white; border: none; padding: 4px 8px; border-radius: 4px; cursor: pointer; font-size: 0.85rem;">✏️</button>
                        <button class="vocab-delete-btn" data-term-id="${term.id}" style="background: var(--color-error, #e74c3c); color: white; border: none; padding: 4px 8px; border-radius: 4px; cursor: pointer; font-size: 0.85rem;">🗑️</button>
                    </div>
                </div>
                <div style="margin-bottom: 8px;">
                    <p style="margin: 0 0 6px 0; font-size: 0.9rem; color: var(--color-text-muted); font-weight: 600;">Definition:</p>
                    <p style="margin: 0; font-size: 0.9rem; line-height: 1.4;">${term.explanation || 'No definition provided'}</p>
                </div>
                <div>
                    <p style="margin: 0 0 6px 0; font-size: 0.9rem; color: var(--color-text-muted); font-weight: 600;">Example:</p>
                    <p style="margin: 0; font-size: 0.9rem; font-style: italic; line-height: 1.4; color: var(--color-text-dim);">${term.example || 'No example provided'}</p>
                </div>
            `;
            
            vocabTermsList.appendChild(card);
        });
        
        // Add event listeners to edit and delete buttons
        document.querySelectorAll(".vocab-edit-btn").forEach(btn => {
            btn.addEventListener("click", (e) => {
                const termId = btn.dataset.termId;
                const term = vocabTerms.find(t => t.id === termId);
                if (term) {
                    vocabTermInput.value = term.term;
                    vocabExplanationInput.value = term.explanation || "";
                    vocabExampleInput.value = term.example || "";
                    vocabAddTermBtn.dataset.editingId = termId;
                    vocabAddTermBtn.textContent = "✏️ Update Term";
                    vocabTermInput.focus();
                    vocabTermInput.scrollIntoView({ behavior: 'smooth' });
                }
            });
        });
        
        document.querySelectorAll(".vocab-delete-btn").forEach(btn => {
            btn.addEventListener("click", async () => {
                const termId = btn.dataset.termId;
                if (confirm("Delete this term?")) {
                    await deleteVocabularyTerm(termId);
                }
            });
        });
    }
    
    async function generateVocabularyTermDefinition() {
        let originalText = "🤖 Generate"; // Default in case of error
        
        try {
            const term = vocabTermInput.value.trim();
            
            if (!term) {
                alert("Please enter a term first");
                return;
            }
            
            // Show loading state
            originalText = vocabGenerateTermBtn.textContent;
            vocabGenerateTermBtn.textContent = "⏳ Generating...";
            vocabGenerateTermBtn.disabled = true;
            
            const response = await fetch("http://localhost:4000/api/terms/generate-definition", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ term })
            });
            
            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || "Failed to generate definition");
            }
            
            const data = await response.json();
            
            // Populate the fields
            vocabExplanationInput.value = data.explanation || "";
            vocabExampleInput.value = data.example || "";
            
            // Restore button state
            vocabGenerateTermBtn.textContent = originalText;
            vocabGenerateTermBtn.disabled = false;
            
            // Focus on the explanation field
            vocabExplanationInput.focus();
            
        } catch (err) {
            console.error("Error generating definition:", err);
            alert("Error: " + err.message);
            vocabGenerateTermBtn.textContent = originalText;
            vocabGenerateTermBtn.disabled = false;
        }
    }
    
    async function addVocabularyTerm() {
        try {
            const term = vocabTermInput.value.trim();
            const explanation = vocabExplanationInput.value.trim();
            const example = vocabExampleInput.value.trim();
            
            if (!term) {
                alert("Please enter a term name");
                return;
            }
            
            if (!vocabModuleId) {
                alert("Please select a module first");
                return;
            }
            
            if (vocabAddTermBtn.dataset.editingId) {
                // Update existing term
                const termId = vocabAddTermBtn.dataset.editingId;
                const res = await fetch(`http://localhost:4000/api/terms/${termId}`, {
                    method: "PUT",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ term, explanation, example })
                });
                
                if (!res.ok) throw new Error("Failed to update term");
                
                delete vocabAddTermBtn.dataset.editingId;
                vocabAddTermBtn.textContent = "Save Term";
            } else {
                // Add new term
                const res = await fetch(`http://localhost:4000/api/terms/folder/${vocabModuleId}`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ term, explanation, example })
                });
                
                if (!res.ok) {
                    const error = await res.json();
                    throw new Error(error.error || "Failed to add term");
                }
            }
            
            // Clear form and reload
            vocabTermInput.value = "";
            vocabExplanationInput.value = "";
            vocabExampleInput.value = "";
            await loadVocabularyTerms(vocabModuleId);
        } catch (err) {
            console.error("Error:", err);
            alert("Error: " + err.message);
        }
    }
    
    async function deleteVocabularyTerm(termId) {
        try {
            const res = await fetch(`http://localhost:4000/api/terms/${termId}`, { method: "DELETE" });
            if (!res.ok) throw new Error("Failed to delete term");
            
            if (vocabModuleId) {
                await loadVocabularyTerms(vocabModuleId);
            }
        } catch (err) {
            console.error("Error:", err);
            alert("Error: " + err.message);
        }
    }
    
    // Add event listeners for vocabulary builder
    if (vocabGenerateTermBtn) {
        vocabGenerateTermBtn.addEventListener("click", generateVocabularyTermDefinition);
    }
    
    if (vocabAddTermBtn) {
        vocabAddTermBtn.addEventListener("click", addVocabularyTerm);
    }

    // ===  eIfinder: Navigate to folder ===
    async function navigateToFolder(folderId) {
        currentFolderId = folderId;
        selectedItems = [];
        await Promise.all([
            loadModulesInFolder(folderId),
            updateBreadcrumb(folderId),
            loadFolders() // Reload to update active state
        ]);
        updateToolbarButtons();
        updateSelectionInfo();
    }

    // ===  eIfinder: Update breadcrumb ===
    async function updateBreadcrumb(folderId) {
        if (!breadcrumbNav) return;
        
        try {
            const res = await fetch(`http://localhost:4000/api/folders/${folderId}/path`);
            if (!res.ok) throw new Error("Failed to fetch path");
            const data = await res.json();
            const path = data.path;
            
            breadcrumbNav.innerHTML = "";
            
            path.forEach((folder, index) => {
                if (index > 0) {
                    const separator = document.createElement("span");
                    separator.className = "breadcrumb-separator";
                    separator.textContent = "›";
                    breadcrumbNav.appendChild(separator);
                }
                
                const item = document.createElement("span");
                item.className = "breadcrumb-item";
                if (index === path.length - 1) {
                    item.classList.add("active");
                }
                
                const icon = document.createElement("span");
                icon.className = folder.id === "root" ? "icon-home" : "icon-folder";
                const name = document.createElement("span");
                name.textContent = folder.name;
                
                item.appendChild(icon);
                item.appendChild(name);
                
                if (index < path.length - 1) {
                    item.addEventListener("click", () => {
                        navigateToFolder(folder.id);
                    });
                }
                
                breadcrumbNav.appendChild(item);
            });
        } catch (err) {
            console.error("Error updating breadcrumb:", err);
        }
    }

    // ===  eIfinder: Load modules in folder ===
    async function loadModulesInFolder(folderId) {
        if (!fileGrid) return;
        
        try {
            // Get subfolders
            const allFoldersRes = await fetch("http://localhost:4000/api/folders");
            const allFoldersData = await allFoldersRes.json();
            const subfolders = (allFoldersData.folders || []).filter(f => f.parent_id === folderId);
            
            // Get modules in folder
            const modulesRes = await fetch(`http://localhost:4000/api/folders/${folderId}/modules`);
            const modulesData = await modulesRes.json();
            savedModules = modulesData.modules || [];
            
            renderFileGrid(subfolders, savedModules);
        } catch (err) {
            console.error("Error loading modules in folder:", err);
            fileGrid.innerHTML = `<div class="eifinder-empty"><div class="eifinder-empty-icon">📁</div><p>Failed to load contents</p></div>`;
        }
    }

    // ===  eIfinder: Render file grid ===
    async function renderFileGrid(subfolders, modules) {
        console.log("[GRID] renderFileGrid called, fileGrid:", fileGrid ? "found" : "NOT FOUND", "subfolders:", subfolders.length, "modules:", modules.length);
        if (!fileGrid) {
            console.error("[GRID] ERROR: fileGrid element not found!");
            return;
        }
        
        fileGrid.innerHTML = "";
        
        if (subfolders.length === 0 && modules.length === 0) {
            console.log("[GRID] Folder is empty");
            fileGrid.innerHTML = `<div class="eifinder-empty"><div class="eifinder-empty-icon">📁</div><p>This folder is empty</p><small>Upload files or create folders to get started</small></div>`;
            return;
        }
        
        const currentMode = getSelectedRadio("mode");
        const isRecallMode = currentMode === "recall";
        
        // Render folders first
        subfolders.forEach(folder => {
            const item = document.createElement("div");
            item.className = "folder-item";
            item.dataset.folderId = folder.id;
            item.dataset.type = "folder";
            item.draggable = true;
            
            const icon = document.createElement("div");
            icon.className = "folder-icon-large icon-folder";
            
            const name = document.createElement("div");
            name.className = "folder-name-large";
            name.textContent = folder.name;
            
            item.appendChild(icon);
            item.appendChild(name);
            
            // Make folders draggable
            item.addEventListener("dragstart", (e) => {
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("itemType", "folder");
                e.dataTransfer.setData("itemId", folder.id);
                item.classList.add("dragging");
            });
            
            item.addEventListener("dragend", () => {
                item.classList.remove("dragging");
            });
            
            // Make folders drop targets
            item.addEventListener("dragover", (e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                item.classList.add("drag-over");
            });
            
            item.addEventListener("dragleave", () => {
                item.classList.remove("drag-over");
            });
            
            item.addEventListener("drop", async (e) => {
                e.preventDefault();
                e.stopPropagation();
                item.classList.remove("drag-over");
                
                const itemType = e.dataTransfer.getData("itemType");
                const itemId = e.dataTransfer.getData("itemId");
                
                if (itemType && itemId && itemId !== folder.id) {
                    await moveItem(itemType, itemId, folder.id);
                }
            });
            
            item.addEventListener("click", (e) => {
                if (e.target.type === "checkbox") return;
                navigateToFolder(folder.id);
            });
            
            item.addEventListener("contextmenu", (e) => {
                e.preventDefault();
                showContextMenu(e, { type: "folder", id: folder.id, name: folder.name });
            });
            
            fileGrid.appendChild(item);
        });
        
        // Render files
        modules.forEach(module => {
            const item = document.createElement("div");
            item.className = "file-item";
            item.dataset.moduleId = module.id;
            item.dataset.type = "file";
            item.draggable = true;
            
            const icon = document.createElement("div");
            icon.className = "file-icon icon-ppt";
            
            const name = document.createElement("div");
            name.className = "file-name";
            name.textContent = module.title;
            
            const meta = document.createElement("div");
            meta.className = "file-meta";
            const date = new Date(module.uploaded_at);
            meta.textContent = date.toLocaleDateString();
            
            item.appendChild(icon);
            item.appendChild(name);
            item.appendChild(meta);
            
            // Make files draggable
            item.addEventListener("dragstart", (e) => {
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("itemType", "file");
                e.dataTransfer.setData("itemId", module.id);
                item.classList.add("dragging");
            });
            
            item.addEventListener("dragend", () => {
                item.classList.remove("dragging");
            });
            
            // Selection logic
            if (isRecallMode) {
                // Multi-select with checkboxes
                const checkbox = document.createElement("input");
                checkbox.type = "checkbox";
                checkbox.className = "file-checkbox";
                checkbox.checked = selectedModuleIds.includes(module.id);
                
                checkbox.addEventListener("change", (e) => {
                    e.stopPropagation();
                    handleFileSelection(module.id, checkbox.checked);
                });
                
                item.insertBefore(checkbox, item.firstChild);
            } else {
                // Single select for generate mode
                if (module.id === selectedModuleId) {
                    item.classList.add("selected");
                }
                
                item.addEventListener("click", (e) => {
                    if (e.target.type === "checkbox") return;
                    if (examInProgress) return;
                    
                    document.querySelectorAll(".file-item").forEach(el => el.classList.remove("selected"));
                    item.classList.add("selected");
                    selectedModuleId = module.id;
                    selectedItems = [{ type: "file", id: module.id }];
                    updateToolbarButtons();
                    updateSelectionInfo();
                    
                    // Show and load vocabulary section
                    if (vocabularySection) {
                        vocabularySection.style.display = "block";
                        loadVocabularyTerms(module.id);
                        vocabTermInput.value = ""; // Clear form
                        vocabExplanationInput.value = "";
                        vocabExampleInput.value = "";
                        // Scroll vocabulary section into view
                        setTimeout(() => vocabularySection.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
                    }
                });
            }
            
            item.addEventListener("contextmenu", (e) => {
                e.preventDefault();
                showContextMenu(e, { type: "file", id: module.id, name: module.title });
            });
            
            fileGrid.appendChild(item);
        });
    }

    // ===  eIfinder: Handle file selection (recall mode) ===
    async function handleFileSelection(moduleId, isChecked) {
        if (isChecked) {
            if (!selectedModuleIds.includes(moduleId)) {
                selectedModuleIds.push(moduleId);
            }
        } else {
            selectedModuleIds = selectedModuleIds.filter(id => id !== moduleId);
        }
        
        // Update UI
        await updateRecallSliderMaxValues();
        updateSelectionInfo();
    }

    // ===  eIfinder: Move item to folder ===
    async function moveItem(itemType, itemId, targetFolderId) {
        console.log(`Moving ${itemType} ${itemId} to folder ${targetFolderId}`);
        
        try {
            if (itemType === "file") {
                const res = await fetch(`http://localhost:4000/api/modules/${itemId}/move`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ folderId: targetFolderId })
                });
                
                if (!res.ok) throw new Error("Failed to move file");
                console.log("File moved successfully");
            } else if (itemType === "folder") {
                const res = await fetch(`http://localhost:4000/api/folders/${itemId}`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ parent_id: targetFolderId })
                });
                
                if (!res.ok) throw new Error("Failed to move folder");
                console.log("Folder moved successfully");
            }
            
            await Promise.all([
                loadFolders(),
                loadModulesInFolder(currentFolderId)
            ]);
        } catch (err) {
            console.error("Error moving item:", err);
            alert("Failed to move item: " + err.message);
        }
    }

    // ===  eIfinder: Upload files ===
    if (uploadBtn) {
        console.log("Upload button found, attaching event listener");
        uploadBtn.addEventListener("click", () => {
            console.log("Upload button clicked");
            fileInput.click();
        });
    } else {
        console.error("Upload button not found!");
    }

    if (fileInput) {
        console.log("File input found, attaching change listener");
        fileInput.addEventListener("change", async () => {
            console.log("File input changed, files:", fileInput.files.length);
            const files = fileInput.files;
            if (!files || files.length === 0) return;
            
            uploadBtn.disabled = true;
            uploadBtn.innerHTML = '<span class="icon-upload"></span> Uploading...';
            
            try {
                for (const file of files) {
                    console.log("Uploading file:", file.name);
                    const formData = new FormData();
                    formData.append("title", file.name.replace(/\.(ppt|pptx|doc|docx|pdf|md|markdown|json)$/i, ""));
                    formData.append("file", file);
                    formData.append("folderId", currentFolderId);
                    
                    const res = await fetch("http://localhost:4000/api/modules", {
                        method: "POST",
                        body: formData
                    });
                    
                    if (!res.ok) throw new Error("Upload failed");
                    console.log("File uploaded successfully:", file.name);
                }
                
                await loadModulesInFolder(currentFolderId);
                fileInput.value = "";
            } catch (err) {
                console.error("Error uploading files:", err);
                alert("Failed to upload files");
            } finally {
                uploadBtn.disabled = false;
                uploadBtn.innerHTML = '<span class="icon-upload"></span> Upload';
            }
        });
    } else {
        console.error("File input not found!");
    }

    // ===  eIfinder: New folder ===
    if (newFolderBtn) {
        console.log("New folder button found, attaching event listener");
        newFolderBtn.addEventListener("click", () => {
            console.log("New folder button clicked");
            showModal("Create New Folder", "", async (folderName) => {
                console.log("Modal confirmed with name:", folderName);
                if (!folderName.trim()) {
                    alert("Please enter a folder name");
                    return false;
                }
                
                try {
                    const res = await fetch("http://localhost:4000/api/folders", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            name: folderName.trim(),
                            parentId: currentFolderId
                        })
                    });
                    
                    if (!res.ok) throw new Error("Failed to create folder");
                    
                    await Promise.all([
                        loadFolders(),
                        loadModulesInFolder(currentFolderId)
                    ]);
                    
                    console.log("Folder created successfully");
                    return true;
                } catch (err) {
                    console.error("Error creating folder:", err);
                    alert("Failed to create folder");
                    return false;
                }
            });
        });
    } else {
        console.error("New folder button not found!");
    }

    // ===  eIfinder: Copy ===
    if (copyBtn) {
        copyBtn.addEventListener("click", () => {
            if (selectedItems.length === 0) return;
            
            clipboard.items = selectedItems.map(item => ({
                type: item.type,
                id: item.id,
                name: item.name || (item.type === "file" 
                    ? savedModules.find(m => m.id === item.id)?.title 
                    : "")
            }));
            clipboard.operation = "copy";
            
            console.log("Copied to clipboard:", clipboard.items);
            updateToolbarButtons();
        });
    }

    // ===  eIfinder: Cut ===
    if (cutBtn) {
        cutBtn.addEventListener("click", () => {
            if (selectedItems.length === 0) return;
            
            clipboard.items = selectedItems.map(item => ({
                type: item.type,
                id: item.id,
                name: item.name || (item.type === "file" 
                    ? savedModules.find(m => m.id === item.id)?.title 
                    : "")
            }));
            clipboard.operation = "cut";
            
            // Mark items as cut with visual feedback
            document.querySelectorAll(".file-item, .folder-item").forEach(el => {
                const itemId = el.dataset.moduleId || el.dataset.folderId;
                const isCut = clipboard.items.some(item => item.id === itemId);
                if (isCut) {
                    el.classList.add("cut-item");
                }
            });
            
            console.log("Cut to clipboard:", clipboard.items);
            updateToolbarButtons();
        });
    }

    // ===  eIfinder: Paste ===
    if (pasteBtn) {
        pasteBtn.addEventListener("click", async () => {
            if (clipboard.items.length === 0) return;
            
            pasteBtn.disabled = true;
            
            try {
                for (const item of clipboard.items) {
                    if (clipboard.operation === "copy") {
                        // Copy item
                        await copyItem(item.type, item.id, currentFolderId);
                    } else if (clipboard.operation === "cut") {
                        // Move item
                        await moveItem(item.type, item.id, currentFolderId);
                    }
                }
                
                // Clear clipboard after cut
                if (clipboard.operation === "cut") {
                    clipboard = { items: [], operation: null };
                }
                
                await Promise.all([
                    loadFolders(),
                    loadModulesInFolder(currentFolderId)
                ]);
                
                updateToolbarButtons();
            } catch (err) {
                console.error("Error pasting:", err);
                alert("Failed to paste items: " + err.message);
            } finally {
                pasteBtn.disabled = false;
            }
        });
    }

    // ===  eIfinder: Copy item ===
    async function copyItem(itemType, itemId, targetFolderId) {
        console.log(`Copying ${itemType} ${itemId} to folder ${targetFolderId}`);
        
        try {
            if (itemType === "file") {
                const res = await fetch(`http://localhost:4000/api/modules/${itemId}/copy`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ folderId: targetFolderId })
                });
                
                if (!res.ok) throw new Error("Failed to copy file");
                console.log("File copied successfully");
            } else if (itemType === "folder") {
                const res = await fetch(`http://localhost:4000/api/folders/${itemId}/copy`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ parentId: targetFolderId })
                });
                
                if (!res.ok) throw new Error("Failed to copy folder");
                console.log("Folder copied successfully");
            }
        } catch (err) {
            console.error("Error copying item:", err);
            throw err;
        }
    }

    // ===  eIfinder: Delete ===
    if (deleteBtn) {
        deleteBtn.addEventListener("click", async () => {
            if (selectedItems.length === 0) return;
            
            const confirmMsg = selectedItems.length === 1 
                ? `Delete this item?`
                : `Delete ${selectedItems.length} items?`;
            
            if (!confirm(confirmMsg)) return;
            
            deleteBtn.disabled = true;
            
            try {
                for (const item of selectedItems) {
                    if (item.type === "file") {
                        await fetch(`http://localhost:4000/api/modules/${item.id}`, {
                            method: "DELETE"
                        });
                    } else if (item.type === "folder") {
                        await fetch(`http://localhost:4000/api/folders/${item.id}`, {
                            method: "DELETE"
                        });
                    }
                }
                
                selectedItems = [];
                selectedModuleId = null;
                selectedModuleIds = selectedModuleIds.filter(id => 
                    !selectedItems.some(item => item.type === "file" && item.id === id)
                );
                
                await Promise.all([
                    loadFolders(),
                    loadModulesInFolder(currentFolderId)
                ]);
            } catch (err) {
                console.error("Error deleting items:", err);
                alert("Failed to delete some items. Check console for details.");
            } finally {
                deleteBtn.disabled = false;
            }
        });
    }

    // ===  eIfinder: Rename ===
    if (renameBtn) {
        renameBtn.addEventListener("click", async () => {
            console.log("Rename button clicked, selectedItems:", selectedItems);
            if (selectedItems.length !== 1) return;
            
            const item = selectedItems[0];
            let currentName = "";
            
            if (item.type === "file") {
                const module = savedModules.find(m => m.id === item.id);
                currentName = module?.title || "";
            } else if (item.type === "folder") {
                // Get folder name from API
                try {
                    const res = await fetch(`http://localhost:4000/api/folders/${item.id}`);
                    if (res.ok) {
                        const data = await res.json();
                        currentName = data.folder?.name || "";
                    }
                } catch (err) {
                    console.error("Error fetching folder:", err);
                }
            }
            
            console.log("Current name:", currentName);
            
            showModal("Rename", currentName, async (newName) => {
                console.log("New name:", newName);
                if (!newName.trim()) {
                    alert("Please enter a name");
                    return false;
                }
                
                try {
                    if (item.type === "folder") {
                        const res = await fetch(`http://localhost:4000/api/folders/${item.id}`, {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ name: newName.trim() })
                        });
                        
                        if (!res.ok) throw new Error("Failed to rename folder");
                        console.log("Folder renamed successfully");
                    } else if (item.type === "file") {
                        const res = await fetch(`http://localhost:4000/api/modules/${item.id}`, {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ title: newName.trim() })
                        });
                        
                        if (!res.ok) throw new Error("Failed to rename file");
                        console.log("File renamed successfully");
                    }
                    
                    await Promise.all([
                        loadFolders(),
                        loadModulesInFolder(currentFolderId)
                    ]);
                    
                    return true;
                } catch (err) {
                    console.error("Error renaming:", err);
                    alert("Failed to rename: " + err.message);
                    return false;
                }
            });
        });
    }

    // ===  eIfinder: Update toolbar buttons ===
    function updateToolbarButtons() {
        if (deleteBtn) {
            deleteBtn.disabled = selectedItems.length === 0;
        }
        if (renameBtn) {
            renameBtn.disabled = selectedItems.length !== 1;
        }
        if (copyBtn) {
            copyBtn.disabled = selectedItems.length === 0;
        }
        if (cutBtn) {
            cutBtn.disabled = selectedItems.length === 0;
        }
        if (pasteBtn) {
            pasteBtn.disabled = clipboard.items.length === 0;
        }
    }

    // ===  eIfinder: Update selection info ===
    function updateSelectionInfo() {
        if (!selectionInfo) return;
        
        const currentMode = getSelectedRadio("mode");
        if (currentMode === "recall") {
            if (selectedModuleIds.length > 0) {
                selectionInfo.textContent = `${selectedModuleIds.length} module(s) selected for recall`;
            } else {
                selectionInfo.textContent = "";
            }
        } else {
            if (selectedModuleId) {
                const module = savedModules.find(m => m.id === selectedModuleId);
                selectionInfo.textContent = module ? `Selected: ${module.title}` : "";
            } else {
                selectionInfo.textContent = "";
            }
        }
    }

    // ===  eIfinder: Show modal ===
    function showModal(title, defaultValue, onConfirm) {
        const modal = document.createElement("div");
        modal.className = "eifinder-modal";
        
        const content = document.createElement("div");
        content.className = "eifinder-modal-content";
        
        const header = document.createElement("div");
        header.className = "eifinder-modal-header";
        header.textContent = title;
        
        const body = document.createElement("div");
        body.className = "eifinder-modal-body";
        
        const input = document.createElement("input");
        input.type = "text";
        input.value = defaultValue;
        input.autofocus = true;
        
        body.appendChild(input);
        
        const footer = document.createElement("div");
        footer.className = "eifinder-modal-footer";
        
        const cancelBtn = document.createElement("button");
        cancelBtn.textContent = "Cancel";
        cancelBtn.addEventListener("click", () => {
            document.body.removeChild(modal);
        });
        
        const confirmBtn = document.createElement("button");
        confirmBtn.className = "primary";
        confirmBtn.textContent = "OK";
        confirmBtn.addEventListener("click", async () => {
            const success = await onConfirm(input.value);
            if (success) {
                document.body.removeChild(modal);
            }
        });
        
        footer.appendChild(cancelBtn);
        footer.appendChild(confirmBtn);
        
        content.appendChild(header);
        content.appendChild(body);
        content.appendChild(footer);
        modal.appendChild(content);
        
        document.body.appendChild(modal);
        
        input.focus();
        input.select();
        
        input.addEventListener("keypress", (e) => {
            if (e.key === "Enter") {
                confirmBtn.click();
            }
        });
    }

    // ===  eIfinder: Context menu ===
    function showContextMenu(event, item) {
        // Remove any existing context menu
        const existing = document.querySelector(".eifinder-context-menu");
        if (existing) existing.remove();
        
        const menu = document.createElement("div");
        menu.className = "eifinder-context-menu";
        menu.style.left = event.pageX + "px";
        menu.style.top = event.pageY + "px";
        
        const copyItem = document.createElement("div");
        copyItem.className = "context-menu-item";
        copyItem.textContent = "Copy";
        copyItem.addEventListener("click", () => {
            document.body.removeChild(menu);
            selectedItems = [item];
            copyBtn.click();
        });
        
        const cutItem = document.createElement("div");
        cutItem.className = "context-menu-item";
        cutItem.textContent = "Cut";
        cutItem.addEventListener("click", () => {
            document.body.removeChild(menu);
            selectedItems = [item];
            cutBtn.click();
        });
        
        const pasteItem = document.createElement("div");
        pasteItem.className = "context-menu-item";
        pasteItem.textContent = "Paste";
        pasteItem.style.display = clipboard.items.length > 0 ? "block" : "none";
        pasteItem.addEventListener("click", () => {
            document.body.removeChild(menu);
            pasteBtn.click();
        });
        
        const separator1 = document.createElement("div");
        separator1.className = "context-menu-separator";
        
        const renameItem = document.createElement("div");
        renameItem.className = "context-menu-item";
        renameItem.textContent = "Rename";
        renameItem.addEventListener("click", () => {
            document.body.removeChild(menu);
            selectedItems = [item];
            renameBtn.click();
        });
        
        const deleteItem = document.createElement("div");
        deleteItem.className = "context-menu-item";
        deleteItem.textContent = "Delete";
        deleteItem.addEventListener("click", () => {
            document.body.removeChild(menu);
            selectedItems = [item];
            deleteBtn.click();
        });
        
        menu.appendChild(copyItem);
        menu.appendChild(cutItem);
        if (clipboard.items.length > 0) {
            menu.appendChild(pasteItem);
        }
        menu.appendChild(separator1);
        menu.appendChild(renameItem);
        menu.appendChild(deleteItem);
        
        document.body.appendChild(menu);
        
        // Close menu on click outside
        setTimeout(() => {
            document.addEventListener("click", function closeMenu() {
                if (document.body.contains(menu)) {
                    document.body.removeChild(menu);
                }
                document.removeEventListener("click", closeMenu);
            });
        }, 0);
    }

    // ===  eIfinder: Drag and drop ===
    if (eifinderContent) {
        // Handle drag over empty space to move to current folder
        eifinderContent.addEventListener("dragover", (e) => {
            // Check if dragging internal items or files from desktop
            const hasFiles = e.dataTransfer.types.includes("Files");
            const hasItemType = e.dataTransfer.types.includes("itemtype");
            
            if (hasFiles || hasItemType) {
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
            }
        });
        
        // Handle drop on empty space
        eifinderContent.addEventListener("drop", async (e) => {
            const files = e.dataTransfer.files;
            
            // Check if dropping files from desktop
            if (files && files.length > 0) {
                e.preventDefault();
                
                const supportedFiles = Array.from(files).filter(f => {
                    const ext = f.name.toLowerCase();
                    return ext.endsWith(".ppt") || ext.endsWith(".pptx") || 
                           ext.endsWith(".doc") || ext.endsWith(".docx") || 
                           ext.endsWith(".pdf") || ext.endsWith(".md") || 
                           ext.endsWith(".markdown") || ext.endsWith(".json");
                });
                
                if (supportedFiles.length === 0) {
                    alert("Please drop supported files (PowerPoint, Word, PDF, Markdown, or JSON)");
                    return;
                }
                
                // Use the file input's change handler logic
                const dataTransfer = new DataTransfer();
                supportedFiles.forEach(file => dataTransfer.items.add(file));
                fileInput.files = dataTransfer.files;
                fileInput.dispatchEvent(new Event("change"));
            } else {
                // Dropping internal items to current folder
                const itemType = e.dataTransfer.getData("itemType");
                const itemId = e.dataTransfer.getData("itemId");
                
                if (itemType && itemId) {
                    e.preventDefault();
                    await moveItem(itemType, itemId, currentFolderId);
                }
            }
        });
    }

    // === Initialize eIfinder ===
    console.log("Initializing eIfinder...");
    console.log("uploadBtn:", uploadBtn);
    console.log("newFolderBtn:", newFolderBtn);
    console.log("fileInput:", fileInput);
    console.log("folderTree:", folderTree);
    console.log("fileGrid:", fileGrid);
    
    // Keyboard shortcuts
    document.addEventListener("keydown", (e) => {
        // Only handle shortcuts if not typing in an input
        if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
        
        if (e.ctrlKey || e.metaKey) {
            if (e.key === "c") {
                e.preventDefault();
                if (selectedItems.length > 0) copyBtn.click();
            } else if (e.key === "x") {
                e.preventDefault();
                if (selectedItems.length > 0) cutBtn.click();
            } else if (e.key === "v") {
                e.preventDefault();
                if (clipboard.items.length > 0) pasteBtn.click();
            }
        }
    });
    
    console.log("[INIT] Starting module manager initialization...");
    console.log("[INIT] fileGrid found:", fileGrid ? "yes" : "NO");
    console.log("[INIT] folderTree found:", folderTree ? "yes" : "NO");
    console.log("[INIT] eifinderContent found:", eifinderContent ? "yes" : "NO");
    
    loadFolders();
    navigateToFolder("root");
    
    console.log("[INIT] Initialization complete");
    
    // Helper to get modules
    async function getModules() {
        return savedModules;
    }

    // === Legacy module compatibility ===
    const moduleNameInput = document.getElementById("module-name");
    const moduleFileInput = document.getElementById("module-file");
    const saveModuleBtn = document.getElementById("save-module-btn");
    const moduleListBox = document.getElementById("module-list");

    // === Slider + counter sync ---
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
        
        // Add special class for bad questions
        if (q.isBadQuestion) {
            block.classList.add("bad-question-block");
        }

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

        // Show badge for bad questions
        const badQuestionBadge = q.isBadQuestion ? `<span class="question-badge bad-question-badge-inline" title="Question you previously got wrong. Answer it correctly now to remove it!">⚠️ Retry Question</span>` : '';

        block.innerHTML = `
            <div class="question-header">
                <span class="question-number">Question ${index}</span>
                ${difficultyDisplay}
                ${badQuestionBadge}
            </div>
            <p class="question-text">${q.question}</p>
            ${answerSection}
        `;

        examContent.appendChild(block);
    }

    // --- Render questions ---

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

            if (mode === "practice-bad-questions" && !selectedBadQuestionsModuleId) {
                alert("Please select a module with bad questions first!");
                return;
            }

            submitBtn.disabled = true;
            examContent.innerHTML = `<p class="placeholder">Preparing questions...</p>`;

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
                
                // Fetch bad questions for this module and merge them in (filtered by question type)
                try {
                    const badGradesRes = await fetch(`http://localhost:4000/api/bad-grades/${selectedModuleId}`);
                    if (badGradesRes.ok) {
                        const badGradesData = await badGradesRes.json();
                        const allBadQuestionsForModule = badGradesData.questions || [];
                        
                        // Filter bad questions to only show those matching the selected question type
                        const badQuestionsForModule = allBadQuestionsForModule.filter(q => 
                            q.question_type === questionType
                        );
                        
                        if (badQuestionsForModule.length > 0) {
                            console.log(`Found ${badQuestionsForModule.length} ${questionType} bad questions for module ${selectedModuleId}`);
                            
                            // Add bad questions to the questions array with markers
                            badQuestionsForModule.forEach((q, idx) => {
                                questions.push({
                                    ...q,
                                    isBadQuestion: true,
                                    questionIndex: idx,
                                    module_id: selectedModuleId
                                });
                            });
                        } else if (allBadQuestionsForModule.length > 0) {
                            console.log(`No ${questionType} bad questions found, but there are ${allBadQuestionsForModule.length} bad questions of other types`);
                        }
                    }
                } catch (err) {
                    console.warn("Could not load bad questions for module:", err.message);
                    // Continue anyway - bad questions are optional
                }
                
                // Store for later saving
                currentGeneratedQuestions = questions;
                currentModuleInfo = data.module;

            } else if (mode === "recall") {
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
            } else if (mode === "practice-bad-questions") {
                // Practice bad questions mode - load all bad questions for selected module
                try {
                    const badGradesRes = await fetch(`http://localhost:4000/api/bad-grades/${selectedBadQuestionsModuleId}`);
                    if (!badGradesRes.ok) {
                        throw new Error("Failed to load bad questions");
                    }

                    const badGradesData = await badGradesRes.json();
                    questions = badGradesData.questions || [];

                    if (questions.length === 0) {
                        examContent.innerHTML = `
                            <p class="placeholder">
                                No bad questions found for this module. Great job!
                            </p>
                        `;
                        return;
                    }

                    // Mark all questions as bad questions for grading purposes
                    questions = questions.map((q, idx) => ({
                        ...q,
                        isBadQuestion: true,
                        questionIndex: idx,
                        module_id: selectedBadQuestionsModuleId
                    }));

                    // Shuffle the questions
                    questions = shuffle(questions);

                    // Store for submission
                    currentGeneratedQuestions = questions;

                    // Set module info
                    const module = savedModules.find(m => m.id === selectedBadQuestionsModuleId);
                    currentModuleInfo = module ? {
                        id: module.id,
                        title: module.title
                    } : {
                        id: selectedBadQuestionsModuleId,
                        title: "Bad Questions Practice"
                    };

                } catch (err) {
                    console.error("Error loading bad questions:", err);
                    examContent.innerHTML = `
                        <p class="placeholder" style="color: var(--color-error);">
                            Error loading bad questions. Please try again.
                        </p>
                    `;
                    return;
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
        console.log("Submit button clicked");
        const questionBlocks = examContent.querySelectorAll(".question-block");
        
        if (questionBlocks.length === 0) {
            alert("No questions to submit!");
            return;
        }
        
        await gradeExam();
        console.log("Grading completed, results should be displayed");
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
            
            // Prepare detailed submission data with question metadata for analytics
            const submissionQuestions = currentGeneratedQuestions.map((q, index) => {
                const result = data.results[index];
                return {
                    question: q.question,
                    question_type: q.question_type,
                    cognitive_level: q.cognitive_level,
                    module_id: q.module_id || (mode === "recall" ? null : selectedModuleId),
                    score: result.score || (result.isCorrect ? 100 : 0),
                    correct: result.isCorrect || (result.score >= 70)
                };
            });
            
            // Store submission data for saving when user clicks New Exam
            currentSubmissionData = {
                results: data.results,
                summary: data.summary,
                moduleIds: moduleIds,
                questions: submissionQuestions
            };
            
            // Check for bad questions that scored 70%+ and auto-remove them
            const fixedBadQuestions = [];
            for (let i = 0; i < currentGeneratedQuestions.length; i++) {
                const q = currentGeneratedQuestions[i];
                const result = data.results[i];
                
                if (q.isBadQuestion && result.score >= 70) {
                    fixedBadQuestions.push({
                        moduleId: q.module_id,
                        questionIndex: q.questionIndex,
                        questionText: q.question
                    });
                    
                    // Delete the bad question from the backend
                    try {
                        const deleteResponse = await fetch(
                            `http://localhost:4000/api/bad-grades/${q.module_id}/${q.questionIndex}`,
                            { method: 'DELETE' }
                        );
                        
                        if (deleteResponse.ok) {
                            console.log(`[AUTO-REMOVE] Bad question fixed and removed: ${q.module_id}/${q.questionIndex}`);
                        } else {
                            console.warn(`[AUTO-REMOVE] Failed to remove bad question: ${q.module_id}/${q.questionIndex}`);
                        }
                    } catch (err) {
                        console.error(`[AUTO-REMOVE] Error deleting bad question:`, err);
                    }
                }
            }
            
            // Store fixed bad questions for display
            if (fixedBadQuestions.length > 0) {
                data.fixedBadQuestions = fixedBadQuestions;
            }
            
            // Display results
            displayResults(data.results, data.summary, fixedBadQuestions);

        } catch (err) {
            console.error("Error submitting answers:", err);
            alert("Error grading exam: " + err.message);
            submitBtn.disabled = false;
            submitBtn.textContent = "Submit Answers";
        }
    }

    function displayResults(results, summary, fixedBadQuestions = []) {
        console.log("displayResults function called with", results.length, "results");
        try {
            // Show celebration message if bad questions were fixed
            let celebrationHTML = '';
            if (fixedBadQuestions && fixedBadQuestions.length > 0) {
                celebrationHTML = `
                    <div class="celebration-banner" style="background: #10b981; color: white; padding: 15px; border-radius: 8px; margin-bottom: 20px; text-align: center; font-size: 1.1em; font-weight: bold;">
                        🎉 Excellent! You fixed ${fixedBadQuestions.length} previous${fixedBadQuestions.length === 1 ? '' : 's'} problem question${fixedBadQuestions.length === 1 ? '' : 's'} by scoring 70% or more!
                        ${fixedBadQuestions.map(q => `<div style="font-size: 0.9em; margin-top: 8px; font-weight: normal;">✓ "${q.questionText.substring(0, 60)}..."</div>`).join('')}
                    </div>
                `;
            }
            
            let resultHTML = `
            <div class="results-container">
                ${celebrationHTML}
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
                <button id="review-terms-btn" type="button">Review Terms</button>
                <button id="view-bad-grades-btn" type="button">⚠️ View Problematic Questions</button>
            </div>
        `;
        
        examContent.innerHTML = resultHTML;
        console.log("Results HTML set, examContent updated");
        
        // Debug: Monitor if examContent gets changed
        const observer = new MutationObserver((mutations) => {
            console.warn("examContent was modified after results!", mutations);
            console.trace("What modified examContent");
        });
        observer.observe(examContent, { childList: true, subtree: true });
        
        // Hide submit button after grading
        submitBtn.style.display = "none";
        
        // Add handler for Review Terms button (use setTimeout to ensure DOM is ready)
        setTimeout(() => {
            const reviewTermsBtn = document.getElementById("review-terms-btn");
            const badGradesBtn = document.getElementById("view-bad-grades-btn");
            
            console.log("Button Setup:", {
                reviewTermsBtn: !!reviewTermsBtn,
                badGradesBtn: !!badGradesBtn,
                currentSubmissionData,
                moduleIds: currentSubmissionData?.moduleIds
            });
            
            if (reviewTermsBtn) {
                reviewTermsBtn.addEventListener("click", async () => {
                    // Always show term review modal
                    showTermReviewModalWithReset();
                }, { once: true });
            }

            if (badGradesBtn) {
                badGradesBtn.addEventListener("click", async () => {
                    // Show bad grades manager
                    if (currentSubmissionData && currentSubmissionData.moduleIds && currentSubmissionData.moduleIds.length > 0) {
                        await showBadGradesManager(currentSubmissionData.moduleIds[0]);
                    } else {
                        alert("No module ID available. Please try again.");
                    }
                });
            }
        }, 100);
        
        } catch (err) {
            console.error("Error in displayResults:", err);
            alert("Error displaying results: " + err.message);
        }
    }

    // Function to show term review modal with reset capability
    function showTermReviewModalWithReset(shouldSaveQuestions) {
        const modal = document.createElement('div');
        modal.className = 'term-review-modal';
        modal.innerHTML = `
            <div class="term-review-content">
                <h2>Review Terms</h2>
                <p>${highlightedTerms.length > 0 ? `You've highlighted ${highlightedTerms.length} term(s). Double-click any term to edit.` : 'No terms highlighted. You can add custom terms below.'}</p>
                
                ${highlightedTerms.length > 0 ? `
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
                ` : ''}
                
                <div class="term-review-add">
                    <input type="text" id="custom-term-input-reset" placeholder="Add custom term..." />
                    <button id="add-custom-term-btn-reset">Add Term</button>
                </div>
                
                <div class="term-review-recall-option">
                    <label class="save-recall-checkbox">
                        <input type="checkbox" id="do-not-save-for-recall-checkbox" />
                        <span>Do not save for recall</span>
                    </label>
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
            const doNotSaveCheckbox = modal.querySelector('#do-not-save-for-recall-checkbox');
            const shouldSaveQuestions = !doNotSaveCheckbox.checked; // Inverted logic: save by default
            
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
            // Save submission to backend for analytics before resetting
            if (currentSubmissionData) {
                try {
                    const saveResponse = await fetch("http://localhost:4000/api/submissions/save", {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify(currentSubmissionData)
                    });
                    
                    if (!saveResponse.ok) {
                        console.warn("Failed to save submission for analytics");
                    }
                } catch (saveErr) {
                    console.error("Error saving submission:", saveErr);
                }
            }
            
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
        console.log("resetExam() called - this should only happen when clicking New Exam");
        console.trace("resetExam call stack");
        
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
                html += `<div class="term-card" style="padding: 16px; margin-bottom: 16px; background: var(--color-bg-light); border-radius: 8px; border-left: 4px solid var(--color-primary); box-shadow: 0 1px 3px rgba(0,0,0,0.05);">`;
                
                // Display term as title
                html += `<div style="font-weight: 600; color: var(--color-primary); margin-bottom: 12px; font-size: 1.1rem;">${term.term}</div>`;
                
                // Display explanation
                if (term.explanation) {
                    html += `<div style="margin-bottom: 12px; color: var(--color-text-dark); line-height: 1.6;">`;
                    html += `<strong style="color: var(--color-text-muted); font-size: 0.9rem;">Definition/Explanation:</strong>`;
                    html += `<div style="margin-top: 4px; padding: 8px; background: white; border-radius: 4px; border-left: 2px solid var(--color-accent);">${term.explanation}</div>`;
                    html += `</div>`;
                }
                
                // Display example
                if (term.example) {
                    html += `<div style="margin-bottom: 12px; color: var(--color-text-dark); line-height: 1.6;">`;
                    html += `<strong style="color: var(--color-text-muted); font-size: 0.9rem;">Example:</strong>`;
                    html += `<div style="margin-top: 4px; padding: 8px; background: white; border-radius: 4px; border-left: 2px solid var(--color-accent);">${term.example}</div>`;
                    html += `</div>`;
                }
                
                // Display context if it exists (from old terms)
                if (term.context && !term.explanation) {
                    html += `<div style="margin-bottom: 12px; color: var(--color-text-dark); font-size: 0.95rem; font-style: italic; padding: 8px; background: white; border-radius: 4px; border-left: 2px solid var(--color-accent);">"${term.context}"</div>`;
                }
                
                // Delete button
                html += `<button type="button" class="term-delete-btn" data-term-id="${term.id}" style="padding: 6px 12px; background: var(--color-error, #d32f2f); color: white; border: none; border-radius: 4px; cursor: pointer; font-size: 0.9rem;">Delete</button>`;
                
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

    // ========================
    // BAD GRADES MANAGER
    // ========================

    async function showBadGradesManager(moduleId) {
        console.log("showBadGradesManager called with moduleId:", moduleId);
        try {
            // Fetch bad questions for this module
            const response = await fetch(`http://localhost:4000/api/bad-grades/${moduleId}`);
            const badGrades = await response.json();

            console.log("Bad grades response:", badGrades);

            if (!badGrades.total_count || badGrades.total_count === 0) {
                alert("✅ No problematic questions found! All questions scored 70% or above.");
                return;
            }

            // Create modal
            const modal = document.createElement('div');
            modal.className = 'bad-grades-modal';
            modal.innerHTML = `
                <div class="bad-grades-content">
                    <div class="bad-grades-header">
                        <h2>⚠️ Problematic Questions (Below 70%)</h2>
                        <p class="bad-grades-count">Total: ${badGrades.total_count} question(s) need review</p>
                        <button class="bad-grades-close" title="Close">&times;</button>
                    </div>
                    
                    <div class="bad-grades-list">
                        ${badGrades.questions.map((q, index) => `
                            <div class="bad-grade-item">
                                <div class="bad-grade-header">
                                    <h3>Question ${index + 1}</h3>
                                    <span class="bad-grade-score">${q.score}/100</span>
                                </div>
                                
                                <p class="bad-grade-question"><strong>Question:</strong></p>
                                <p class="bad-grade-text">${q.question}</p>
                                
                                <p class="bad-grade-label"><strong>Your Answer:</strong></p>
                                <p class="bad-grade-text">${q.user_answer || "No answer provided"}</p>
                                
                                <p class="bad-grade-label"><strong>Topic:</strong> ${q.topic}</p>
                                <p class="bad-grade-label"><strong>Level:</strong> ${q.cognitive_level}</p>
                                
                                <p class="bad-grade-label"><strong>AI Feedback:</strong></p>
                                <p class="bad-grade-feedback">${q.feedback}</p>
                                
                                ${q.key_points_covered && q.key_points_covered.length > 0 ? `
                                    <p class="bad-grade-label"><strong>✓ Points You Got:</strong></p>
                                    <ul class="bad-grade-list">
                                        ${q.key_points_covered.map(p => `<li>${p}</li>`).join('')}
                                    </ul>
                                ` : ''}
                                
                                ${q.key_points_missed && q.key_points_missed.length > 0 ? `
                                    <p class="bad-grade-label"><strong>✗ Points You Missed:</strong></p>
                                    <ul class="bad-grade-list missed">
                                        ${q.key_points_missed.map(p => `<li>${p}</li>`).join('')}
                                    </ul>
                                ` : ''}
                                
                                <button class="regenerate-btn" data-module-id="${moduleId}" data-question-index="${index}">
                                    🔄 Generate Better Question
                                </button>
                                <button class="mark-fixed-btn" data-module-id="${moduleId}" data-question-index="${index}">
                                    ✓ Mark As Fixed
                                </button>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;

            document.body.appendChild(modal);

            // Close button
            modal.querySelector('.bad-grades-close').addEventListener('click', () => {
                modal.remove();
            });

            // Regenerate buttons
            modal.querySelectorAll('.regenerate-btn').forEach(btn => {
                btn.addEventListener('click', async (e) => {
                    const moduleId = e.target.dataset.moduleId;
                    const index = e.target.dataset.questionIndex;
                    await regenerateBadQuestion(modal, moduleId, index);
                });
            });

            // Mark as fixed buttons
            modal.querySelectorAll('.mark-fixed-btn').forEach(btn => {
                btn.addEventListener('click', async (e) => {
                    const moduleId = e.target.dataset.moduleId;
                    const index = e.target.dataset.questionIndex;
                    await markQuestionFixed(modal, moduleId, index);
                });
            });

        } catch (err) {
            console.error("Error showing bad grades:", err);
            alert("Error loading problematic questions: " + err.message);
        }
    }

    async function regenerateBadQuestion(modal, moduleId, questionIndex) {
        try {
            const btn = modal.querySelector(`[data-module-id="${moduleId}"][data-question-index="${questionIndex}"].regenerate-btn`);
            btn.disabled = true;
            btn.textContent = "🔄 Generating...";

            const response = await fetch(`http://localhost:4000/api/bad-grades/${moduleId}/regenerate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    questionIndex: parseInt(questionIndex),
                    moduleContent: "Generated replacement question"
                })
            });

            const data = await response.json();

            if (data.success) {
                const item = btn.closest('.bad-grade-item');
                const newQDiv = document.createElement('div');
                newQDiv.className = 'regenerated-question';
                newQDiv.innerHTML = `
                    <h4>✨ New Question (Attempt #${data.regeneration_attempts}):</h4>
                    <p><strong>${data.new_question.question}</strong></p>
                    <p><small>Type: ${data.new_question.question_type} | Level: ${data.new_question.cognitive_level}</small></p>
                `;
                item.appendChild(newQDiv);
                btn.textContent = "✓ Regenerated!";
            } else {
                alert("Failed to regenerate: " + data.error);
                btn.disabled = false;
                btn.textContent = "🔄 Generate Better Question";
            }
        } catch (err) {
            console.error("Error regenerating question:", err);
            alert("Error: " + err.message);
            const btn = modal.querySelector(`[data-module-id="${moduleId}"][data-question-index="${questionIndex}"].regenerate-btn`);
            btn.disabled = false;
            btn.textContent = "🔄 Generate Better Question";
        }
    }

    async function markQuestionFixed(modal, moduleId, questionIndex) {
        try {
            const response = await fetch(`http://localhost:4000/api/bad-grades/${moduleId}/${questionIndex}`, {
                method: 'DELETE'
            });

            const data = await response.json();

            if (data.success) {
                const item = modal.querySelector(`[data-module-id="${moduleId}"][data-question-index="${questionIndex}"].regenerate-btn`).closest('.bad-grade-item');
                item.style.opacity = '0.5';
                item.style.textDecoration = 'line-through';
                
                const btn = item.querySelector('.mark-fixed-btn');
                btn.disabled = true;
                btn.textContent = "✓ Marked Fixed";

                alert("Question marked as fixed and removed from problematic list.");
            } else {
                alert("Failed to mark as fixed: " + data.error);
            }
        } catch (err) {
            console.error("Error marking question as fixed:", err);
            alert("Error: " + err.message);
        }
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
