import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import crypto from "crypto";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const filePath = path.join(__dirname, "..", "data", "weaknesses.json");

async function ensureFile() {
    try {
        await fs.access(filePath);
    } catch {
        // create empty object if not exists
        await fs.writeFile(filePath, JSON.stringify({}, null, 2), "utf-8");
    }
}

export async function loadWeaknesses() {
    await ensureFile();
    const content = await fs.readFile(filePath, "utf-8");
    return JSON.parse(content);
}

export async function saveWeaknesses(data) {
    await fs.writeFile(filePath, JSON.stringify(data, null, 2), "utf-8");
}

function computeQuestionId(question) {
    // combine module id, question text and type to uniquely identify
    const key = `${question.module_id || ''}|${question.question_type || ''}|${question.question}`;
    return crypto.createHash('sha1').update(key).digest('hex');
}

/**
 * Incorporate any below-70 questions from a submission into the weakness store.
 * Only new questions are added; existing entries are not overwritten.
 */
export async function addOrUpdateFromSubmission(submission) {
    if (!submission.questions || !Array.isArray(submission.questions)) {
        console.log('addOrUpdateFromSubmission: no questions or not array');
        return;
    }

    const weaknesses = await loadWeaknesses();
    let changed = false;
    console.log(`addOrUpdateFromSubmission: processing ${submission.questions.length} questions`);

    for (const q of submission.questions) {
        // only consider open questions for weaknesses
        if (q.question_type !== 'open') {
            console.log(`  skipping question_type=${q.question_type}`);
            continue;
        }
        // try to coerce score to number
        let score = q.score;
        if (typeof score === 'string') {
            score = Number(score);
        }
        if (typeof score !== 'number' || isNaN(score)) {
            console.log(`  skipping question - score is invalid: ${q.score}`);
            continue;
        }

        console.log(`  checking open question with score=${score}`);
        if (score < 70) {
            const id = computeQuestionId(q);
            if (!weaknesses[id]) {
                console.log(`  ADDING weakness entry: ${id} (score=${score})`);
                weaknesses[id] = {
                    id,
                    module_id: q.module_id || null,
                    module_title: q.module_title || null,
                    question: q.question,
                    question_obj: q, // keep original question object for display
                    question_type: q.question_type || null,
                    cognitive_level: q.cognitive_level || null,
                    bloom_level: q.bloom_level || null,
                    current_bloom: 1,
                    attempts: [],
                    last_score: score,
                    created_at: new Date().toISOString(),
                    updated_at: new Date().toISOString()
                };
                changed = true;
            } else {
                console.log(`  UPDATING weakness entry: ${id} (score=${score})`);
                // update last_score and timestamp
                weaknesses[id].last_score = score;
                weaknesses[id].updated_at = new Date().toISOString();
                changed = true;
            }
        }
    }

    if (changed) {
        console.log(`  saving weaknesses (${Object.keys(weaknesses).length} total entries)`);
        await saveWeaknesses(weaknesses);
    } else {
        console.log('  no changes to save');
    }
}

export async function recordPractice(questionId, score) {
    const weaknesses = await loadWeaknesses();
    const entry = weaknesses[questionId];
    if (!entry) {
        throw new Error(`Weakness entry not found for id ${questionId}`);
    }

    entry.attempts.push({
        timestamp: new Date().toISOString(),
        score,
        bloom: entry.current_bloom
    });
    entry.last_score = score;
    // adjust current bloom level
    if (score >= 70 && entry.current_bloom < 4) {
        entry.current_bloom++;
    } else if (score < 50 && entry.current_bloom > 1) {
        entry.current_bloom--;
    }
    entry.updated_at = new Date().toISOString();

    await saveWeaknesses(weaknesses);
    return entry;
}

export async function getWeaknessById(questionId) {
    const weaknesses = await loadWeaknesses();
    return weaknesses[questionId] || null;
}

export async function getWeaknessesByModule() {
    const weaknesses = await loadWeaknesses();
    const grouped = {};
    for (const id in weaknesses) {
        const entry = weaknesses[id];
        const mod = entry.module_id || 'unknown';
        if (!grouped[mod]) grouped[mod] = [];
        grouped[mod].push(entry);
    }
    return grouped;
}
