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
        console.log(`Extracting text from PowerPoint file: ${filePath}`);
        
        // officeParser returns a promise that resolves to the extracted text
        const extractedText = await officeParser.parseOfficeAsync(filePath);
        
        if (!extractedText || extractedText.trim().length === 0) {
            console.warn(`No text content found in file: ${filePath}`);
            return "No text content could be extracted from this PowerPoint file.";
        }
        
        console.log(`Successfully extracted ${extractedText.length} characters from PowerPoint`);
        return extractedText;
        
    } catch (error) {
        console.error("Error extracting text from PowerPoint:", error);
        throw new Error(`Failed to parse PowerPoint file: ${error.message}`);
    }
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

    // Build the prompt based on question type and difficulty
    const systemPrompt = `You are a expert educational assessment designer. Implicitly based on the taxnomy of bloom, generate exam questions (low-level or high-level) based on the provided learning material.`;

    let userPrompt = `Based on the following learning material, generate ${count} ${questionType} questions`;

    if (difficulty === "low") {
        userPrompt += ` that test recall and understanding (low-level).`;
    } else if (difficulty === "high") {
        userPrompt += ` that requires analysis, synthesis, or evaluation (high-level).`;
    } else {
        userPrompt += ` with a mix of difficulty levels (low-level: recall and understanding, and high-level - analysis, synthesis, or evaluation).`;
    }

    if (questionType === "mcq") {
        userPrompt += `\n\nFor each question, do the following:
1. Generate a question text.
2. Create four plausible answer options labeled A, B, C, and D.
3. Normalise the length of all options to be similar.
5.Return the output strictly in the following JSON format:
[
  {
    "question": "",
    "options": ["", "", "", ""],
    "correct_answer": "" (A|B|C|D),
    "topic": "",
    "cognitive_level": "high|low",
    "question_type": "mcq"
  }
]`;
    } else if (questionType === "open") {
        userPrompt += `\n\nFor each question, provide:
1. The question (exclusively and maximum 2 sentences)
2. A topic/category label (the concept being tested)
3. The cognitive level (high or low)
Note: If question difficulty is on high, ensure that the answer for open question type is a maximum of 3 sentences.

Strictly use the JSON array:
[
  {
    "question": "...",
    "topic": "...",
    "cognitive_level": "high|low",
    "question_type": "open"
  }
]`;
    } else if (questionType === "essay") {
        userPrompt += `\n\nFor each question, provide:
1. The essay prompt of max 3 sentences.
2. A topic/category label
3. Suggested word count range

Stricly use the JSON array:
[
  {
    "question": "...",
    "topic": "...",
    "word_count": "100-500",
    "cognitive_level": "high",
    "question_type": "essay"
  }
]`;
    }

    userPrompt += `\n\nLearning Material:\n${moduleContent}`;

    try {
        const completion = await openai.chat.completions.create({
            model: "gpt-5.1", // Change to desired model
            messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: userPrompt }
            ],
            response_format: { type: "json_object" },
            temperature: 0.7,
            max_completion_tokens: 5000
        });

        const responseText = completion.choices[0].message.content;
        const parsedResponse = JSON.parse(responseText);

        // Handle different response formats (array or object with questions property)
        const questions = Array.isArray(parsedResponse) 
            ? parsedResponse 
            : parsedResponse.questions || [];

        return questions;

    } catch (error) {
        console.error("Error generating questions with OpenAI:", error.message);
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
        // Extract text from the PowerPoint file
        const moduleContent = await extractTextFromPPT(filePath);

        // Generate questions using OpenAI
        const questions = await generateQuestions(moduleContent, options);

        return questions;

    } catch (error) {
        console.error("Error processing module:", error);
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
        const prompt = `You are an expert essay grader and educator. Grade the following essay answer comprehensively.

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

Be thorough and constructive. Consider argument quality, evidence, structure, and writing clarity.`;

        const response = await openai.chat.completions.create({
            model: "gpt-5.1",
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
export async function gradeOpenQuestion(question, userAnswer, topic = "") {
    try {
        const prompt = `You are an expert grader for exam questions. Grade the following open question answer concisely.

Question: ${question}
${topic ? `Topic: ${topic}` : ''}

Student's Answer: ${userAnswer}

Provide your grading as JSON with:
- score: number from 0-100 representing percentage correctness
- feedback: brief feedback (2-3 sentences) explaining what was correct/incorrect
- key_points_covered: array of key points the student successfully addressed
- key_points_missed: array of important points the student missed

Be fair but thorough.`;

        const response = await openai.chat.completions.create({
            model: "gpt-5.1",
            messages: [
                {
                    role: "system",
                    content: "You are an university professor grading exams. Provide constructive, fair grading with specific feedback."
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
