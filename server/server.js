import express from "express";
import cors from "cors";
import multer from "multer";
import path from "path";
import fs from "fs/promises";
import fsSync from "fs";
import { fileURLToPath } from "url";
import { addModule, getModules, deleteModule, getModulesByFolder, updateModule } from "./modulesRepo.js";
import { processModuleAndGenerateQuestions, gradeOpenQuestion, gradeEssayQuestion, generateTermDefinition } from "./llm.js";
import { saveGeneratedQuestions, getSavedQuestionFiles, loadQuestions } from "./questionsRepo.js";
import { saveSubmission, getAllSubmissions, loadSubmission, getModuleAnalytics, getAllModulesAnalytics, deleteSubmissionsByModule } from "./submissionsRepo.js";
import { saveBadQuestions, getBadQuestionsForModule, getBadQuestion, incrementRegenerationAttempts, removeBadQuestion, getAllBadQuestions, deleteBadGradesForModule } from "./badGradesRepo.js";
import { addTerm, getTerms, deleteTerm, getTermsByFolder, updateTerm } from "./termsRepo.js";
import { 
    addFolder, 
    getFolders, 
    getFolder, 
    updateFolder, 
    deleteFolder, 
    getFolderTree, 
    getFolderPath 
} from "./foldersRepo.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ========================
//  EXPRESS INITIALIZATION
// ========================
const app = express();
const PORT = 4000;

app.use(cors());
app.use(express.json());

// Serve static files (HTML, CSS, JS)
app.use("/assets", express.static(path.join(__dirname, "..", "assets")));

// Serve the /data folder statically (including uploads)
app.use("/data", express.static(path.join(__dirname, "..", "data")));

// Serve Index.html at root
app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "..", "Index.html"));
});

// ========================
//  MULTER SETUP
// ========================
const uploadDir = path.join(__dirname, "..", "data", "uploads");

// Ensure upload directory exists (synchronous to avoid top-level await)
if (!fsSync.existsSync(uploadDir)) {
    fsSync.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        const safeName = file.originalname.replace(/\s+/g, "_");
        cb(null, Date.now() + "-" + safeName);
    }
});

// Allowed extensions for uploads
const allowedExts = new Set([
    ".ppt", ".pptx", ".pptm", ".potx", ".pot", ".odp",
    ".doc", ".docx", ".docm", ".rtf",
    ".pdf",
    ".xls", ".xlsx", ".xlsm", ".csv",
    ".md", ".markdown",
    ".json"
]);

function fileFilter(req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowedExts.has(ext)) {
        cb(null, true);
    } else {
        cb(new Error("Invalid file type: " + ext), false);
    }
}

const upload = multer({ storage, fileFilter });

// ========================
//  ROUTES
// ========================

// Health check
app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
});

// Get all modules
app.get("/api/modules", async (req, res) => {
    try {
        const modules = await getModules();
        res.json({ modules });
    } catch (err) {
        console.error("Error in GET /api/modules:", err);
        res.status(500).json({ error: "Failed to load modules" });
    }
});

// Save a module
app.post("/api/modules", upload.single("file"), async (req, res) => {
    try {
        const { title, folderId } = req.body;
        const file = req.file;

        if (!title || !file) {
            return res.status(400).json({ error: "Title and file are required" });
        }

        const module = {
            id: "mod_" + Date.now(),
            title: title.trim(),
            folder_id: folderId || "root",
            original_filename: file.originalname,
            stored_filename: file.filename,
            stored_path: `/data/uploads/${file.filename}`,
            uploaded_at: new Date().toISOString()
        };

        const saved = await addModule(module);
        res.status(201).json({ module: saved });
    } catch (err) {
        console.error("Error in POST /api/modules:", err);
        res.status(500).json({ error: "Failed to save module" });
    }
});

// Update/rename a module
app.patch("/api/modules/:moduleId", async (req, res) => {
    try {
        const { moduleId } = req.params;
        const { title } = req.body;
        
        if (!title) {
            return res.status(400).json({ error: "Title is required" });
        }
        
        const updated = await updateModule(moduleId, { title: title.trim() });
        res.json({ module: updated });
    } catch (err) {
        console.error("Error in PATCH /api/modules/:moduleId:", err);
        res.status(500).json({ error: err.message || "Failed to update module" });
    }
});

