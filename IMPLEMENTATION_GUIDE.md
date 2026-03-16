# Implementation Summary: PowerPoint to JSON + ChatGPT + Bad Grades System

## What Was Implemented

### 1. ✅ PowerPoint to JSON Conversion
- **Already Implemented**: Uses `officeparser` library
- **Location**: `server/llm.js` → `extractTextFromPPT()`
- **How it works**:
  - Accepts `.pptx`, `.ppt`, `.odp` files
  - Extracts all text, titles, bullet points, notes
  - Returns plain text content for processing
  - Handles errors gracefully

```javascript
// Extraction happens automatically in llm.js
const extractedText = await officeParser.parseOfficeAsync(filePath);
```

### 2. ✅ PPT Content Sent to ChatGPT
- **Already Implemented**: Uses OpenAI API
- **Location**: `server/llm.js` → `generateQuestions()` and `processModuleAndGenerateQuestions()`
- **How it works**:
  1. Upload PowerPoint → Stored in `data/uploads/`
  2. Extract text with officeparser
  3. Send to OpenAI `gpt-4o-mini` model
  4. Returns structured questions as JSON
  5. Questions stored in `data/generated_questions/`

```javascript
// Example flow
const pptPath = "/data/uploads/learning_module.pptx";
const extractedText = await extractTextFromPPT(pptPath);
const questions = await generateQuestions(extractedText, {
    questionType: "open",
    difficulty: "high",
    count: 5
});
```

### 3. ✨ NEW: Bad Grades Management System

#### New Files Created:
1. **`server/badGradesRepo.js`** - Repository for bad questions storage
   - Save bad questions
   - Retrieve bad questions
   - Track regeneration attempts
   - Remove questions (mark as improved)
   - Delete all bad grades for a module

2. **Data Structure**: `data/bad_grades/{moduleId}.json`
   - Stores all questions scoring < 70%
   - Tracks when marked as bad
   - Records regeneration attempts
   - Preserves user answers and feedback

#### How It Works:

**Step 1: Automatic Detection on Submission**
```javascript
// When user submits exam → POST /api/submissions/grade
// Questions are graded (MCQ auto-check, Open/Essay via AI)
// Results include score for each question

// Step 2: Save Submission → POST /api/submissions/save
// System scans results for score < 70
// Bad questions extracted with full context:
//   - Original question
//   - User's answer
//   - Score (0-100)
//   - AI feedback
//   - Missing/covered concepts
//   - Bloom's level
//   - Question type

// Example: Question scoring 45/100 gets saved to bad_grades_mod_123.json
```

**Step 3: Files Structure**
```
data/
├── bad_grades/                    ← NEW
│   ├── bad_grades_mod_123.json    # All bad questions for module 123
│   ├── bad_grades_mod_456.json    # All bad questions for module 456
│   └── ...
├── generated_questions/
│   ├── questions_mod_123.json
│   └── ...
├── submissions/
│   ├── submission_2026-03-02_...json
│   └── ...
└── uploads/
    ├── 1763311716944-Learning_Module.pptx
    └── ...
```

---

## API Endpoints Added

### Bad Grades Management Endpoints

#### 1. Get All Bad Questions
```
GET /api/bad-grades
```
Returns bad questions from all modules.

**Response:**
```json
{
  "bad_questions": [
    {
      "filename": "bad_grades_mod_123.json",
      "module_id": "mod_123",
      "total_count": 3,
      "created_at": "2026-03-02T10:30:00Z",
      "last_updated": "2026-03-02T11:45:00Z",
      "questions": [ ... ]
    }
  ]
}
```

---

#### 2. Get Bad Questions by Module
```
GET /api/bad-grades/:moduleId
```

**Example:**
```
GET /api/bad-grades/mod_123
```

**Response:**
```json
{
  "module_id": "mod_123",
  "total_count": 3,
  "created_at": "2026-03-02T10:30:00Z",
  "last_updated": "2026-03-02T11:45:00Z",
  "questions": [
    {
      "question": "What is the concept of X?",
      "type": "open",
      "user_answer": "Incomplete answer about X",
      "score": 45,
      "feedback": "Missing discussion of Y component",
      "key_points_covered": ["Point 1"],
      "key_points_missed": ["Point 2", "Point 3"],
      "topic": "Fundamentals",
      "cognitive_level": "high",
      "bloom_level": 4,
      "question_type": "open",
      "flagged_at": "2026-03-02T10:30:00Z",
      "regeneration_attempts": 0
    }
  ]
}
```

