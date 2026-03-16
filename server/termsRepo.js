import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dbPath = path.join(__dirname, "..", "data", "terms.json");

async function loadDB() {
    const raw = await fs.readFile(dbPath, "utf-8").catch(() => null);

    if (!raw) {
        const initial = { terms: [] };
        await fs.writeFile(dbPath, JSON.stringify(initial, null, 2));
        return initial;
    }

    return JSON.parse(raw);
}

async function saveDB(db) {
    await fs.writeFile(dbPath, JSON.stringify(db, null, 2));
}

export async function addTerm(term) {
    const db = await loadDB();
    
    // Check if term already exists in the same folder (case-insensitive)
    const exists = db.terms.some(t => 
        t.term.toLowerCase() === term.term.toLowerCase() && 
        t.folder_id === term.folder_id
    );
    if (exists) {
        return { exists: true, term: null };
    }
    
    const newTerm = {
        id: "term_" + Date.now(),
        term: term.term,
        explanation: term.explanation || "",
        example: term.example || "",
        folder_id: term.folder_id || null,
        context: term.context || "",
        question_id: term.question_id || null,
        module_id: term.module_id || null,
        saved_at: new Date().toISOString()
    };
    
    db.terms.push(newTerm);
    await saveDB(db);
    return { exists: false, term: newTerm };
}

export async function getTerms() {
    const db = await loadDB();
    return db.terms;
}

export async function getTermsByFolder(folderId) {
    const db = await loadDB();
    // Search for terms by both folder_id AND module_id to support both old and new term systems
    return db.terms.filter(t => t.folder_id === folderId || t.module_id === folderId);
}

export async function updateTerm(termId, updates) {
    const db = await loadDB();
    const term = db.terms.find(t => t.id === termId);
    
    if (!term) {
        throw new Error("Term not found");
    }
    
    // Update fields
    if (updates.term !== undefined) term.term = updates.term;
    if (updates.explanation !== undefined) term.explanation = updates.explanation;
    if (updates.example !== undefined) term.example = updates.example;
    term.updated_at = new Date().toISOString();
    
    await saveDB(db);
    return term;
}

export async function deleteTerm(termId) {
    const db = await loadDB();
    db.terms = db.terms.filter(t => t.id !== termId);
    await saveDB(db);
    return true;
}
