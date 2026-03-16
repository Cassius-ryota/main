# System Architecture: PowerPoint → JSON → ChatGPT → Bad Grades Tracking

## Data Flow Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         COMPLETE SYSTEM FLOW                            │
└─────────────────────────────────────────────────────────────────────────┘

STEP 1: UPLOAD & EXTRACT
═══════════════════════════

    📁 PowerPoint File
         │
         ├─ Upload via Form
         ├─ Multer saves to data/uploads/{timestamp}-{name}.pptx
         │
         └─→ POST /api/modules
             (stored in modules.json)


STEP 2: EXTRACT TEXT
═══════════════════════════

    📄 data/uploads/{filename}.pptx
         │
         └─→ officeParser.parseOfficeAsync()
             ├─ Extracts all slide text
             ├─ Extracts titles
             ├─ Extracts notes
             │
             └─→ Returns plain text content


STEP 3: SEND TO CHATGPT FOR QUESTION GENERATION
═══════════════════════════════════════════════════

    📝 Extracted Text Content
         │
         ├─→ OpenAI API (gpt-4o-mini)
         │   ├─ System Prompt: "You are an expert assessment designer"
         │   ├─ User Prompt: "Generate 5 high-level open questions"
         │   │
         │   └─→ Returns structured JSON:
         │       {
         │         "question": "...",
         │         "topic": "...",
         │         "cognitive_level": "high",
         │         "question_type": "open"
         │       }
         │
         └─→ Store in generated_questions/{moduleId}.json


STEP 4: STUDENT TAKES EXAM
═══════════════════════════════

    📋 Generated Questions
         │
         ├─→ Display in Frontend
         ├─→ Student answers all questions
         │
         └─→ Submit answers
             └─→ POST /api/submissions/grade


STEP 5: GRADING
═══════════════

    🎯 Questions + Answers
         │
         ├─→ For MCQ: Auto-check correct answer
         │
         ├─→ For Open/Essay: AI Grading via OpenAI
         │   ├─ gradeOpenQuestion()
         │   ├─ gradeEssayQuestion()
         │   │
         │   └─→ Returns score (0-100) + feedback
         │
         └─→ Calculate Summary:
             ├─ MCQ Score
             ├─ Open Avg Score
             └─ Overall Score


⭐ STEP 6: BAD GRADES CAPTURE (NEW!)
════════════════════════════════════════

    🔍 Grade Results
         │
         ├─ Check each result.score
         │
         ├─ IF score < 70:
         │   ├─ Extract full question data
         │   ├─ Include user's answer
         │   ├─ Include AI feedback
         │   ├─ Include cognitive level
         │   │
         │   └─→ Save to data/bad_grades/bad_grades_{moduleId}.json
         │
         └─→ Response includes:
             {
               "bad_questions_saved": 3,
               "bad_grades_file": "bad_grades_mod_123.json"
             }


STEP 7: MANAGE BAD QUESTIONS
════════════════════════════════

    Option A: VIEW
    ──────────────
    GET /api/bad-grades/{moduleId}
         │
         └─→ Returns list of all questions scoring < 70


    Option B: REGENERATE
    ────────────────────
    POST /api/bad-grades/{moduleId}/regenerate
         │
         ├─→ Gets module from uploads/
         ├─→ Extracts text again
         ├─→ Sends to ChatGPT for new question
         │
         └─→ Returns new question (same topic/level)


    Option C: MARK AS IMPROVED
    ───────────────────────────
    DELETE /api/bad-grades/{moduleId}/{index}
         │
         └─→ Removes question from bad grades file
             (typically after manually improving it)


════════════════════════════════════════════════════════════════════════════
```

## File Structure

```
GENIUS/
├── Index.html
├── package.json
│
├── assets/
│   ├── js/app.js          ← Frontend: handles UI, calls APIs
│   └── css/style.css
│
├── server/
│   ├── server.js                    ← Main Express server + routes
│   ├── llm.js                       ← OpenAI integration
│   ├── modulesRepo.js               ← Module storage
│   ├── questionsRepo.js             ← Generated questions storage
│   ├── submissionsRepo.js           ← Submission storage
│   ├── badGradesRepo.js         ← ✨ NEW: Bad questions storage
│   ├── foldersRepo.js
│   │ └── ...
│   └── test-ppt-parser.js
│
└── data/
    ├── modules.json                 ← List of all modules
    ├── submissions/
    │   └── submission_2026-03-02_....json
    │
    ├── generated_questions/
    │   ├── questions_mod_123.json   ← Generated Qs for module 123
    │   └── ...
    │
    ├── bad_grades/              ← ✨ NEW: Bad questions folder
    │   ├── bad_grades_mod_123.json  ← Bad Qs for module 123
    │   ├── bad_grades_mod_456.json  ← Bad Qs for module 456
    │   └── ...
    │
    └── uploads/
        ├── 1763311716944-Learning_Module.pptx
        └── ...