---

#### 3. Regenerate a Bad Question
```
POST /api/bad-grades/:moduleId/regenerate
```

**Example:**
```
POST /api/bad-grades/mod_123/regenerate
Content-Type: application/json

{
  "questionIndex": 0,
  "moduleContent": "Learning module text content"
}
```

**Response:**
```json
{
  "success": true,
  "new_question": {
    "question": "Alternative question about same concept",
    "topic": "Fundamentals",
    "cognitive_level": "high",
    "question_type": "open",
    "bloom_level": 4
  },
  "original_bad_question": { ... },
  "regeneration_attempts": 1
}
```

---

#### 4. Remove a Bad Question (Mark as Improved)
```
DELETE /api/bad-grades/:moduleId/:questionIndex
```

**Example:**
```
DELETE /api/bad-grades/mod_123/0
```

**Response:**
```json
{
  "success": true,
  "message": "Question removed from bad grades"
}
```

---

#### 5. Delete All Bad Grades for Module
```
DELETE /api/bad-grades/:moduleId
```

**Example:**
```
DELETE /api/bad-grades/mod_123
```

**Response:**
```json
{
  "success": true,
  "deleted": true,
  "message": "Bad grades deleted"
}
```

---

## Complete Workflow Example

### 1. **Student Takes Exam**
```javascript
const questions = [ /* array of questions */ ];
const answers = [ /* user answers */ ];

// Grade without saving
fetch("http://localhost:4000/api/submissions/grade", {
    method: "POST",
    body: JSON.stringify({ questions, answers })
})
.then(r => r.json())
.then(data => {
    console.log("Results:", data.results);
    console.log("Overall Score:", data.summary.overall_score);
    // Results include individual question scores
})
```

### 2. **Save Submission + Auto-Capture Bad Questions**
```javascript
const { results, summary } = /* from grading */;

fetch("http://localhost:4000/api/submissions/save", {
    method: "POST",
    body: JSON.stringify({
        results,
        summary,
        moduleIds: ["mod_123"],
        questions
    })
})
.then(r => r.json())
.then(data => {
    console.log(`✅ Submitted`);
    console.log(`📁 File: ${data.saved_to}`);
    console.log(`⚠️  Bad Questions Captured: ${data.bad_questions_saved}`);
    // Example output:
    // ✅ Submitted
    // 📁 File: submission_2026-03-02_10-30-45.json
    // ⚠️  Bad Questions Captured: 3
})
```

### 3. **Review Bad Questions**
```javascript
fetch("http://localhost:4000/api/bad-grades/mod_123")
.then(r => r.json())
.then(data => {
    console.log(`Module has ${data.total_count} problematic questions:`);
    data.questions.forEach((q, i) => {
        console.log(`${i + 1}. "${q.question}" - Score: ${q.score}/100`);
        console.log(`   Missing: ${q.key_points_missed.join(", ")}`);
    });
});
```

### 4. **Regenerate a Bad Question**
```javascript
// Get module content
const moduleFile = await fetch("/data/uploads/learning_module.pptx");

// Trigger regeneration
fetch("http://localhost:4000/api/bad-grades/mod_123/regenerate", {
    method: "POST",
    body: JSON.stringify({
        questionIndex: 0,
        moduleContent: "Extracted learning module text"
    })
})
.then(r => r.json())
.then(data => {
    console.log("Original Q:", data.original_bad_question.question);
    console.log("New Q:", data.new_question.question);
    console.log("Attempt #:", data.regeneration_attempts);
});
```

### 5. **Mark Question as Improved**
```javascript
// After manually improving or verifying the question
fetch("http://localhost:4000/api/bad-grades/mod_123/0", {
    method: "DELETE"
})
.then(r => r.json())
.then(data => {
    console.log(data.message); // "Question removed from bad grades"
});
```

---

## Modified Files

### `server/server.js`
**Changes:**
1. Added import for `badGradesRepo` functions (line 12)
2. Updated `POST /api/submissions/save` (lines 639-707)
   - Extracts questions with score < 70
   - Calls `saveBadQuestions()` to store them
   - Returns count in response
