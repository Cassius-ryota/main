import OpenAI from "openai";
import dotenv from "dotenv";
import officeParser from "officeparser";
import path from "path";
import fs from "fs/promises";
import fsSync from "fs";
import { fileURLToPath } from "url";
import { PDFParse } from "pdf-parse";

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
 * Extract text from PDF file
 * @param {string} filePath - Absolute path to the PDF file
 * @returns {Promise<string>} Extracted text content from all pages
 */
async function extractTextFromPDF(filePath) {
    try {
        console.log(`[PDF] Extracting text from PDF file: ${filePath}`);
        
        const dataBuffer = await fs.readFile(filePath);
        const pdfParser = new PDFParse({ data: dataBuffer });
        const result = await pdfParser.getText();
        
        if (!result.text || result.text.trim().length === 0) {
            console.warn(`[PDF] No text content found in file: ${filePath}`);
            return "No text content could be extracted from this PDF file.";
        }
        
        // Clean up
        await pdfParser.destroy();
        
        console.log(`[PDF] Successfully extracted ${result.text.length} characters from PDF`);
        return result.text;
        
    } catch (error) {
        console.error("[PDF] Error extracting text from PDF:", {
            name: error.name,
            message: error.message,
            filePath: filePath
        });
        throw new Error(`Failed to parse PDF file: ${error.message}`);
    }
}

/**
 * Extract text from Markdown file
 * @param {string} filePath - Absolute path to the Markdown file
 * @returns {Promise<string>} File content as text
 */
async function extractTextFromMarkdown(filePath) {
    try {
        console.log(`[MD] Extracting text from Markdown file: ${filePath}`);
        
        const content = await fs.readFile(filePath, 'utf-8');
        
        if (!content || content.trim().length === 0) {
            console.warn(`[MD] No text content found in file: ${filePath}`);
            return "No text content could be extracted from this Markdown file.";
        }
        
        console.log(`[MD] Successfully extracted ${content.length} characters from Markdown`);
        return content;
        
    } catch (error) {
        console.error("[MD] Error extracting text from Markdown:", {
            name: error.name,
            message: error.message,
            filePath: filePath
        });
        throw new Error(`Failed to read Markdown file: ${error.message}`);
    }
}

/**
 * Extract text from JSON file
 * @param {string} filePath - Absolute path to the JSON file
 * @returns {Promise<string>} Stringified JSON content or extracted text from common fields
 */
async function extractTextFromJSON(filePath) {
    try {
        console.log(`[JSON] Extracting text from JSON file: ${filePath}`);
        
        const content = await fs.readFile(filePath, 'utf-8');
        const jsonData = JSON.parse(content);
        
        // Try to extract meaningful text from common field names
        let extractedText = "";
        
        // Flatten the JSON and extract text from common fields
        const textFields = ["content", "text", "description", "title", "name", "body", "message", "notes"];
        
        function extractFromObject(obj, depth = 0) {
            if (depth > 3) return; // Prevent deep recursion
            
            if (typeof obj === 'string' && obj.trim().length > 0) {
                extractedText += obj + "\n";
            } else if (Array.isArray(obj)) {
                obj.forEach(item => extractFromObject(item, depth + 1));
            } else if (typeof obj === 'object' && obj !== null) {
                textFields.forEach(field => {
                    if (obj[field]) {
                        extractFromObject(obj[field], depth + 1);
                    }
                });
                // Also iterate through all values if no common fields found
                Object.values(obj).forEach(value => {
                    if (typeof value === 'string' && value.trim().length > 0) {
                        extractedText += value + "\n";
                    }
                });
            }
        }
        
        extractFromObject(jsonData);
        
        if (extractedText.trim().length === 0) {
            // If no text extracted, return pretty-printed JSON
            extractedText = JSON.stringify(jsonData, null, 2);
        }
        
        console.log(`[JSON] Successfully extracted ${extractedText.length} characters from JSON`);
        return extractedText;
        
    } catch (error) {
        console.error("[JSON] Error extracting text from JSON:", {
            name: error.name,
            message: error.message,
            filePath: filePath
        });
        throw new Error(`Failed to parse JSON file: ${error.message}`);
    }
}