// Delete a module
app.delete("/api/modules/:moduleId", async (req, res) => {
    try {
        const { moduleId } = req.params;
        const deletedModule = await deleteModule(moduleId);
        
        // Delete the uploaded file
        if (deletedModule.stored_filename) {
            const filePath = path.join(__dirname, "..", "data", "uploads", deletedModule.stored_filename);
            await fs.unlink(filePath).catch(err => {
                console.warn("Could not delete file:", filePath, err.message);
            });
        }
        
        // Delete all submissions related to this module
        const deletedSubmissions = await deleteSubmissionsByModule(moduleId);
        console.log(`Deleted ${deletedSubmissions} submissions for module ${moduleId}`);
        
        // Delete all bad grades related to this module
        const badGradesDeleted = await deleteBadGradesForModule(moduleId);
        console.log(`Deleted bad grades for module ${moduleId}`);
        
        res.json({ success: true, module: deletedModule, deletedSubmissions, badGradesDeleted });
    } catch (err) {
        console.error("Error in DELETE /api/modules:", err);
        res.status(500).json({ error: "Failed to delete module" });
    }
});

// ========================
//  FOLDER ROUTES
// ========================

// Get folder tree
app.get("/api/folders/tree", async (req, res) => {
    try {
        const tree = await getFolderTree();
        res.json({ tree });
    } catch (err) {
        console.error("Error in GET /api/folders/tree:", err);
        res.status(500).json({ error: "Failed to load folder tree" });
    }
});

// Get all folders
app.get("/api/folders", async (req, res) => {
    try {
        const folders = await getFolders();
        res.json({ folders });
    } catch (err) {
        console.error("Error in GET /api/folders:", err);
        res.status(500).json({ error: "Failed to load folders" });
    }
});

// Get folder by ID
app.get("/api/folders/:folderId", async (req, res) => {
    try {
        const { folderId } = req.params;
        const folder = await getFolder(folderId);
        
        if (!folder) {
            return res.status(404).json({ error: "Folder not found" });
        }
        
        res.json({ folder });
    } catch (err) {
        console.error("Error in GET /api/folders/:folderId:", err);
        res.status(500).json({ error: "Failed to load folder" });
    }
});

// Get folder path (breadcrumb)
app.get("/api/folders/:folderId/path", async (req, res) => {
    try {
        const { folderId } = req.params;
        const path = await getFolderPath(folderId);
        res.json({ path });
    } catch (err) {
        console.error("Error in GET /api/folders/:folderId/path:", err);
        res.status(500).json({ error: "Failed to load folder path" });
    }
});

// Get modules in folder
app.get("/api/folders/:folderId/modules", async (req, res) => {
    try {
        const { folderId } = req.params;
        const modules = await getModulesByFolder(folderId);
        res.json({ modules });
    } catch (err) {
        console.error("Error in GET /api/folders/:folderId/modules:", err);
        res.status(500).json({ error: "Failed to load modules" });
    }
});

// Create folder
app.post("/api/folders", async (req, res) => {
    try {
        const { name, parentId } = req.body;
        
        if (!name) {
            return res.status(400).json({ error: "Folder name is required" });
        }
        
        const folder = {
            id: "folder_" + Date.now(),
            name: name.trim(),
            parent_id: parentId || "root",
            created_at: new Date().toISOString()
        };
        
        const saved = await addFolder(folder);
        res.status(201).json({ folder: saved });
    } catch (err) {
        console.error("Error in POST /api/folders:", err);
        res.status(500).json({ error: "Failed to create folder" });
    }
});

// Update folder (rename or move)
app.patch("/api/folders/:folderId", async (req, res) => {
    try {
        const { folderId } = req.params;
        const { name, parent_id } = req.body;
        
        const updates = {};
        if (name !== undefined) updates.name = name.trim();
        if (parent_id !== undefined) updates.parent_id = parent_id;
        
        if (Object.keys(updates).length === 0) {
            return res.status(400).json({ error: "Name or parent_id is required" });
        }
        
        const updated = await updateFolder(folderId, updates);
        res.json({ folder: updated });
    } catch (err) {
        console.error("Error in PATCH /api/folders/:folderId:", err);
        res.status(500).json({ error: err.message || "Failed to update folder" });
    }
});

// Delete folder
app.delete("/api/folders/:folderId", async (req, res) => {
    try {
        const { folderId } = req.params;
        
        // Check if folder has modules
        const modules = await getModulesByFolder(folderId);
        if (modules.length > 0) {
            return res.status(400).json({ 
                error: "Cannot delete folder with files. Delete or move files first." 
            });
        }
        
        const deletedFolder = await deleteFolder(folderId);
        res.json({ success: true, folder: deletedFolder });
    } catch (err) {
        console.error("Error in DELETE /api/folders/:folderId:", err);
        res.status(500).json({ error: err.message || "Failed to delete folder" });
    }
});

