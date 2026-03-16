# 🚀 Quick Start: Bad Grades Management System

## What's New? 

Your exam system now automatically:
1. ✅ Converts PowerPoints to JSON (officeparser)
2. ✅ Sends content to ChatGPT for question generation
3. ✨ **NEW:** Captures all questions scoring < 70% in a "bad grades" folder
4. ✨ **NEW:** Lets you regenerate or improve problematic questions

## Setup (30 seconds)

```bash
# 1. Already installed - check your dependencies
npm list cors express multer officeparser openai

# 2. Start the server
npm start

# 3. Your new API is ready at:
# http://localhost:4000/api/bad-grades
```

## How It Works (Real-World Example)

### Student Takes Exam
```javascript
// User answers questions → Gets graded
// Questions scoring < 70% are AUTO-CAPTURED
```

### Response Example
```json
{
  "success": true,
  "bad_questions_saved": 3,
  "saved_to": "submission_2026-03-02_10-30-45.json",
  "bad_grades_file": "bad_grades_mod_123.json"
}
```

### View Bad Questions
```bash
curl http://localhost:4000/api/bad-grades/mod_123
```

Returns:
```json
{
  "total_count": 3,
  "questions": [
    {
      "question": "What is X?",
      "score": 45,
      "feedback": "Missing key concepts",
      "regeneration_attempts": 0
    }
  ]
}
```

### Regenerate a Bad Question
```bash
curl -X POST http://localhost:4000/api/bad-grades/mod_123/regenerate \
  -H "Content-Type: application/json" \
  -d '{
    "questionIndex": 0,
    "moduleContent": "Learning module text here"
  }'
```

### Mark as Fixed
```bash
curl -X DELETE http://localhost:4000/api/bad-grades/mod_123/0
```

## Files Created

| File | Purpose |
|------|---------|
| `server/badGradesRepo.js` | Bad questions storage & retrieval |
| `data/bad_grades/` | Folder where bad questions are saved |
| `BAD_GRADES_SYSTEM.md` | Full documentation |
| `BAD_GRADES_EXAMPLES.js` | Code examples & workflows |
| `IMPLEMENTATION_GUIDE.md` | Technical details |

## API Endpoints

| Method | Endpoint | What It Does |
|--------|----------|-------------|
| GET | `/api/bad-grades` | View all bad questions |
| GET | `/api/bad-grades/:moduleId` | View bad questions for module |
| POST | `/api/bad-grades/:moduleId/regenerate` | Generate replacement question |
| DELETE | `/api/bad-grades/:moduleId/:index` | Mark question as fixed |
| DELETE | `/api/bad-grades/:moduleId` | Delete all bad questions |

## Auto-Triggered Features

### When You Save a Submission
1. System scans all results
2. Questions with score < 70 are identified
3. Automatically saved to `data/bad_grades/bad_grades_{moduleId}.json`
4. You get a count: `"bad_questions_saved": 3`

### When You Delete a Module
1. All submissions deleted ✓
2. All bad grades deleted ✓ (NEW)
3. Clean cleanup!

## Example Workflow

```javascript
// 1. After exam, user gets results
POST /api/submissions/save
→ Response includes "bad_questions_saved": 2

// 2. Review what's problematic
GET /api/bad-grades/mod_123
→ Shows 2 questions that scored < 70

// 3. Generate better replacements
POST /api/bad-grades/mod_123/regenerate
→ Gets new question for same topic

// 4. After fixing manually
DELETE /api/bad-grades/mod_123/0
→ Question removed from "bad" list
```

## Threshold Configuration

**Current:** Questions < 70% are flagged
**To change:** Edit `server/server.js` line 675
```javascript
// Change 70 to whatever you want
if (result.score !== undefined && result.score < 70) {
```

## Next Steps

1. **Test it**: Take an exam with intentionally bad answers
2. **Check bad grades**: `GET /api/bad-grades`
3. **Regenerate**: `POST /api/bad-grades/:moduleId/regenerate`
4. **Read docs**: See `BAD_GRADES_SYSTEM.md` for full details
5. **Integrate UI**: Add a dashboard to manage bad questions

## File Locations

```
data/
├── bad_grades/                    ← Store of problematic questions
│   ├── bad_grades_mod_123.json   # Questions from module 123
│   └── bad_grades_mod_456.json   # Questions from module 456
├── submissions/                   # Graded test submissions
├── generated_questions/           # AI-generated questions
└── uploads/                       # Your PowerPoint files
```

## Typical Bad Question Data

```json
{
  "question": "What is the main concept of X?",
  "type": "open",
  "score": 45,
  "user_answer": "Vague answer",
  "feedback": "Missing discussion of Y",
  "key_points_covered": ["Point A"],
  "key_points_missed": ["Point B", "Point C"],
  "topic": "Fundamentals",
  "cognitive_level": "high",
  "bloom_level": 4,
  "flagged_at": "2026-03-02T10:30:00Z",
  "regeneration_attempts": 0
}
```

## Common Tasks

### See all bad questions across all modules
```javascript
fetch('http://localhost:4000/api/bad-grades')
  .then(r => r.json())
  .then(d => console.log(d.bad_questions))
```

### Get questions by topic (from bad_grades result)
```javascript
const badQ = await fetch('/api/bad-grades/mod_123').then(r => r.json());
const fundamentalsQs = badQ.questions.filter(q => q.topic === 'Fundamentals');
```

### Track regeneration attempts
```javascript
const badly = await fetch('/api/bad-grades/mod_123').then(r => r.json());
const mostAttempted = badly.questions.sort((a,b) => 
  b.regeneration_attempts - a.regeneration_attempts
)[0];
console.log(`Most regenerated: ${mostAttempted.regeneration_attempts} times`);
```

## Troubleshooting

- **No bad grades showing?** Check if actual scores are < 70
- **Regeneration failing?** Verify module file exists in uploads
- **File not found?** Check module ID is correct
- **Empty response?** Module might not have bad questions yet

## Support

- Full docs: `BAD_GRADES_SYSTEM.md`
- Code examples: `BAD_GRADES_EXAMPLES.js`
- Technical details: `IMPLEMENTATION_GUIDE.md`

---

**You're all set!** Your exam system is now production-ready with automatic bad question tracking and regeneration. 🎉