/**
 * Extract text from Word document (.doc, .docx)
 * @param {string} filePath - Absolute path to the Word file
 * @returns {Promise<string>} Extracted text content
 */
async function extractTextFromWord(filePath) {
    try {
        console.log(`[WORD] Extracting text from Word file: ${filePath}`);
        
        const extractedText = await officeParser.parseOfficeAsync(filePath);
        
        if (!extractedText || extractedText.trim().length === 0) {
            console.warn(`[WORD] No text content found in file: ${filePath}`);
            return "No text content could be extracted from this Word document.";
        }
        
        console.log(`[WORD] Successfully extracted ${extractedText.length} characters from Word document`);
        return extractedText;
        
    } catch (error) {
        console.error("[WORD] Error extracting text from Word:", {
            name: error.name,
            message: error.message,
            filePath: filePath
        });
        throw new Error(`Failed to parse Word document: ${error.message}`);
    }
}

/**
 * Auto-detect file type and extract text using appropriate parser
 * @param {string} filePath - Absolute path to the file
 * @returns {Promise<string>} Extracted text content
 */
async function extractTextFromFile(filePath) {
    const ext = path.extname(filePath).toLowerCase();
    
    console.log(`[AUTO] Detecting file type from extension: ${ext}`);
    
    // PowerPoint files
    if ([".ppt", ".pptx", ".pptm", ".potx", ".pot", ".odp"].includes(ext)) {
        return await extractTextFromPPT(filePath);
    }
    
    // Word files
    if ([".doc", ".docx", ".docm", ".rtf"].includes(ext)) {
        return await extractTextFromWord(filePath);
    }
    
    // PDF files
    if (ext === ".pdf") {
        return await extractTextFromPDF(filePath);
    }
    
    // Markdown files
    if ([".md", ".markdown"].includes(ext)) {
        return await extractTextFromMarkdown(filePath);
    }
    
    // JSON files
    if (ext === ".json") {
        return await extractTextFromJSON(filePath);
    }
    
    throw new Error(`Unsupported file type: ${ext}`);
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
        languageInstruction = "\n\n⚠️ CRITICAL: Generate all questions EXCLUSIVELY in Dutch/Flemish language. EVERY question, option, explanation, and answer must be in Dutch/Flemish - NOT English. The content is in Dutch/Flemish, so questions AND answers must match.";
    } else if (detectedLanguage === "fr") {
        languageInstruction = "\n\n⚠️ CRITICAL: Generate all questions EXCLUSIVELY in French language. EVERY question, option, explanation, and answer must be in French - NOT English. The content is in French, so questions AND answers must match.";
    } else if (detectedLanguage === "de") {
        languageInstruction = "\n\n⚠️ CRITICAL: Generate all questions EXCLUSIVELY in German language. EVERY question, option, explanation, and answer must be in German - NOT English. The content is in German, so questions AND answers must match.";
    } else if (detectedLanguage === "es") {
        languageInstruction = "\n\n⚠️ CRITICAL: Generate all questions EXCLUSIVELY in Spanish language. EVERY question, option, explanation, and answer must be in Spanish - NOT English. The content is in Spanish, so questions AND answers must match.";
    } else {
        languageInstruction = "\n\n⚠️ CRITICAL: Generate all questions EXCLUSIVELY in English language. ALL questions, options, explanations, and answers must be in English.";
    }

    // Build the prompt based on question type and difficulty
    const systemPrompt = `You are an expert educational assessment designer specializing in creating high-quality, coherent exam questions. Your role is to:
1. Extract key concepts and learning objectives from the provided material
2. Create questions that span multiple topics and themes (NOT organized by slide or section)
3. Ensure logical progression and variety in question structure
4. Emphasize application and critical thinking where appropriate
5. For legal content, reference Belgian law (Belgisch recht) when applicable
6. Create SPECIFIC, DETAILED questions - NOT generic or vague
7. Generate questions AND answers in the SAME language as the content

CRITICAL REQUIREMENTS:
- Questions must be concrete and specific: reference specific concepts, names, terminology, dates, or examples from the material
- Avoid broad, open-ended questions that could apply to any subject
- Questions should require knowledge of the ACTUAL MATERIAL, not general knowledge
- Include specific context, terminology, or scenarios in each question
- ALL answers, options, distractors, and explanations must be in the SAME LANGUAGE as the questions
- Never mix languages - if questions are in Dutch, answers are in Dutch; if French, answers are in French
- Focus on creating questions that accurately test deep understanding, not surface-level memorization.${languageInstruction}`;

    let userPrompt = `## QUESTION GENERATION TASK

**Objective:** Generate ${count} high-quality ${questionType} exam questions from the provided learning material.

⚠️ **CRITICAL - SPECIFICITY REQUIREMENT:** 
EVERY question MUST be specific and grounded in the actual material. Use concrete terminology, names, concepts, and details from the material. Questions should NOT be generic or broadly applicable across multiple subjects.

**EXAMPLES TO AVOID (TOO GENERIC):**
- ❌ "What is X?" → ✅ "According to the material, what are the specific characteristics of X and how does it differ from Y?"
- ❌ "Explain the concept" → ✅ "Explain how the specific process [name from material] works in [specific context]"
- ❌ "Why is this important?" → ✅ "Why does [specific principle] matter in [specific situation], as described in the material?"

**Constraints:**
- Mix questions across different topics and concepts (NOT organized by page/slide)
- Ensure questions test different cognitive levels and skills
- Questions should interconnect multiple concepts where possible
- Avoid repetitive or redundant questions
- Prioritize question quality over quantity
- EVERY question must include specific terminology or details from the material

**Difficulty Level:** `;

    if (difficulty === "low") {
        userPrompt += `
Create ONLY low-level questions that test:
- Knowledge recall (definitions, facts, terminology)
- Comprehension (explain, describe, summarize)
- Bloom's Taxonomy Level: 1-2`;
    } else if (difficulty === "high") {
        userPrompt += `
Create ONLY high-level questions that test:
- Application (apply concepts to new situations)
- Analysis (break down, compare, examine relationships)
- Synthesis (combine ideas, draw conclusions)
- Evaluation (justify decisions, critique)
- Bloom's Taxonomy Level: 3-4`;
    } else {
        userPrompt += `
Create a BALANCED MIX of questions:
- 40-50% Low-level (Bloom 1-2): recall, comprehension
- 50-60% High-level (Bloom 3-4): application, analysis, synthesis`;
    }
    
    // Add language emphasis
    userPrompt += languageInstruction;

    if (questionType === "mcq") {
        userPrompt += `

## MCQ SPECIFICATIONS

**LANGUAGE REQUIREMENT:**
- ALL questions, options, and explanations MUST be in the SAME LANGUAGE as the learning material
- If material is in Dutch, generate questions and ALL options in Dutch
- If material is in French, generate questions and ALL options in French
- NEVER mix languages in a single question or option

**SPECIFICITY REQUIREMENTS:**
- Question stem must include specific details, terminology, or context from the material
- Do NOT ask vague questions like "What is X?" - instead reference specific aspects, scenarios, or relationships
- Distractors must be tied to actual concepts in the material, not generic wrong answers
- Example: Instead of "What is active listening?" ask "According to the material, which element of active listening is most critical when [specific scenario]?"

**Format Requirements:**
- Each question must be clear and unambiguous
- All options must be plausible but only ONE correct answer
- Options should be roughly equal length (within 20% variance)
- Avoid "all of the above" or "none of the above"
- Ensure answer distribution is balanced across A/B/C/D

**Answer Distribution Rule:**
- Distribute correct answers across all options (A, B, C, D)
- No more than 2 consecutive questions with the same answer
- Aim for natural distribution (not perfectly alternating)

**Quality Check:**
- Each distractor (wrong option) must be logically related to the correct answer
- Avoid obviously wrong options
- Test one main concept per question
- Every option should reference actual material terminology

**Response Format (STRICT JSON):**
{
  "questions": [
    {
      "question": "Specific, detailed question text with terminology from material (1-2 sentences)",
      "options": ["Option A text with specific detail", "Option B text with specific detail", "Option C text with specific detail", "Option D text with specific detail"],
      "correct_answer": "A" (or B, C, D),
      "topic": "Specific concept from material being tested",
      "cognitive_level": "high" or "low",
      "bloom_level": 2 or 3 or 4,
      "question_type": "mcq"
    },
    ...
  ]
}`;
        } else if (questionType === "open") {
                userPrompt += `

## OPEN-ENDED QUESTION SPECIFICATIONS

**LANGUAGE REQUIREMENT:**
- ALL questions and expected answers MUST be in the SAME LANGUAGE as the learning material
- If material is in Dutch, generate questions and expected answers in Dutch
- If material is in French, generate questions and expected answers in French
- NEVER ask questions in one language expecting answers in another

**SPECIFICITY REQUIREMENTS:**
- Each question MUST reference specific concepts, terminology, or examples from the material
- Do NOT ask vague questions like "Explain X" - instead reference specific aspects, scenarios, applications, or relationships
- Include concrete context that requires knowledge of the actual material content
- Example: Instead of "Explain the process" ask "Explain how [specific process name] applies to [specific scenario mentioned in material]"

**Question Design:**
- Each question tests ONE main concept but may connect multiple ideas
- Questions should require students to construct answers using specific terminology and details
- Mix different question types: explain, analyze, compare, apply, evaluate
- Vary complexity across questions

**Quality Metrics:**
- Question is answerable from the provided material
- Clear criteria for what constitutes a "good" answer
- Questions should be challenging but fair
- Avoid yes/no or single-word answer questions
- Question must include enough detail that it cannot be answered by general knowledge alone

**Cognitive Levels:**
- Low-level (Bloom 2-3): Explain specific concept, describe specific process, summarize specific information from material
- High-level (Bloom 3-4): Compare theories mentioned in material, analyze specific implications, apply concept to scenarios from material, justify decisions using material concepts

**Response Format (STRICT JSON):**
{
  "questions": [
    {
      "question": "Specific, detailed question with terminology from material (1-2 sentences max)",
      "topic": "Specific concept or theme from material being tested",
      "cognitive_level": "high" or "low",
      "bloom_level": 2 or 3 or 4,
      "question_type": "open"
    },
    ...
  ]
}`;
    } else if (questionType === "essay") {
        userPrompt += `

## ESSAY QUESTION SPECIFICATIONS

**LANGUAGE REQUIREMENT:**
- ALL essay prompts and expected answers MUST be in the SAME LANGUAGE as the learning material
- If material is in Dutch, generate essay prompts and expected answers in Dutch
- If material is in French, generate essay prompts and expected answers in French
- NEVER ask prompts in one language expecting answers in another

**SPECIFICITY REQUIREMENTS:**
- Each prompt MUST reference specific concepts, theories, or scenarios from the material
- Explicitly name concepts, frameworks, or examples from the material being tested
- Do NOT ask vague essays like "Discuss X" - instead reference specific aspects, relationships, or applications from the material
- Example: Instead of "Discuss the impact" ask "Discuss how [specific concept] impacts [specific scenario], using examples from the material"

**Prompt Design:**
- Provide specific context or scenario that requires knowledge of the material
- Questions should integrate multiple concepts from the material
- Encourage analysis, evaluation, and synthesis using material terminology
- Vary the type of essay prompt for diversity

**Common Essay Structures:**
- Explain & Critique: "Explain [specific concept from material] and evaluate its validity/limitations in [specific context]"
- Compare & Contrast: "Compare [two theories/methods named in material] and discuss their tradeoffs in [specific scenario]"
- Analysis: "Analyze how [specific concept] applies to [specific case or situation from material]"
- Problem-Solving: "Using [specific framework from material], propose and justify a solution to [specific problem]"
- Synthesis: "Synthesize information from [specific topics in material] to draw conclusions about [specific issue]"

**Cognitive Expectations:**
- All essay questions should be Bloom's Level 3-4
- Must test application, analysis, synthesis, or evaluation using material concepts
- Should require supporting evidence/reasoning from the material

**Word Count Guidance:**
- 200-400 words: Moderate complexity, 15-20 minutes
- 400-600 words: Higher complexity, 25-30 minutes
- 800+ words: Major synthesis, 45+ minutes

**Response Format (STRICT JSON):**
{
  "questions": [
    {
      "question": "Detailed essay prompt with specific context and terminology from material (2-3 sentences)",
      "topic": "Primary theme or concept area from material",
      "word_count": "Suggested range like '300-500'",
      "cognitive_level": "high",
      "bloom_level": 3 or 4,
      "question_type": "essay"
    },
    ...
  ]
}`;
    }

    // Append Belgian law context and special mixing instructions
    userPrompt += `

## CRITICAL: LANGUAGE CONSISTENCY
REMEMBER: ALL questions, options, answers, and explanations MUST be in the SAME LANGUAGE as the learning material.
- If the material is in Dutch/Flemish → ALL output MUST be in Dutch/Flemish
- If the material is in French → ALL output MUST be in French
- If the material is in German → ALL output MUST be in German
- If the material is in Spanish → ALL output MUST be in Spanish
- NEVER generate questions in one language and options/answers in another
- NEVER mix languages within a single question or option
- When a student receives these questions, they will answer in the same language

## LEGAL CONTEXT (if applicable)
When the learning material involves legal, regulatory, or jurisdiction-specific topics:
- Ground questions in Belgian law (Belgisch recht)
- Reference specific statutes, regulations, or legal principles where relevant
- Include Belgian legal examples or case scenarios
- If material is jurisdiction-neutral, explicitly note that in the question context

## SPECIAL INSTRUCTIONS FOR QUESTION MIXING
- VARIETY: Questions should span different sections/topics of the material (NOT all from one area)
- MIXING: Combine related concepts creatively, don't organize by slide/page
- INTERCONNECTION: Where possible, link concepts across different parts of the material
- CLARITY: Ensure each question is independently answerable
- FAIRNESS: Questions should be challenging but solvable with the provided material
- CONSISTENCY: Maintain similar detail level/complexity within difficulty level

## LEARNING MATERIAL
${moduleContent}`;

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

        // Extract text from the file using auto-detection
        const moduleContent = await extractTextFromFile(filePath);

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