// Move module to folder
app.patch("/api/modules/:moduleId/move", async (req, res) => {
    try {
        const { moduleId } = req.params;
        const { folderId } = req.body;
        
        if (!folderId) {
            return res.status(400).json({ error: "Folder ID is required" });
        }
        
        const updated = await updateModule(moduleId, { folder_id: folderId });
        res.json({ module: updated });
    } catch (err) {
        console.error("Error in PATCH /api/modules/:moduleId/move:", err);
        res.status(500).json({ error: "Failed to move module" });
    }
});

// Copy module
app.post("/api/modules/:moduleId/copy", async (req, res) => {
    try {
        const { moduleId } = req.params;
        const { folderId } = req.body;
        
        // Get original module
        const modules = await getModules();
        const original = modules.find(m => m.id === moduleId);
        
        if (!original) {
            return res.status(404).json({ error: "Module not found" });
        }
        
        // Create copy with new ID and updated folder
        const copy = {
            id: "mod_" + Date.now(),
            title: original.title + " (Copy)",
            folder_id: folderId || original.folder_id,
            original_filename: original.original_filename,
            stored_filename: original.stored_filename,
            stored_path: original.stored_path,
            uploaded_at: new Date().toISOString()
        };
        
        const saved = await addModule(copy);
        res.status(201).json({ module: saved });
    } catch (err) {
        console.error("Error in POST /api/modules/:moduleId/copy:", err);
        res.status(500).json({ error: "Failed to copy module" });
    }
});

// Copy folder
app.post("/api/folders/:folderId/copy", async (req, res) => {
    try {
        const { folderId } = req.params;
        const { parentId } = req.body;
        
        // Get original folder
        const original = await getFolder(folderId);
        
        if (!original) {
            return res.status(404).json({ error: "Folder not found" });
        }
        
        // Create copy with new ID
        const copy = {
            id: "folder_" + Date.now(),
            name: original.name + " (Copy)",
            parent_id: parentId || original.parent_id,
            created_at: new Date().toISOString()
        };
        
        const saved = await addFolder(copy);
        res.status(201).json({ folder: saved });
    } catch (err) {
        console.error("Error in POST /api/folders/:folderId/copy:", err);
        res.status(500).json({ error: "Failed to copy folder" });
    }
});

// Generate questions from a module
app.post("/api/questions/generate", async (req, res) => {
    try {
        const { moduleId, questionType, difficulty, count } = req.body;

        if (!moduleId) {
            return res.status(400).json({ error: "Module ID is required" });
        }

        // Get the module to find the file path
        const modules = await getModules();
        const module = modules.find(m => m.id === moduleId);

        if (!module) {
            return res.status(404).json({ error: "Module not found" });
        }

        // Build the full file path - use __dirname to go up to project root
        const filePath = path.join(__dirname, "..", "data", "uploads", module.stored_filename);

        // Generate questions using OpenAI
        const questions = await processModuleAndGenerateQuestions(filePath, {
            questionType: questionType || "open",
            difficulty: difficulty || "mixed",
            count: parseInt(count) || 5
        });

        res.json({ 
            questions,
            module: {
                id: module.id,
                title: module.title
            }
        });

    } catch (err) {
        console.error("Error in POST /api/questions/generate:", err);
        res.status(500).json({ 
            error: "Failed to generate questions",
            details: err.message 
        });
    }
});

// === POST /api/questions/save - Save questions to JSON file ===
app.post("/api/questions/save", async (req, res) => {
    try {
        const { questions, moduleId, moduleTitle, questionType, difficulty } = req.body;

        if (!questions || !Array.isArray(questions)) {
            return res.status(400).json({ error: "Questions array is required" });
        }

        const filename = await saveGeneratedQuestions(questions, {
            moduleId,
            moduleTitle,
            questionType,
            difficulty
        });

        res.json({ 
            success: true,
            saved_to: filename,
            count: questions.length
        });

    } catch (err) {
        console.error("Error in POST /api/questions/save:", err);
        res.status(500).json({ 
            error: "Failed to save questions",
            details: err.message 
        });
    }
});

