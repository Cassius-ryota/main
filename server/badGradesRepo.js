import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const badGradesDir = path.join(__dirname, "..", "data", "bad_grades");

/**
 * Ensure the bad_grades directory exists
 */
async function ensureDataDir() {
    try {
        await fs.access(badGradesDir);
    } catch {
        await fs.mkdir(badGradesDir, { recursive: true });
    }
}

/**
 * Save a bad question (grade < 70) to the bad grades collection
 * @param {Object} badQuestion - Question object with grade info
 * @param {string} moduleId - Module ID this question belongs to
 * @returns {Promise<string>} - Filename of the saved file
 */
export async function saveBadQuestion(badQuestion, moduleId) {
    await ensureDataDir();

    if (!moduleId) {
        throw new Error("moduleId is required to save bad question");
    }

    // Use module ID for filename
    const filename = `bad_grades_${moduleId}.json`;
    const filePath = path.join(badGradesDir, filename);

    let existingData = null;

    // Try to load existing bad questions for this module
    try {
        const content = await fs.readFile(filePath, "utf-8");
        existingData = JSON.parse(content);
    } catch (err) {
        // File doesn't exist yet, that's fine
    }

    const timestamp = new Date().toISOString();
    const enrichedQuestion = {
        ...badQuestion,
        flagged_at: timestamp,
        regeneration_attempts: 0
    };

    if (existingData) {
        // Check if question already exists (avoid duplicates)
        const isDuplicate = existingData.questions.some(
            q => q.question === badQuestion.question
        );

        if (!isDuplicate) {
            existingData.questions.push(enrichedQuestion);
            existingData.last_updated = timestamp;
            existingData.total_count = existingData.questions.length;

            await fs.writeFile(filePath, JSON.stringify(existingData, null, 2), "utf-8");
            console.log(`Added bad question to: ${filename}`);
        }
    } else {
        // Create new file
        const data = {
            created_at: timestamp,
            last_updated: timestamp,
            module_id: moduleId,
            total_count: 1,
            questions: [enrichedQuestion]
        };

        await fs.writeFile(filePath, JSON.stringify(data, null, 2), "utf-8");
        console.log(`Created new bad grades file: ${filename} with 1 question`);
    }

    return filename;
}

/**
 * Save multiple bad questions at once
 * @param {Array} badQuestions - Array of questions with scores < 70
 * @param {string} moduleId - Module ID
 * @returns {Promise<string>} - Filename
 */
export async function saveBadQuestions(badQuestions, moduleId) {
    if (badQuestions.length === 0) return null;

    await ensureDataDir();

    const filename = `bad_grades_${moduleId}.json`;
    const filePath = path.join(badGradesDir, filename);

    let existingData = null;

    try {
        const content = await fs.readFile(filePath, "utf-8");
        existingData = JSON.parse(content);
    } catch (err) {
        // File doesn't exist yet
    }

    const timestamp = new Date().toISOString();
    const enrichedQuestions = badQuestions.map(q => ({
        ...q,
        flagged_at: timestamp,
        regeneration_attempts: 0
    }));

    if (existingData) {
        existingData.questions = existingData.questions.concat(enrichedQuestions);
        existingData.last_updated = timestamp;
        existingData.total_count = existingData.questions.length;

        await fs.writeFile(filePath, JSON.stringify(existingData, null, 2), "utf-8");
        console.log(`Added ${badQuestions.length} bad questions to: ${filename}`);
    } else {
        const data = {
            created_at: timestamp,
            last_updated: timestamp,
            module_id: moduleId,
            total_count: enrichedQuestions.length,
            questions: enrichedQuestions
        };

        await fs.writeFile(filePath, JSON.stringify(data, null, 2), "utf-8");
        console.log(`Created new bad grades file: ${filename} with ${enrichedQuestions.length} questions`);
    }

    return filename;
}

/**
 * Get all bad grade files
 * @returns {Promise<Array>} - List of filenames
 */
export async function getBadGradeFiles() {
    await ensureDataDir();
    const files = await fs.readdir(badGradesDir);
    return files.filter(f => f.endsWith('.json')).sort().reverse();
}

/**
 * Get bad questions for a specific module
 * @param {string} moduleId - Module ID
 * @returns {Promise<Object|null>} - Bad grades data or null if not found
 */
