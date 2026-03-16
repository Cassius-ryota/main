import OpenAI from "openai";
import dotenv from "dotenv";
import officeParser from "officeparser";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env from project root
const envPath = path.join(__dirname, "..", ".env");
console.log("Loading .env from:", envPath);
const result = dotenv.config({ path: envPath, override: true });
console.log("Dotenv result:", result.error ? result.error.message : "Success");
console.log("API Key loaded:", process.env.OPENAI_API_KEY ? `${process.env.OPENAI_API_KEY.substring(0, 20)}...` : "NOT FOUND");

// Initialize OpenAI client
const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY
});

/**
 * Extract text from PowerPoint file (.ppt or .pptx)
 * @param {string} filePath - Absolute path to the PowerPoint file
 * @returns {Promise<string>} Extracted text content from all slides
 */
async function extractTextFromPPT(filePath) {
    try {
        console.log(`[PPT] Extracting text from PowerPoint file: ${filePath}`);
        
        // officeParser returns a promise that resolves to the extracted text
        const extractedText = await officeParser.parseOfficeAsync(filePath);
        
        if (!extractedText || extractedText.trim().length === 0) {
            console.warn(`[PPT] No text content found in file: ${filePath}`);
            return "No text content could be extracted from this PowerPoint file.";
        }
        
        console.log(`[PPT] Successfully extracted ${extractedText.length} characters from PowerPoint`);
        return extractedText;
        
    } catch (error) {
        console.error("[PPT] Error extracting text from PowerPoint:", {
            name: error.name,
            message: error.message,
            filePath: filePath
        });
        throw new Error(`Failed to parse PowerPoint file: ${error.message}`);
    }
}

/**
 * Detect the language of the content
 * @param {string} content - Text content to analyze
 * @returns {string} - Detected language code (en, nl, fr, es, etc.) or 'en' as default
 */
function detectLanguage(content) {
    if (!content) return "en";
    
    const text = content.substring(0, 500); // Check first 500 chars
    
    // Dutch/Flemish patterns
    if (/\b(de|het|een|aan|met|voor|zijn|hebben|maar|niet|worden|wie|wat|hoe)\b/gi.test(text)) {
        return "nl"; // Dutch/Flemish
    }
    
    // French patterns
    if (/\b(le|la|les|un|une|de|et|ou|mais|où|qui|quoi|comment|être|avoir)\b/gi.test(text)) {
        return "fr"; // French
    }
    
    // Spanish patterns
    if (/\b(el|la|los|las|un|una|de|y|o|pero|donde|quien|que|como|está|son)\b/gi.test(text)) {
        return "es"; // Spanish
    }
    
    // German patterns
    if (/\b(der|die|das|ein|eine|und|oder|aber|nicht|werden|haben|sein)\b/gi.test(text)) {
        return "de"; // German
    }
    
    return "en"; // Default to English
}

/**
 * Generate exam questions using OpenAI based on module content
 * @param {string} moduleContent - Extracted text from the learning module
 * @param {Object} options - Configuration for question generation
 * @param {string} options.questionType - Type of questions: "mcq", "open", "essay"
 * @param {string} options.difficulty - Difficulty level: "low-level", "high-level", "mixed"
 * @param {number} options.count - Number of questions to generate
 * @returns {Promise<Array>} Array of generated questions
 */