```

## API Flow with Bad Grades Integration

```
┌─────────────────────────────────────────────────────────┐
│ FRONTEND: Student Takes Exam                             │
│ ┌──────────────────────────────────────────────────────┐ │
│ │ Questions displayed                                  │ │
│ │ Student answers all                                  │ │
│ │ Click "Submit for Grading"                           │ │
│ └──────────────────────────────────────────────────────┘ │
└──────────────────────────┬────────────────────────────────┘
                           │
                    POST /api/submissions/grade
                           │
┌──────────────────────────▼────────────────────────────────┐
│ BACKEND: Grade Questions                                  │
│ ┌──────────────────────────────────────────────────────┐ │
│ │ 1. Loop through each question                        │ │
│ │ 2. Check type (MCQ/Open/Essay)                       │ │
│ │ 3. Call appropriate grading function                 │ │
│ │ 4. Collect scores (MCQ % + Open scores)             │ │
│ │ 5. Calculate summary                                 │ │
│ │ 6. Return results WITHOUT saving                     │ │
│ └──────────────────────────────────────────────────────┘ │
└──────────────────────────┬────────────────────────────────┘
                           │
                  ◄ Return graded results ►
                           │
┌──────────────────────────▼────────────────────────────────┐
│ FRONTEND: Show Results to Student                         │
│ ┌──────────────────────────────────────────────────────┐ │
│ │ Display: Score breakdown                             │ │
│ │   ├─ MCQ Score: 75/100                              │ │
│ │   ├─ Open Questions: 60/100 avg                      │ │
│ │   └─ Overall: 68/100                                │ │
│ │ Allow: "Save & Finish" button                        │ │
│ └──────────────────────────────────────────────────────┘ │
└──────────────────────────┬────────────────────────────────┘
                           │
            Student clicks "Save & Finish"
                           │
                   POST /api/submissions/save
                           │
┌──────────────────────────▼────────────────────────────────┐
│ BACKEND: Save Submission + ⭐ NEW Bad Grades Capture  │
│ ┌──────────────────────────────────────────────────────┐ │
│ │ 1. Save submission to submissions/ folder            │ │
│ │ 2. ⭐ SCAN RESULTS:                                  │ │
│ │    └─ For each result:                               │ │
│ │       ├─ IF score < 70                               │ │
│ │       ├─ Extract question data                        │ │
│ │       ├─ Add user feedback                            │ │
│ │       └─ Mark for bad_grades                          │ │
│ │ 3. ⭐ SAVE BAD QUESTIONS:                            │ │
│ │    └─ Create/update bad_grades_{moduleId}.json       │ │
│ │ 4. ⭐ RETURN FEEDBACK:                               │
│ │    └─ "bad_questions_saved": 3                       │ │
│ └──────────────────────────────────────────────────────┘ │
└──────────────────────────┬────────────────────────────────┘
                           │
                  ◄ Confirm Save + Bad Q Count ►
                           │
┌──────────────────────────▼────────────────────────────────┐
│ FRONTEND: Show Completion + Bad Questions Option         │
│ ┌──────────────────────────────────────────────────────┐ │
│ │ ✓ Submission saved                                   │ │
│ │ ⚠️  3 questions scored below 70%                     │ │
│ │ [View Bad Questions] [Next Module]                   │ │
│ └──────────────────────────────────────────────────────┘ │
└──────────────────────────┬────────────────────────────────┘
                           │
           Student clicks "View Bad Questions"
                           │
                  GET /api/bad-grades/{moduleId}
                           │
┌──────────────────────────▼────────────────────────────────┐
│ BACKEND: Retrieve Bad Questions Details                   │
│ └──────────────────────────────────────────────────────┘ │
└──────────────────────────┬────────────────────────────────┘
                           │
┌──────────────────────────▼────────────────────────────────┐
│ FRONTEND: Display Bad Questions Dashboard                 │
│ ┌──────────────────────────────────────────────────────┐ │
│ │ Q1: "What is X?" [Score: 45/100]                     │ │
│ │    User answered: "Vague response"                    │ │
│ │    Missing: ["Concept A", "Concept B"]              │ │
│ │    [Regenerate] [Mark Fixed]                         │ │
│ │                                                       │ │
│ │ Q2: "Explain Y" [Score: 60/100]                      │ │
│ │    ...                                               │ │
│ └──────────────────────────────────────────────────────┘ │
└──────────────────────────┬────────────────────────────────┘
                           │
        Student clicks [Regenerate] on Q1
                           │
        POST /api/bad-grades/{moduleId}/regenerate
                           │