3. Updated `DELETE /api/modules` (lines 155-179)
   - Deletes bad grades when module is deleted
4. Added new endpoints (lines 842-945):
   - `GET /api/bad-grades`
   - `GET /api/bad-grades/:moduleId`
   - `POST /api/bad-grades/:moduleId/regenerate`
   - `DELETE /api/bad-grades/:moduleId/:questionIndex`
   - `DELETE /api/bad-grades/:moduleId`

---

## New Files Created

### `server/badGradesRepo.js`
**Functions:**
- `saveBadQuestion()` - Save single bad question
- `saveBadQuestions()` - Save multiple bad questions
- `getBadGradeFiles()` - List all bad grade files
- `getBadQuestionsForModule()` - Get module's bad questions
- `getBadQuestion()` - Get specific question
- `incrementRegenerationAttempts()` - Track regeneration
- `removeBadQuestion()` - Remove from bad grades
- `getAllBadQuestions()` - Get all across modules
- `deleteBadGradesForModule()` - Cleanup on module delete

### Documentation Files
- **`BAD_GRADES_SYSTEM.md`** - Complete system documentation
- **`BAD_GRADES_EXAMPLES.js`** - Usage examples and reference code
- **`IMPLEMENTATION_GUIDE.md`** - This file

---

## Scoring Threshold

**Current threshold: < 70%**

To change the threshold, edit `server/server.js` line ~675:
```javascript
// Change this:
if (result.score !== undefined && result.score < 70) {
// To your desired threshold:
if (result.score !== undefined && result.score < 80) {
```

---

## Data Retention & Cleanup

### Automatic Cleanup
- When a module is deleted, its bad grades are automatically deleted

### Manual Cleanup
```javascript
// Remove a specific question
DELETE /api/bad-grades/mod_123/0

// Clear entire module's bad questions
DELETE /api/bad-grades/mod_123
```

### Backup Bad Questions
Since files are JSON, you can:
1. Download `data/bad_grades/bad_grades_mod_123.json`
2. Back it up locally
3. Use for import/export workflows

---

## Testing the System

### Quick Test:
```javascript
// 1. Check if bad grades folder exists
fetch("http://localhost:4000/api/bad-grades")
.then(r => r.json())
.then(console.log);

// 2. Should return empty array initially
// { "bad_questions": [] }

// 3. After you submit an exam with scores < 70
// It will populate automatically
```

---

## Performance Considerations

- **Bad grades JSON files** are created per module (not per submission)
- **File I/O** is async with Promise-based operations
- **Search** across all bad questions is O(n) where n = number of modules
- **Recommendations**:
  - Archive old bad grades periodically
  - Clean up after regenerating successful questions
  - Monitor file size growth over time

---

## Security Notes

- Bad grades are stored as JSON files (no database encryption)
- User answers are stored as-is (could contain sensitive info)
- Consider access controls for the `/data/bad_grades/` folder
- No authentication implemented yet

---

## Future Enhancements

Possible additions:
1. **UI Dashboard** - Visual bad grades manager
2. **Auto-Feedback** - AI suggestions for improvement
3. **Trend Analysis** - Track problem areas over time
4. **Grade Thresholds** - Custom per question type
5. **Bulk Regeneration** - Regenerate all bad questions at once
6. **ML-Based Predictions** - Predict which questions will score low
7. **Export/Report** - Generate PDF reports of bad questions

---

## Troubleshooting

| Issue | Solution |
|-------|----------|
| Bad questions not saved | Check if score < 70 in results |
| File not found error | Module ID doesn't exist |
| Regeneration returns empty | Check module file path is valid |
| JSON parse error | Delete corrupted bad_grades file |

---

## Summary

✅ **PowerPoint → JSON**: Automatic via officeparser
✅ **JSON → ChatGPT**: Implemented with structured prompts  
✅ **Bad Questions Tracking**: Auto-capture when score < 70
✅ **Regeneration**: Create new questions for problem areas
✅ **Management**: Full API for CRUD operations

**Your system is now ready to:**
1. Extract content from PowerPoints
2. Generate questions via ChatGPT
3. Automatically flag problematic questions
4. Regenerate or manually improve them
5. Track improvements over time

