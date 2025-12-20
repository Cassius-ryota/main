import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dataDir = path.join(__dirname, "..", "data", "generated_questions");

/**
 * Ensure the generated_questions directory exists
 */
async function ensureDataDir() {
    try {
        await fs.access(dataDir);
    } catch {
        await fs.mkdir(dataDir, { recursive: true });
    }
}

/**
 * Save generated questions to a module-specific JSON file
 * If the file exists, append new questions. Otherwise, create new file.
 * @param {Array} questions - Array of generated questions
 * @param {Object} metadata - Additional metadata (moduleId, moduleTitle, questionType, etc.)
 * @returns {Promise<string>} - Filename of the saved file
 */
export async function saveGeneratedQuestions(questions, metadata = {}) {
    await ensureDataDir();

    if (!metadata.moduleId) {
        throw new Error("moduleId is required to save questions");
    }

    // Use module ID for filename instead of timestamp
    const filename = `questions_${metadata.moduleId}.json`;
    const filePath = path.join(dataDir, filename);

    let existingData = null;
    
    // Try to load existing questions for this module
    try {
        const content = await fs.readFile(filePath, "utf-8");
        existingData = JSON.parse(content);
    } catch (err) {
        // File doesn't exist yet, that's fine
    }

    const timestamp = new Date().toISOString();

    if (existingData) {
        // Append new questions to existing ones
        existingData.questions = existingData.questions.concat(questions);
        existingData.last_updated = timestamp;
        existingData.total_count = existingData.questions.length;
        
        await fs.writeFile(filePath, JSON.stringify(existingData, null, 2), "utf-8");
        console.log(`Appended ${questions.length} questions to: ${filename} (Total: ${existingData.total_count})`);
    } else {
        // Create new file
        const data = {
            created_at: timestamp,
            last_updated: timestamp,
            module_id: metadata.moduleId,
            module_title: metadata.moduleTitle || null,
            total_count: questions.length,
            questions: questions
        };

        await fs.writeFile(filePath, JSON.stringify(data, null, 2), "utf-8");
        console.log(`Created new question file: ${filename} with ${questions.length} questions`);
    }
    
    return filename;
}

/**
 * Get all saved question files
 * @returns {Promise<Array>} - List of filenames
 */
export async function getSavedQuestionFiles() {
    await ensureDataDir();
    const files = await fs.readdir(dataDir);
    return files.filter(f => f.endsWith('.json')).sort().reverse(); // newest first
}

/**
 * Load questions from a specific file
 * @param {string} filename - Name of the file to load
 * @returns {Promise<Object>} - Parsed question data
 */
export async function loadQuestions(filename) {
    const filePath = path.join(dataDir, filename);
    const content = await fs.readFile(filePath, "utf-8");
    return JSON.parse(content);
}