/**
 * Generate explanation and example for a term using AI
 * @param {string} term - The term to explain
 * @returns {Promise<Object>} Object with explanation and example properties
 */
export async function generateTermDefinition(term) {
    try {
        console.log("[TERM] Generating definition and example for term:", term);

        const systemPrompt = `You are an expert educator who creates clear, concise definitions and practical examples for academic terms and concepts.
        
LANGUAGE REQUIREMENT: Always respond in Dutch (Nederlands). All explanations, examples, and responses must be exclusively in Dutch, regardless of the language of the term provided.`;

        const userPrompt = `Generate a definition and a practical example for the academic term: "${term}"

Provide the response in this exact JSON format:
{
  "term": "${term}",
  "explanation": "A clear, concise definition (2-3 sentences) in Dutch that explains the term in academic context",
  "example": "A practical, real-world example (1-2 sentences) in Dutch showing how this term is used or applied"
}

Important:
- Keep the explanation academic but understandable
- The example should be concrete and relatable
- Both should be suitable for a student learning this term
- ALL TEXT MUST BE IN DUTCH (Nederlands). Do not mix languages.
- Return the term exactly as provided in the 'term' field`;

        const response = await openai.chat.completions.create({
            model: "gpt-4o-mini",
            messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: userPrompt }
            ],
            response_format: { type: "json_object" },
            temperature: 0.7,
            max_completion_tokens: 300
        });

        console.log("[TERM] OpenAI API response received");
        const responseText = response.choices[0].message.content;
        const definition = JSON.parse(responseText);

        console.log("[TERM] Term definition generated successfully");
        return {
            term: definition.term || term,
            explanation: definition.explanation || "",
            example: definition.example || ""
        };

    } catch (error) {
        console.error("[TERM] Error generating term definition:", {
            name: error.name,
            message: error.message
        });
        throw new Error(`Failed to generate term definition: ${error.message}`);
    }
}
