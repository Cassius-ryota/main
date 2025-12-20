# AI Examination Builder - Copilot Instructions

## Architecture Overview

This is a **client-server web application** for generating AI-powered exam questions from PowerPoint learning modules:

- **Frontend**: Vanilla JavaScript SPA (`Index.html`, `assets/js/app.js`) using custom CSS with no framework
- **Backend**: Express.js server (`server/server.js`) on port 4000 with file upload via Multer
- **Data Layer**: JSON file-based storage (`data/modules.json`, `data/questions.json`)
- **LLM Integration**: OpenAI API integration (placeholder in `server/llm.js` - currently empty)

### Key Data Flows

1. **Module Upload**: User uploads PowerPoint → Express/Multer saves to `data/uploads/` → metadata stored in `modules.json`
2. **Question Generation**: Frontend calls `/api/questions/generate` with moduleId → Backend extracts text from PPT (placeholder) → OpenAI generates questions → returns JSON array
3. **Module Selection**: Frontend fetches module list from `/api/modules` → displays in selectable list → stores `selectedModuleId`

## File Structure Patterns

### Server Components (`server/`)
- `server.js`: Main Express app with CORS, routes (`/api/health`, `/api/modules`, `/api/questions/generate`)
- `modulesRepo.js`: JSON file operations for module persistence (uses `fs/promises`)
- `llm.js`: OpenAI integration for question generation (uses `gpt-4o-mini` model with JSON response format)

### Frontend Components (`assets/`)
- `app.js`: Single-file client logic with inline event handlers (no modules/imports)
- `style.css`: CSS custom properties for theming (see `:root` variables like `--color-primary: #9e87ba`)

### Data Schemas (`data/`)
- **Module object**: `{ id, title, original_filename, stored_filename, stored_path, uploaded_at }`
- **Question object**: `{ question, topic, cognitive_level: "high"|"low", question_type: "open" }`

## Critical Conventions

### Module System
- **Backend uses ES Modules** (`"type": "module"` in package.json) - always use `import`/`export`
- **Frontend is plain script** - no module system, direct `<script>` tag in HTML

### File Naming
- Uploaded files sanitized: spaces → underscores, timestamped (`Date.now() + "-" + safeName`)
- Module IDs: `"mod_" + Date.now()`

### UI State Management
- **Toggle pattern**: Radio buttons with `data-` attributes control view visibility
  - Module mode: `input[name="moduleMode"]` toggles between `#module-new` and `#module-select`
  - Question settings: `input[name="mode"]`, `input[name="questionType"]`, `input[name="difficulty"]`
- **Selected state**: `.selected` class on `.module-item` elements
- **Disabled states**: Buttons disabled until questions generated (`submitBtn.disabled = true/false`)

### API Communication
- Hardcoded base URL: `http://localhost:4000/api/`
- Fetch with FormData for file uploads (not JSON)
- Error handling: `try/catch` with `alert()` for user notifications

## Development Workflow

### Environment Setup
1. Copy `.env.example` to `.env`
2. Add your OpenAI API key: `OPENAI_API_KEY=sk-...`
3. Install dependencies: `npm install` (in project root)

### Starting the Server
```powershell
cd server; node server.js
```
Server runs on port 4000 with `0.0.0.0` binding. No hot-reload - manual restart required.

### Frontend Development
Open `Index.html` directly in browser (uses `/data` static route from Express for JSON files).

### Dependencies
```json
{
  "cors": "^2.8.5",
  "dotenv": "^17.2.3",
  "express": "^5.1.0",
  "multer": "^2.0.2",
  "openai": "^6.9.0"
}
```

## OpenAI Integration

### Question Generation Flow
1. Frontend sends POST to `/api/questions/generate` with `{ moduleId, questionType, difficulty, count }`
2. Backend retrieves module metadata from `modules.json`
3. `extractTextFromPPT()` extracts content (currently placeholder - returns mock text)
4. `generateQuestions()` sends content to OpenAI with structured prompts
5. OpenAI returns JSON array of questions matching the requested format
6. Questions are returned to frontend for rendering

### Response Formats
- **MCQ**: `{ question, options: [], correct_answer, topic, cognitive_level, question_type }`
- **Open**: `{ question, topic, cognitive_level, question_type }`
- **Essay**: `{ question, topic, word_count, cognitive_level, question_type }`

### Model Configuration
- Uses `gpt-4o-mini` for cost efficiency
- `response_format: { type: "json_object" }` ensures structured output
- Temperature: 0.7 for balanced creativity/consistency

## Unimplemented Features

### PPT Text Extraction (Priority)
- `extractTextFromPPT()` in `server/llm.js` is a placeholder returning mock text
- Needs implementation with library like `officegen-pptx` or `pptx2json`
- Should extract slide titles, body text, and notes

### Missing Functionality
- **No MCQ generation frontend integration** (backend ready, UI needs wiring to `/api/questions/generate`)
- **No essay questions** (backend ready, UI needs wiring)
- **No "Recall" mode** (vs "Generate" mode in UI)
- **No answer submission logic** (Submit/Save buttons exist but do nothing)
- **Frontend still uses static `questions.json`** (needs update to call `/api/questions/generate`)

## Style Guidelines

### CSS Architecture
- Uses CSS custom properties (see `:root` in `style.css`)
- Grid layout: `.page-container` with `grid-template-areas` for responsive columns
- Color palette: Primary `#9e87ba`, Accent `#89e0ce`, Soft `#fffade`, Dark `#2c087e`

### JavaScript Patterns
- **No classes** - functional style with `async/await`
- DOM queries cached at module top (`const generateBtn = document.getElementById(...)`)
- Helper functions: `getSelectedRadio()`, `shuffle()`, `autoResizeTextarea()`
- **Global questionsCache** for performance (`let questionsCache = null`)

## Common Tasks

### Adding a new API endpoint
1. Add route in `server/server.js` (use existing patterns: `app.get()`, `app.post()`)
2. Update frontend fetch calls in `app.js`
3. Test with browser DevTools Network tab (no automated tests exist)

### Adding UI controls
1. Add HTML to `Index.html` (follow `.form-group` + `.toggle-group` structure)
2. Wire up event listeners in `app.js` (attach after `DOMContentLoaded`)
3. Update CSS in `style.css` (use existing custom properties)

### Modifying question filtering
See `app.js` lines ~240-260 - filter logic uses `cognitive_level` and `question_type` properties.
