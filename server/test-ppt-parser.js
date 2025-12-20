import { processModuleAndGenerateQuestions } from "./llm.js";
import path from "path";

// Test the PPT parser with an existing uploaded file
async function testPPTParser() {
    const testFilePath = path.join(
        process.cwd(), 
        "data", 
        "uploads", 
        "1763311716944-Cognitive_Psychology_-Problem_Solving_and_Creativity.pptx"
    );

    console.log("Testing PPT parser with file:", testFilePath);
    console.log("-".repeat(50));

    try {
        const questions = await processModuleAndGenerateQuestions(testFilePath, {
            questionType: "open",
            difficulty: "mixed",
            count: 3
        });

        console.log("\n✅ Successfully generated questions!");
        console.log(`\nGenerated ${questions.length} questions:\n`);
        
        questions.forEach((q, i) => {
            console.log(`${i + 1}. ${q.question}`);
            console.log(`   Topic: ${q.topic}`);
            console.log(`   Level: ${q.cognitive_level}`);
            console.log();
        });

    } catch (error) {
        console.error("\n❌ Error during testing:", error.message);
        console.error(error);
    }
}

testPPTParser();