export async function generateQuestions(moduleContent, options = {}) {
    const {
        questionType = "open",
        difficulty = "mixed",
        count = 5
    } = options;

    // Detect the language of the content
    const detectedLanguage = detectLanguage(moduleContent);
    let languageInstruction = "";
    
    if (detectedLanguage === "nl") {
        languageInstruction = "\n\n⚠️ CRITICAL: Generate all questions EXCLUSIVELY in Dutch/Flemish language. Every question, option, and explanation must be in Dutch/Flemish - NOT English. The content is in Dutch/Flemish, so questions must match.";
    } else if (detectedLanguage === "fr") {
        languageInstruction = "\n\n⚠️ CRITICAL: Generate all questions EXCLUSIVELY in French language. Every question, option, and explanation must be in French - NOT English. The content is in French, so questions must match.";
    } else if (detectedLanguage === "de") {
        languageInstruction = "\n\n⚠️ CRITICAL: Generate all questions EXCLUSIVELY in German language. Every question, option, and explanation must be in German - NOT English. The content is in German, so questions must match.";
    } else if (detectedLanguage === "es") {
        languageInstruction = "\n\n⚠️ CRITICAL: Generate all questions EXCLUSIVELY in Spanish language. Every question, option, and explanation must be in Spanish - NOT English. The content is in Spanish, so questions must match.";
    } else {
        languageInstruction = "\n\n⚠️ CRITICAL: Generate all questions EXCLUSIVELY in English language.";
    }

    // Build the prompt based on question type and difficulty
    const systemPrompt = `You are an expert educational assessment designer and legal educator. All questions and grading must use and refer to Belgian law (Belgisch recht) where legal context, examples, or statutory interpretation is relevant. Implicitly base difficulty on Bloom's taxonomy and generate exam questions (low-level or high-level) from the provided learning material.${languageInstruction}`;

    let userPrompt = `Based on the following learning material, generate ${count} ${questionType} questions`;

    if (difficulty === "low") {
        userPrompt += ` that test recall and understanding (low-level).`;
    } else if (difficulty === "high") {
        userPrompt += ` that requires analysis, synthesis, or evaluation (high-level). For HIGH-level questions, assign Bloom levels 3-4 (apply/analyze).`;
    } else {
        userPrompt += ` with a mix of difficulty levels (low-level: recall and understanding, and high-level - analysis, synthesis, or evaluation).`;
    }
    
    // Add language emphasis
    userPrompt += languageInstruction;

    if (questionType === "mcq") {
        userPrompt += `\n\nFor each question, do the following:
1. Generate a question text.
2. Determine the correct answer letter by randomly sampling from {A,B,C,D} with hard constraints that (a) it differs from the previous two questions’ correct letters and (b) in every consecutive block of 8 questions each letter A, B, C, and D appears exactly twice, including D.
3. Normalise the length of all options to be similar.
4. Return the output strictly as a JSON object:
{
  "questions": [
    {
      "question": "",
      "options": ["", "", "", ""],
      "correct_answer": "" (A|B|C|D),
      "topic": "",
      "cognitive_level": "high|low",
      "bloom_level": 2|3|4,
      "question_type": "mcq"
    }
  ]
}`;
        } else if (questionType === "open") {
                userPrompt += `\n\nFor each question, provide:
1. The question (exclusively and maximum 2 sentences).
2. A topic/category label (the concept being tested).
3. The cognitive level as either "high" or "low" and include a numeric "bloom_level": for LOW questions use 2 or 3; for HIGH questions use 3 or 4.
Note: Low-level open questions must be Bloom level 2-3 and should test recall/understanding only. High-level open questions must be Bloom level 3-4 and should require application/analysis.

Return as a JSON object:
{
  "questions": [
    {
      "question": "...",
      "topic": "...",
      "cognitive_level": "high|low",
      "bloom_level": 2|3|4,
      "question_type": "open"
    }
  ]
}`;
    } else if (questionType === "essay") {
        userPrompt += `\n\nFor each question, provide:
1. The essay prompt of max 3 sentences.
2. A topic/category label
3. Suggested word count range

Return as a JSON object:
{
  "questions": [
    {
      "question": "...",
      "topic": "...",
      "word_count": "100-500",
      "cognitive_level": "high",
      "question_type": "essay"
    }
  ]
}`;
    }

    // Append a clear instruction to always prefer Belgian law context when applicable
    userPrompt += `\n\nImportant: Where the learning material relates to legal, regulatory, or jurisdiction-specific matters, frame questions and answers according to Belgian law (Belgisch recht). If the material is general, prefer Belgian examples or indicate when the content is jurisdiction-neutral.`;

    userPrompt += `\n\nLearning Material:\n${moduleContent}`;

    try {
        console.log("[LLM] Calling OpenAI API with model:", "gpt-4o-mini");
        console.log("[LLM] Detected language:", detectedLanguage);
        console.log("[LLM] Question type:", questionType, "Difficulty:", difficulty, "Count:", count);
        
        const completion = await openai.chat.completions.create({
            model: "gpt-4o-mini",
            messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: userPrompt }
            ],
            response_format: { type: "json_object" },
            temperature: 0.7,
            max_completion_tokens: 5000
        });

        console.log("[LLM] OpenAI API response received, parsing...");
        const responseText = completion.choices[0].message.content;
        console.log("[LLM] Response text length:", responseText?.length);

        const parsedResponse = JSON.parse(responseText);
        console.log("[LLM] JSON parsed successfully");

        // Handle different response formats (array or object with questions property)
        const questions = Array.isArray(parsedResponse) 
            ? parsedResponse 
            : parsedResponse.questions || [];

        console.log("[LLM] Extracted questions count:", questions.length);
        return questions;

    } catch (error) {
        console.error("[LLM] Error generating questions:", {
            name: error.name,
            message: error.message,
            type: error.type || 'unknown'
        });
        throw new Error(`Failed to generate questions: ${error.message}`);
    }
}

/**
 * Process a module file and generate questions
 * @param {string} filePath - Path to the uploaded PowerPoint file
 * @param {Object} options - Question generation options
 * @returns {Promise<Array>} Array of generated questions
 */
export async function processModuleAndGenerateQuestions(filePath, options = {}) {
    try {
        console.log("[PROCESS] Starting module processing:", { 
            filePath, 
            options 
        });

        // Extract text from the PowerPoint file
        const moduleContent = await extractTextFromPPT(filePath);

        // Generate questions using OpenAI
        const questions = await generateQuestions(moduleContent, options);

        console.log("[PROCESS] Module processing complete, generated", questions.length, "questions");
        return questions;

    } catch (error) {
        console.error("[PROCESS] Error processing module:", {
            name: error.name,
            message: error.message
        });
        throw error;
    }
}

