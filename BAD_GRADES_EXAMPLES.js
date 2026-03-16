// Example: Testing the Bad Grades System
// Run this in your frontend console or as a separate Node script

// ============================================
// 1. SUBMIT EXAM & AUTO-CAPTURE BAD QUESTIONS
// ============================================

async function submitExamWithBadGradeCapture() {
    // Assume user took exam with questions and answers
    const questions = [
        { question: "Q1", topic: "Topic1", cognitive_level: "high", question_type: "open" },
        { question: "Q2", topic: "Topic1", cognitive_level: "low", question_type: "open" },
        { question: "Q3", topic: "Topic2", cognitive_level: "high", question_type: "open" }
    ];
    
    const answers = [
        { userAnswer: "Great answer" },
        { userAnswer: "Bad answer" },
        { userAnswer: "Okay answer" }
    ];

    // Step 1: Grade without saving
    const gradeResponse = await fetch("http://localhost:4000/api/submissions/grade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questions, answers, moduleIds: ["mod_123"] })
    });

    const { results, summary } = await gradeResponse.json();
    console.log("Grading Results:", results);
    console.log("Summary:", summary);

    // Step 2: Save submission (AUTO-CAPTURES BAD QUESTIONS < 70)
    const saveResponse = await fetch("http://localhost:4000/api/submissions/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            results,
            summary,
            moduleIds: ["mod_123"],
            questions
        })
    });

    const saveData = await saveResponse.json();
    console.log("Submission Saved:", saveData);
    console.log(`✅ Bad Questions Captured: ${saveData.bad_questions_saved}`);
    console.log(`📁 File: ${saveData.bad_grades_file}`);
}

// ============================================
// 2. VIEW BAD QUESTIONS FOR A MODULE
// ============================================

async function viewBadQuestions(moduleId) {
    const response = await fetch(`http://localhost:4000/api/bad-grades/${moduleId}`);
    const badGrades = await response.json();

    if (badGrades.total_count === 0) {
        console.log("✅ No bad questions - excellent!");
        return;
    }

    console.log(`\n📋 Bad Questions for Module: ${moduleId}`);
    console.log(`Total: ${badGrades.total_count}\n`);

    badGrades.questions.forEach((q, index) => {
        console.log(`${index + 1}. ${q.question}`);
        console.log(`   Score: ${q.score}/100`);
        console.log(`   Type: ${q.type}`);
        console.log(`   User Answer: ${q.user_answer}`);
        console.log(`   Feedback: ${q.feedback}`);
        console.log(`   Regeneration Attempts: ${q.regeneration_attempts}\n`);
    });
}

// ============================================
// 3. REGENERATE A BAD QUESTION
// ============================================

async function regenerateBadQuestion(moduleId, questionIndex, moduleContent) {
    console.log(`\n🔄 Regenerating question ${questionIndex} from module ${moduleId}...`);
    
    const response = await fetch(
        `http://localhost:4000/api/bad-grades/${moduleId}/regenerate`,
        {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                questionIndex,
                moduleContent
            })
        }
    );

    const result = await response.json();
    
    if (result.success) {
        console.log("✅ Regeneration successful!");
        console.log(`\nOriginal (Bad) Question:`);
        console.log(`  Question: ${result.original_bad_question.question}`);
        console.log(`  Score: ${result.original_bad_question.score}`);
        
        console.log(`\nNew (Replacement) Question:`);
        console.log(`  Question: ${result.new_question.question}`);
        console.log(`  Type: ${result.new_question.question_type}`);
        console.log(`  Level: ${result.new_question.cognitive_level}`);
        
        console.log(`\n📊 Attempts: ${result.regeneration_attempts}`);
    } else {
        console.error("❌ Regeneration failed:", result.error);
    }

    return result.new_question;
}

// ============================================
// 4. MARK QUESTION AS IMPROVED (REMOVE FROM BAD)
// ============================================

async function questionImproved(moduleId, questionIndex) {
    console.log(`\n✨ Marking question ${questionIndex} as improved...`);
    
    const response = await fetch(
        `http://localhost:4000/api/bad-grades/${moduleId}/${questionIndex}`,
        { method: "DELETE" }
    );

    const result = await response.json();
    
    if (result.success) {
        console.log("✅ Question removed from bad grades!");
    } else {
        console.error("❌ Failed:", result.error);
    }
}

// ============================================
// 5. VIEW ALL BAD QUESTIONS (ALL MODULES)
// ============================================

async function viewAllBadQuestions() {
    const response = await fetch("http://localhost:4000/api/bad-grades");
    const data = await response.json();

    console.log("\n📊 Bad Questions Overview (All Modules):\n");

    data.bad_questions.forEach(moduleData => {
        console.log(`Module: ${moduleData.module_id}`);
        console.log(`  Total Bad: ${moduleData.total_count}`);
        console.log(`  Last Updated: ${moduleData.last_updated}`);
        console.log(`  Problem Topics: ${[...new Set(moduleData.questions.map(q => q.topic))].join(", ")}`);
        console.log();
    });
}

// ============================================
// 6. DELETE ALL BAD GRADES FOR MODULE
// ============================================

async function clearBadGradesForModule(moduleId) {
    console.log(`\n🗑️  Clearing all bad grades for module ${moduleId}...`);
    
    const response = await fetch(
        `http://localhost:4000/api/bad-grades/${moduleId}`,
        { method: "DELETE" }
    );

    const result = await response.json();
    console.log(result.message);
}

// ============================================
// USAGE EXAMPLE
// ============================================

async function runExample() {
    console.log("=== BAD GRADES MANAGEMENT SYSTEM DEMO ===\n");

    try {
        // 1. Submit exam (this auto-captures bad questions)
        await submitExamWithBadGradeCapture();

        // 2. View bad questions
        await viewBadQuestions("mod_123");

        // 3. View all bad questions
        await viewAllBadQuestions();

        // 4. Regenerate a bad question
        const newQuestion = await regenerateBadQuestion(
            "mod_123",
            0,
            "Learning module content here..."
        );

        // 5. Mark as improved
        await questionImproved("mod_123", 0);

        console.log("\n✅ Demo completed!");

    } catch (error) {
        console.error("❌ Error:", error.message);
    }
}

// Run the example
// runExample();

// ============================================
// EXPORT FOR USE
// ============================================

export {
    viewBadQuestions,
    regenerateBadQuestion,
    questionImproved,
    viewAllBadQuestions,
    clearBadGradesForModule,
    submitExamWithBadGradeCapture
};
