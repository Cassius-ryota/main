import express from "express";
import cors from "cors";
import multer from "multer";
import path from "path";
import fs from "fs/promises";
import { fileURLToPath } from "url";
import { addModule, getModules, deleteModule } from "./modulesRepo.js";
import { processModuleAndGenerateQuestions, gradeOpenQuestion, gradeEssayQuestion } from "./llm.js";
import { saveGeneratedQuestions, getSavedQuestionFiles, loadQuestions } from "./questionsRepo.js";
import { saveSubmission, getAllSubmissions, loadSubmission } from "./submissionsRepo.js";
import { addTerm, getTerms, deleteTerm } from "./termsRepo.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ========================
//  EXPRESS INITIALIZATION
// ========================
const app = express();
const PORT = 4000;

app.use(cors());
app.use(express.json());

// Serve the /data folder statically (including uploads)
app.use("/data", express.static(path.join(process.cwd(), "data")));

// ========================
//  MULTER SETUP
// ========================
const uploadDir = path.join(__dirname, "..", "data", "uploads");

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        const safeName = file.originalname.replace(/\s+/g, "_");
        cb(null, Date.now() + "-" + safeName);
    }
});

const upload = multer({ storage });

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
        const { title } = req.body;
        const file = req.file;

        if (!title || !file) {
            return res.status(400).json({ error: "Title and file are required" });
        }

        const module = {
            id: "mod_" + Date.now(),
            title: title.trim(),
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

// Delete a module
app.delete("/api/modules/:moduleId", async (req, res) => {
    try {
        const { moduleId } = req.params;
        const deletedModule = await deleteModule(moduleId);
        
        // Optionally delete the uploaded file
        if (deletedModule.stored_filename) {
            const filePath = path.join(__dirname, "..", "data", "uploads", deletedModule.stored_filename);
            await fs.unlink(filePath).catch(err => {
                console.warn("Could not delete file:", filePath, err.message);
            });
        }
        
        res.json({ success: true, module: deletedModule });
    } catch (err) {
        console.error("Error in DELETE /api/modules:", err);
        res.status(500).json({ error: "Failed to delete module" });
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
                const grading = await gradeOpenQuestion(
                    question.question,
                    answer.userAnswer || "",
                    question.topic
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
        const { results, summary, moduleIds } = req.body;

        if (!results || !summary) {
            return res.status(400).json({ error: "Results and summary are required" });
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
            results: results
        };

        const filename = await saveSubmission(submission);

        res.json({
            success: true,
            saved_to: filename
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

// ========================
//  TERMS ENDPOINTS
// ========================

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

//  START SERVER
app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://localhost:${PORT}`);
});
