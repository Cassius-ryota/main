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
