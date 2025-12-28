import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dbPath = path.join(__dirname, "..", "data", "folders.json");

async function loadDB() {
    const raw = await fs.readFile(dbPath, "utf-8").catch(() => null);

    if (!raw) {
        const initial = { 
            folders: [
                { id: "root", name: "My Modules", parent_id: null, created_at: new Date().toISOString() }
            ] 
        };
        await fs.writeFile(dbPath, JSON.stringify(initial, null, 2));
        return initial;
    }

    return JSON.parse(raw);
}

async function saveDB(db) {
    await fs.writeFile(dbPath, JSON.stringify(db, null, 2));
}

export async function addFolder(folder) {
    const db = await loadDB();
    db.folders.push(folder);
    await saveDB(db);
    return folder;
}

export async function getFolders() {
    const db = await loadDB();
    return db.folders;
}

export async function getFolder(folderId) {
    const db = await loadDB();
    return db.folders.find(f => f.id === folderId);
}

export async function updateFolder(folderId, updates) {
    const db = await loadDB();
    const index = db.folders.findIndex(f => f.id === folderId);
    
    if (index === -1) {
        throw new Error("Folder not found");
    }
    
    db.folders[index] = { ...db.folders[index], ...updates };
    await saveDB(db);
    
    return db.folders[index];
}

export async function deleteFolder(folderId) {
    if (folderId === "root") {
        throw new Error("Cannot delete root folder");
    }

    const db = await loadDB();
    
    // Check if folder has children
    const hasChildren = db.folders.some(f => f.parent_id === folderId);
    if (hasChildren) {
        throw new Error("Cannot delete folder with subfolders. Delete or move subfolders first.");
    }
    
    const index = db.folders.findIndex(f => f.id === folderId);
    
    if (index === -1) {
        throw new Error("Folder not found");
    }
    
    const deletedFolder = db.folders[index];
    db.folders.splice(index, 1);
    await saveDB(db);
    
    return deletedFolder;
}

// Get folder hierarchy (for tree view)
export async function getFolderTree() {
    const folders = await getFolders();
    
    function buildTree(parentId) {
        return folders
            .filter(f => f.parent_id === parentId)
            .map(f => ({
                ...f,
                children: buildTree(f.id)
            }));
    }
    
    const root = folders.find(f => f.id === "root");
    return {
        ...root,
        children: buildTree("root")
    };
}

// Get folder path (breadcrumb)
export async function getFolderPath(folderId) {
    const folders = await getFolders();
    const path = [];
    
    let currentId = folderId;
    while (currentId) {
        const folder = folders.find(f => f.id === currentId);
        if (!folder) break;
        
        path.unshift(folder);
        currentId = folder.parent_id;
    }
    
    return path;
}