export async function getBadQuestionsForModule(moduleId) {
    try {
        const filename = `bad_grades_${moduleId}.json`;
        const filePath = path.join(badGradesDir, filename);
        const content = await fs.readFile(filePath, "utf-8");
        return JSON.parse(content);
    } catch (err) {
        console.log(`No bad grades found for module ${moduleId}`);
        return null;
    }
}

/**
 * Get a specific question to regenerate
 * @param {string} moduleId - Module ID
 * @param {number} questionIndex - Index of the question in bad grades
 * @returns {Promise<Object>} - The bad question
 */
export async function getBadQuestion(moduleId, questionIndex) {
    const badGrades = await getBadQuestionsForModule(moduleId);
    if (!badGrades || !badGrades.questions[questionIndex]) {
        throw new Error("Bad question not found");
    }
    return badGrades.questions[questionIndex];
}

/**
 * Update regeneration attempts for a bad question
 * @param {string} moduleId - Module ID
 * @param {number} questionIndex - Index of the question
 * @returns {Promise<void>}
 */
export async function incrementRegenerationAttempts(moduleId, questionIndex) {
    const filename = `bad_grades_${moduleId}.json`;
    const filePath = path.join(badGradesDir, filename);

    try {
        const content = await fs.readFile(filePath, "utf-8");
        const data = JSON.parse(content);

        if (data.questions[questionIndex]) {
            data.questions[questionIndex].regeneration_attempts += 1;
            data.last_updated = new Date().toISOString();
            await fs.writeFile(filePath, JSON.stringify(data, null, 2), "utf-8");
        }
    } catch (err) {
        console.error(`Error updating regeneration attempts: ${err.message}`);
        throw err;
    }
}

/**
 * Remove a question from bad grades (marked as good)
 * @param {string} moduleId - Module ID
 * @param {number} questionIndex - Index of the question
 * @returns {Promise<boolean>} - Success status
 */
export async function removeBadQuestion(moduleId, questionIndex) {
    const filename = `bad_grades_${moduleId}.json`;
    const filePath = path.join(badGradesDir, filename);

    try {
        const content = await fs.readFile(filePath, "utf-8");
        const data = JSON.parse(content);

        if (data.questions[questionIndex]) {
            data.questions.splice(questionIndex, 1);
            data.total_count = data.questions.length;
            data.last_updated = new Date().toISOString();

            if (data.questions.length > 0) {
                await fs.writeFile(filePath, JSON.stringify(data, null, 2), "utf-8");
            } else {
                // If no questions left, delete the file
                await fs.unlink(filePath);
            }

            console.log(`Removed bad question at index ${questionIndex} from module ${moduleId}`);
            return true;
        }
    } catch (err) {
        console.error(`Error removing bad question: ${err.message}`);
        throw err;
    }
}

/**
 * Get all bad questions across all modules
 * @returns {Promise<Array>} - Array of all bad questions with module info
 */
export async function getAllBadQuestions() {
    await ensureDataDir();
    const files = await fs.readdir(badGradesDir);
    const jsonFiles = files.filter(f => f.endsWith('.json'));

    const allBadQuestions = [];

    for (const filename of jsonFiles) {
        try {
            const filePath = path.join(badGradesDir, filename);
            const content = await fs.readFile(filePath, "utf-8");
            const data = JSON.parse(content);

            allBadQuestions.push({
                filename,
                module_id: data.module_id,
                total_count: data.total_count,
                created_at: data.created_at,
                last_updated: data.last_updated,
                questions: data.questions
            });
        } catch (err) {
            console.error(`Error reading ${filename}:`, err);
        }
    }

    return allBadQuestions;
}

/**
 * Delete all bad grades for a module
 * @param {string} moduleId - Module ID
 * @returns {Promise<boolean>} - Success status
 */
export async function deleteBadGradesForModule(moduleId) {
    const filename = `bad_grades_${moduleId}.json`;
    const filePath = path.join(badGradesDir, filename);

    try {
        await fs.unlink(filePath);
        console.log(`Deleted bad grades file for module ${moduleId}`);
        return true;
    } catch (err) {
        // File doesn't exist, which is fine
        return false;
    }
}