// === GET /api/questions/saved - Get list of all saved question files ===
app.get("/api/questions/saved", async (req, res) => {
    try {
        const files = await getSavedQuestionFiles();
        
        // Load metadata for each file
        const fileList = await Promise.all(files.map(async (filename) => {
            const data = await loadQuestions(filename);
            return {
                filename,
                generated_at: data.generated_at,
                module_title: data.module_title,
                question_type: data.question_type,
                difficulty: data.difficulty,
                count: data.count
            };
        }));

        res.json({ files: fileList });
    } catch (err) {
        console.error("Error in GET /api/questions/saved:", err);
        res.status(500).json({ 
            error: "Failed to load saved questions",
            details: err.message
        });
    }
});

// === GET /api/questions/saved/:filename - Get questions from a specific file ===
app.get("/api/questions/saved/:filename", async (req, res) => {
    try {
        const { filename } = req.params;
        const data = await loadQuestions(filename);
        res.json(data);
    } catch (err) {
        console.error("Error in GET /api/questions/saved/:filename:", err);
        res.status(500).json({ 
            error: "Failed to load questions",
            details: err.message
        });
    }
});

// === POST /api/submissions/grade - Grade open questions WITHOUT saving ===
app.post("/api/submissions/grade", async (req, res) => {
    try {
        const { questions, answers, moduleIds } = req.body;

        if (!questions || !answers) {
            return res.status(400).json({ error: "Questions and answers are required" });
        }

        const results = [];
        let mcqCorrect = 0;
        let mcqTotal = 0;
        let openScores = [];

        // Grade each question
        for (let i = 0; i < questions.length; i++) {
            const question = questions[i];
            const answer = answers[i];

            if (question.question_type === "mcq") {
                mcqTotal++;
                const isCorrect = answer.userAnswer === question.correct_answer;
                if (isCorrect) mcqCorrect++;

                results.push({
                    questionNumber: i + 1,
                    questionText: question.question,
                    type: "mcq",
                    userAnswer: answer.userAnswer,
                    correctAnswer: question.correct_answer,
                    // Include full MCQ options and resolved texts for better feedback
                    options: question.options || [],
                    userAnswerText: (() => {
                        if (!question.options || !answer.userAnswer) return null;
                        const idx = ['A','B','C','D','E','F'].indexOf(String(answer.userAnswer).toUpperCase());
                        return idx >= 0 && idx < question.options.length ? question.options[idx] : null;
                    })(),
                    correctAnswerText: (() => {
                        if (!question.options || !question.correct_answer) return null;
                        const idx = ['A','B','C','D','E','F'].indexOf(String(question.correct_answer).toUpperCase());
                        return idx >= 0 && idx < question.options.length ? question.options[idx] : null;
                    })(),
                    isCorrect
                });
            } else if (question.question_type === "open") {
                // Grade open question with AI
                const bloomOrCognitive = question.bloom_level ? Number(question.bloom_level) : (question.cognitive_level === 'low' ? 'low' : null);
                const grading = await gradeOpenQuestion(
                    question.question,
                    answer.userAnswer || "",
                    question.topic,
                    bloomOrCognitive
                );

                openScores.push(grading.score);

                results.push({
                    questionNumber: i + 1,
                    questionText: question.question,
                    type: "open",
                    userAnswer: answer.userAnswer,
                    score: grading.score,
                    feedback: grading.feedback,
                    key_points_covered: grading.key_points_covered,
                    key_points_missed: grading.key_points_missed
                });
            } else if (question.question_type === "essay") {
                // Grade essay question with AI
                const grading = await gradeEssayQuestion(
                    question.question,
                    answer.userAnswer || "",
                    question.topic,
                    question.word_count
                );

                openScores.push(grading.score);

                results.push({
                    questionNumber: i + 1,
                    questionText: question.question,
                    type: "essay",
                    userAnswer: answer.userAnswer,
                    score: grading.score,
                    feedback: grading.feedback,
                    strengths: grading.strengths,
                    areas_for_improvement: grading.areas_for_improvement,
                    content_coverage: grading.content_coverage,
                    writing_quality: grading.writing_quality
                });
            }
        }

        // Calculate scores
        const mcqScore = mcqTotal > 0 ? Math.round((mcqCorrect / mcqTotal) * 100) : null;
        const openAvgScore = openScores.length > 0 
            ? Math.round(openScores.reduce((a, b) => a + b, 0) / openScores.length) 
            : null;

        // Calculate overall score (weighted average of MCQ and Open)
        let overallScore = null;
        if (mcqScore !== null && openAvgScore !== null) {
            overallScore = Math.round((mcqScore + openAvgScore) / 2);
        } else if (mcqScore !== null) {
            overallScore = mcqScore;
        } else if (openAvgScore !== null) {
            overallScore = openAvgScore;
        }

        // Return results WITHOUT saving
        res.json({
            results,
            summary: {
                total_questions: questions.length,
                mcq_count: mcqTotal,
                open_count: openScores.length,
                essay_count: questions.filter(q => q.question_type === "essay").length,
                mcq_score: mcqScore,
                open_avg_score: openAvgScore,
                overall_score: overallScore
            }
        });

    } catch (err) {
        console.error("Error in POST /api/submissions/grade:", err);
        res.status(500).json({ 
            error: "Failed to grade submission",
            details: err.message
        });
    }
});

