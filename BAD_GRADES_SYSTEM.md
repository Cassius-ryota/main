# Bad Grades Management System

## Overview

The Bad Grades Management System automatically captures questions that score below 70% during exam submissions and stores them in a dedicated folder for review and regeneration.

## Features

✅ **Automatic Bad Question Detection** - Questions scoring < 70 are automatically stored
✅ **Persistent Storage** - Bad questions organized by module
✅ **Question Regeneration** - Generate new versions of problematic questions
✅ **Regeneration Tracking** - Track how many times each question has been regenerated
✅ **Batch Operations** - Cleanup and management of bad grades across modules

## Data Structure

### Bad Grades File Format
Each module has a dedicated file: `data/bad_grades/bad_grades_{moduleId}.json`

```json
{
  "created_at": "2026-03-02T10:30:00Z",
  "last_updated": "2026-03-02T11:45:00Z",
  "module_id": "mod_1234567890",
  "total_count": 3,
  "questions": [
    {
      "question": "What is the primary principle?",
      "type": "open",
      "user_answer": "Incomplete answer",
      "score": 45,
      "feedback": "Missing key concepts",
      "key_points_covered": ["Principle 1"],
      "key_points_missed": ["Concept A", "Concept B"],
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

## API Endpoints

### 1. Get All Bad Questions
```
GET /api/bad-grades
```
Returns all bad questions across all modules.

**Response:**
```json
{
  "bad_questions": [
    {
      "filename": "bad_grades_mod_1234.json",
      "module_id": "mod_1234",
      "total_count": 5,
      "created_at": "2026-03-02T10:30:00Z",
      "last_updated": "2026-03-02T11:45:00Z",
      "questions": [...]
    }
  ]
}
```

### 2. Get Bad Questions for a Module
```
GET /api/bad-grades/{moduleId}
```
Returns bad questions for a specific module.

**Response:**
```json
{
  "module_id": "mod_1234",
  "total_count": 3,
  "created_at": "2026-03-02T10:30:00Z",
  "last_updated": "2026-03-02T11:45:00Z",
  "questions": [...]
}
```

### 3. Regenerate a Bad Question
```
POST /api/bad-grades/{moduleId}/regenerate
```
Generates a new question to replace the bad one.

**Request Body:**
```json
{
  "questionIndex": 0,
  "moduleContent": "Learning module content"
}
```

**Response:**
```json
{
  "success": true,
  "new_question": {
    "question": "New question text",
    "topic": "Fundamentals",
    "cognitive_level": "high",
    "question_type": "open"
  },
  "original_bad_question": {...},
  "regeneration_attempts": 1
}
```

### 4. Remove a Bad Question (Mark as Good)
```
DELETE /api/bad-grades/{moduleId}/{questionIndex}
```
Removes a question from bad grades (after it's been improved).

**Response:**
```json
{
  "success": true,
  "message": "Question removed from bad grades"
}
```

### 5. Delete All Bad Grades for a Module
```
DELETE /api/bad-grades/{moduleId}
```
Deletes the entire bad grades file for a module.

**Response:**
```json
{
  "success": true,
  "deleted": true,
  "message": "Bad grades deleted"
}
```

## Automatic Integration

### When Submission is Saved
1. Submission endpoint (`POST /api/submissions/save`) is called
2. System scans all results for scores < 70
3. Bad questions extracted with full context:
   - User's answer
   - Score received
   - AI feedback
   - Missing key points
   - Original question properties
4. Questions saved to module's bad grades file
5. Response includes `bad_questions_saved` count and `bad_grades_file` reference

### When Module is Deleted
1. Module deletion also deletes:
   - Uploaded PowerPoint file
   - All submissions for that module
   - **All bad grades for that module**

## Usage Flow

### Step 1: Create Exam Questions
```javascript
// Generate questions from PowerPoint
POST /api/questions/generate
{
  "moduleId": "mod_1234",
  "questionType": "open",
  "difficulty": "high",
  "count": 5
}
```

### Step 2: Submit & Grade Exam
```javascript
// Grade submission (returns score < 70 for some questions)
POST /api/submissions/grade
{
  "questions": [...],
  "answers": [...]
}
```

### Step 3: Save Submission (Auto-captures Bad Questions)
```javascript
// Save submission - bad questions automatically extracted and stored
POST /api/submissions/save
{
  "results": [...],
  "summary": {...},
  "moduleIds": ["mod_1234"],
  "questions": [...]
}
```

### Step 4: Review Bad Questions
```javascript
// See what went wrong
GET /api/bad-grades/mod_1234
// Returns: 3 bad questions from last submission
```

### Step 5: Regenerate or Improve
```javascript
// Option A: Generate replacement questions
POST /api/bad-grades/mod_1234/regenerate
{
  "questionIndex": 0,
  "moduleContent": "..."
}