┌──────────────────────────▼────────────────────────────────┐
│ BACKEND: Generate Replacement Question                    │
│ ✍️ PROCESS:                                              │
│ 1. Get original failing question details                  │
│ 2. Extract module file from uploads/                      │
│ 3. Send to ChatGPT: "Generate a similar Q on same topic"  │
│ 4. Return new question                                    │
│ 5. Increment regeneration_attempts counter               │
└──────────────────────────┬────────────────────────────────┘
                           │
         ◄ New Question Data + Attempt Count ►
                           │
┌──────────────────────────▼────────────────────────────────┐
│ FRONTEND: Show New Question to Student                    │
│ ┌──────────────────────────────────────────────────────┐ │
│ │ Original (Failed): "What is X?"                       │ │
│ │ New (Try Again): "Describe the principles of X"      │ │
│ │ [Try Again] [Mark As Fixed]                          │ │
│ └──────────────────────────────────────────────────────┘ │
└──────────────────────────┬────────────────────────────────┘
```

## Data Transformations

```
PowerPoint File
    └─ officeparser.parseOfficeAsync()
       ├─ Slide 1 (Intro)
       ├─ Slide 2 (Content)
       └─ Slide 3 (Summary)
            │
            └─────► String of text


String of Text
    └─ OpenAI API
       ├─ System: "Expert assessment designer"
       ├─ User: "Generate 5 high-level questions"
       │
       └────► Structured JSON:
              ├─ question: (string)
              ├─ topic: (string)
              ├─ cognitive_level: "high" | "low"
              ├─ question_type: "open" | "mcq" | "essay"
              └─ bloom_level: 2-4


Questions + User Answers
    └─ OpenAI API (for open/essay)
       ├─ Question: (string)
       ├─ User Answer: (string)
       │
       └────► Score object:
              ├─ score: 0-100
              ├─ feedback: (string)
              ├─ key_points_covered: [array]
              └─ key_points_missed: [array]


Score < 70?
    ├─ YES ──► Bad Question Object
    │           ├─ all original q data
    │           ├─ user_answer
    │           ├─ score
    │           ├─ feedback
    │           ├─ flagged_at: timestamp
    │           └─ regeneration_attempts: 0
    │
    └─ NO ──► Archive with results
```

## Scoring Process with Bad Question Capture

```
Exam Submission Flow with Bad Grades:

        Student Submits
              │
              ▼
        Grade Questions
              │
        ┌─────┴─────┬──────────┬──────────┐
        │           │          │          │
    MCQ Auto-    Open Q AI  Essay Q AI   (more)
    Check        Grade      Grade
        │           │          │
        └─────┬─────┴─────┬────┘
              │           │
         Collect Results
              │
              ▼
    ┌─────────────────────┐
    │ For Each Result:    │
    │ ┌─────────────────┐ │
    │ │ score = 75?     │ │
    │ │  ├─ YES → Good  │ │
    │ │  └─ NO, < 70    │ │
    │ │      ↓          │ │
    │ │   BAD QUESTION! │ │
    │ │   Save to       │ │
    │ │   bad_grades/   │ │
    │ └─────────────────┘ │
    └─────────────────────┘
              │
              ▼
    ┌──────────────────────────┐
    │ Submission Result:       │
    │ ├─ Results: [...]        │
    │ ├─ Summary: {...}        │
    │ ├─ bad_questions_saved:3 │
    │ └─ bad_grades_file: ...  │
    └──────────────────────────┘
```

## Key Features

| Feature | Before | After | Location |
|---------|--------|-------|----------|
| **Upload PPT** | ✓ Supported | ✓ Stored | `/data/uploads/` |
| **Extract Text** | ✓ Working | ✓ Enhanced | `llm.js` |
| **Generate Q's** | ✓ Working | ✓ Enhanced | `llm.js` |
| **Grade Exams** | ✓ Working | ✓ Working | `server.js` |
| **Save Results** | ✓ Working | ✓ Enhanced | `submissionsRepo.js` |
| **Bad Q Tracking** | ✗ Missing | ✅ **NEW** | `badGradesRepo.js` |
| **Regenerate Q's** | ✗ Missing | ✅ **NEW** | `server.js` (POST) |
| **Manage Bad Q's** | ✗ Missing | ✅ **NEW** | `badGradesRepo.js` |

---

**This architecture ensures a seamless flow from problem identification to solution!** 🚀