// === POST /api/submissions/save - Save a graded submission ===
app.post("/api/submissions/save", async (req, res) => {
    try {
        const { results, summary, moduleIds, questions } = req.body;

        if (!results || !summary) {
            return res.status(400).json({ error: "Results and summary are required" });
        }

        // Extract bad questions
        // For MCQ: capture if wrong (isCorrect = false)
        // For Open/Essay: capture if score < 70
        const badQuestions = [];
        for (const result of results) {
            let isBad = false;
            
            if (result.type === "mcq") {
                // MCQ: capture any wrong answer
                isBad = result.isCorrect === false;
            } else {
                // Open/Essay: capture if score below 70%
                isBad = result.score !== undefined && result.score < 70;
            }
            
            if (isBad) {
                // Find the original question to include more details
                const originalQuestion = questions.find(q => q.question === result.questionText);
                badQuestions.push({
                    question: result.questionText,
                    type: result.type,
                    user_answer: result.userAnswer,
                    correct_answer: result.correct_answer || result.correctAnswer,
                    score: result.score,
                    feedback: result.feedback || "",
                    key_points_covered: result.key_points_covered || [],
                    key_points_missed: result.key_points_missed || [],
                    topic: originalQuestion?.topic || "unknown",
                    cognitive_level: originalQuestion?.cognitive_level || "unknown",
                    bloom_level: originalQuestion?.bloom_level || null,
                    question_type: originalQuestion?.question_type || result.type
                });
            }
        }

        // Save submission
        const submission = {
            module_ids: moduleIds || [],
            total_questions: summary.total_questions,
            mcq_count: summary.mcq_count,
            open_count: summary.open_count,
            essay_count: summary.essay_count,
            mcq_score: summary.mcq_score,
            open_avg_score: summary.open_avg_score,
            overall_score: summary.overall_score,
            results: results,
            questions: questions || [], // Include question metadata for analytics
            bad_questions_count: badQuestions.length
        };

        const filename = await saveSubmission(submission);

        // Save bad questions if any exist
        let badGradesFile = null;
        if (badQuestions.length > 0 && moduleIds && moduleIds.length > 0) {
            // Use the first module ID for bad grades grouping
            const primaryModuleId = moduleIds[0];
            badGradesFile = await saveBadQuestions(badQuestions, primaryModuleId);
        }

        res.json({
            success: true,
            saved_to: filename,
            bad_questions_saved: badQuestions.length,
            bad_grades_file: badGradesFile
        });

    } catch (err) {
        console.error("Error in POST /api/submissions/save:", err);
        res.status(500).json({ 
            error: "Failed to save submission",
            details: err.message
        });
    }
});

// === GET /api/submissions - Get all submissions ===
app.get("/api/submissions", async (req, res) => {
    try {
        const submissions = await getAllSubmissions();
        res.json({ submissions });
    } catch (err) {
        console.error("Error in GET /api/submissions:", err);
        res.status(500).json({ 
            error: "Failed to load submissions",
            details: err.message
        });
    }
});

// === GET /api/submissions/:filename - Get a specific submission ===
app.get("/api/submissions/:filename", async (req, res) => {
    try {
        const { filename } = req.params;
        const submission = await loadSubmission(filename);
        res.json(submission);
    } catch (err) {
        console.error("Error in GET /api/submissions/:filename:", err);
        res.status(500).json({ 
            error: "Failed to load submission",
            details: err.message
        });
    }
});

