import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dataDir = path.join(__dirname, "..", "data", "submissions");

/**
 * Ensure the submissions directory exists
 */
async function ensureDataDir() {
    try {
        await fs.access(dataDir);
    } catch {
        await fs.mkdir(dataDir, { recursive: true });
    }
}

/**
 * Save an exam submission
 * @param {Object} submission - Submission data including questions, answers, and grades
 * @returns {Promise<string>} - Filename of the saved submission
 */
export async function saveSubmission(submission) {
    await ensureDataDir();

    const timestamp = new Date().toISOString();
    const dateStr = new Date().toISOString().split('T')[0]; // YYYY-MM-DD
    const timeStr = new Date().toISOString().split('T')[1].replace(/:/g, '-').split('.')[0]; // HH-MM-SS
    const filename = `submission_${dateStr}_${timeStr}.json`;
    const filePath = path.join(dataDir, filename);

    const data = {
        submitted_at: timestamp,
        ...submission
    };

    await fs.writeFile(filePath, JSON.stringify(data, null, 2), "utf-8");
    console.log(`Submission saved to: ${filename}`);
    
    return filename;
}

/**
 * Get all saved submissions
 * @returns {Promise<Array>} - List of submission files with metadata
 */
export async function getAllSubmissions() {
    await ensureDataDir();
    const files = await fs.readdir(dataDir);
    const jsonFiles = files.filter(f => f.endsWith('.json')).sort().reverse(); // newest first
    
    const submissions = [];
    for (const filename of jsonFiles) {
        try {
            const filePath = path.join(dataDir, filename);
            const content = await fs.readFile(filePath, "utf-8");
            const data = JSON.parse(content);
            
            submissions.push({
                filename,
                submitted_at: data.submitted_at,
                module_ids: data.module_ids,
                total_questions: data.total_questions,
                mcq_score: data.mcq_score,
                open_avg_score: data.open_avg_score,
                overall_score: data.overall_score
            });
        } catch (err) {
            console.error(`Error reading submission ${filename}:`, err);
        }
    }
    
    return submissions;
}

/**
 * Load a specific submission
 * @param {string} filename - Name of the file to load
 * @returns {Promise<Object>} - Parsed submission data
 */
export async function loadSubmission(filename) {
    const filePath = path.join(dataDir, filename);
    const content = await fs.readFile(filePath, "utf-8");
    return JSON.parse(content);
}

/**
 * Get analytics for a specific module
 * @param {string} moduleId - Module ID to get analytics for
 * @returns {Promise<Object>} - Analytics data with scores by question type and cognitive level
 */
export async function getModuleAnalytics(moduleId) {
    await ensureDataDir();
    const files = await fs.readdir(dataDir);
    const jsonFiles = files.filter(f => f.endsWith('.json')).sort().reverse(); // newest first
    
    // Collect questions from submissions for this module
    const mcqHighQuestions = [];
    const mcqLowQuestions = [];
    const openHighQuestions = [];
    const openLowQuestions = [];
    
    for (const filename of jsonFiles) {
        try {
            const filePath = path.join(dataDir, filename);
            const content = await fs.readFile(filePath, "utf-8");
            const submission = JSON.parse(content);
            
            // Check if this submission includes the module
            if (!submission.module_ids || !submission.module_ids.includes(moduleId)) {
                continue;
            }
            
            // Process each question in the submission
            if (submission.questions && Array.isArray(submission.questions)) {
                for (const question of submission.questions) {
                    // Only include questions from this specific module
                    if (question.module_id !== moduleId) {
                        continue;
                    }
                    
                    const questionData = {
                        submitted_at: submission.submitted_at,
                        question: question.question,
                        score: question.score || 0,
                        correct: question.correct || false
                    };
                    
                    if (question.question_type === "mcq") {
                        if (question.cognitive_level === "high") {
                            mcqHighQuestions.push(questionData);
                        } else if (question.cognitive_level === "low") {
                            mcqLowQuestions.push(questionData);
                        }
                    } else if (question.question_type === "open") {
                        if (question.cognitive_level === "high") {
                            openHighQuestions.push(questionData);
                        } else if (question.cognitive_level === "low") {
                            openLowQuestions.push(questionData);
                        }
                    }
                }
            }
        } catch (err) {
            console.error(`Error processing submission ${filename}:`, err);
        }
    }
    
    // Calculate analytics based on last N questions
    const calculateScore = (questions, limit) => {
        const recent = questions.slice(0, limit);
        if (recent.length === 0) return { score: 0, count: 0 };
        
        const totalScore = recent.reduce((sum, q) => sum + (q.score || 0), 0);
        return {
            score: Math.round((totalScore / recent.length)),
            count: recent.length
        };
    };
    
    return {
        module_id: moduleId,
        mcq: {
            high: calculateScore(mcqHighQuestions, 40),
            low: calculateScore(mcqLowQuestions, 40)
        },
        open: {
            high: calculateScore(openHighQuestions, 20),
            low: calculateScore(openLowQuestions, 20)
        },
        total_submissions: jsonFiles.filter(f => {
            try {
                const content = require('fs').readFileSync(path.join(dataDir, f), "utf-8");
                const submission = JSON.parse(content);
                return submission.module_ids && submission.module_ids.includes(moduleId);
            } catch {
                return false;
            }
        }).length
    };
}

/**
 * Get analytics for all modules
 * @returns {Promise<Array>} - Array of analytics objects for each module
 */
export async function getAllModulesAnalytics() {
    await ensureDataDir();
    const files = await fs.readdir(dataDir);
    const jsonFiles = files.filter(f => f.endsWith('.json'));
    
    // Collect all unique module IDs from submissions
    const moduleIds = new Set();
    for (const filename of jsonFiles) {
        try {
            const filePath = path.join(dataDir, filename);
            const content = await fs.readFile(filePath, "utf-8");
            const submission = JSON.parse(content);
            
            if (submission.module_ids && Array.isArray(submission.module_ids)) {
                submission.module_ids.forEach(id => moduleIds.add(id));
            }
        } catch (err) {
            console.error(`Error processing submission ${filename}:`, err);
        }
    }
    
    // Get analytics for each module
    const analyticsPromises = Array.from(moduleIds).map(moduleId => 
        getModuleAnalytics(moduleId)
    );
    
    return Promise.all(analyticsPromises);
}

/**
 * Delete all submissions that contain a specific module
 * @param {string} moduleId - Module ID to delete submissions for
 * @returns {Promise<number>} - Number of submissions deleted
 */
export async function deleteSubmissionsByModule(moduleId) {
    await ensureDataDir();
    const files = await fs.readdir(dataDir);
    const jsonFiles = files.filter(f => f.endsWith('.json'));
    
    let deletedCount = 0;
    
    for (const filename of jsonFiles) {
        try {
            const filePath = path.join(dataDir, filename);
            const content = await fs.readFile(filePath, "utf-8");
            const submission = JSON.parse(content);
            
            // Check if this submission contains the module
            if (submission.module_ids && submission.module_ids.includes(moduleId)) {
                await fs.unlink(filePath);
                deletedCount++;
                console.log(`Deleted submission: ${filename} (contained module ${moduleId})`);
            }
        } catch (err) {
            console.error(`Error processing submission ${filename}:`, err);
        }
    }
    
    return deletedCount;
}