/**
 * Grade an essay answer using OpenAI
 * @param {string} question - The essay question/prompt
 * @param {string} userAnswer - The user's essay answer
 * @param {string} topic - The topic/concept being tested (optional)
 * @param {string} wordCount - Expected word count range (e.g., "100-500")
 * @returns {Promise<Object>} Grading result with score, feedback, and detailed analysis
 */
export async function gradeEssayQuestion(question, userAnswer, topic = "", wordCount = "") {
    try {
        const prompt = `You are an expert essay grader and educator. Grade the following essay answer comprehensively. When the essay concerns legal or regulatory topics, evaluate correctness against Belgian law (Belgisch recht) and cite applicable legal principles or statutes where relevant. If the essay is jurisdiction-neutral, note that explicitly.

    Essay Prompt: ${question}
    ${topic ? `Topic: ${topic}` : ''}
    ${wordCount ? `Expected Length: ${wordCount} words` : ''}

    Student's Essay: ${userAnswer}

    Provide your grading as JSON with:
    - score: number from 0-100 representing overall quality
    - feedback: detailed feedback (4-5 sentences) covering content quality, structure, and clarity
    - strengths: array of 2-3 specific strengths in the essay
    - areas_for_improvement: array of 2-3 specific areas that could be improved
    - content_coverage: brief assessment of how well the essay addresses the prompt
    - writing_quality: brief assessment of organization, clarity, and coherence

    When applicable, include an additional property "legal_references" which is an array of short citations or descriptions of Belgian law principles, statutes, or case-law that support the grading judgement. Be thorough and constructive. Consider argument quality, evidence, structure, and writing clarity.`;

        const response = await openai.chat.completions.create({
            model: "gpt-4o-mini",
            messages: [
                {
                    role: "system",
                    content: "You are an expert essay grader. Provide detailed, constructive feedback that helps students improve their writing and critical thinking."
                },
                {
                    role: "user",
                    content: prompt
                }
            ],
            response_format: { type: "json_object" },
            max_completion_tokens: 800,
            temperature: 0.3
        });

        const grading = JSON.parse(response.choices[0].message.content);
        return grading;

    } catch (error) {
        console.error("Error grading essay:", error);
        throw error;
    }
}

/**
 * Grade an open question answer using OpenAI
 * @param {string} question - The open question
 * @param {string} userAnswer - The user's answer
 * @param {string} topic - The topic/concept being tested (optional)
 * @returns {Promise<Object>} Grading result with score and feedback
 */
export async function gradeOpenQuestion(question, userAnswer, topic = "", bloomLevelOrCognitive = null) {
    try {
        // If bloomLevelOrCognitive is a number between 1 and 3, treat as low-level and apply lenient rubric
        let gradingInstructions = `You are an expert grader for exam questions. Grade the following open question answer concisely. When the question concerns legal topics, grade against Belgian law (Belgisch recht) and include relevant Belgian legal principles or statutory references where they inform correctness.`;

        if (typeof bloomLevelOrCognitive === 'number' && bloomLevelOrCognitive >= 1 && bloomLevelOrCognitive <= 3) {
            gradingInstructions += ` This is a LOW-level question (Bloom level ${bloomLevelOrCognitive}). Use a lenient grading rubric appropriate for Bloom levels 1-3: give partial credit for answers that capture the main idea or any correct key terms, do not penalize minor omissions, and prefer higher baseline scores for partially complete answers.`;
        } else if (String(bloomLevelOrCognitive).toLowerCase() === 'low') {
            gradingInstructions += ` This is a LOW-level question (Bloom level 1-3). Use a lenient grading rubric appropriate for recall/understanding.`;
        } else {
            gradingInstructions += ` Use a normal, thorough grading rubric suitable for higher-level open questions.`;
        }

        const prompt = `${gradingInstructions}\n\nQuestion: ${question}\n${topic ? `Topic: ${topic}` : ''}\n\nStudent's Answer: ${userAnswer}\n\nProvide your grading as JSON with:\n- score: number from 0-100 representing percentage correctness\n- feedback: brief feedback (2-3 sentences) explaining what was correct/incorrect\n- key_points_covered: array of key points the student successfully addressed\n- key_points_missed: array of important points the student missed\n\nBe fair and constructive.`;

        const response = await openai.chat.completions.create({
            model: "gpt-4o-mini",
            messages: [
                {
                    role: "system",
                    content: "You are an university professor grading exams. Provide constructive, fair grading with specific feedback. Be aware of instructions about low-level leniency in the user message."
                },
                {
                    role: "user",
                    content: prompt
                }
            ],
            response_format: { type: "json_object" },
            max_completion_tokens: 500,
            temperature: 0.3
        });

        const grading = JSON.parse(response.choices[0].message.content);
        return grading;

    } catch (error) {
        console.error("Error grading question:", error);
        throw error;
    }
}