// === POST /api/submissions/migrate-mcq-to-bad-grades - Migrate past wrong MCQs to bad grades ===
app.post("/api/submissions/migrate-mcq-to-bad-grades", async (req, res) => {
    try {
        console.log("[MIGRATE] Starting MCQ migration to bad grades...");
        
        const allSubmissions = await getAllSubmissions();
        let totalWrongMCQs = 0;
        let migratedCount = 0;
        
        for (const subFile of allSubmissions) {
            try {
                const submission = await loadSubmission(subFile.filename);
                const moduleId = submission.module_ids?.[0];
                
                if (!moduleId) {
                    console.log(`[MIGRATE] Skipping submission ${subFile.filename} - no module ID`);
                    continue;
                }
                
                // Find wrong MCQ answers
                const wrongMCQs = [];
                if (submission.results) {
                    for (const result of submission.results) {
                        if (result.type === "mcq" && (result.score === 0 || result.correct === false)) {
                            const originalQuestion = submission.questions?.find(q => q.question === result.questionText);
                            wrongMCQs.push({
                                question: result.questionText,
                                type: "mcq",
                                user_answer: result.userAnswer,
                                correct_answer: result.correct_answer || result.correctAnswer,
                                score: result.score || 0,
                                feedback: result.feedback || "Wrong answer. Review the correct option.",
                                key_points_covered: result.key_points_covered || [],
                                key_points_missed: result.key_points_missed || [],
                                topic: originalQuestion?.topic || "unknown",
                                cognitive_level: originalQuestion?.cognitive_level || "unknown",
                                bloom_level: originalQuestion?.bloom_level || null,
                                question_type: "mcq"
                            });
                        }
                    }
                }
                
                if (wrongMCQs.length > 0) {
                    totalWrongMCQs += wrongMCQs.length;
                    
                    // Save these bad questions
                    await saveBadQuestions(wrongMCQs, moduleId);
                    migratedCount++;
                    console.log(`[MIGRATE] Migrated ${wrongMCQs.length} wrong MCQs from ${subFile.filename}`);
                }
            } catch (err) {
                console.error(`[MIGRATE] Error processing ${subFile.filename}:`, err.message);
            }
        }
        
        console.log(`[MIGRATE] Complete! Migrated ${totalWrongMCQs} wrong MCQs from ${migratedCount} submissions`);
        
        res.json({
            success: true,
            message: `Migration complete! Found and added ${totalWrongMCQs} wrong MCQ answers from ${migratedCount} previous submissions to bad grades.`
        });
        
    } catch (err) {
        console.error("Error in migration:", err);
        res.status(500).json({
            error: "Migration failed",
            details: err.message
        });
    }
});

// ========================
//  BAD GRADES ENDPOINTS
// ========================

// === GET /api/bad-grades - Get all bad questions across all modules ===
app.get("/api/bad-grades", async (req, res) => {
    try {
        const allBadQuestions = await getAllBadQuestions();
        res.json({ bad_questions: allBadQuestions });
    } catch (err) {
        console.error("Error in GET /api/bad-grades:", err);
        res.status(500).json({ 
            error: "Failed to load bad questions",
            details: err.message
        });
    }
});

// === GET /api/bad-grades/:moduleId - Get bad questions for a specific module ===
app.get("/api/bad-grades/:moduleId", async (req, res) => {
    try {
        const { moduleId } = req.params;
        const badGrades = await getBadQuestionsForModule(moduleId);

        if (!badGrades) {
            return res.json({
                module_id: moduleId,
                total_count: 0,
                questions: []
            });
        }

        res.json(badGrades);
    } catch (err) {
        console.error("Error in GET /api/bad-grades/:moduleId:", err);
        res.status(500).json({ 
            error: "Failed to load bad questions for module",
            details: err.message
        });
    }
});

