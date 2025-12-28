import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Use __dirname to go up one level to project root, then into data folder
const dbPath = path.join(__dirname, "..", "data", "modules.json");

async function loadDB() {
    const raw = await fs.readFile(dbPath, "utf-8").catch(() => null);

    if (!raw) {
        const initial = { modules: [] };
        await fs.writeFile(dbPath, JSON.stringify(initial, null, 2));
        return initial;
    }

    return JSON.parse(raw);
}

async function saveDB(db) {
    await fs.writeFile(dbPath, JSON.stringify(db, null, 2));
}

export async function addModule(module) {
    const db = await loadDB();
    db.modules.push(module);
    await saveDB(db);
    return module;
}

export async function getModules() {
    const db = await loadDB();
    return db.modules;
}

export async function getModulesByFolder(folderId) {
    const db = await loadDB();
    return db.modules.filter(m => m.folder_id === folderId);
}

export async function updateModule(moduleId, updates) {
    const db = await loadDB();
    const index = db.modules.findIndex(m => m.id === moduleId);
    
    if (index === -1) {
        throw new Error("Module not found");
    }
    
    db.modules[index] = { ...db.modules[index], ...updates };
    await saveDB(db);
    
    return db.modules[index];
}

export async function deleteModule(moduleId) {
    const db = await loadDB();
    const index = db.modules.findIndex(m => m.id === moduleId);
    
    if (index === -1) {
        throw new Error("Module not found");
    }
    
    const deletedModule = db.modules[index];
    db.modules.splice(index, 1);
    await saveDB(db);
    
    return deletedModule;
}