// Option B: Remove from bad grades after manual improvement
DELETE /api/bad-grades/mod_1234/0
```

## File Organization

```
data/
├── bad_grades/                    # NEW: Bad questions storage
│   ├── bad_grades_mod_1234.json   # Bad questions for module 1
│   ├── bad_grades_mod_5678.json   # Bad questions for module 2
│   └── ...
├── submissions/
│   ├── submission_2026-03-02_...json
│   └── ...
├── generated_questions/
│   └── ...
└── uploads/
    └── ...
```

## Configuration

### Grading Threshold
Currently set to **70%**. To adjust:
- Edit `server/server.js` line ~675: Change `< 70` to your desired threshold

### Regeneration Retry Limit
Currently unlimited. To add a limit, modify the regenerate endpoint to check `bad_question.regeneration_attempts`.

## Analytics & Reports

### Get Performance Issues Across Module
```javascript
// Get all bad questions to identify problem areas
GET /api/bad-grades

// Response shows:
// - Which modules have most issues
// - Common question types that fail
// - Cognitive levels causing problems
```

### Recent Bad Questions
Bad grades files are auto-timestamped, allowing you to:
- Track problem areas over time
- See if regenerated questions improve scores
- Identify curriculum gaps

## Error Handling

| Error | Cause | Solution |
|-------|-------|----------|
| Bad question not found | Index out of range | Verify questionIndex is valid |
| Module not found | Module deleted | Reload module list |
| PPT parsing failed | Invalid file format | Use supported office formats |
| Regeneration failed | API limits | Retry after delay |

## Best Practices

1. **Review Regularly**: Check bad grades weekly to identify trends
2. **Regenerate Wisely**: Don't regenerate immediately; analyze why the question failed
3. **Update Content**: If many questions fail on a topic, update the learning module
4. **Clean Up**: Remove questions marked as good to keep tracking focused
5. **Backup Questions**: Bad grades files are JSON-based for easy export

## Example: Complete Workflow

```javascript
// 1. Student takes exam
const gradeResult = await fetch('http://localhost:4000/api/submissions/grade', {
  method: 'POST',
  body: JSON.stringify({ questions, answers })
});

// 2. Save results (auto-captures bad questions)
const saveResult = await fetch('http://localhost:4000/api/submissions/save', {
  method: 'POST',
  body: JSON.stringify({ results, summary, moduleIds, questions })
});
console.log(`Saved ${saveResult.bad_questions_saved} bad questions`);

// 3. Next day: Review bad grades
const badGrades = await fetch('http://localhost:4000/api/bad-grades/mod_1234');
const data = await badGrades.json();
console.log(`Module has ${data.total_count} problematic questions`);

// 4. Regenerate or improve
if (data.questions[0].score < 50) {
  const newQ = await fetch(`http://localhost:4000/api/bad-grades/mod_1234/regenerate`, {
    method: 'POST',
    body: JSON.stringify({ questionIndex: 0, moduleContent: '...' })
  });
}

// 5. Mark as improved
await fetch(`http://localhost:4000/api/bad-grades/mod_1234/0`, {
  method: 'DELETE'
});
```