// === POST /api/bad-grades/:moduleId/regenerate - Regenerate a bad question ===
app.post("/api/bad-grades/:moduleId/regenerate", async (req, res) => {
    try {
        const { moduleId } = req.params;
        const { questionIndex } = req.body;

        console.log("[REGENERATE] Starting regeneration for:", { moduleId, questionIndex });

        if (questionIndex === undefined) {
            console.error("[REGENERATE] Missing questionIndex in request body");
            return res.status(400).json({ 
                error: "questionIndex is required" 
            });
        }

        // Get the bad question details
        console.log("[REGENERATE] Getting bad question...");
        const badQuestion = await getBadQuestion(moduleId, questionIndex);
        console.log("[REGENERATE] Bad question found:", { 
            type: badQuestion.question_type,
            cognitive: badQuestion.cognitive_level,
            attempts: badQuestion.regeneration_attempts 
        });

        // Get the module to extract fresh content
        console.log("[REGENERATE] Getting module...");
        const modules = await getModules();
        const module = modules.find(m => m.id === moduleId);
        
        if (!module) {
            console.error("[REGENERATE] Module not found:", moduleId);
            return res.status(404).json({ error: "Module not found" });
        }
        console.log("[REGENERATE] Module found:", { 
            title: module.title, 
            path: module.stored_path 
        });

        // Build the absolute path
        const absolutePath = path.join(__dirname, "..", module.stored_path);
        console.log("[REGENERATE] Checking file:", absolutePath);
        const fileExists = fsSync.existsSync(absolutePath);
        console.log("[REGENERATE] File exists:", fileExists);

        if (!fileExists) {
            console.error("[REGENERATE] PowerPoint file not found at:", absolutePath);
            return res.status(404).json({ 
                error: "Module PowerPoint file not found",
                details: absolutePath 
            });
        }

        // Generate a new replacement question
        console.log("[REGENERATE] Calling processModuleAndGenerateQuestions with options:", {
            questionType: badQuestion.question_type,
            difficulty: badQuestion.cognitive_level === "high" ? "high" : "low",
            count: 1
        });

        const newQuestions = await processModuleAndGenerateQuestions(
            absolutePath,
            {
                questionType: badQuestion.question_type,
                difficulty: badQuestion.cognitive_level === "high" ? "high" : "low",
                count: 1
            }
        );

        console.log("[REGENERATE] OpenAI returned:", { 
            count: newQuestions?.length || 0,
            firstQuestion: newQuestions?.[0]?.question?.substring(0, 100) 
        });

        if (!newQuestions || newQuestions.length === 0) {
            console.error("[REGENERATE] No questions generated or empty array");
            return res.status(500).json({ error: "Failed to generate replacement question" });
        }

        // Increment regeneration attempts
        console.log("[REGENERATE] Incrementing regeneration attempts...");
        await incrementRegenerationAttempts(moduleId, questionIndex);

        const responseData = {
            success: true,
            new_question: newQuestions[0],
            original_bad_question: badQuestion,
            regeneration_attempts: (badQuestion.regeneration_attempts || 0) + 1
        };

        console.log("[REGENERATE] Sending success response with new question");
        res.json(responseData);

    } catch (err) {
        console.error("[REGENERATE] Error occurred:", {
            name: err.name,
            message: err.message,
            stack: err.stack
        });
        res.status(500).json({ 
            error: "Failed to regenerate question",
            details: err.message
        });
    }
});

// === DELETE /api/bad-grades/:moduleId/:questionIndex - Remove a bad question (mark as good) ===
app.delete("/api/bad-grades/:moduleId/:questionIndex", async (req, res) => {
    try {
        const { moduleId, questionIndex } = req.params;
        const success = await removeBadQuestion(moduleId, parseInt(questionIndex));

        if (!success) {
            return res.status(404).json({ error: "Bad question not found" });
        }

        res.json({
            success: true,
            message: "Question removed from bad grades"
        });

    } catch (err) {
        console.error("Error in DELETE /api/bad-grades/:moduleId/:questionIndex:", err);
        res.status(500).json({ 
            error: "Failed to remove bad question",
            details: err.message
        });
    }
});

// === DELETE /api/bad-grades/:moduleId - Delete all bad grades for a module ===
app.delete("/api/bad-grades/:moduleId", async (req, res) => {
    try {
        const { moduleId } = req.params;
        const success = await deleteBadGradesForModule(moduleId);

        res.json({
            success: true,
            deleted: success,
            message: success ? "Bad grades deleted" : "No bad grades found for module"
        });

    } catch (err) {
        console.error("Error in DELETE /api/bad-grades/:moduleId:", err);
        res.status(500).json({ 
            error: "Failed to delete bad grades",
            details: err.message
        });
    }
});

// ========================
//  ANALYTICS ENDPOINTS
// ========================

// === GET /api/analytics - Get analytics for all modules ===
// Supports optional ?folderId query param to filter by folder
app.get("/api/analytics", async (req, res) => {
    try {
        const { folderId } = req.query;
        let analytics = await getAllModulesAnalytics();
        
        // If folder filter is specified, filter analytics to only include modules in that folder
        if (folderId && folderId !== "all") {
            const modules = await getModules();
            const moduleIdsInFolder = modules
                .filter(m => m.folder_id === folderId)
                .map(m => m.id);
            
            analytics = analytics.filter(a => moduleIdsInFolder.includes(a.module_id));
        }
        
        res.json({ analytics });
    } catch (err) {
        console.error("Error in GET /api/analytics:", err);
        res.status(500).json({ 
            error: "Failed to load analytics",
            details: err.message
        });
    }
});

// === GET /api/analytics/:moduleId - Get analytics for a specific module ===
app.get("/api/analytics/:moduleId", async (req, res) => {
    try {
        const { moduleId } = req.params;
        const analytics = await getModuleAnalytics(moduleId);
        res.json({ analytics });
    } catch (err) {
        console.error("Error in GET /api/analytics/:moduleId:", err);
        res.status(500).json({ 
            error: "Failed to load module analytics",
            details: err.message
        });
    }
});

// ========================
//  TERMS ENDPOINTS
// ========================

// === POST /api/terms/generate-definition - Generate explanation and example for a term using AI ===
app.post("/api/terms/generate-definition", async (req, res) => {
    try {
        const { term } = req.body;
        
        if (!term || term.trim().length === 0) {
            return res.status(400).json({ error: "Term is required" });
        }
        
        console.log("Generating definition for term:", term);
        const definition = await generateTermDefinition(term);
        
        res.json({
            success: true,
            term: definition.term,
            explanation: definition.explanation,
            example: definition.example
        });
    } catch (err) {
        console.error("Error in POST /api/terms/generate-definition:", err);
        res.status(500).json({ 
            error: "Failed to generate term definition",
            details: err.message
        });
    }
});

// === POST /api/terms - Save a new term ===
app.post("/api/terms", async (req, res) => {
    try {
        const { term, context, question_id, module_id } = req.body;
        
        if (!term || !term.trim()) {
            return res.status(400).json({ error: "Term is required" });
        }
        
        const result = await addTerm({
            term: term.trim(),
            context: context || "",
            question_id,
            module_id
        });
        
        if (result.exists) {
            return res.status(200).json({ 
                message: "Term already exists",
                exists: true
            });
        }
        
        res.status(201).json({ 
            term: result.term,
            exists: false
        });
    } catch (err) {
        console.error("Error in POST /api/terms:", err);
        res.status(500).json({ 
            error: "Failed to save term",
            details: err.message
        });
    }
});

// === GET /api/terms - Get all saved terms ===
app.get("/api/terms", async (req, res) => {
    try {
        const terms = await getTerms();
        res.json({ terms });
    } catch (err) {
        console.error("Error in GET /api/terms:", err);
        res.status(500).json({ 
            error: "Failed to load terms",
            details: err.message
        });
    }
});

// === DELETE /api/terms/:termId - Delete a term ===
app.delete("/api/terms/:termId", async (req, res) => {
    try {
        const { termId } = req.params;
        await deleteTerm(termId);
        res.json({ success: true });
    } catch (err) {
        console.error("Error in DELETE /api/terms:", err);
        res.status(500).json({ 
            error: "Failed to delete term",
            details: err.message
        });
    }
});

// === GET /api/terms/folder/:folderId - Get terms for a folder ===
app.get("/api/terms/folder/:folderId", async (req, res) => {
    try {
        const { folderId } = req.params;
        const terms = await getTermsByFolder(folderId);
        res.json({ terms });
    } catch (err) {
        console.error("Error in GET /api/terms/folder:", err);
        res.status(500).json({ 
            error: "Failed to load terms",
            details: err.message
        });
    }
});

// === POST /api/terms/folder/:folderId - Add a term to a folder ===
app.post("/api/terms/folder/:folderId", async (req, res) => {
    try {
        const { folderId } = req.params;
        const { term, explanation, example } = req.body;
        
        if (!term) {
            return res.status(400).json({ error: "Term is required" });
        }
        
        const result = await addTerm({
            term,
            explanation: explanation || "",
            example: example || "",
            module_id: folderId
        });
        
        if (result.exists) {
            return res.status(400).json({ error: "Term already exists in this folder" });
        }
        
        res.json({ success: true, term: result.term });
    } catch (err) {
        console.error("Error in POST /api/terms/folder:", err);
        res.status(500).json({ 
            error: "Failed to add term",
            details: err.message
        });
    }
});

// === PUT /api/terms/:termId - Update a term ===
app.put("/api/terms/:termId", async (req, res) => {
    try {
        const { termId } = req.params;
        const { term, explanation, example } = req.body;
        
        const updated = await updateTerm(termId, {
            term,
            explanation,
            example
        });
        
        res.json({ success: true, term: updated });
    } catch (err) {
        console.error("Error in PUT /api/terms:", err);
        res.status(500).json({ 
            error: "Failed to update term",
            details: err.message
        });
    }
});


//  START SERVER
app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://localhost:${PORT}`);
});
